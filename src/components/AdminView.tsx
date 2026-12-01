import React, { useState, useEffect } from 'react';
import {
  UserProfile,
  Advertisement,
  ModerationReport,
  WalletTransaction,
  AdminAuditLog,
  PaymentInfoConfig,
  KYCSubmission,
  EscrowContract,
  RideBooking,
  BroadcastAnnouncement,
  GatewayConfig,
  IntlPaymentConfig,
  WelcomeMessageConfig,
  SocialPage
} from '../types';
import { storage, playChimeSound, triggerBrowserNotification } from '../utils/storage';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';
import { AudioPlayer } from './AudioPlayer';
import { PlatformSupportChatModal } from './PlatformSupportChatModal';
import {
  ShieldAlert,
  Users,
  Megaphone,
  CreditCard,
  FileText,
  Plus,
  Bell,
  Smartphone,
  Save,
  X,
  ShieldCheck,
  AlertTriangle,
  Scale,
  Radio,
  Activity,
  Search,
  Eye,
  MessageSquare,
  Globe,
  PlusCircle,
  MinusCircle
} from 'lucide-react';

interface AdminViewProps {
  currentUser: UserProfile;
  onExitAdmin: () => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ currentUser, onExitAdmin }) => {
  const isSuperAdmin = currentUser.role === 'admin' || currentUser.email === 'gabyjay16@gmail.com';
  const canApprove = storage.canUserApproveWallets(currentUser);
  const canBroadcast = isSuperAdmin || Boolean(currentUser.canSendBroadcasts);

  const [activeTab, setActiveTab] = useState<
    'finance' | 'kyc' | 'disputes' | 'users' | 'broadcasts' | 'voice_reports' | 'support' | 'ads' | 'analytics' | 'audit'
  >(!canApprove && canBroadcast ? 'broadcasts' : 'finance');

  const [financeSubTab, setFinanceSubTab] = useState<'topups' | 'withdrawals' | 'intl_manual' | 'payment_info' | 'ledger'>('topups');

  const [users, setUsers] = useState<UserProfile[]>(storage.getUsers());
  const [reports, setReports] = useState<ModerationReport[]>(storage.getReports());
  const [ads, setAds] = useState<Advertisement[]>(storage.getAds());
  const [transactions, setTransactions] = useState<WalletTransaction[]>(storage.getTransactions());
  const [logs, setLogs] = useState<AdminAuditLog[]>(storage.getAuditLogs());
  const [kycSubmissions, setKycSubmissions] = useState<KYCSubmission[]>(storage.getKYCSubmissions());
  const [escrows, setEscrows] = useState<EscrowContract[]>(storage.getEscrows());
  const [rideBookings, setRideBookings] = useState<RideBooking[]>(storage.getRideBookings());
  const [broadcasts, setBroadcasts] = useState<BroadcastAnnouncement[]>(storage.getBroadcasts());
  const [gatewayConfig, setGatewayConfigState] = useState<GatewayConfig>(storage.getGatewayConfig());
  const [analytics, setAnalytics] = useState(storage.getLiveAnalytics());
  const [intlConfig, setIntlConfigState] = useState<IntlPaymentConfig>(storage.getIntlPaymentConfig());
  const [welcomeConfig, setWelcomeConfigState] = useState<WelcomeMessageConfig>(storage.getWelcomeMessageConfig());
  const [supportThreads, setSupportThreads] = useState(storage.getAdminSupportThreads());
  const [socialPages, setSocialPages] = useState<SocialPage[]>(storage.getSocialPages());
  const [activeSupportThread, setActiveSupportThread] = useState<{ userId: string; userName: string } | null>(null);
  const [evidencePhotoPreview, setEvidencePhotoPreview] = useState<string | null>(null);

  const [manualAdjUserId, setManualAdjUserId] = useState<string>(() => storage.getUsers()[0]?.id || '');
  const [manualAdjDirection, setManualAdjDirection] = useState<'add' | 'deduct'>('add');
  const [manualAdjAmount, setManualAdjAmount] = useState('');
  const [manualAdjReason, setManualAdjReason] = useState('');

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [paymentInfo, setPaymentInfoState] = useState<PaymentInfoConfig>(storage.getPaymentInfo());
  const [selectedScreenshot, setSelectedScreenshot] = useState<{ url: string; tx: WalletTransaction } | null>(null);
  const [rejectingTx, setRejectingTx] = useState<{ tx: WalletTransaction; reason: string } | null>(null);
  const [approvingWithdrawalModal, setApprovingWithdrawalModal] = useState<{
    tx: WalletTransaction;
    providerRef: string;
  } | null>(null);

  // KYC Inspection / Reject
  const [inspectingKYC, setInspectingKYC] = useState<KYCSubmission | null>(null);
  const [kycRejectReason, setKycRejectReason] = useState('');

  // User search & history modal
  const [userSearch, setUserSearch] = useState('');
  const [historyUser, setHistoryUser] = useState<UserProfile | null>(null);

  // Dispute Arbitration split slider (0-100%)
  const [splitPercentById, setSplitPercentById] = useState<Record<string, number>>({});

  // Broadcast form
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    message: '',
    targetTown: 'All',
    expiresHours: 24
  });

  // New Ad Form State
  const [isCreatingAd, setIsCreatingAd] = useState(false);
  const [newAd, setNewAd] = useState({
    title: '',
    description: '',
    imageUrl: 'https://images.unsplash.com/photo-1543007630-9710e4a00a20?w=600&auto=format&fit=crop&q=80',
    ctaButtonText: 'Learn More',
    destinationUrl: 'https://judmi.app',
    advertiserName: 'Local Sponsor',
    targetTowns: ['Bamenda', 'Douala'] as string[],
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  });

  const [notifPermission, setNotifPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const refreshAll = () => {
    setUsers(storage.getUsers());
    setReports(storage.getReports());
    setAds(storage.getAds());
    setTransactions(storage.getTransactions());
    setLogs(storage.getAuditLogs());
    setPaymentInfoState(storage.getPaymentInfo());
    setKycSubmissions(storage.getKYCSubmissions());
    setEscrows(storage.getEscrows());
    setRideBookings(storage.getRideBookings());
    setBroadcasts(storage.getBroadcasts());
    setGatewayConfigState(storage.getGatewayConfig());
    setAnalytics(storage.getLiveAnalytics());
    setIntlConfigState(storage.getIntlPaymentConfig());
    setWelcomeConfigState(storage.getWelcomeMessageConfig());
    setSupportThreads(storage.getAdminSupportThreads());
    setSocialPages(storage.getSocialPages());
  };

  useEffect(() => {
    refreshAll();
    const unsub = storage.onNotificationAdded(() => refreshAll());
    const timer = setInterval(() => setAnalytics(storage.getLiveAnalytics()), 15000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBanner({ type: 'error', message: 'Browser notifications are not supported in this browser.' });
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      triggerBrowserNotification('🔔 Notifications Active', 'Desktop admin alerts enabled.');
    }
  };

  const handleSavePaymentInfo = (e: React.FormEvent) => {
    e.preventDefault();
    storage.setPaymentInfo(paymentInfo);
    setBanner({ type: 'success', message: 'Platform MoMo payment details saved.' });
    refreshAll();
  };

  const handleTopUpGatewayFloat = (addCfa: number) => {
    const next: GatewayConfig = {
      ...gatewayConfig,
      fapshiFloatCfa: Math.max(0, gatewayConfig.fapshiFloatCfa + addCfa),
      updatedAt: new Date().toISOString()
    };
    storage.setGatewayConfig(next);
    setBanner({ type: 'success', message: `Gateway payout float updated to ${next.fapshiFloatCfa.toLocaleString()} CFA.` });
    refreshAll();
  };

  const handleApproveTopUp = (txId: string) => {
    const res = storage.approveTopUp(txId, currentUser.displayName);
    setBanner({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) playChimeSound();
    refreshAll();
  };

  const handleConfirmRejectTopUp = () => {
    if (!rejectingTx) return;
    storage.rejectTopUp(rejectingTx.tx.id, currentUser.displayName, rejectingTx.reason);
    setRejectingTx(null);
    refreshAll();
  };

  const handleConfirmApproveWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingWithdrawalModal) return;
    const res = storage.approveWithdrawal(
      approvingWithdrawalModal.tx.id,
      currentUser.displayName,
      approvingWithdrawalModal.providerRef.trim() || undefined
    );
    setApprovingWithdrawalModal(null);
    setBanner({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) playChimeSound();
    refreshAll();
  };

  const handleConfirmRejectWithdrawal = () => {
    if (!rejectingTx) return;
    const res = storage.rejectWithdrawal(rejectingTx.tx.id, currentUser.displayName, rejectingTx.reason);
    setRejectingTx(null);
    setBanner({ type: res.success ? 'success' : 'error', message: res.message });
    refreshAll();
  };

  const handleReviewKYC = (subId: string, approved: boolean) => {
    if (!approved && !kycRejectReason.trim()) {
      setBanner({ type: 'error', message: 'Please enter a rejection reason before rejecting KYC.' });
      return;
    }
    storage.reviewKYC(subId, approved, currentUser.displayName, kycRejectReason.trim() || undefined);
    setInspectingKYC(null);
    setKycRejectReason('');
    setBanner({ type: 'success', message: approved ? 'KYC approved & badge granted!' : 'KYC submission rejected.' });
    refreshAll();
  };

  const handleResolveEscrowDispute = (esc: EscrowContract) => {
    const pct = splitPercentById[esc.id] ?? 50;
    const res = storage.resolveEscrowDispute(
      esc.id,
      pct,
      currentUser.displayName,
      `Admin settled: ${pct}% worker / ${100 - pct}% client`
    );
    setBanner({ type: res.success ? 'success' : 'error', message: res.message });
    refreshAll();
  };

  const handleResolveRideDispute = (bk: RideBooking) => {
    const pct = splitPercentById[bk.id] ?? 50;
    const res = storage.resolveRideDispute(bk.id, pct, currentUser.displayName);
    setBanner({ type: res.success ? 'success' : 'error', message: res.message });
    refreshAll();
  };

  const handleSaveIntlConfig = (e: React.FormEvent) => {
    e.preventDefault();
    storage.setIntlPaymentConfig({
      ...intlConfig,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.displayName
    });
    setBanner({ type: 'success', message: 'International payment & Bitcoin instructions saved.' });
    refreshAll();
  };

  const handleManualWalletAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(manualAdjAmount, 10);
    if (!manualAdjUserId || isNaN(amt) || amt <= 0) {
      setBanner({ type: 'error', message: 'Select a user and enter a valid CFA amount.' });
      return;
    }
    const res = storage.adminManualWalletAdjust({
      targetUserId: manualAdjUserId,
      direction: manualAdjDirection,
      cfaAmount: amt,
      reason: manualAdjReason.trim() || 'Manual admin adjustment',
      adminUser: currentUser
    });
    setBanner({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setManualAdjAmount('');
      setManualAdjReason('');
      playChimeSound();
      refreshAll();
    }
  };

  const handleSaveWelcomeConfig = (e: React.FormEvent) => {
    e.preventDefault();
    storage.setWelcomeMessageConfig({
      ...welcomeConfig,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.displayName
    });
    setBanner({ type: 'success', message: 'First-time customer welcome message updated.' });
    refreshAll();
  };

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastForm.title.trim() || !broadcastForm.message.trim()) return;
    const now = Date.now();
    const item: BroadcastAnnouncement = {
      id: `bcast_${now}`,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      title: broadcastForm.title.trim(),
      message: broadcastForm.message.trim(),
      targetTown: broadcastForm.targetTown,
      expiresAt: new Date(now + broadcastForm.expiresHours * 3600 * 1000).toISOString(),
      readByUserIds: [currentUser.id],
      createdAt: new Date(now).toISOString()
    };
    storage.setBroadcasts([item, ...broadcasts]);
    setBroadcastForm({ title: '', message: '', targetTown: 'All', expiresHours: 24 });
    setBanner({ type: 'success', message: `Broadcast "${item.title}" published!` });
    refreshAll();
  };

  const handleCreateAd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAd.title.trim()) return;
    const ad: Advertisement = {
      id: `ad_${Date.now()}`,
      title: newAd.title.trim(),
      description: newAd.description.trim(),
      imageUrl: newAd.imageUrl,
      ctaButtonText: newAd.ctaButtonText || 'Learn More',
      destinationUrl: newAd.destinationUrl,
      advertiserName: newAd.advertiserName,
      targetTowns: newAd.targetTowns.length > 0 ? newAd.targetTowns : ['Bamenda'],
      minAge: 18,
      maxAge: 70,
      gender: 'all',
      active: true,
      frequency: 3,
      impressions: 0,
      clicks: 0,
      startDate: new Date(newAd.startDate).toISOString(),
      endDate: new Date(newAd.endDate).toISOString(),
      createdAt: new Date().toISOString()
    };
    storage.setAds([ad, ...ads]);
    setIsCreatingAd(false);
    setBanner({ type: 'success', message: 'Local sponsored advertisement scheduled!' });
    refreshAll();
  };

  const handleResolveReport = (report: ModerationReport, action: 'resolved_ban' | 'dismissed') => {
    const updatedReports = reports.map((r) =>
      r.id === report.id
        ? {
            ...r,
            status: 'resolved' as const,
            outcome: action === 'resolved_ban' ? ('Account ban' as const) : ('No violation' as const),
            reviewedBy: currentUser.displayName,
            resolvedAt: new Date().toISOString()
          }
        : r
    );
    storage.setReports(updatedReports);
    if (action === 'resolved_ban') {
      if (report.targetType === 'social_page' && report.targetId) {
        storage.setSocialPageStatus(
          report.targetId,
          'banned',
          currentUser,
          `Page banned after moderation report (${report.category})`
        );
      } else {
        storage.setUserAccountStatus(report.targetUserId, 'banned', currentUser, 'Voice/community moderation ban');
      }
      setBanner({ type: 'success', message: `Banned ${report.targetUserName}.` });
    } else {
      setBanner({ type: 'success', message: `Report dismissed.` });
    }
    refreshAll();
  };

  const pendingTopUps = transactions.filter((t) => t.transactionType === 'DEPOSIT' && t.status === 'PENDING');
  const pendingWithdrawals = transactions.filter(
    (t) =>
      t.transactionType === 'WITHDRAWAL' &&
      (t.status === 'PENDING' || t.status === 'QUEUED_LOW_FLOAT')
  );
  const pendingKyc = kycSubmissions.filter((k) => k.status === 'pending');
  const disputedEscrows = escrows.filter((e) => e.status === 'disputed');
  const disputedRides = rideBookings.filter((b) => b.status === 'disputed');
  const suspendedUsers = users.filter((u) => u.status === 'suspended');
  const suspendedPages = socialPages.filter((p) => p.status === 'suspended');
  const totalSuspendedCount = suspendedUsers.length + suspendedPages.length;

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      u.walletId.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-4xl mx-auto w-full px-4 py-4 space-y-4 pb-24">
      {/* Top Banner */}
      <div className="bg-white border border-[#EFE3DB] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#FAF4F0] text-[#FF4A70] border border-[#E5D7CE] flex items-center justify-center font-black text-lg shrink-0">
            👑
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-[#2D151E]">
                Judmi Admin & Moderation Hub
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/20">
                {isSuperAdmin ? 'Super Admin' : canApprove ? 'Wallet Approver' : 'Broadcast Delegate'}
              </span>
            </div>
            <p className="text-xs text-[#8A767E] mt-0.5">
              {currentUser.displayName} • {currentUser.email || currentUser.phoneNumber}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={handleRequestNotificationPermission}
              className="py-1.5 px-3 rounded-full bg-[#FF4A70] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Bell size={13} /> Enable Alerts
            </button>
          )}
          <button
            type="button"
            onClick={onExitAdmin}
            className="py-1.5 px-3 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] text-xs font-semibold border border-[#E5D7CE] cursor-pointer"
          >
            ← Back to App
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-2xl text-xs flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-700'
          }`}
        >
          <span>{banner.message}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-white border border-[#EFE3DB] rounded-2xl text-xs font-bold shadow-2xs">
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('finance')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'finance' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <CreditCard size={13} />
            <span>Finances ({pendingTopUps.length + pendingWithdrawals.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('kyc')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'kyc' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <ShieldCheck size={13} />
            <span>KYC ({pendingKyc.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('disputes')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'disputes' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <Scale size={13} />
            <span>Disputes ({disputedEscrows.length + disputedRides.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'users' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <Users size={13} />
            <span>Users ({users.length})</span>
          </button>
        )}
        {canBroadcast && (
          <button
            type="button"
            onClick={() => setActiveTab('broadcasts')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'broadcasts' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <Radio size={13} />
            <span>Broadcasts ({broadcasts.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('ads')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'ads' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <Megaphone size={13} />
            <span>Ads ({ads.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('voice_reports')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'voice_reports' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <ShieldAlert size={13} />
            <span>
              Reports ({reports.filter((r) => r.status === 'pending').length}
              {totalSuspendedCount > 0 ? ` · ${totalSuspendedCount} Suspended` : ''})
            </span>
          </button>
        )}
        {(canApprove || canBroadcast) && (
          <button
            type="button"
            onClick={() => setActiveTab('support')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'support' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <MessageSquare size={13} />
            <span>Support Inbox ({supportThreads.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'analytics' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <Activity size={13} />
            <span>Live ({analytics.activeUsersLast90s.length})</span>
          </button>
        )}
        {canApprove && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'audit' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <FileText size={13} />
            <span>Audit</span>
          </button>
        )}
      </div>

      {/* TAB: FINANCES & LOW-FLOAT QUEUE */}
      {activeTab === 'finance' && (
        <div className="space-y-4">
          {/* Gateway Float Bar */}
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-[#2D151E]">
                Instant Payout Gateway Float:{' '}
                <span className="text-[#FF4A70]">{gatewayConfig.fapshiFloatCfa.toLocaleString()} CFA</span>
              </p>
              <p className="text-[11px] text-[#8A767E]">
                Withdrawals exceeding available float automatically queue as `QUEUED_LOW_FLOAT`.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTopUpGatewayFloat(50000)}
                className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                +50,000 CFA Float
              </button>
              <button
                type="button"
                onClick={() => handleTopUpGatewayFloat(-gatewayConfig.fapshiFloatCfa)}
                className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] text-xs font-bold cursor-pointer"
                title="Test low-float queue trigger"
              >
                Set 0 Float
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'topups', label: `Top-Ups (${pendingTopUps.length})` },
              { id: 'withdrawals', label: `Cashouts & Queue (${pendingWithdrawals.length})` },
              { id: 'intl_manual', label: 'Intl & Manual Wallet' },
              { id: 'payment_info', label: 'Payment Info' },
              { id: 'ledger', label: `Ledger (${transactions.length})` }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setFinanceSubTab(st.id as typeof financeSubTab)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  financeSubTab === st.id
                    ? 'bg-[#2D151E] text-white'
                    : 'bg-white border border-[#E5D7CE] text-[#8A767E]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {financeSubTab === 'topups' && (
            <div className="space-y-2.5">
              {pendingTopUps.length === 0 ? (
                <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
                  No pending top-up screenshots.
                </div>
              ) : (
                pendingTopUps.map((tx) => {
                  const txUser = users.find((u) => u.id === tx.userId);
                  const isIntl = tx.provider === 'INTL_MANUAL' || tx.provider === 'BITCOIN';
                  return (
                    <div key={tx.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 flex flex-col sm:flex-row justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {tx.screenshotUrl && (
                          <img
                            src={tx.screenshotUrl}
                            alt="Proof"
                            onClick={() => setSelectedScreenshot({ url: tx.screenshotUrl!, tx })}
                            className="w-14 h-14 rounded-2xl object-cover cursor-pointer border border-[#E5D7CE]"
                          />
                        )}
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-extrabold text-[#2D151E]">
                              {tx.cfaAmount.toLocaleString()} CFA
                            </p>
                            {isIntl && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {tx.provider === 'BITCOIN' ? 'Bitcoin / Intl' : 'Intl Manual'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#8A767E]">
                            {txUser ? `${txUser.displayName} (${txUser.nationality || 'Cameroon'}) • ` : ''}
                            Ref: {tx.reference} • {tx.providerReference || tx.momoNumber || 'Manual Proof'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setRejectingTx({ tx, reason: 'Receipt not verified.' })}
                          className="py-1.5 px-3 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveTopUp(tx.id)}
                          className="py-1.5 px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {financeSubTab === 'withdrawals' && (
            <div className="space-y-2.5">
              {pendingWithdrawals.length === 0 ? (
                <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
                  No pending or low-float queued withdrawals.
                </div>
              ) : (
                pendingWithdrawals.map((tx) => {
                  const isQueued = tx.status === 'QUEUED_LOW_FLOAT';
                  const isIntl = tx.provider === 'INTL_MANUAL' || tx.provider === 'BITCOIN';
                  return (
                    <div
                      key={tx.id}
                      className={`bg-white border rounded-3xl p-4 flex flex-col sm:flex-row justify-between gap-3 ${
                        isQueued ? 'border-orange-300 bg-orange-50/30' : 'border-[#EFE3DB]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-[#2D151E]">
                            {tx.cfaAmount.toLocaleString()} CFA Net
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isQueued
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {isQueued ? 'QUEUED LOW FLOAT' : 'PENDING'}
                          </span>
                          {isIntl && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Intl Manual Payout
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#8A767E] mt-0.5">
                          To: <strong>{tx.momoNumber}</strong> ({tx.momoAccountName}) • {tx.provider}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRejectingTx({
                              tx,
                              reason: isQueued ? 'Refunded from low-float queue.' : 'Payout details mismatch.'
                            })
                          }
                          className="py-1.5 px-3 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                        >
                          {isQueued ? 'Refund to Wallet' : 'Reject'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setApprovingWithdrawalModal({
                              tx,
                              providerRef: `PAYOUT-${Date.now().toString().slice(-6)}`
                            })
                          }
                          className="py-1.5 px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          {isQueued ? 'Retry Payout' : 'Approve & Send'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {financeSubTab === 'intl_manual' && (
            <div className="space-y-4">
              {/* International Bitcoin / Manual Payment Instructions */}
              <form onSubmit={handleSaveIntlConfig} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                  <Globe size={15} className="text-[#FF4A70]" /> International Deposits & Bitcoin Instructions
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  Shown to users outside Cameroon so they can deposit/withdraw via admin or Bitcoin (processed within ~2 hours).
                </p>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Bitcoin / Payment Link or Address</label>
                    <input
                      type="text"
                      value={intlConfig.bitcoinAddressOrLink}
                      onChange={(e) => setIntlConfigState({ ...intlConfig, bitcoinAddressOrLink: e.target.value })}
                      placeholder="bc1q... or https://..."
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Processing ETA Label</label>
                    <input
                      type="text"
                      value={intlConfig.processingEtaText}
                      onChange={(e) => setIntlConfigState({ ...intlConfig, processingEtaText: e.target.value })}
                      placeholder="Any time from now to 2 hours"
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Instructions (English)</label>
                    <textarea
                      rows={2}
                      value={intlConfig.instructionsEn}
                      onChange={(e) => setIntlConfigState({ ...intlConfig, instructionsEn: e.target.value })}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Instructions (Français)</label>
                    <textarea
                      rows={2}
                      value={intlConfig.instructionsFr}
                      onChange={(e) => setIntlConfigState({ ...intlConfig, instructionsFr: e.target.value })}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                    />
                  </div>
                </div>
                <button type="submit" className="py-2.5 px-5 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer flex items-center gap-1.5">
                  <Save size={13} /> Save International Payment Instructions
                </button>
              </form>

              {/* Manual Wallet Credit / Deduct */}
              <form onSubmit={handleManualWalletAdjustment} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                  <CreditCard size={15} className="text-emerald-600" /> Manual User Wallet Add / Deduct
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  Manually credit deposits or deduct manual withdrawals for international & support users.
                </p>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Select User</label>
                    <select
                      value={manualAdjUserId}
                      onChange={(e) => setManualAdjUserId(e.target.value)}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-semibold text-[#2D151E]"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.displayName} ({u.nationality || 'Cameroon'}) — {storage.calculateAvailableBalanceCfa(u.id).toLocaleString()} CFA
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setManualAdjDirection('add')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        manualAdjDirection === 'add'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-[#FAF4F0] text-[#2D151E] border-[#E5D7CE]'
                      }`}
                    >
                      <PlusCircle size={14} /> Credit / Add (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualAdjDirection('deduct')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        manualAdjDirection === 'deduct'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-[#FAF4F0] text-[#2D151E] border-[#E5D7CE]'
                      }`}
                    >
                      <MinusCircle size={14} /> Withdraw / Deduct (-)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      required
                      value={manualAdjAmount}
                      onChange={(e) => setManualAdjAmount(e.target.value)}
                      placeholder="Amount in CFA (e.g. 10000)"
                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={manualAdjReason}
                      onChange={(e) => setManualAdjReason(e.target.value)}
                      placeholder="Reason / Bitcoin TX ID / Note"
                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className={`py-2.5 px-5 rounded-full text-white text-xs font-extrabold cursor-pointer ${
                    manualAdjDirection === 'add' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {manualAdjDirection === 'add' ? 'Credit User Wallet' : 'Deduct From User Wallet'}
                </button>
              </form>
            </div>
          )}

          {financeSubTab === 'payment_info' && (
            <form onSubmit={handleSavePaymentInfo} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                <Smartphone size={15} className="text-[#FF4A70]" /> Platform MoMo Payment Info
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={paymentInfo.mtnMomoNumber}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, mtnMomoNumber: e.target.value })}
                  placeholder="MTN Number"
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paymentInfo.mtnMomoName}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, mtnMomoName: e.target.value })}
                  placeholder="MTN Account Name"
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paymentInfo.orangeMoneyNumber}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, orangeMoneyNumber: e.target.value })}
                  placeholder="Orange Number"
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paymentInfo.orangeMoneyName}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, orangeMoneyName: e.target.value })}
                  placeholder="Orange Account Name"
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
              </div>
              <button type="submit" className="py-2.5 px-5 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer flex items-center gap-1.5">
                <Save size={13} /> Save Payment Info
              </button>
            </form>
          )}

          {financeSubTab === 'ledger' && (
            <div className="space-y-2">
              {transactions.map((tx) => {
                const cfaVal = tx.cfaAmount || (tx.sparks || 0) * 500;
                return (
                  <div key={tx.id} className="bg-white border border-[#EFE3DB] p-3 rounded-2xl flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#2D151E] truncate">{tx.note || tx.transactionType}</p>
                      <p className="text-[10px] text-[#8A767E]">
                        {tx.userId} • {tx.status} • {tx.reference}
                      </p>
                    </div>
                    <strong className="text-[#FF4A70] shrink-0">{cfaVal.toLocaleString()} CFA</strong>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: KYC VERIFICATION REVIEW QUEUE */}
      {activeTab === 'kyc' && (
        <div className="space-y-3">
          {kycSubmissions.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              No KYC submissions found.
            </div>
          ) : (
            kycSubmissions.map((sub) => (
              <div key={sub.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#2D151E]">{sub.userName}</h4>
                    <p className="text-[11px] text-[#8A767E]">
                      Document: {sub.documentType.replace('_', ' ')} • Submitted {new Date(sub.submittedAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                      sub.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : sub.status === 'rejected'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {sub.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-[#8A767E] block mb-1">1. Front ID</span>
                    <img src={sub.frontPhotoUrl} alt="Front" className="w-full h-24 object-cover rounded-xl border border-[#E5D7CE]" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-[#8A767E] block mb-1">2. Back ID</span>
                    <img src={sub.backPhotoUrl} alt="Back" className="w-full h-24 object-cover rounded-xl border border-[#E5D7CE]" />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-[#8A767E] block mb-1">3. Selfie + ID</span>
                    <img src={sub.selfieWithDocUrl} alt="Selfie" className="w-full h-24 object-cover rounded-xl border border-[#E5D7CE]" />
                  </div>
                </div>

                {sub.status === 'pending' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFE3DB]">
                    <button
                      type="button"
                      onClick={() => setInspectingKYC(sub)}
                      className="py-1.5 px-3 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewKYC(sub.id, true)}
                      className="py-1.5 px-4 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Approve & Verify
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: DISPUTE ARBITRATION */}
      {activeTab === 'disputes' && (
        <div className="space-y-3">
          {disputedEscrows.length === 0 && disputedRides.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              No active Escrow or Travel disputes awaiting arbitration.
            </div>
          ) : (
            <>
              {disputedEscrows.map((esc) => {
                const pct = splitPercentById[esc.id] ?? 50;
                return (
                  <div key={esc.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
                    <div className="flex justify-between">
                      <div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                          ESCROW DISPUTE
                        </span>
                        <h4 className="text-sm font-extrabold text-[#2D151E] mt-1">{esc.title}</h4>
                        <p className="text-[11px] text-[#8A767E]">
                          {esc.clientName} (Client) vs {esc.workerName} (Worker) • {(esc.lockedCfa ?? (esc.lockedSparks || 0) * 500).toLocaleString()} CFA at stake
                        </p>
                        {esc.disputeReason && (
                          <p className="text-xs text-rose-700 mt-1">Reason: {esc.disputeReason}</p>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Worker Share: {pct}%</span>
                        <span>Client Refund: {100 - pct}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={pct}
                        onChange={(e) =>
                          setSplitPercentById({ ...splitPercentById, [esc.id]: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#FF4A70]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResolveEscrowDispute(esc)}
                      className="py-2 px-4 rounded-full bg-[#2D151E] text-white text-xs font-bold cursor-pointer"
                    >
                      Settle Split & Close Dispute
                    </button>
                  </div>
                );
              })}

              {disputedRides.map((bk) => {
                const pct = splitPercentById[bk.id] ?? 50;
                return (
                  <div key={bk.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                      TRAVEL DISPUTE
                    </span>
                    <h4 className="text-sm font-extrabold text-[#2D151E]">
                      Booking {bk.boardingCode} • {(bk.escrowCfa ?? (bk.escrowSparks || 0) * 500).toLocaleString()} CFA
                    </h4>
                    <p className="text-xs text-rose-700">Reason: {bk.disputeReason || 'Disputed trip'}</p>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Driver Share: {pct}%</span>
                        <span>Passenger Refund: {100 - pct}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={pct}
                        onChange={(e) =>
                          setSplitPercentById({ ...splitPercentById, [bk.id]: parseInt(e.target.value, 10) })
                        }
                        className="w-full accent-[#FF4A70]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleResolveRideDispute(bk)}
                      className="py-2 px-4 rounded-full bg-[#2D151E] text-white text-xs font-bold cursor-pointer"
                    >
                      Settle Travel Dispute
                    </button>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* TAB: USERS, KYC INSPECT, SUSPEND/REINSTATE, REPORT HISTORY & DELEGATION */}
      {activeTab === 'users' && (
        <div className="space-y-3">
          {totalSuspendedCount > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-3xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle size={14} className="text-amber-600" />
                  <span>Suspended — Awaiting Admin Action ({totalSuspendedCount})</span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('voice_reports')}
                  className="text-[11px] font-bold text-[#FF4A70] hover:underline cursor-pointer"
                >
                  Open Suspension Queue →
                </button>
              </div>
              <p className="text-[11px] text-amber-800">
                {suspendedUsers.length} user(s) and {suspendedPages.length} social page(s) are suspended and awaiting reinstate or permanent ban.
              </p>
            </div>
          )}

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A767E]" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name, @username, email, or Wallet ID..."
              className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#E5D7CE] rounded-2xl text-xs text-[#2D151E]"
            />
          </div>

          {filteredUsers.map((u) => {
            const uKyc = kycSubmissions.find((k) => k.userId === u.id);
            return (
              <div key={u.id} className="bg-white border border-[#EFE3DB] p-4 rounded-3xl space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src={u.profilePicture} alt={u.displayName} className="w-11 h-11 rounded-2xl object-cover" />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-sm font-bold text-[#2D151E]">
                          {u.fullName} {u.username && `(@${u.username})`}
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] uppercase">
                          {u.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8A767E]">
                        {u.email || u.phoneNumber} • {u.town} ({u.nationality || 'Cameroon'}) • {u.walletId} ({storage.calculateAvailableBalanceCfa(u.id).toLocaleString()} CFA)
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveSupportThread({ userId: u.id, userName: u.displayName })}
                      className="py-1 px-2.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare size={11} /> Message
                    </button>
                    {uKyc && (
                      <button
                        type="button"
                        onClick={() => setInspectingKYC(uKyc)}
                        className="py-1 px-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={11} /> KYC
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setHistoryUser(u)}
                      className="py-1 px-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] font-bold cursor-pointer"
                    >
                      Reports ({reports.filter((r) => r.targetUserId === u.id).length})
                    </button>
                    {isSuperAdmin && u.id !== currentUser.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            storage.toggleWalletApprover(u.id, currentUser);
                            refreshAll();
                          }}
                          className={`py-1 px-2.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                            u.canApproveWallets ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                          }`}
                        >
                          {u.canApproveWallets ? 'Approver ✓' : 'Make Approver'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            storage.toggleBroadcastDelegate(u.id, currentUser);
                            refreshAll();
                          }}
                          className={`py-1 px-2.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                            u.canSendBroadcasts ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                          }`}
                        >
                          {u.canSendBroadcasts ? 'Broadcast ✓' : 'Delegate Broadcast'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            storage.setUserAccountStatus(
                              u.id,
                              u.status === 'active' ? 'suspended' : 'active',
                              currentUser,
                              u.status === 'active' ? 'Suspended by admin' : 'Reinstated by admin'
                            );
                            refreshAll();
                          }}
                          className="py-1 px-2.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold cursor-pointer"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Reinstate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            storage.setUserAccountStatus(
                              u.id,
                              u.status === 'banned' ? 'active' : 'banned',
                              currentUser
                            );
                            refreshAll();
                          }}
                          className="py-1 px-2.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                        >
                          {u.status === 'banned' ? 'Unban' : 'Ban'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: BROADCAST ANNOUNCEMENTS & FIRST-TIME CUSTOMER WELCOME */}
      {activeTab === 'broadcasts' && (
        <div className="space-y-4">
          {/* Auto Welcome Message to First-Time Customers */}
          <form onSubmit={handleSaveWelcomeConfig} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                  <MessageSquare size={15} className="text-[#FF4A70]" /> First-Time Customer Welcome Message
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  Automatically sent to every newly registered user in their Support Chat & Notifications.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#2D151E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={welcomeConfig.enabled}
                  onChange={(e) => setWelcomeConfigState({ ...welcomeConfig, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#FF4A70]"
                />
                <span>Active</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-[#8A767E]">English Welcome Title & Body</label>
                <input
                  type="text"
                  value={welcomeConfig.titleEn}
                  onChange={(e) => setWelcomeConfigState({ ...welcomeConfig, titleEn: e.target.value })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs font-bold"
                />
                <textarea
                  rows={2}
                  value={welcomeConfig.messageEn}
                  onChange={(e) => setWelcomeConfigState({ ...welcomeConfig, messageEn: e.target.value })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-[#8A767E]">French Welcome Title & Body</label>
                <input
                  type="text"
                  value={welcomeConfig.titleFr}
                  onChange={(e) => setWelcomeConfigState({ ...welcomeConfig, titleFr: e.target.value })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs font-bold"
                />
                <textarea
                  rows={2}
                  value={welcomeConfig.messageFr}
                  onChange={(e) => setWelcomeConfigState({ ...welcomeConfig, messageFr: e.target.value })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
                />
              </div>
            </div>

            <button type="submit" className="py-2 px-4 rounded-full bg-[#2D151E] text-white text-xs font-bold cursor-pointer flex items-center gap-1.5">
              <Save size={13} /> Save First-Time Welcome Message
            </button>
          </form>

          <form onSubmit={handleSendBroadcast} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
              <Radio size={15} className="text-[#FF4A70]" /> Send Pop-Up Broadcast Announcement
            </h3>
            <input
              type="text"
              required
              value={broadcastForm.title}
              onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
              placeholder="Announcement Title"
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <textarea
              rows={3}
              required
              value={broadcastForm.message}
              onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
              placeholder="System-wide or town-targeted announcement message..."
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={broadcastForm.targetTown}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, targetTown: e.target.value })}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
              >
                <option value="All">All Towns (System-Wide)</option>
                {CAMEROON_TOWN_NAMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={broadcastForm.expiresHours}
                onChange={(e) =>
                  setBroadcastForm({ ...broadcastForm, expiresHours: parseInt(e.target.value, 10) })
                }
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
              >
                <option value={6}>Expires in 6 hours</option>
                <option value={24}>Expires in 24 hours</option>
                <option value={72}>Expires in 3 days</option>
              </select>
            </div>
            <button type="submit" className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer">
              Publish Pop-Up Broadcast
            </button>
          </form>

          {broadcasts.map((b) => {
            const expired = new Date(b.expiresAt).getTime() <= Date.now();
            return (
              <div key={b.id} className="bg-white border border-[#EFE3DB] rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-[#2D151E]">{b.title}</h4>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${expired ? 'bg-gray-100 text-gray-500' : 'bg-emerald-100 text-emerald-700'}`}>
                    {expired ? 'Expired' : 'Active'} • {b.readByUserIds.length} read
                  </span>
                </div>
                <p className="text-xs text-[#8A767E]">{b.message}</p>
                <p className="text-[10px] text-[#8A767E]">
                  Target: {b.targetTown} • By {b.senderName} • Expires {new Date(b.expiresAt).toLocaleString()}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: SPONSORED ADS */}
      {activeTab === 'ads' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#8A767E]">Targeted Local Sponsored Ads</span>
            <button
              type="button"
              onClick={() => setIsCreatingAd(true)}
              className="py-1.5 px-3.5 rounded-full bg-[#FF4A70] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} /> Create Ad
            </button>
          </div>

          {isCreatingAd && (
            <form onSubmit={handleCreateAd} className="bg-white border border-[#EFE3DB] p-4 rounded-3xl space-y-3">
              <input
                type="text"
                required
                value={newAd.title}
                onChange={(e) => setNewAd({ ...newAd, title: e.target.value })}
                placeholder="Ad Title"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
              />
              <textarea
                rows={2}
                value={newAd.description}
                onChange={(e) => setNewAd({ ...newAd, description: e.target.value })}
                placeholder="Ad Description"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={newAd.startDate}
                  onChange={(e) => setNewAd({ ...newAd, startDate: e.target.value })}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
                />
                <input
                  type="date"
                  value={newAd.endDate}
                  onChange={(e) => setNewAd({ ...newAd, endDate: e.target.value })}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Bamenda', 'Douala', 'Yaoundé', 'Buea', 'Limbe', 'Bafoussam'].map((town) => {
                  const checked = newAd.targetTowns.includes(town);
                  return (
                    <button
                      key={town}
                      type="button"
                      onClick={() =>
                        setNewAd({
                          ...newAd,
                          targetTowns: checked
                            ? newAd.targetTowns.filter((t) => t !== town)
                            : [...newAd.targetTowns, town]
                        })
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        checked ? 'bg-[#FF4A70] text-white border-[#FF4A70]' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                      }`}
                    >
                      {town}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setIsCreatingAd(false)} className="flex-1 py-2 rounded-full bg-[#FAF4F0] text-xs font-bold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-2 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer">
                  Schedule Ad
                </button>
              </div>
            </form>
          )}

          {ads.map((ad) => (
            <div key={ad.id} className="bg-white border border-[#EFE3DB] p-4 rounded-2xl flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-extrabold text-[#2D151E]">{ad.title}</h4>
                <p className="text-[11px] text-[#8A767E]">
                  Towns: {ad.targetTowns.join(', ')} • {ad.impressions} views • {ad.clicks} clicks
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  storage.setAds(ads.map((a) => (a.id === ad.id ? { ...a, active: !a.active } : a)));
                  refreshAll();
                }}
                className="py-1 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-xs font-bold cursor-pointer"
              >
                {ad.active ? 'Pause' : 'Activate'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB: REPORTS (VOICE, SOCIAL PAGE SCAM REPORTS & AUTO-SUSPENSION QUEUE) */}
      {activeTab === 'voice_reports' && (
        <div className="space-y-3">
          {/* Suspended — Awaiting Admin Action Queue */}
          {totalSuspendedCount > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black text-amber-900 flex items-center gap-1.5 uppercase tracking-wide">
                  <AlertTriangle size={14} className="text-amber-600" />
                  <span>Suspended — Awaiting Admin Action ({totalSuspendedCount})</span>
                </h3>
                <span className="text-[10px] font-bold text-amber-800">
                  Auto-triggered after &gt;8 unique reports or manual suspension
                </span>
              </div>

              {suspendedUsers.map((su) => {
                const distinctReporters = new Set(
                  reports
                    .filter((r) => r.targetType !== 'social_page' && r.targetUserId === su.id)
                    .map((r) => r.reporterId)
                ).size;
                return (
                  <div
                    key={`susp_u_${su.id}`}
                    className="bg-white border border-amber-200 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={su.profilePicture}
                        alt={su.displayName}
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#2D151E] truncate">
                          User: {su.displayName} {su.username && `(@${su.username})`}
                        </p>
                        <p className="text-[10px] text-[#8A767E]">
                          {distinctReporters} distinct reporter(s) ·{' '}
                          {su.suspensionReason || 'Suspended awaiting admin action'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          storage.setUserAccountStatus(su.id, 'active', currentUser, 'Reinstated by admin after review');
                          setBanner({ type: 'success', message: `Reinstated user ${su.displayName}.` });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Reinstate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storage.setUserAccountStatus(su.id, 'banned', currentUser, 'Permanently banned by admin after review');
                          setBanner({ type: 'success', message: `Permanently banned ${su.displayName}.` });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Ban Permanently
                      </button>
                    </div>
                  </div>
                );
              })}

              {suspendedPages.map((sp) => {
                const distinctReporters = new Set(
                  reports
                    .filter((r) => r.targetType === 'social_page' && r.targetId === sp.id)
                    .map((r) => r.reporterId)
                ).size;
                return (
                  <div
                    key={`susp_p_${sp.id}`}
                    className="bg-white border border-amber-200 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={sp.avatarUrl}
                        alt={sp.name}
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#2D151E] truncate">
                          Social Page: {sp.name} (@{sp.handle})
                        </p>
                        <p className="text-[10px] text-[#8A767E]">
                          {distinctReporters} distinct reporter(s) · Owner: {sp.ownerName} ·{' '}
                          {sp.suspensionReason || 'Suspended awaiting admin action'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          storage.setSocialPageStatus(sp.id, 'active', currentUser, 'Page reinstated by admin after review');
                          setBanner({ type: 'success', message: `Reinstated page ${sp.name}.` });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Reinstate Page
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storage.setSocialPageStatus(sp.id, 'banned', currentUser, 'Page permanently banned by admin');
                          setBanner({ type: 'success', message: `Permanently banned page ${sp.name}.` });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Ban Page
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {reports.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              No moderation reports submitted.
            </div>
          ) : (
            reports.map((report) => {
              const isPageReport = report.targetType === 'social_page';
              return (
                <div key={report.id} className="bg-white border border-[#EFE3DB] p-4 rounded-3xl space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
                            isPageReport
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {isPageReport ? 'Social Page Report' : 'User / Voice Report'}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] text-[#8A767E] border border-[#E5D7CE]">
                          {report.category}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#2D151E]">{report.targetUserName}</h4>
                      <p className="text-xs text-[#8A767E] mt-0.5">{report.details || report.reason}</p>
                      <p className="text-[10px] text-[#8A767E] mt-1">
                        Reported by: {report.reporterName || report.reporterId} • {new Date(report.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] uppercase">
                      {report.status}
                    </span>
                  </div>

                  {report.evidencePhotos && report.evidencePhotos.length > 0 && (
                    <div>
                      <span className="text-[10px] font-bold text-[#8A767E] block mb-1.5">
                        Uploaded Evidence ({report.evidencePhotos.length})
                      </span>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {report.evidencePhotos.map((img, i) => (
                          <img
                            key={i}
                            src={img}
                            alt={`Evidence ${i + 1}`}
                            onClick={() => setEvidencePhotoPreview(img)}
                            className="w-full h-20 object-cover rounded-xl border border-[#E5D7CE] cursor-pointer hover:opacity-90"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {report.registrationVoiceUrl && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <AudioPlayer audioUrl={report.registrationVoiceUrl} duration={report.registrationVoiceDuration || 5} userName="Reg" seed={report.id} />
                      <AudioPlayer audioUrl={report.conversationVoiceUrl || ''} duration={5} userName="Chat" seed={report.id + 'c'} />
                    </div>
                  )}

                  {report.status === 'pending' && (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => handleResolveReport(report, 'dismissed')}
                        className="py-1.5 px-3 rounded-full bg-[#FAF4F0] text-xs font-bold cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(report, 'resolved_ban')}
                        className="py-1.5 px-3.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {isPageReport ? 'Ban Page' : 'Ban User'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: PLATFORM ADMIN SUPPORT INBOX */}
      {activeTab === 'support' && (
        <div className="space-y-3">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#2D151E]">User Support Inbox</h3>
              <p className="text-[11px] text-[#8A767E]">
                Reply with text, pictures, or voice notes directly to members.
              </p>
            </div>
          </div>

          {supportThreads.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              No support conversations yet. You can also click Message on any user in the Users tab.
            </div>
          ) : (
            supportThreads.map((thread) => {
              const u = users.find((usr) => usr.id === thread.userId);
              return (
                <div key={thread.userId} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={thread.userPhoto} alt={thread.userName} className="w-11 h-11 rounded-2xl object-cover shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#2D151E] truncate">
                        {thread.userName} {u ? `(${u.nationality || 'Cameroon'})` : ''}
                      </p>
                      <p className="text-[11px] text-[#8A767E] truncate">
                        {thread.lastMessage.senderRole === 'admin' ? 'Admin: ' : ''}
                        {thread.lastMessage.text || (thread.lastMessage.isVoiceNote ? 'Voice note' : 'Photo message')}
                      </p>
                      <p className="text-[10px] text-[#A8969E]">
                        {new Date(thread.lastMessage.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSupportThread({ userId: thread.userId, userName: thread.userName })}
                    className="py-2 px-4 rounded-full bg-[#FF4A70] text-white text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1.5"
                  >
                    <MessageSquare size={13} /> Reply
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: LIVE ANALYTICS (90-SECOND HEARTBEAT & PAGE TRAFFIC) */}
      {activeTab === 'analytics' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-2">
            <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-2">
              <Activity size={16} className="text-emerald-600" />
              <span>Real-Time Active Users (90s Heartbeat): {analytics.activeUsersLast90s.length}</span>
            </h3>
            <div className="space-y-1.5">
              {analytics.activeUsersLast90s.map((beat) => {
                const usr = users.find((u) => u.id === beat.userId);
                return (
                  <div key={beat.userId} className="flex items-center justify-between text-xs p-2 rounded-xl bg-[#FAF4F0]">
                    <span className="font-bold text-[#2D151E]">{usr?.displayName || beat.userId}</span>
                    <span className="text-[#FF4A70] font-mono">/{beat.currentPage}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-2">
            <h3 className="text-sm font-extrabold text-[#2D151E]">Page Traffic & Visit Duration</h3>
            <div className="space-y-2">
              {analytics.pageTraffic.map((stat) => {
                const avg = stat.visits > 0 ? Math.round(stat.totalDurationSeconds / stat.visits) : 0;
                return (
                  <div key={stat.page} className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF4F0] text-xs">
                    <span className="font-bold text-[#2D151E] uppercase">{stat.page}</span>
                    <span className="text-[#8A767E]">
                      {stat.visits} visits • Avg {avg}s / visit
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="space-y-2">
          {logs.map((log) => (
            <div key={log.id} className="bg-white border border-[#EFE3DB] p-3 rounded-2xl text-xs flex items-center justify-between">
              <div>
                <span className="font-mono text-[#FF4A70] font-bold mr-2">[{log.action}]</span>
                <span className="text-[#2D151E]">{log.reason}</span>
              </div>
              <span className="text-[10px] text-[#8A767E] shrink-0">
                {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: WITHDRAWAL PAYOUT CONFIRMATION (replaces prompt) */}
      {approvingWithdrawalModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmApproveWithdrawal} className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-sm font-extrabold text-[#2D151E]">Confirm Payout Dispatch</h3>
            <p className="text-xs text-[#8A767E]">
              Enter MoMo Transfer Reference for {approvingWithdrawalModal.tx.cfaAmount.toLocaleString()} CFA to {approvingWithdrawalModal.tx.momoNumber}:
            </p>
            <input
              type="text"
              value={approvingWithdrawalModal.providerRef}
              onChange={(e) =>
                setApprovingWithdrawalModal({ ...approvingWithdrawalModal, providerRef: e.target.value })
              }
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApprovingWithdrawalModal(null)} className="py-2 px-3 rounded-full bg-[#FAF4F0] text-xs font-bold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="py-2 px-4 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                Confirm & Mark Sent
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: KYC INSPECT / REJECT */}
      {inspectingKYC && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">KYC Inspection: {inspectingKYC.userName}</h3>
              <button type="button" onClick={() => setInspectingKYC(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <img src={inspectingKYC.frontPhotoUrl} alt="Front" className="w-full h-24 object-cover rounded-xl" />
              <img src={inspectingKYC.backPhotoUrl} alt="Back" className="w-full h-24 object-cover rounded-xl" />
              <img src={inspectingKYC.selfieWithDocUrl} alt="Selfie" className="w-full h-24 object-cover rounded-xl" />
            </div>
            {inspectingKYC.status === 'pending' && (
              <>
                <input
                  type="text"
                  value={kycRejectReason}
                  onChange={(e) => setKycRejectReason(e.target.value)}
                  placeholder="Rejection reason (if rejecting)..."
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewKYC(inspectingKYC.id, false)}
                    className="py-2 px-3.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Confirm Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewKYC(inspectingKYC.id, true)}
                    className="py-2 px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Approve KYC
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL: USER REPORT HISTORY */}
      {historyUser && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                Report History: {historyUser.displayName}
              </h3>
              <button type="button" onClick={() => setHistoryUser(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {reports.filter((r) => r.targetUserId === historyUser.id).length === 0 ? (
                <p className="text-xs text-[#8A767E]">Clean record — 0 moderation reports.</p>
              ) : (
                reports
                  .filter((r) => r.targetUserId === historyUser.id)
                  .map((r) => (
                    <div key={r.id} className="p-2.5 rounded-xl bg-[#FAF4F0] text-xs">
                      <p className="font-bold text-[#2D151E]">{r.category} ({r.status})</p>
                      <p className="text-[#8A767E]">{r.reason}</p>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SCREENSHOT PREVIEW & REJECTION MODAL */}
      {selectedScreenshot && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden">
            <div className="p-3.5 flex justify-between items-center border-b border-[#EFE3DB]">
              <span className="text-xs font-bold">Screenshot Proof</span>
              <button type="button" onClick={() => setSelectedScreenshot(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <img src={selectedScreenshot.url} alt="Proof" className="w-full max-h-[60vh] object-contain bg-[#FAF4F0]" />
          </div>
        </div>
      )}

      {rejectingTx && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-500" />
              <h3 className="text-sm font-bold text-[#2D151E]">Provide Rejection / Refund Reason</h3>
            </div>
            <textarea
              rows={3}
              value={rejectingTx.reason}
              onChange={(e) => setRejectingTx({ ...rejectingTx, reason: e.target.value })}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectingTx(null)} className="py-2 px-3 rounded-full bg-[#FAF4F0] text-xs font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  rejectingTx.tx.transactionType === 'DEPOSIT'
                    ? handleConfirmRejectTopUp()
                    : handleConfirmRejectWithdrawal()
                }
                className="py-2 px-4 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {evidencePhotoPreview && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setEvidencePhotoPreview(null)}>
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="p-3.5 flex justify-between items-center border-b border-[#EFE3DB]">
              <span className="text-xs font-bold text-[#2D151E]">Report Evidence</span>
              <button type="button" onClick={() => setEvidencePhotoPreview(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <img src={evidencePhotoPreview} alt="Evidence" className="w-full max-h-[70vh] object-contain bg-[#FAF4F0]" />
          </div>
        </div>
      )}

      {activeSupportThread && (
        <PlatformSupportChatModal
          currentUser={currentUser}
          asAdmin={true}
          targetUserId={activeSupportThread.userId}
          targetUserName={activeSupportThread.userName}
          onClose={() => setActiveSupportThread(null)}
          onRefresh={refreshAll}
        />
      )}
    </div>
  );
};
