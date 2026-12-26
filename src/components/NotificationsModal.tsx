import React, { useState, useEffect, useMemo } from 'react';
import { InAppNotification } from '../types';
import { notificationService, NotificationSettings } from '../utils/notificationService';
import { pushNotifications } from '../utils/pushNotifications';
import { useTranslation } from '../utils/i18n';
import { notificationGroupKey, peerIdFromGroupKey } from '../utils/notificationGrouping';
import { storage } from '../utils/storage';
import {
  Bell,
  Heart,
  MessageSquare,
  Zap,
  Calendar,
  X,
  Smartphone,
  Sparkles,
  HeartHandshake,
  Mic,
  Phone,
  PiggyBank,
  UserPlus
} from 'lucide-react';

interface NotificationsModalProps {
  notifications: InAppNotification[];
  onClose: () => void;
  onClearAll: () => void;
  onMarkAllRead?: () => void;
  onSelectNotification?: (notif: InAppNotification) => void;
}

interface NotificationGroup {
  key: string;
  latest: InAppNotification;
  items: InAppNotification[];
  unreadCount: number;
}

function groupKeyOf(notif: InAppNotification): string {
  return notificationGroupKey(notif);
}

function timeAgoLabel(iso: string, isFr: boolean): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffMs = Math.max(0, Date.now() - then);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return isFr ? 'à l’instant' : 'now';
  if (mins < 60) return isFr ? `il y a ${mins} min` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return isFr ? `il y a ${hours} h` : `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return isFr ? 'hier' : '1d';
  if (days < 7) return isFr ? `il y a ${days} j` : `${days}d`;
  return new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

function isToday(iso: string): boolean {
  const date = new Date(iso);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  notifications,
  onClose,
  onClearAll,
  onMarkAllRead,
  onSelectNotification
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [settings, setSettings] = useState<NotificationSettings>(notificationService.getSettings());
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => {
    const syncPushState = async () => {
      const currentPerm = notificationService.getPermission();
      setPermission(currentPerm);
      if (currentPerm === 'granted') {
        await pushNotifications.ensureSubscribed();
      }
      setBackgroundEnabled(await pushNotifications.isEnabled());
    };
    void syncPushState();
    void notificationService.loadSettings().then(setSettings);
    const onPushChanged = () => {
      void pushNotifications.isEnabled().then(setBackgroundEnabled);
      setPermission(notificationService.getPermission());
    };
    window.addEventListener('judmispark_push_status_changed', onPushChanged);
    return () => window.removeEventListener('judmispark_push_status_changed', onPushChanged);
  }, []);

  const handleToggleBackground = async () => {
    setPushBusy(true);
    setPushMessage(null);
    const result = backgroundEnabled
      ? await pushNotifications.disable()
      : await pushNotifications.enable();
    setPushMessage(result.message);
    if (result.success) setBackgroundEnabled(!backgroundEnabled);
    setPermission(notificationService.getPermission());
    setPushBusy(false);
  };

  const handleToggleSetting = (key: keyof NotificationSettings) => {
    const updated = notificationService.saveSettings({ [key]: !settings[key] });
    setSettings(updated);
  };

  const getIcon = (type: string, size = 16) => {
    switch (type) {
      case 'match':
        return <Heart size={size} className="text-rose-500 fill-rose-400/20" />;
      case 'message':
        return <MessageSquare size={size} className="text-blue-500" />;
      case 'call':
        return <Phone size={size} className="text-emerald-600" />;
      case 'voice_requirement':
        return <Mic size={size} className="text-amber-500" />;
      case 'spark_gift':
      case 'spark_received':
        return <Zap size={size} className="text-amber-500 fill-amber-400/20" />;
      case 'talk_reply':
        return <HeartHandshake size={size} className="text-emerald-500" />;
      case 'linkup_reply':
        return <Zap size={size} className="text-amber-500" />;
      case 'event_join':
        return <Calendar size={size} className="text-purple-500" />;
      case 'premium_unlocked':
        return <Sparkles size={size} className="text-amber-500" />;
      case 'follow':
        return <UserPlus size={size} className="text-[#FF4A70]" />;
      case 'djangi':
      case 'djangi_contribution':
      case 'djangi_payout':
      case 'djangi_penalty':
        return <PiggyBank size={size} className="text-emerald-600" />;
      default:
        return <Bell size={size} className="text-rose-400" />;
    }
  };

  // Fresh directory snapshot so rows can show the sender's real photo/name.
  const { usersById, usersByTitle } = useMemo(() => {
    const byId = new Map<string, { id: string; displayName: string; profilePicture?: string }>();
    const byTitle = new Map<string, { id: string; displayName: string; profilePicture?: string }>();
    try {
      for (const u of storage.getUsers()) {
        byId.set(u.id, u);
        if (u.displayName) byTitle.set(String(u.displayName).toLowerCase(), u);
      }
    } catch {
      // Directory unavailable; fall back to notification title/icon.
    }
    return { usersById: byId, usersByTitle: byTitle };
  }, [notifications]);

  // Facebook-style grouping: everything from one conversation/source folds
  // into a single row (latest preview + unread count) instead of one row
  // per message.
  const groups = useMemo<NotificationGroup[]>(() => {
    const byKey = new Map<string, NotificationGroup>();
    const sorted = [...notifications].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    for (const notif of sorted) {
      const key = groupKeyOf(notif);
      const existing = byKey.get(key);
      if (existing) {
        existing.items.push(notif);
        if (!notif.read) existing.unreadCount += 1;
      } else {
        byKey.set(key, { key, latest: notif, items: [notif], unreadCount: notif.read ? 0 : 1 });
      }
    }
    return Array.from(byKey.values()).sort(
      (a, b) => new Date(b.latest.createdAt).getTime() - new Date(a.latest.createdAt).getTime()
    );
  }, [notifications]);

  const visibleGroups = useMemo(
    () => (filter === 'unread' ? groups.filter((g) => g.unreadCount > 0) : groups),
    [groups, filter]
  );

  const todayGroups = visibleGroups.filter((g) => isToday(g.latest.createdAt));
  const earlierGroups = visibleGroups.filter((g) => !isToday(g.latest.createdAt));
  const totalUnread = groups.reduce((sum, g) => sum + g.unreadCount, 0);
  const pushSupported = pushNotifications.isSupported();
  const pushBlocked = permission === 'denied';

  const renderGroup = (group: NotificationGroup) => {
    const notif = group.latest;
    const unread = group.unreadCount > 0;
    // Resolve the person this row belongs to so it looks like the Match page
    // chat list: their photo, their name, the latest message/activity.
    const peerId = notif.senderId || peerIdFromGroupKey(group.key);
    const peerUser = peerId && peerId.startsWith('usr_')
      ? usersById.get(peerId)
      : usersByTitle.get(String(notif.title || '').toLowerCase());
    const displayName = peerUser?.displayName || notif.title;
    const avatar = peerUser?.profilePicture || notif.senderPhoto;
    // If this row combines several things from one person, tapping it should
    // open their chat when there is a message/call in the group (like Match).
    const CHAT_ROUTE_TYPES = ['message', 'call', 'voice_requirement', 'job_inquiry', 'page_message', 'travel_update', 'talk_reply'];
    const chatItem = group.items.find((i) => CHAT_ROUTE_TYPES.includes(i.type));
    const openTarget = chatItem || notif;
    // Show the LATEST message/activity text as the preview (WhatsApp-style),
    // never the legacy "first 3 messages" block.
    const rawPreview = String(notif.message || '');
    const previewLines = rawPreview.split('\n').map((s) => s.trim()).filter(Boolean);
    const rawPreviewText = previewLines[previewLines.length - 1] || rawPreview;
    const previewText =
      notif.type === 'follow' && rawPreviewText === 'Started following you'
        ? txText('Started following you', 'A commencé à vous suivre')
        : rawPreviewText;
    const foldedExtra = Number(String(rawPreview).match(/\+(\d+) other messages?/)?.[1] || 0);
    const extraMessages = Math.max(
      Number(notif.extraCount || 0),
      foldedExtra,
      group.unreadCount > 1 ? group.unreadCount - 1 : 0
    );
    return (
      <button
        key={group.key}
        type="button"
        onClick={() => onSelectNotification?.(openTarget)}
        className={`w-full text-left flex items-center gap-3 p-2.5 rounded-2xl transition cursor-pointer active:scale-[0.99] ${
          unread ? 'bg-rose-50/70 hover:bg-rose-50' : 'hover:bg-[#FAF4F0]'
        }`}
      >
        <span className="relative shrink-0">
          {avatar ? (
            <img
              src={avatar}
              alt={displayName || 'Member'}
              className={`w-11 h-11 rounded-full object-cover border ${unread ? 'border-[#FF4A70]' : 'border-[#E5D7CE]'}`}
            />
          ) : (
            <span className="w-11 h-11 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-center text-[#FF4A70] font-extrabold text-sm">
              {String(displayName || 'J').trim().charAt(0).toUpperCase() || 'J'}
            </span>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white border border-[#E5D7CE] shadow-2xs flex items-center justify-center">
            {getIcon(notif.type, 11)}
          </span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`text-[13px] truncate ${unread ? 'font-extrabold text-[#2D151E]' : 'font-bold text-[#2D151E]'}`}>
              {displayName}
            </span>
            <span className="text-[10px] text-[#8A767E] shrink-0">
              {timeAgoLabel(notif.createdAt, isFr)}
            </span>
          </span>
          <span className={`block text-xs leading-snug truncate mt-0.5 ${unread ? 'text-[#5C454F] font-medium' : 'text-[#8A767E]'}`}>
            {previewText}
          </span>
          {unread && extraMessages > 0 && (
            <span className="inline-flex items-center mt-1.5 text-[10px] font-bold text-rose-600 bg-rose-100/80 border border-rose-200 rounded-full px-2 py-0.5">
              +{extraMessages} {txText('new', 'nouveaux')}
            </span>
          )}
        </span>

        {unread && <span className="w-2.5 h-2.5 rounded-full bg-[#FF4A70] shrink-0" />}
      </button>
    );
  };

  // Escape closes the sheet too — same escape hatch as the backdrop tap, so
  // the list can never trap the user behind its full-screen backdrop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-4 space-y-3 shadow-2xl max-h-[var(--app-vh,100dvh)] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-center text-[#FF4A70]">
              <Bell size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#2D151E]">Notifications</h3>
              <p className="text-[10px] text-[#8A767E]">
                {totalUnread > 0
                  ? txText(`${totalUnread} unread`, `${totalUnread} non lues`)
                  : txText('All caught up', 'Tout est lu')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition cursor-pointer ${
                showSettings
                  ? 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white border-transparent shadow-xs'
                  : 'bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border-[#E5D7CE]'
              }`}
            >
              {showSettings ? txText('View List', 'Voir la Liste') : txText('Settings', 'Paramètres')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#8A767E] hover:text-[#2D151E] p-1 rounded-full hover:bg-[#FAF4F0] transition cursor-pointer"
              aria-label={txText('Close', 'Fermer')}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Compact background-notifications checkbox (replaces the old big card) */}
        {pushSupported && !showSettings && (
          <div className="px-1">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="flex items-center gap-2 min-w-0">
                <Smartphone size={14} className="text-[#FF4A70] shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[#2D151E]">
                    {txText('Background notifications', 'Notifications en arrière-plan')}
                  </span>
                  <span className="block text-[10px] text-[#8A767E] truncate">
                    {pushBlocked
                      ? txText('Blocked — allow in browser settings', 'Bloquées — autorisez dans le navigateur')
                      : backgroundEnabled
                        ? txText('On — alerts even when the app is closed', 'Activées — même application fermée')
                        : txText('Off — tap to receive alerts when closed', 'Désactivées — touchez pour activer')}
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={backgroundEnabled}
                disabled={pushBusy || pushBlocked}
                onChange={() => void handleToggleBackground()}
                className="w-[18px] h-[18px] accent-[#FF4A70] rounded cursor-pointer shrink-0 disabled:opacity-40"
                aria-label={txText('Background notifications', 'Notifications en arrière-plan')}
              />
            </label>
            {pushMessage && <p className="mt-1 text-[10px] text-[#FF4A70]">{pushMessage}</p>}
          </div>
        )}

        {/* SETTINGS VIEW */}
        {showSettings ? (
          <div className="flex-1 overflow-y-auto space-y-3">
            <div className="text-[11px] font-bold text-[#8A767E] uppercase tracking-wider">
              {txText('Notification Preferences', 'Préférences de Notification')}
            </div>

            <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-[#2D151E]">{txText('System Alerts Master Toggle', 'Interrupteur Général')}</div>
                  <div className="text-[10px] text-[#8A767E]">{txText('Receive alerts outside the app', 'Recevoir des alertes hors application')}</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.enabled}
                  onChange={() => handleToggleSetting('enabled')}
                  className="w-[18px] h-[18px] accent-[#FF4A70] rounded cursor-pointer"
                />
              </label>

              <div className="border-t border-[#E5D7CE] pt-2 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-[#2D151E]">{txText('New Mutual Matches', 'Nouveaux Matchs')}</span>
                  <input
                    type="checkbox"
                    checked={settings.notifyOnMatches}
                    onChange={() => handleToggleSetting('notifyOnMatches')}
                    className="w-[18px] h-[18px] accent-[#FF4A70] rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-[#2D151E]">{txText('Voice Chat Messages', 'Messages Vocaux')}</span>
                  <input
                    type="checkbox"
                    checked={settings.notifyOnMessages}
                    onChange={() => handleToggleSetting('notifyOnMessages')}
                    className="w-[18px] h-[18px] accent-[#FF4A70] rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs text-[#2D151E]">{txText('Gifts & Digital Wallet', 'Cadeaux & Portefeuille')}</span>
                  <input
                    type="checkbox"
                    checked={settings.notifyOnGifts}
                    onChange={() => handleToggleSetting('notifyOnGifts')}
                    className="w-[18px] h-[18px] accent-[#FF4A70] rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {pushSupported && (
              <label className="flex items-center justify-between gap-3 bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3 cursor-pointer">
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[#2D151E]">
                    {txText('Background notifications', 'Notifications en arrière-plan')}
                  </span>
                  <span className="block text-[10px] text-[#8A767E] leading-snug mt-0.5">
                    {pushBlocked
                      ? txText('Blocked — allow notifications in your browser settings.', 'Bloquées — autorisez dans les paramètres du navigateur.')
                      : txText('Receive job alerts and other updates even when Judmi is closed.', 'Recevez les alertes emploi et autres mises à jour même fermé.')}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={backgroundEnabled}
                  disabled={pushBusy || pushBlocked}
                  onChange={() => void handleToggleBackground()}
                  className="w-[18px] h-[18px] accent-[#FF4A70] rounded cursor-pointer shrink-0 disabled:opacity-40"
                  aria-label={txText('Background notifications', 'Notifications en arrière-plan')}
                />
              </label>
            )}
            {pushMessage && <p className="text-[10px] text-[#FF4A70] px-1">{pushMessage}</p>}
            <button
              type="button"
              onClick={() => void notificationService.clearDeviceNotifications()}
              className="w-full py-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#5C454F] text-[11px] font-bold cursor-pointer"
            >
              {txText('Clear old notifications on this device', 'Effacer les anciennes notifications sur cet appareil')}
            </button>
          </div>
        ) : (
          /* GROUPED NOTIFICATIONS LIST */
          <div className="flex-1 overflow-y-auto">
            <div className="flex items-center justify-between px-1 pb-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition cursor-pointer ${
                    filter === 'all'
                      ? 'bg-[#2D151E] text-white border-transparent'
                      : 'bg-white text-[#8A767E] border-[#E5D7CE] hover:text-[#2D151E]'
                  }`}
                >
                  {txText('All', 'Toutes')}
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('unread')}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition cursor-pointer ${
                    filter === 'unread'
                      ? 'bg-[#2D151E] text-white border-transparent'
                      : 'bg-white text-[#8A767E] border-[#E5D7CE] hover:text-[#2D151E]'
                  }`}
                >
                  {txText('Unread', 'Non lues')}
                  {totalUnread > 0 && (
                    <span className="ml-1 text-[9px] bg-[#FF4A70] text-white rounded-full px-1.5 py-px">{totalUnread}</span>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                {totalUnread > 0 && onMarkAllRead && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] font-semibold text-[#FF4A70] hover:text-[#F73B66] cursor-pointer"
                  >
                    {txText('Mark all read', 'Tout marquer lu')}
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="text-[11px] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                  >
                    {txText('Clear all', 'Tout effacer')}
                  </button>
                )}
              </div>
            </div>

            {visibleGroups.length === 0 ? (
              <div className="py-10 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-center text-[#FF4A70] mb-2">
                  <Bell size={20} />
                </div>
                <p className="text-xs font-semibold text-[#2D151E]">
                  {filter === 'unread' ? txText("You're all caught up", 'Tout est lu') : txText('No notifications yet', 'Aucune notification')}
                </p>
                <p className="text-[11px] text-[#8A767E] mt-0.5">
                  {filter === 'unread'
                    ? txText('New activity will appear here.', 'Les nouvelles activités apparaîtront ici.')
                    : txText('Matches, messages and gifts will show up here.', 'Matchs, messages et cadeaux apparaîtront ici.')}
                </p>
              </div>
            ) : (
              <div className="space-y-3 pb-1">
                {todayGroups.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-[#8A767E] uppercase tracking-wider px-1.5 pb-1">
                      {txText('Today', 'Aujourd’hui')}
                    </div>
                    <div className="space-y-0.5">{todayGroups.map(renderGroup)}</div>
                  </div>
                )}
                {earlierGroups.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold text-[#8A767E] uppercase tracking-wider px-1.5 pb-1">
                      {txText('Earlier', 'Précédemment')}
                    </div>
                    <div className="space-y-0.5">{earlierGroups.map(renderGroup)}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
