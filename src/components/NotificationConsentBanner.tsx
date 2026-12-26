import React, { useState } from 'react';
import { Bell, Check, Cookie, X } from 'lucide-react';
import { useTranslation } from '../utils/i18n';
import { notificationService } from '../utils/notificationService';
import { pushNotifications } from '../utils/pushNotifications';

// One tap does both: remembers the member's cookie consent AND asks the browser
// for notification permission inside the same user gesture (a cookie alone can
// never grant OS notification permission).
export const NotificationConsentBanner: React.FC = () => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || notificationService.hasConsent() ||
      (typeof Notification !== 'undefined' && Notification.permission === 'granted')) {
    return null;
  }

  const handleAccept = async () => {
    if (busy) return;
    setBusy(true);
    notificationService.saveConsent(true);
    notificationService.saveSettings({ enabled: true });
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
      await notificationService.requestPermission();
    }
    await pushNotifications.ensureSubscribed();
    setBusy(false);
    setDismissed(true);
  };

  const handleDecline = () => {
    notificationService.saveConsent(false);
    setDismissed(true);
  };

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[95] w-[92%] max-w-md rounded-3xl bg-white border border-[#EFE3DB] p-4 shadow-2xl space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#FF4A70]/10 text-[#FF4A70] flex items-center justify-center shrink-0">
          <Bell size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-[#2D151E]">
            {txText('Stay in the loop', 'Restez informé')}
          </p>
          <p className="text-[11px] text-[#7A666F] leading-relaxed mt-0.5">
            {txText(
              'We use a small cookie to remember your choice and keep you signed in. Allow notifications to get messages, matches and alerts even when JudmiSpark is closed.',
              'Nous utilisons un petit cookie pour mémoriser votre choix et vous garder connecté. Autorisez les notifications pour recevoir messages, matchs et alertes même lorsque JudmiSpark est fermé.'
            )}
          </p>
        </div>
        <button type="button" onClick={handleDecline} className="text-[#8A767E] cursor-pointer shrink-0" title={txText('Not now', 'Plus tard')}>
          <X size={15} />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAccept()}
          className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs shadow-md cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
        >
          <Check size={13} />
          {busy ? txText('Enabling…', 'Activation…') : txText('Accept & enable notifications', 'Accepter et activer les notifications')}
        </button>
        <button
          type="button"
          onClick={handleDecline}
          className="px-3 py-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#5C454F] text-[11px] font-bold cursor-pointer flex items-center gap-1"
        >
          <Cookie size={12} /> {txText('Not now', 'Plus tard')}
        </button>
      </div>
    </div>
  );
};
