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
import { formatMoney } from '../utils/currency';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';
import { AudioPlayer } from './AudioPlayer';
import { ProfileDetailModal } from './ProfileDetailModal';
import { PlatformSupportChatModal } from './PlatformSupportChatModal';
import { useTranslation } from '../utils/i18n';
import {
  ShieldAlert,
  Users,
  Megaphone,
  CreditCard,
  Gift,
  TrendingUp,
  PiggyBank,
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
  MinusCircle,
  ChevronLeft,
  ChevronRight,
  ZoomIn
} from 'lucide-react';

interface AdminViewProps {
  currentUser: UserProfile;
  onExitAdmin: () => void;
  initialSupportThread?: { userId: string; userName: string } | null;
}

export const AdminView: React.FC<AdminViewProps> = ({ currentUser, onExitAdmin, initialSupportThread }) => {
  const isSuperAdmin = currentUser.role === 'admin';
  const canApprove = storage.canUserApproveWallets(currentUser);
  const canBroadcast = isSuperAdmin || Boolean(currentUser.canSendBroadcasts);
  const canReviewKyc = isSuperAdmin || Boolean(currentUser.canReviewKyc);

  const [activeTab, setActiveTab] = useState<
    'finance' | 'finance_desk' | 'kyc' | 'disputes' | 'users' | 'broadcasts' | 'voice_reports' | 'support' | 'ads' | 'analytics' | 'audit' | 'djangi'
  >(!canApprove && canBroadcast ? 'broadcasts' : !canApprove && canReviewKyc ? 'kyc' : 'finance');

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

  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [manualAdjUserId, setManualAdjUserId] = useState<string>(() => storage.getUsers()[0]?.id || '');
  const [manualAdjSearch, setManualAdjSearch] = useState('');
  const [manualAdjDropdownOpen, setManualAdjDropdownOpen] = useState(false);
  const [manualAdjDirection, setManualAdjDirection] = useState<'add' | 'deduct'>('add');
  const [manualAdjAmount, setManualAdjAmount] = useState('');
  const [manualAdjReason, setManualAdjReason] = useState('');

  // Finance Desk: platform revenue + total wallet money + top-up periods
  const [financeData, setFinanceData] = useState<{
    revenue: { source: string; label: string; count: number; amountCfa: number }[];
    totalRevenueCfa: number;
    totalWalletMoneyCfa: number;
    topups: {
      totalCfa: number; totalCount: number; thisWeekCfa: number; lastWeekCfa: number;
      customCfa: number; from: string; to: string;
      recent: { id: string; amountCfa: number; provider: string; createdAt: string; userName: string }[];
    };
    generatedAt: string;
  } | null>(null);
  const [djangiAdmin, setDjangiAdmin] = useState<{
    groups: { id: string; shareCode: string; type: string; name: string; status: string; contributionCfa: number; totalCollectedCfa: number; adminId: string; createdAt: string }[];
    contracts: any[]; failedPayouts: any[]; audit: any[]; statuses: Record<string, number>;
  } | null>(null);
  const [financeFrom, setFinanceFrom] = useState('');
  const [financeTo, setFinanceTo] = useState('');
  const [financeLoading, setFinanceLoading] = useState(false);
  const [referralStats, setReferralStats] = useState<{
    enabled: boolean; rewardCfa: number; minWithdrawCfa: number;
    totalEarningsCfa: number; totalPaidCfa: number; totalPendingCfa: number;
    qualifiedUsers: number; qualifiedTotalCfa: number;
    users: Array<{ appUserId: string; name: string; referralCount: number; earnedCfa: number; paidCfa: number; availableCfa: number; qualified: boolean; fullRegistration: boolean; kycApproved: boolean }>;
  } | null>(null);
  const [referralSaving, setReferralSaving] = useState(false);

  const refreshReferralStats = async () => {
    try {
      const res = await fetch('/api/admin/referrals', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) setReferralStats(await res.json());
    } catch { /* best effort */ }
  };

  const toggleReferralProgram = async () => {
    if (!referralStats || referralSaving) return;
    setReferralSaving(true);
    try {
      const res = await fetch('/api/admin/referrals', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !referralStats.enabled })
      });
      if (res.ok) await refreshReferralStats();
    } catch { /* best effort */ } finally { setReferralSaving(false); }
  };
  const [payoutQueue, setPayoutQueue] = useState<{
    floatCfa: number; updatedAt: string | null;
    queued: { id: string; userId: string; netCfa: number; phone: string; medium: string; recipientName: string; status: string; createdAt: string }[];
  } | null>(null);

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
  const [serverDisputes, setServerDisputes] = useState<any[]>([]);
  const [disputeReleaseById, setDisputeReleaseById] = useState<Record<string, string>>({});

  const refreshServerDisputes = async () => {
    try {
      const response = await fetch('/api/escrow/disputes', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data?.disputes)) setServerDisputes(data.disputes);
    } catch {
      // Server disputes are unavailable (e.g. signed out) — local ones still show.
    }
  };

  const handleResolveServerDispute = async (dispute: any) => {
    const raw = disputeReleaseById[dispute.id] ?? String(dispute.remainingCfa);
    const releaseCfa = parseInt(raw, 10);
    if (!Number.isInteger(releaseCfa) || releaseCfa < 0 || releaseCfa > dispute.remainingCfa) {
      setBanner({ type: 'error', message: txText(`Enter a release amount between 0 and ${dispute.remainingCfa.toLocaleString()} CFA.`, `Entrez un montant entre 0 et ${dispute.remainingCfa.toLocaleString()} CFA.`) });
      return;
    }
    try {
      const response = await fetch('/api/escrow/dispute/resolve', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disputeId: dispute.id, releaseCfa })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not resolve this dispute.');
      setBanner({
        type: 'success',
        message: txText(
          `Resolved: ${releaseCfa.toLocaleString()} CFA released to provider, ${(dispute.remainingCfa - releaseCfa).toLocaleString()} CFA refunded to client.`,
          `Résolu : ${releaseCfa.toLocaleString()} CFA au prestataire, ${(dispute.remainingCfa - releaseCfa).toLocaleString()} CFA remboursés au client.`
        )
      });
      await refreshServerDisputes();
    } catch (error) {
      setBanner({ type: 'error', message: error instanceof Error ? error.message : 'Could not resolve this dispute.' });
    }
  };
  const [kycRejectReason, setKycRejectReason] = useState('');
  const [kycReviewingId, setKycReviewingId] = useState<string | null>(null);
  const [kycLightbox, setKycLightbox] = useState<{
    images: Array<{ url: string; label: string }>;
    index: number;
  } | null>(null);

  const openKycLightbox = (sub: KYCSubmission, url: string) => {
    const items = [
      { url: sub.frontPhotoUrl, label: txText('Front ID', 'Recto ID') },
      { url: sub.backPhotoUrl, label: txText('Back ID', 'Verso ID') },
      { url: sub.selfieWithDocUrl, label: txText('Selfie + ID', 'Selfie + ID') }
    ].filter((item) => Boolean(item.url));
    const index = Math.max(0, items.findIndex((item) => item.url === url));
    if (items.length) setKycLightbox({ images: items, index });
  };

  useEffect(() => {
    if (!kycLightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setKycLightbox(null);
      if (event.key === 'ArrowRight') {
        setKycLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : prev
        );
      }
      if (event.key === 'ArrowLeft') {
        setKycLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length }
            : prev
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kycLightbox]);

  const refreshKycFromServer = async () => {
    try {
      const response = await fetch('/api/admin/kyc', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data?.submissions)) {
        setKycSubmissions(data.submissions as KYCSubmission[]);
        return true;
      }
    } catch {
      // Fall back to locally stored submissions.
    }
    return false;
  };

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
    // KYC submissions live on the server; refreshKycFromServer() owns this list
    // (local storage no longer holds them, so never overwrite from here).
    setEscrows(storage.getEscrows());
    setRideBookings(storage.getRideBookings());
    setBroadcasts(storage.getBroadcasts());
    setGatewayConfigState(storage.getGatewayConfig());
    setAnalytics(storage.getLiveAnalytics());
    setIntlConfigState(storage.getIntlPaymentConfig());
    setWelcomeConfigState(storage.getWelcomeMessageConfig());
    void fetch('/api/admin/welcome-message', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.ok ? r.json() : null)
      .then((cfg) => {
        if (cfg && typeof cfg.enabled === 'boolean') {
          storage.setWelcomeMessageConfig(cfg);
          setWelcomeConfigState(cfg);
        }
      })
      .catch(() => undefined);
    setSupportThreads(storage.getAdminSupportThreads());
    setSocialPages(storage.getSocialPages());
  };

  useEffect(() => {
    refreshAll();
    void refreshKycFromServer();
    void refreshServerDisputes();
    void storage.hydrateAdminTools().then(() => refreshAll());
    const unsub = storage.onNotificationAdded(() => refreshAll());
    const timer = setInterval(() => {
      void storage.hydrateAdminTools().then(() => refreshAll());
    }, 15000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, []);

  const refreshFinanceDesk = async (from?: string, to?: string) => {
    setFinanceLoading(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const response = await fetch(`/api/admin/finance${params.size ? `?${params}` : ''}`, {
        credentials: 'same-origin', cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data) setFinanceData(data);
      void refreshReferralStats();
    } catch {
      // Finance desk data is best-effort.
    } finally {
      setFinanceLoading(false);
    }
  };

  // Deep link from a support notification: open the Support Inbox and the
  // specific member thread so the admin sees who messaged them immediately.
  useEffect(() => {
    if (!initialSupportThread?.userId) return;
    setActiveTab('support');
    setActiveSupportThread({
      userId: initialSupportThread.userId,
      userName: initialSupportThread.userName || storage.getUsers().find((u) => u.id === initialSupportThread.userId)?.displayName || 'Member'
    });
  }, [initialSupportThread?.userId]);

  const refreshPayoutQueue = async () => {
    try {
      const response = await fetch('/api/admin/payouts', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data) setPayoutQueue(data);
    } catch {
      // best effort
    }
  };

  const handleCheckPayoutBalance = async () => {
    try {
      const response = await fetch('/api/admin/payouts', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not refresh the payout balance');
      setBanner({
        type: 'success',
        message: txText(
          `Fapshi balance ${Number(data.floatCfa || 0).toLocaleString()} CFA; ${data.sent || 0} queued withdrawal(s) sent automatically.`,
          `Solde Fapshi ${Number(data.floatCfa || 0).toLocaleString()} CFA ; ${data.sent || 0} retrait(s) envoyés automatiquement.`
        )
      });
      void refreshPayoutQueue();
      void refreshFinanceDesk(financeFrom, financeTo);
    } catch (e: any) {
      setBanner({ type: 'error', message: e?.message || 'Could not refresh the payout balance.' });
    }
  };

  useEffect(() => {
    if (activeTab === 'finance_desk') {
      void refreshFinanceDesk(financeFrom, financeTo);
      void refreshPayoutQueue();
    }
    if (activeTab === 'djangi') {
      void fetch('/api/admin/djangi', { credentials: 'same-origin', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (d) setDjangiAdmin(d); })
        .catch(() => undefined);
    }
  }, [activeTab, financeFrom, financeTo]);

  const handleDjangiStatus = async (groupId: string, status: string) => {
    try {
      const r = await fetch('/api/djangi/groups', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: status, groupId, reason: 'Platform admin action' })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || 'Action failed');
      setBanner({ type: 'success', message: txText('Djangi group updated.', 'Groupe Djangi mis à jour.') });
      const ref = await fetch('/api/admin/djangi', { credentials: 'same-origin', cache: 'no-store' });
      if (ref.ok) setDjangiAdmin(await ref.json().catch(() => null));
    } catch (e: any) {
      setBanner({ type: 'error', message: e?.message || 'Action failed' });
    }
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBanner({
        type: 'error',
        message: txText('Browser notifications are not supported in this browser.', 'Les notifications du navigateur ne sont pas prises en charge.')
      });
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      triggerBrowserNotification(
        txText('🔔 Notifications Active', '🔔 Notifications Activées'),
        txText('Desktop admin alerts enabled.', 'Alertes administrateur activées.')
      );
    }
  };

  const handleSavePaymentInfo = (e: React.FormEvent) => {
    e.preventDefault();
    storage.setPaymentInfo(paymentInfo);
    setBanner({
      type: 'success',
      message: txText('Platform MoMo payment details saved.', 'Informations MoMo enregistrées.')
    });
    refreshAll();
  };

  const handleTopUpGatewayFloat = (addCfa: number) => {
    const next: GatewayConfig = {
      ...gatewayConfig,
      fapshiFloatCfa: Math.max(0, gatewayConfig.fapshiFloatCfa + addCfa),
      updatedAt: new Date().toISOString()
    };
    storage.setGatewayConfig(next);
    setBanner({
      type: 'success',
      message: txText(
        `Gateway payout float updated to ${next.fapshiFloatCfa.toLocaleString()} CFA.`,
        `Réserve de paiement mise à jour à ${next.fapshiFloatCfa.toLocaleString()} CFA.`
      )
    });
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

  const [viewingProfile, setViewingProfile] = useState<UserProfile | null>(null);
  const [assigningUserId, setAssigningUserId] = useState<string | null>(null);

  const handleAssignService = async (
    user: UserProfile,
    flag: 'canApproveWallets' | 'canSendBroadcasts' | 'canReviewKyc',
    nextValue: boolean
  ) => {
    if (assigningUserId) return;
    setAssigningUserId(user.id);
    const labels: Record<typeof flag, string> = {
      canApproveWallets: txText('Wallet approvals', 'Validations portefeuille'),
      canSendBroadcasts: txText('Broadcast announcements', 'Annonces'),
      canReviewKyc: txText('KYC reviews', 'Vérifications KYC')
    };
    try {
      const response = await fetch('/api/admin/assign', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, [flag]: nextValue })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not save this assignment.');
      const updatedUsers = users.map((u) => (u.id === user.id ? { ...u, [flag]: nextValue } : u));
      setUsers(updatedUsers);
      storage.setUsers(updatedUsers);
      if (user.id === currentUser.id) {
        storage.setCurrentUser({ ...currentUser, [flag]: nextValue });
      }
      setBanner({
        type: 'success',
        message: nextValue
          ? txText(`${user.displayName} assigned to ${labels[flag]}.`, `${user.displayName} assigné à : ${labels[flag]}.`)
          : txText(`${user.displayName} removed from ${labels[flag]}.`, `${user.displayName} retiré de : ${labels[flag]}.`)
      });
    } catch (error) {
      // Fall back to on-device toggles for accounts known only locally.
      if (flag === 'canApproveWallets') storage.toggleWalletApprover(user.id, currentUser);
      else if (flag === 'canSendBroadcasts') storage.toggleBroadcastDelegate(user.id, currentUser);
      else storage.toggleKycReviewer(user.id, currentUser);
      refreshAll();
      setBanner({
        type: 'error',
        message: `${error instanceof Error ? error.message : txText('Could not save this assignment.', 'Impossible d’enregistrer cette assignation.')} ${txText('(saved on this device only)', '(enregistré sur cet appareil uniquement)')}`
      });
    } finally {
      setAssigningUserId(null);
    }
  };

  const handleReviewKYC = async (subId: string, approved: boolean) => {
    if (kycReviewingId) return;
    setKycReviewingId(subId);
    try {
      const response = await fetch(`/api/admin/kyc/${encodeURIComponent(subId)}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approved,
          rejectionReason: approved ? undefined : kycRejectReason.trim() || undefined
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not save this KYC review.');
      setInspectingKYC(null);
      setKycRejectReason('');
      setBanner({
        type: 'success',
        message: approved
          ? txText('KYC approved and the user is now verified.', 'KYC approuvé : l’utilisateur est maintenant vérifié.')
          : txText('KYC rejected and the user has been notified.', 'KYC rejeté : l’utilisateur a été notifié.')
      });
      await refreshKycFromServer();
    } catch (error) {
      setBanner({
        type: 'error',
        message: error instanceof Error ? error.message : txText('Could not save this KYC review.', 'Impossible d’enregistrer cette vérification KYC.')
      });
    } finally {
      setKycReviewingId(null);
    }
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
    setBanner({
      type: 'success',
      message: txText('International payment & Bitcoin instructions saved.', 'Instructions internationales et Bitcoin enregistrées.')
    });
    refreshAll();
  };

  const handleManualWalletAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseInt(manualAdjAmount, 10);
    if (!manualAdjUserId || isNaN(amt) || amt <= 0) {
      setBanner({
        type: 'error',
        message: txText('Select a user and enter a valid CFA amount.', 'Sélectionnez un utilisateur et saisissez un montant CFA valide.')
      });
      return;
    }
    const res = storage.adminManualWalletAdjust({
      targetUserId: manualAdjUserId,
      direction: manualAdjDirection,
      cfaAmount: amt,
      reason: manualAdjReason.trim() || txText('Manual admin adjustment', 'Ajustement manuel admin'),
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

  const handleSaveWelcomeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cfg = {
      ...welcomeConfig,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.displayName
    };
    storage.setWelcomeMessageConfig(cfg);
    try {
      const res = await fetch('/api/admin/welcome-message', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg)
      });
      if (res.ok) setWelcomeConfigState(await res.json());
    } catch { /* keep local copy */ }
    setBanner({
      type: 'success',
      message: txText('First-time customer welcome message updated.', 'Message de bienvenue mis à jour.')
    });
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
    setBanner({
      type: 'success',
      message: txText(`Broadcast "${item.title}" published!`, `Annonce "${item.title}" publiée !`)
    });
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
    setBanner({
      type: 'success',
      message: txText('Local sponsored advertisement scheduled!', 'Publicité locale programmée !')
    });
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
      setBanner({
        type: 'success',
        message: txText(`Banned ${report.targetUserName}.`, `${report.targetUserName} banni.`)
      });
    } else {
      setBanner({
        type: 'success',
        message: txText('Report dismissed.', 'Signalement classé sans suite.')
      });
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
                {txText('Judmi Admin & Moderation Hub', 'Centre Admin & Modération Judmi')}
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/20">
                {isSuperAdmin
                  ? txText('Super Admin', 'Super Admin')
                  : canApprove
                  ? txText('Wallet Approver', 'Validateur Portefeuille')
                  : canReviewKyc
                  ? txText('KYC Reviewer', 'Réviseur KYC')
                  : txText('Broadcast Delegate', 'Délégué Annonces')}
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
              <Bell size={13} /> {txText('Enable Alerts', 'Activer Alertes')}
            </button>
          )}
          <button
            type="button"
            onClick={onExitAdmin}
            className="py-1.5 px-3 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] text-xs font-semibold border border-[#E5D7CE] cursor-pointer"
          >
            ← {txText('Back to App', "Retour à l'App")}
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl p-3 rounded-2xl text-xs flex items-center justify-between ${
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
            <span>{txText('Finances', 'Finances')} ({pendingTopUps.length + pendingWithdrawals.length})</span>
          </button>
        )}
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('finance_desk')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'finance_desk' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <TrendingUp size={13} />
            <span>{txText('Finance Desk', 'Bureau Financier')}</span>
          </button>
        )}
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('djangi')}
            className={`px-3 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'djangi' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
            }`}
          >
            <PiggyBank size={13} />
            <span>{txText('Djangi Groups', 'Groupes Djangi')}</span>
          </button>
        )}
        {(canApprove || canReviewKyc) && (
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
            <span>{txText('Disputes', 'Litiges')} ({disputedEscrows.length + disputedRides.length})</span>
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
            <span>{txText('Users', 'Membres')} ({users.length})</span>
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
            <span>{txText('Broadcasts', 'Annonces')} ({broadcasts.length})</span>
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
            <span>{txText('Ads', 'Pubs')} ({ads.length})</span>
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
              {txText('Reports', 'Signalements')} ({reports.filter((r) => r.status === 'pending').length}
              {totalSuspendedCount > 0 ? ` · ${totalSuspendedCount} ${txText('Suspended', 'Suspendus')}` : ''})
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
            <span>{txText('Support Inbox', 'Support')} ({supportThreads.length})</span>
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
            <span>{txText('Live', 'En direct')} ({analytics.activeUsersLast90s.length})</span>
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
            <span>{txText('Audit', 'Audit')}</span>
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
                {txText('Instant Payout Gateway Float:', 'Réserve Passerelle Paiement :')}{' '}
                <span className="text-[#FF4A70]">{gatewayConfig.fapshiFloatCfa.toLocaleString()} CFA</span>
              </p>
              <p className="text-[11px] text-[#8A767E]">
                {txText(
                  'Withdrawals exceeding available float automatically queue as QUEUED_LOW_FLOAT.',
                  'Les retraits dépassant la réserve sont mis en attente (QUEUED_LOW_FLOAT).'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTopUpGatewayFloat(50000)}
                className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                +50,000 CFA {txText('Float', 'Réserve')}
              </button>
              <button
                type="button"
                onClick={() => handleTopUpGatewayFloat(-gatewayConfig.fapshiFloatCfa)}
                className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] text-xs font-bold cursor-pointer"
                title={txText('Test low-float queue trigger', 'Tester file faible réserve')}
              >
                {txText('Set 0 Float', 'Mettre à 0')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'topups', label: `${txText('Top-Ups', 'Dépôts')} (${pendingTopUps.length})` },
              { id: 'withdrawals', label: `${txText('Cashouts & Queue', 'Retraits')} (${pendingWithdrawals.length})` },
              { id: 'intl_manual', label: txText('Intl & Manual Wallet', 'Intl & Portefeuille Manuel') },
              { id: 'payment_info', label: txText('Payment Info', 'Infos Paiement') },
              { id: 'ledger', label: `${txText('Ledger', 'Registre')} (${transactions.length})` }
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
                  {txText('No pending top-up screenshots.', 'Aucune capture de dépôt en attente.')}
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
                          onClick={() => setRejectingTx({ tx, reason: txText('Receipt not verified.', 'Reçu non vérifié.') })}
                          className="py-1.5 px-3 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                        >
                          {txText('Reject', 'Rejeter')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveTopUp(tx.id)}
                          className="py-1.5 px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          {txText('Approve', 'Approuver')}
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
                  {txText('No pending or low-float queued withdrawals.', 'Aucun retrait en attente ou en file faible réserve.')}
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
                            {tx.cfaAmount.toLocaleString()} CFA {txText('Net', 'Net')}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isQueued
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {isQueued ? txText('QUEUED LOW FLOAT', 'FILE FAIBLE RÉSERVE') : txText('PENDING', 'EN ATTENTE')}
                          </span>
                          {isIntl && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {txText('Intl Manual Payout', 'Paiement Manuel Intl')}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#8A767E] mt-0.5">
                          {txText('To:', 'À :')} <strong>{tx.momoNumber}</strong> ({tx.momoAccountName}) • {tx.provider}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRejectingTx({
                              tx,
                              reason: isQueued
                                ? txText('Refunded from low-float queue.', 'Remboursé depuis la file.')
                                : txText('Payout details mismatch.', 'Détails de paiement incorrects.')
                            })
                          }
                          className="py-1.5 px-3 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                        >
                          {isQueued ? txText('Refund to Wallet', 'Rembourser') : txText('Reject', 'Rejeter')}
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
                          {isQueued ? txText('Retry Payout', 'Réessayer') : txText('Approve & Send', 'Approuver & Envoyer')}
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
                  <Globe size={15} className="text-[#FF4A70]" />{' '}
                  {txText('International Deposits & Bitcoin Instructions', 'Dépôts Internationaux & Instructions Bitcoin')}
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  {txText(
                    'Shown to users outside Cameroon so they can deposit/withdraw via admin or Bitcoin (processed within ~2 hours).',
                    'Affiché hors Cameroun pour déposer/retirer via admin ou Bitcoin (traité sous ~2 heures).'
                  )}
                </p>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                      {txText('Bitcoin / Payment Link or Address', 'Adresse Bitcoin / Lien de paiement')}
                    </label>
                    <input
                      type="text"
                      value={intlConfig.bitcoinAddressOrLink}
                      onChange={(e) => setIntlConfigState({ ...intlConfig, bitcoinAddressOrLink: e.target.value })}
                      placeholder="bc1q... or https://..."
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                      {txText('Processing ETA Label', 'Délai de traitement estimé')}
                    </label>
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
                  <Save size={13} /> {txText('Save International Payment Instructions', 'Enregistrer Infos Internationales')}
                </button>
              </form>

              {/* Manual Wallet Credit / Deduct (Searchable by Name or Wallet ID) */}
              <form onSubmit={handleManualWalletAdjustment} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
                <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                  <CreditCard size={15} className="text-emerald-600" />
                  <span>{txText('Manual User Wallet Add / Deduct', 'Crédit / Débit Manuel Portefeuille')}</span>
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  {txText(
                    'Search any member by typing their name, @username, email, phone, or pasting their Wallet ID.',
                    'Recherchez un membre par nom, @pseudo, e-mail, téléphone ou ID Portefeuille.'
                  )}
                </p>

                <div className="space-y-2.5">
                  {(() => {
                    const selectedAdjUser = users.find((u) => u.id === manualAdjUserId) || null;
                    const q = manualAdjSearch.trim().toLowerCase().replace(/^@/, '');
                    const matchedUsers = !q
                      ? users
                      : users.filter((u) => {
                          const name = (u.fullName || '').toLowerCase();
                          const dname = (u.displayName || '').toLowerCase();
                          const uname = (u.username || '').toLowerCase();
                          const wid = (u.walletId || '').toLowerCase();
                          const email = (u.email || '').toLowerCase();
                          const phone = (u.phoneNumber || '').toLowerCase();
                          return (
                            name.includes(q) ||
                            dname.includes(q) ||
                            uname.includes(q) ||
                            wid.includes(q) ||
                            email.includes(q) ||
                            phone.includes(q)
                          );
                        });
                    return (
                      <div className="relative space-y-2">
                        <label className="block text-[11px] font-bold text-[#8A767E]">
                          {txText('Search & Select User (Name or Wallet ID)', 'Rechercher Utilisateur (Nom ou ID Portefeuille)')}
                        </label>
                        <div className="relative">
                          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A767E] pointer-events-none" />
                          <input
                            type="text"
                            value={manualAdjSearch}
                            onFocus={() => setManualAdjDropdownOpen(true)}
                            onChange={(e) => {
                              setManualAdjSearch(e.target.value);
                              setManualAdjDropdownOpen(true);
                            }}
                            placeholder={txText('Type name, @username, or paste Wallet ID (e.g. SPK-...)', 'Tapez nom, @pseudo ou collez ID Portefeuille...')}
                            className="w-full bg-[#FAF4F0] border border-[#E5D7CE] focus:border-[#FF4A70] focus:outline-none rounded-xl pl-9 pr-8 py-2.5 text-xs font-semibold text-[#2D151E]"
                          />
                          {manualAdjSearch && (
                            <button
                              type="button"
                              onClick={() => {
                                setManualAdjSearch('');
                                setManualAdjDropdownOpen(true);
                              }}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>

                        {manualAdjDropdownOpen && (
                          <div className="max-h-56 overflow-y-auto bg-white border border-[#E5D7CE] rounded-2xl shadow-xl divide-y divide-[#F5EAE3]">
                            <div className="px-3 py-1.5 bg-[#FAF4F0] flex items-center justify-between text-[10px] font-bold text-[#8A767E] uppercase">
                              <span>{txText(`Matching Users (${matchedUsers.length})`, `Résultats (${matchedUsers.length})`)}</span>
                              <button
                                type="button"
                                onClick={() => setManualAdjDropdownOpen(false)}
                                className="cursor-pointer hover:text-[#2D151E]"
                              >
                                {txText('Close', 'Fermer')}
                              </button>
                            </div>
                            {matchedUsers.length === 0 ? (
                              <div className="p-3 text-center text-xs text-[#8A767E]">
                                {txText('No users found matching that name or Wallet ID.', 'Aucun utilisateur trouvé.')}
                              </div>
                            ) : (
                              matchedUsers.map((u) => {
                                const isChosen = u.id === manualAdjUserId;
                                const avail = storage.calculateAvailableBalanceCfa(u.id);
                                return (
                                  <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => {
                                      setManualAdjUserId(u.id);
                                      setManualAdjSearch(`${u.displayName} (${u.walletId})`);
                                      setManualAdjDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer ${
                                      isChosen ? 'bg-[#FF4A70]/10' : 'hover:bg-[#FAF4F0]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <img
                                        src={u.profilePicture}
                                        alt={u.displayName}
                                        className="w-7 h-7 rounded-full object-cover border border-[#E5D7CE] shrink-0"
                                      />
                                      <div className="min-w-0">
                                        <p className="font-bold text-[#2D151E] truncate">
                                          {u.fullName || u.displayName} {u.username ? `(@${u.username})` : ''}
                                        </p>
                                        <p className="text-[10px] font-mono text-[#8A767E] truncate">
                                          {u.walletId} • {u.nationality || 'Cameroon'}
                                        </p>
                                      </div>
                                    </div>
                                    <span className="text-[11px] font-extrabold text-[#FF4A70] shrink-0">
                                      {avail.toLocaleString()} CFA
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}

                        {selectedAdjUser && (
                          <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={selectedAdjUser.profilePicture}
                                alt={selectedAdjUser.displayName}
                                className="w-7 h-7 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-extrabold text-[#2D151E] truncate">
                                  {selectedAdjUser.fullName || selectedAdjUser.displayName}
                                </p>
                                <p className="text-[10px] font-mono text-emerald-700 truncate">
                                  {selectedAdjUser.walletId} • {selectedAdjUser.nationality || 'Cameroon'}
                                </p>
                              </div>
                            </div>
                            <span className="font-black text-emerald-700 shrink-0">
                              {storage.calculateAvailableBalanceCfa(selectedAdjUser.id).toLocaleString()} CFA
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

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
                      <PlusCircle size={14} /> {txText('Credit / Add (+)', 'Créditer (+)')}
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
                      <MinusCircle size={14} /> {txText('Withdraw / Deduct (-)', 'Débiter (-)')}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      required
                      value={manualAdjAmount}
                      onChange={(e) => setManualAdjAmount(e.target.value)}
                      placeholder={txText('Amount in CFA (e.g. 10000)', 'Montant en CFA (ex. 10000)')}
                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={manualAdjReason}
                      onChange={(e) => setManualAdjReason(e.target.value)}
                      placeholder={txText('Reason / Bitcoin TX ID / Note', 'Motif / Référence / Note')}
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
                  {manualAdjDirection === 'add'
                    ? txText('Credit User Wallet', 'Créditer le Portefeuille')
                    : txText('Deduct From User Wallet', 'Débiter le Portefeuille')}
                </button>
              </form>
            </div>
          )}

          {financeSubTab === 'payment_info' && (
            <form onSubmit={handleSavePaymentInfo} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                <Smartphone size={15} className="text-[#FF4A70]" /> {txText('Platform MoMo Payment Info', 'Infos Paiement MoMo Plateforme')}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={paymentInfo.mtnMomoNumber}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, mtnMomoNumber: e.target.value })}
                  placeholder={txText('MTN Number', 'Numéro MTN')}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paymentInfo.mtnMomoName}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, mtnMomoName: e.target.value })}
                  placeholder={txText('MTN Account Name', 'Nom du compte MTN')}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paymentInfo.orangeMoneyNumber}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, orangeMoneyNumber: e.target.value })}
                  placeholder={txText('Orange Number', 'Numéro Orange')}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paymentInfo.orangeMoneyName}
                  onChange={(e) => setPaymentInfoState({ ...paymentInfo, orangeMoneyName: e.target.value })}
                  placeholder={txText('Orange Account Name', 'Nom du compte Orange')}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
              </div>
              <button type="submit" className="py-2.5 px-5 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer flex items-center gap-1.5">
                <Save size={13} /> {txText('Save Payment Info', 'Enregistrer Infos Paiement')}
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

      {/* TAB: FINANCE DESK — all platform revenue + wallet totals */}
      {activeTab === 'finance_desk' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <TrendingUp size={16} className="text-[#FF4A70]" />
                {txText('Finance Desk', 'Bureau Financier')}
              </h4>
              <p className="text-[10px] text-[#8A767E] mt-0.5">
                {txText(
                  'Every payment to the platform is shown as Revenue. Wallet totals come from confirmed on-chain ledger data.',
                  'Tous les paiements vers la plateforme sont affichés comme Revenu. Les totaux des portefeuilles proviennent du registre confirmé.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshFinanceDesk(financeFrom, financeTo)}
              className="py-1.5 px-3 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer"
            >
              {financeLoading ? txText('Refreshing…', 'Actualisation…') : txText('Refresh', 'Actualiser')}
            </button>
          </div>

          {!financeData ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              {financeLoading ? txText('Loading finance data…', 'Chargement des données financières…') : txText('Finance data unavailable.', 'Données financières indisponibles.')}
            </div>
          ) : (
            <>
              {/* Headline cards */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-gradient-to-br from-[#FF4A70] to-[#FF874F] text-white rounded-2xl p-3.5 shadow-sm">
                  <p className="text-[10px] font-bold opacity-90 uppercase tracking-wider">{txText('Total Revenue', 'Revenu Total')}</p>
                  <p className="text-xl font-black mt-1">{financeData.totalRevenueCfa.toLocaleString()} <span className="text-xs font-bold">CFA</span></p>
                  <p className="text-[10px] opacity-85 mt-1">{txText('All platform payments', 'Tous les paiements plateforme')}</p>
                </div>
                <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3.5 shadow-sm">
                  <p className="text-[10px] font-bold text-[#8A767E] uppercase tracking-wider">{txText('Money in All Wallets', 'Argent dans tous les portefeuilles')}</p>
                  <p className="text-xl font-black text-[#2D151E] mt-1">{financeData.totalWalletMoneyCfa.toLocaleString()} <span className="text-xs font-bold">CFA</span></p>
                  <p className="text-[10px] text-[#8A767E] mt-1">{txText('Confirmed ledger balance', 'Solde confirmé du registre')}</p>
                </div>
              </div>

              {/* Referral payment program stats + admin on/off switch */}
              {referralStats && (
                <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3.5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <p className="text-xs font-black text-[#2D151E] flex items-center gap-1.5">
                        <Gift size={14} className="text-[#FF4A70]" />
                        {txText('Referral Payouts (150 CFA / referral)', 'Paiements Parrainages (150 CFA / parrainage)')}
                      </p>
                      <p className="text-[10px] text-[#8A767E] mt-0.5">
                        {txText('Separate from main wallet balances ? withdrawable at 5,000 CFA', 'S?par? du portefeuille principal ? retirable d?s 5 000 CFA')}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={referralSaving}
                      onClick={() => void toggleReferralProgram()}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer border transition disabled:opacity-60 ${
                        referralStats.enabled
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {referralStats.enabled ? txText('Program ON', 'Programme ACTIF') : txText('Program OFF', 'Programme ARR?T?')}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-[#FFF8F5] border border-[#EFE3DB] p-2.5 text-center">
                      <p className="text-[10px] font-bold text-[#8A767E]">{txText('Total to pay out', 'Total ? payer')}</p>
                      <p className="text-sm font-black text-[#FF4A70] mt-0.5">{referralStats.totalPendingCfa.toLocaleString()}</p>
                    </div>
                    <div className="rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] p-2.5 text-center">
                      <p className="text-[10px] font-bold text-[#8A767E]">{txText('Users at 5,000+', 'Membres ? 5 000+')}</p>
                      <p className="text-sm font-black text-[#2D151E] mt-0.5">{referralStats.qualifiedUsers}</p>
                    </div>
                    <div className="rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] p-2.5 text-center">
                      <p className="text-[10px] font-bold text-[#8A767E]">{txText('Qualified total', 'Total qualifi?')}</p>
                      <p className="text-sm font-black text-[#2D151E] mt-0.5">{referralStats.qualifiedTotalCfa.toLocaleString()}</p>
                    </div>
                  </div>
                  <p className="text-[10px] font-semibold text-[#8A767E]">
                    {txText('All-time earned', 'Total gagn?')}: {referralStats.totalEarningsCfa.toLocaleString()} CFA ?{' '}
                    {txText('Already paid', 'D?j? pay?')}: {referralStats.totalPaidCfa.toLocaleString()} CFA
                  </p>
                  {referralStats.qualifiedUsers > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-[#F2E7DF]">
                      <p className="text-[10px] font-extrabold text-[#2D151E]">{txText('Members ready to withdraw', 'Membres pr?ts ? retirer')}</p>
                      {referralStats.users.filter((u) => u.qualified).map((u) => (
                        <div key={u.appUserId} className="flex items-center justify-between gap-2 text-[10px] bg-[#FAF4F0] rounded-xl px-2.5 py-1.5">
                          <span className="font-bold text-[#2D151E] truncate">{u.name || u.appUserId}</span>
                          <span className="font-extrabold text-[#FF4A70] shrink-0">{u.availableCfa.toLocaleString()} CFA</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Top-ups by period */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 text-center">
                  <p className="text-[10px] font-bold text-[#8A767E]">{txText('Top-ups This Week', 'Dépôts cette semaine')}</p>
                  <p className="text-sm font-black text-emerald-700 mt-1">{financeData.topups.thisWeekCfa.toLocaleString()}</p>
                </div>
                <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 text-center">
                  <p className="text-[10px] font-bold text-[#8A767E]">{txText('Top-ups Last Week', 'Dépôts la semaine dernière')}</p>
                  <p className="text-sm font-black text-[#2D151E] mt-1">{financeData.topups.lastWeekCfa.toLocaleString()}</p>
                </div>
                <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 text-center">
                  <p className="text-[10px] font-bold text-[#8A767E]">{txText('All-Time Top-ups', 'Dépôts totaux')}</p>
                  <p className="text-sm font-black text-[#2D151E] mt-1">{financeData.topups.totalCfa.toLocaleString()}</p>
                </div>
              </div>

              {/* Custom date range */}
              <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">
                  {txText('Top-ups for a given date range', 'Dépôts pour une période donnée')}
                </p>
                <div className="flex items-end gap-2 flex-wrap">
                  <label className="block">
                    <span className="block text-[10px] text-[#8A767E] mb-1">{txText('From', 'Du')}</span>
                    <input type="date" value={financeFrom} onChange={(e) => setFinanceFrom(e.target.value)}
                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs" />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] text-[#8A767E] mb-1">{txText('To', 'Au')}</span>
                    <input type="date" value={financeTo} onChange={(e) => setFinanceTo(e.target.value)}
                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs" />
                  </label>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-black text-emerald-700">
                    {financeData.topups.customCfa.toLocaleString()} CFA
                  </div>
                </div>
              </div>

              {/* Revenue breakdown */}
              <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">
                  {txText('Revenue breakdown', 'Détail du revenu')}
                </p>
                {financeData.revenue.map((r) => (
                  <div key={r.source} className="flex items-center justify-between gap-2 text-xs border-b border-[#F2E7DF] pb-1.5 last:border-0">
                    <div className="min-w-0">
                      <p className="font-bold text-[#2D151E]">{r.label}</p>
                      <p className="text-[10px] text-[#8A767E]">{r.count} {txText('payments', 'paiements')}</p>
                    </div>
                    <strong className="text-emerald-700 shrink-0">{r.amountCfa.toLocaleString()} CFA</strong>
                  </div>
                ))}
              </div>

              {/* Fapshi payout float + queued withdrawals */}
              <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-[11px] font-bold text-[#2D151E]">
                    {txText('Fapshi Payout Account', 'Compte Payout Fapshi')}
                  </p>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    {(payoutQueue?.floatCfa || 0).toLocaleString()} CFA
                  </span>
                </div>
                <p className="text-[10px] text-[#8A767E] leading-relaxed">
                  {txText(
                    'Live balance of your Fapshi payout service (GET /balance). Fund it in the Fapshi dashboard/app (transfer from collections or top up) — the app cannot move money between services. When a withdrawal is requested and this balance is short, it is marked PROCESSING (user is told up to 1 hour) and you are alerted. Once you fund Fapshi, queued payouts are sent automatically.',
                    'Solde en direct de votre service Fapshi payout (GET /balance). Alimentez-le depuis le tableau de bord Fapshi (transfert depuis collections ou recharge) — l’application ne peut pas transférer d’argent entre services. Lorsqu’un retrait est demandé et que ce solde est insuffisant, il est marqué EN COURS (l’utilisateur est informé d’un délai d’1 heure) et vous êtes alerté. Une fois Fapshi alimenté, les retraits en attente sont envoyés automatiquement.'
                  )}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCheckPayoutBalance()}
                    className="py-2 px-4 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer"
                  >
                    {txText('Refresh balance & send queued', 'Actualiser le solde et envoyer')}
                  </button>
                </div>
                {(payoutQueue?.queued || []).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[10px] font-bold text-[#8A767E]">
                      {txText('Queued withdrawals (processing)', 'Retraits en attente (en cours)')}
                    </p>
                    {payoutQueue!.queued.map((q) => (
                      <div key={q.id} className="flex items-center justify-between gap-2 text-[11px] border-b border-[#F2E7DF] pb-1 last:border-0">
                        <span className="text-[#2D151E] truncate">{q.recipientName || q.phone}</span>
                        <span className="font-bold text-amber-700 shrink-0">{q.netCfa.toLocaleString()} CFA</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent top-ups */}
              <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">
                  {txText('Recent top-ups', 'Dépôts récents')}
                </p>
                {financeData.topups.recent.length === 0 ? (
                  <p className="text-[10px] text-[#8A767E] text-center py-3">{txText('No top-ups yet.', 'Aucun dépôt pour le moment.')}</p>
                ) : (
                  financeData.topups.recent.slice(0, 20).map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-2 text-xs border-b border-[#F2E7DF] pb-1.5 last:border-0">
                      <div className="min-w-0">
                        <p className="font-bold text-[#2D151E] truncate">{row.userName || row.id}</p>
                        <p className="text-[10px] text-[#8A767E]">{new Date(row.createdAt).toLocaleString()} • {row.provider}</p>
                      </div>
                      <strong className="text-[#2D151E] shrink-0">{row.amountCfa.toLocaleString()} CFA</strong>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: DJANGI GROUPS OVERSIGHT */}
      {activeTab === 'djangi' && (
        <div className="space-y-3">
          <div className="bg-gradient-to-br from-[#FF4A70] to-[#FF874F] rounded-2xl p-4 text-white">
            <h4 className="text-sm font-black flex items-center gap-1.5"><PiggyBank size={16} />{txText('Djangi Groups', 'Groupes Djangi')}</h4>
            <p className="text-[10px] opacity-90 mt-1">{txText('Platform oversight of all personal contracts and groups. Financial rules and member savings cannot be altered here.', 'Supervision de tous les contrats et groupes. Les règles financières et l’épargne des membres ne peuvent pas être modifiées ici.')}</p>
          </div>

          {!djangiAdmin ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">{txText('Loading Djangi data…', 'Chargement des données Djangi…')}</div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(djangiAdmin.statuses || {}).map(([status, count]) => (
                  <div key={status} className="bg-white border border-[#EFE3DB] rounded-2xl p-3 text-center">
                    <p className="text-[10px] text-[#8A767E]">{status.replace('_', ' ')}</p>
                    <p className="text-lg font-black text-[#2D151E]">{count}</p>
                  </div>
                ))}
              </div>
              <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">{txText('Groups', 'Groupes')} ({djangiAdmin.groups.length})</p>
                {djangiAdmin.groups.length === 0 && <p className="text-[10px] text-[#8A767E]">{txText('No groups yet.', 'Aucun groupe.')}</p>}
                {djangiAdmin.groups.map((g) => (
                  <div key={g.id} className="border-b border-[#F2E7DF] pb-2 last:border-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0"><p className="text-xs font-bold text-[#2D151E] truncate">{g.name}</p><p className="text-[10px] text-[#8A767E]">{g.type} · {g.shareCode} · {formatMoney(g.totalCollectedCfa, currentUser)}</p></div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] text-[#2D151E] shrink-0">{g.status.replace('_', ' ')}</span>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {g.status !== 'suspended' && <button type="button" onClick={() => handleDjangiStatus(g.id, 'suspend')} className="py-1 px-2.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold cursor-pointer">{txText('Suspend', 'Suspendre')}</button>}
                      {g.status !== 'terminated' && <button type="button" onClick={() => handleDjangiStatus(g.id, 'terminate')} className="py-1 px-2.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold cursor-pointer">{txText('Terminate', 'Résilier')}</button>}
                    </div>
                  </div>
                ))}
              </div>
              {djangiAdmin.failedPayouts.length > 0 && (
                <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                  <p className="text-[11px] font-bold text-rose-700">{txText('Failed payouts', 'Paiements échoués')}</p>
                  {djangiAdmin.failedPayouts.map((p: any) => (
                    <p key={p.id} className="text-[10px] text-[#5C454F]">{formatMoney(p.amount_cfa, currentUser)} · {p.created_at}</p>
                  ))}
                </div>
              )}
              <div className="bg-white border border-[#EFE3DB] rounded-2xl p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">{txText('Audit log', 'Journal d’audit')}</p>
                {djangiAdmin.audit.length === 0 && <p className="text-[10px] text-[#8A767E]">{txText('No administrative actions yet.', 'Aucune action administrative.')}</p>}
                {djangiAdmin.audit.slice(0, 20).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 text-[10px] border-b border-[#F2E7DF] pb-1 last:border-0">
                    <span className="text-[#2D151E]">{a.action} · {a.detail || '—'}</span>
                    <span className="text-[#8A767E] shrink-0">{new Date(a.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: KYC VERIFICATION REVIEW QUEUE */}
      {activeTab === 'kyc' && (
        <div className="space-y-3">
          {kycSubmissions.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              {txText(
                'No KYC submissions yet. New submissions will appear here for review.',
                'Aucune soumission KYC pour le moment. Les nouvelles soumissions apparaîtront ici pour vérification.'
              )}
            </div>
          ) : (
            kycSubmissions.map((sub) => (
              <div key={sub.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#2D151E]">{sub.userName}</h4>
                    <p className="text-[11px] text-[#8A767E]">
                      {txText('Document:', 'Document :')} {sub.documentType.replace('_', ' ')} • {txText('Submitted', 'Soumis le')} {new Date(sub.submittedAt).toLocaleString()}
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
                    <span className="text-[10px] font-bold text-[#8A767E] block mb-1">{txText('1. Front ID', '1. Recto ID')}</span>
                    <button type="button" onClick={() => openKycLightbox(sub, sub.frontPhotoUrl)} className="relative block w-full cursor-zoom-in" title={txText('Tap to enlarge', 'Appuyer pour agrandir')}>
                      <img src={sub.frontPhotoUrl} alt="Front" className="w-full h-24 object-cover rounded-xl border border-[#E5D7CE]" />
                      <span className="absolute bottom-1 right-1 p-1 rounded-full bg-black/50 text-white"><ZoomIn size={11} /></span>
                    </button>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-[#8A767E] block mb-1">{txText('2. Back ID', '2. Verso ID')}</span>
                    <button type="button" onClick={() => openKycLightbox(sub, sub.backPhotoUrl)} className="relative block w-full cursor-zoom-in" title={txText('Tap to enlarge', 'Appuyer pour agrandir')}>
                      <img src={sub.backPhotoUrl} alt="Back" className="w-full h-24 object-cover rounded-xl border border-[#E5D7CE]" />
                      <span className="absolute bottom-1 right-1 p-1 rounded-full bg-black/50 text-white"><ZoomIn size={11} /></span>
                    </button>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-[#8A767E] block mb-1">{txText('3. Selfie + ID', '3. Selfie + ID')}</span>
                    <button type="button" onClick={() => openKycLightbox(sub, sub.selfieWithDocUrl)} className="relative block w-full cursor-zoom-in" title={txText('Tap to enlarge', 'Appuyer pour agrandir')}>
                      <img src={sub.selfieWithDocUrl} alt="Selfie" className="w-full h-24 object-cover rounded-xl border border-[#E5D7CE]" />
                      <span className="absolute bottom-1 right-1 p-1 rounded-full bg-black/50 text-white"><ZoomIn size={11} /></span>
                    </button>
                  </div>
                </div>

                {sub.status === 'pending' && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFE3DB]">
                    <button
                      type="button"
                      onClick={() => setInspectingKYC(sub)}
                      className="py-1.5 px-3 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      {txText('Reject', 'Rejeter')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewKYC(sub.id, true)}
                      className="py-1.5 px-4 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      {txText('Approve & Verify', 'Approuver & Vérifier')}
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
          {serverDisputes.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#8A767E]">
                {txText('Server Escrow Disputes', 'Litiges Séquestre Serveur')} ({serverDisputes.length})
              </h4>
              {serverDisputes.map((dispute) => (
                <div key={dispute.id} className="bg-white border border-rose-200 rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                        {txText('ESCROW DISPUTE', 'LITIGE SÉQUESTRE')}
                      </span>
                      <h4 className="text-sm font-extrabold text-[#2D151E] mt-1 truncate">{dispute.title}</h4>
                      <p className="text-[11px] text-[#8A767E]">
                        {dispute.clientName} ({txText('Client', 'Client')}) vs {dispute.workerName} ({txText('Worker', 'Prestataire')})
                      </p>
                      <p className="text-xs text-rose-700 mt-1">
                        {txText('Opened by', 'Ouvert par')} {dispute.openedByName}: {dispute.reason}
                      </p>
                      <p className="text-[11px] text-[#8A767E] mt-0.5">
                        {txText('Remaining in escrow:', 'Reste en séquestre :')} {dispute.remainingCfa.toLocaleString()} CFA
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] font-bold text-[#8A767E]">
                      {txText('Release to provider (CFA):', 'Libérer au prestataire (CFA) :')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={dispute.remainingCfa}
                      value={disputeReleaseById[dispute.id] ?? String(dispute.remainingCfa)}
                      onChange={(e) => setDisputeReleaseById((prev) => ({ ...prev, [dispute.id]: e.target.value }))}
                      className="w-28 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => void handleResolveServerDispute(dispute)}
                      className="py-1.5 px-3.5 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {txText('Resolve Dispute', 'Résoudre le litige')}
                    </button>
                    <span className="text-[10px] text-[#8A767E]">
                      {txText('The rest is refunded to the client.', 'Le reste est remboursé au client.')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          {disputedEscrows.length === 0 && disputedRides.length === 0 && serverDisputes.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              {txText('No active Escrow or Travel disputes awaiting arbitration.', 'Aucun litige de séquestre ou de trajet en attente.')}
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
                          {txText('ESCROW DISPUTE', 'LITIGE SÉQUESTRE')}
                        </span>
                        <h4 className="text-sm font-extrabold text-[#2D151E] mt-1">{esc.title}</h4>
                        <p className="text-[11px] text-[#8A767E]">
                          {esc.clientName} ({txText('Client', 'Client')}) vs {esc.workerName} ({txText('Worker', 'Prestataire')}) • {(esc.lockedCfa ?? (esc.lockedSparks || 0) * 500).toLocaleString()} CFA
                        </p>
                        {esc.disputeReason && (
                          <p className="text-xs text-rose-700 mt-1">{txText('Reason:', 'Motif :')} {esc.disputeReason}</p>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{txText('Worker Share:', 'Part Prestataire :')} {pct}%</span>
                        <span>{txText('Client Refund:', 'Remboursement Client :')} {100 - pct}%</span>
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
                      {txText('Settle Split & Close Dispute', 'Régler & Clôturer')}
                    </button>
                  </div>
                );
              })}

              {disputedRides.map((bk) => {
                const pct = splitPercentById[bk.id] ?? 50;
                return (
                  <div key={bk.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                      {txText('TRAVEL DISPUTE', 'LITIGE TRAJET')}
                    </span>
                    <h4 className="text-sm font-extrabold text-[#2D151E]">
                      {txText('Booking', 'Réservation')} {bk.boardingCode} • {(bk.escrowCfa ?? (bk.escrowSparks || 0) * 500).toLocaleString()} CFA
                    </h4>
                    <p className="text-xs text-rose-700">{txText('Reason:', 'Motif :')} {bk.disputeReason || txText('Disputed trip', 'Trajet contesté')}</p>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{txText('Driver Share:', 'Part Chauffeur :')} {pct}%</span>
                        <span>{txText('Passenger Refund:', 'Remboursement Passager :')} {100 - pct}%</span>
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
                      {txText('Settle Travel Dispute', 'Régler le Litige')}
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
                  <span>{txText('Suspended — Awaiting Admin Action', 'Suspendu — En attente d’action admin')} ({totalSuspendedCount})</span>
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('voice_reports')}
                  className="text-[11px] font-bold text-[#FF4A70] hover:underline cursor-pointer"
                >
                  {txText('Open Suspension Queue →', 'Ouvrir File Suspensions →')}
                </button>
              </div>
              <p className="text-[11px] text-amber-800">
                {txText(
                  `${suspendedUsers.length} user(s) and ${suspendedPages.length} social page(s) are suspended and awaiting reinstate or permanent ban.`,
                  `${suspendedUsers.length} membre(s) et ${suspendedPages.length} page(s) suspendus en attente de réactivation ou bannissement.`
                )}
              </p>
            </div>
          )}

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A767E]" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={txText('Search users by name, @username, email, or Wallet ID...', 'Rechercher par nom, @pseudo, e-mail ou ID Portefeuille...')}
              className="w-full pl-9 pr-3 py-2.5 bg-white border border-[#E5D7CE] rounded-2xl text-xs text-[#2D151E]"
            />
          </div>

          {filteredUsers.map((u) => {
            const uKyc = kycSubmissions.find((k) => k.userId === u.id);
            return (
              <div key={u.id} className="bg-white border border-[#EFE3DB] p-4 rounded-3xl space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setViewingProfile(u)}
                      title={txText('View profile', 'Voir le profil')}
                      className="shrink-0 cursor-pointer"
                    >
                      <img
                        src={u.profilePicture}
                        alt={u.displayName}
                        className="w-11 h-11 rounded-2xl object-cover hover:ring-2 hover:ring-[#FF4A70] transition"
                      />
                    </button>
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
                      <MessageSquare size={11} /> {txText('Message', 'Message')}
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
                      {txText('Reports', 'Signalements')} ({reports.filter((r) => r.targetUserId === u.id).length})
                    </button>
                    {isSuperAdmin && u.id !== currentUser.id && (
                      <>
                        <button
                          type="button"
                          disabled={assigningUserId === u.id}
                          onClick={() => void handleAssignService(u, 'canApproveWallets', !u.canApproveWallets)}
                          className={`py-1 px-2.5 rounded-full text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                            u.canApproveWallets ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                          }`}
                        >
                          {u.canApproveWallets ? txText('Approver ✓', 'Validateur ✓') : txText('Make Approver', 'Nommer Validateur')}
                        </button>
                        <button
                          type="button"
                          disabled={assigningUserId === u.id}
                          onClick={() => void handleAssignService(u, 'canSendBroadcasts', !u.canSendBroadcasts)}
                          className={`py-1 px-2.5 rounded-full text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                            u.canSendBroadcasts ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                          }`}
                        >
                          {u.canSendBroadcasts ? txText('Broadcast ✓', 'Annonce ✓') : txText('Delegate Broadcast', 'Déléguer Annonces')}
                        </button>
                        <button
                          type="button"
                          disabled={assigningUserId === u.id}
                          onClick={() => void handleAssignService(u, 'canReviewKyc', !u.canReviewKyc)}
                          className={`py-1 px-2.5 rounded-full text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                            u.canReviewKyc ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                          }`}
                        >
                          {u.canReviewKyc ? txText('KYC ✓', 'KYC ✓') : txText('Delegate KYC', 'Déléguer KYC')}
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
                          {u.status === 'active' ? txText('Suspend', 'Suspendre') : txText('Reinstate', 'Réactiver')}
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
                          {u.status === 'banned' ? txText('Unban', 'Débannir') : txText('Ban', 'Bannir')}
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
                  <MessageSquare size={15} className="text-[#FF4A70]" /> {txText('First-Time Customer Welcome Message', 'Message de Bienvenue Nouveau Membre')}
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  {txText(
                    'Automatically sent to every newly registered user in their Support Chat & Notifications.',
                    'Envoyé automatiquement à chaque nouvel inscrit dans son Chat Support & Notifications.'
                  )}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#2D151E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={welcomeConfig.enabled}
                  onChange={(e) => setWelcomeConfigState({ ...welcomeConfig, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#FF4A70]"
                />
                <span>{txText('Active', 'Actif')}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase text-[#8A767E]">{txText('English Welcome Title & Body', 'Titre & Texte Anglais')}</label>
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
                <label className="text-[10px] font-bold uppercase text-[#8A767E]">{txText('French Welcome Title & Body', 'Titre & Texte Français')}</label>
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
              <Save size={13} /> {txText('Save First-Time Welcome Message', 'Enregistrer Message de Bienvenue')}
            </button>
          </form>

          <form onSubmit={handleSendBroadcast} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
              <Radio size={15} className="text-[#FF4A70]" /> {txText('Send Pop-Up Broadcast Announcement', 'Envoyer une Annonce Pop-Up')}
            </h3>
            <input
              type="text"
              required
              value={broadcastForm.title}
              onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
              placeholder={txText('Announcement Title', 'Titre de l’annonce')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <textarea
              rows={3}
              required
              value={broadcastForm.message}
              onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
              placeholder={txText('System-wide or town-targeted announcement message...', 'Message d’annonce global ou ciblé par ville...')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={broadcastForm.targetTown}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, targetTown: e.target.value })}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
              >
                <option value="All">{txText('All Towns (System-Wide)', 'Toutes les Villes (Global)')}</option>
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
                <option value={6}>{txText('Expires in 6 hours', 'Expire dans 6 heures')}</option>
                <option value={24}>{txText('Expires in 24 hours', 'Expire dans 24 heures')}</option>
                <option value={72}>{txText('Expires in 3 days', 'Expire dans 3 jours')}</option>
              </select>
            </div>
            <button type="submit" className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer">
              {txText('Publish Pop-Up Broadcast', 'Publier l’Annonce Pop-Up')}
            </button>
          </form>

          {broadcasts.map((b) => {
            const expired = new Date(b.expiresAt).getTime() <= Date.now();
            return (
              <div key={b.id} className="bg-white border border-[#EFE3DB] rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-[#2D151E]">{b.title}</h4>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${expired ? 'bg-gray-100 text-gray-500' : 'bg-emerald-100 text-emerald-700'}`}>
                    {expired ? txText('Expired', 'Expiré') : txText('Active', 'Actif')} • {b.readByUserIds.length} {txText('read', 'lus')}
                  </span>
                </div>
                <p className="text-xs text-[#8A767E]">{b.message}</p>
                <p className="text-[10px] text-[#8A767E]">
                  {txText('Target:', 'Cible :')} {b.targetTown} • {txText('By', 'Par')} {b.senderName} • {txText('Expires', 'Expire')} {new Date(b.expiresAt).toLocaleString()}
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
            <span className="text-xs text-[#8A767E]">{txText('Targeted Local Sponsored Ads', 'Publicités Locales Ciblées')}</span>
            <button
              type="button"
              onClick={() => setIsCreatingAd(true)}
              className="py-1.5 px-3.5 rounded-full bg-[#FF4A70] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} /> {txText('Create Ad', 'Créer Pub')}
            </button>
          </div>

          {isCreatingAd && (
            <form onSubmit={handleCreateAd} className="bg-white border border-[#EFE3DB] p-4 rounded-3xl space-y-3">
              <input
                type="text"
                required
                value={newAd.title}
                onChange={(e) => setNewAd({ ...newAd, title: e.target.value })}
                placeholder={txText('Ad Title', 'Titre de la publicité')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs"
              />
              <textarea
                rows={2}
                value={newAd.description}
                onChange={(e) => setNewAd({ ...newAd, description: e.target.value })}
                placeholder={txText('Ad Description', 'Description de la publicité')}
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
                  {txText('Cancel', 'Annuler')}
                </button>
                <button type="submit" className="flex-1 py-2 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer">
                  {txText('Schedule Ad', 'Programmer Pub')}
                </button>
              </div>
            </form>
          )}

          {ads.map((ad) => (
            <div key={ad.id} className="bg-white border border-[#EFE3DB] p-4 rounded-2xl flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-extrabold text-[#2D151E]">{ad.title}</h4>
                <p className="text-[11px] text-[#8A767E]">
                  {txText('Towns:', 'Villes :')} {ad.targetTowns.join(', ')} • {ad.impressions} {txText('views', 'vues')} • {ad.clicks} {txText('clicks', 'clics')}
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
                {ad.active ? txText('Pause', 'Mettre en pause') : txText('Activate', 'Activer')}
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
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-xs font-black text-amber-900 flex items-center gap-1.5 uppercase tracking-wide">
                  <AlertTriangle size={14} className="text-amber-600" />
                  <span>{txText('Suspended — Awaiting Admin Action', 'Suspendu — En attente d’action')} ({totalSuspendedCount})</span>
                </h3>
                <span className="text-[10px] font-bold text-amber-800">
                  {txText('Auto-triggered after >8 unique reports or manual suspension', 'Déclenchement auto après >8 signalements uniques ou suspension manuelle')}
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
                          {txText('User:', 'Membre :')} {su.displayName} {su.username && `(@${su.username})`}
                        </p>
                        <p className="text-[10px] text-[#8A767E]">
                          {distinctReporters} {txText('distinct reporter(s)', 'signaleur(s) unique(s)')} ·{' '}
                          {su.suspensionReason || txText('Suspended awaiting admin action', 'Suspendu en attente admin')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          storage.setUserAccountStatus(su.id, 'active', currentUser, 'Reinstated by admin after review');
                          setBanner({ type: 'success', message: txText(`Reinstated user ${su.displayName}.`, `${su.displayName} réactivé.`) });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {txText('Reinstate', 'Réactiver')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storage.setUserAccountStatus(su.id, 'banned', currentUser, 'Permanently banned by admin after review');
                          setBanner({ type: 'success', message: txText(`Permanently banned ${su.displayName}.`, `${su.displayName} banni définitivement.`) });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {txText('Ban Permanently', 'Bannir définitivement')}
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
                          {txText('Social Page:', 'Page Sociale :')} {sp.name} (@{sp.handle})
                        </p>
                        <p className="text-[10px] text-[#8A767E]">
                          {distinctReporters} {txText('distinct reporter(s)', 'signaleur(s)')} · {txText('Owner:', 'Propriétaire :')} {sp.ownerName} ·{' '}
                          {sp.suspensionReason || txText('Suspended awaiting admin action', 'Suspendue en attente')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          storage.setSocialPageStatus(sp.id, 'active', currentUser, 'Page reinstated by admin after review');
                          setBanner({ type: 'success', message: txText(`Reinstated page ${sp.name}.`, `Page ${sp.name} réactivée.`) });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {txText('Reinstate Page', 'Réactiver Page')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          storage.setSocialPageStatus(sp.id, 'banned', currentUser, 'Page permanently banned by admin');
                          setBanner({ type: 'success', message: txText(`Permanently banned page ${sp.name}.`, `Page ${sp.name} bannie définitivement.`) });
                          refreshAll();
                        }}
                        className="py-1.5 px-3 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        {txText('Ban Page', 'Bannir Page')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {reports.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              {txText('No moderation reports submitted.', 'Aucun signalement soumis.')}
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
                          {isPageReport ? txText('Social Page Report', 'Signalement Page') : txText('User / Voice Report', 'Signalement Membre / Audio')}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] text-[#8A767E] border border-[#E5D7CE]">
                          {report.category}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-[#2D151E]">{report.targetUserName}</h4>
                      <p className="text-xs text-[#8A767E] mt-0.5">{report.details || report.reason}</p>
                      <p className="text-[10px] text-[#8A767E] mt-1">
                        {txText('Reported by:', 'Signalé par :')} {report.reporterName || report.reporterId} • {new Date(report.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] uppercase">
                      {report.status}
                    </span>
                  </div>

                  {report.evidencePhotos && report.evidencePhotos.length > 0 && (
                    <div>
                      <span className="text-[10px] font-bold text-[#8A767E] block mb-1.5">
                        {txText('Uploaded Evidence', 'Preuves jointes')} ({report.evidencePhotos.length})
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
                        {txText('Dismiss', 'Rejeter')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(report, 'resolved_ban')}
                        className="py-1.5 px-3.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {isPageReport ? txText('Ban Page', 'Bannir Page') : txText('Ban User', 'Bannir Membre')}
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
              <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('User Support Inbox', 'Boîte Support Membres')}</h3>
              <p className="text-[11px] text-[#8A767E]">
                {txText('Reply with text, pictures, or voice notes directly to members.', 'Répondez par texte, photo ou note vocale directement aux membres.')}
              </p>
            </div>
          </div>

          {supportThreads.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
              {txText('No support conversations yet. You can also click Message on any user in the Users tab.', 'Aucune conversation support pour l’instant.')}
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
                        {thread.lastMessage.text || (thread.lastMessage.isVoiceNote ? txText('Voice note', 'Note vocale') : txText('Photo message', 'Photo'))}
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
                    <MessageSquare size={13} /> {txText('Reply', 'Répondre')}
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
              <span>{txText('Real-Time Active Users (90s Heartbeat):', 'Membres Actifs en Temps Réel (90s) :')} {analytics.activeUsersLast90s.length}</span>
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
            <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('Page Traffic & Visit Duration', 'Trafic & Durée par Page')}</h3>
            <div className="space-y-2">
              {analytics.pageTraffic.map((stat) => {
                const avg = stat.visits > 0 ? Math.round(stat.totalDurationSeconds / stat.visits) : 0;
                return (
                  <div key={stat.page} className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF4F0] text-xs">
                    <span className="font-bold text-[#2D151E] uppercase">{stat.page}</span>
                    <span className="text-[#8A767E]">
                      {stat.visits} {txText('visits', 'visites')} • {txText('Avg', 'Moy')} {avg}s / {txText('visit', 'visite')}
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

      {/* MODAL: WITHDRAWAL PAYOUT CONFIRMATION */}
      {approvingWithdrawalModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmApproveWithdrawal} className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('Confirm Payout Dispatch', 'Confirmer le Paiement')}</h3>
            <p className="text-xs text-[#8A767E]">
              {txText(
                `Enter Transfer Reference for ${approvingWithdrawalModal.tx.cfaAmount.toLocaleString()} CFA to ${approvingWithdrawalModal.tx.momoNumber}:`,
                `Saisissez la référence de transfert pour ${approvingWithdrawalModal.tx.cfaAmount.toLocaleString()} CFA vers ${approvingWithdrawalModal.tx.momoNumber} :`
              )}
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
                {txText('Cancel', 'Annuler')}
              </button>
              <button type="submit" className="py-2 px-4 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer">
                {txText('Confirm & Mark Sent', 'Confirmer l’Envoi')}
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
              <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('KYC Inspection:', 'Inspection KYC :')} {inspectingKYC.userName}</h3>
              <button type="button" onClick={() => setInspectingKYC(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" onClick={() => openKycLightbox(inspectingKYC, inspectingKYC.frontPhotoUrl)} className="relative block w-full cursor-zoom-in" title={txText('Tap to enlarge', 'Appuyer pour agrandir')}>
                <img src={inspectingKYC.frontPhotoUrl} alt="Front" className="w-full h-24 object-cover rounded-xl" />
                <span className="absolute bottom-1 right-1 p-1 rounded-full bg-black/50 text-white"><ZoomIn size={11} /></span>
              </button>
              <button type="button" onClick={() => openKycLightbox(inspectingKYC, inspectingKYC.backPhotoUrl)} className="relative block w-full cursor-zoom-in" title={txText('Tap to enlarge', 'Appuyer pour agrandir')}>
                <img src={inspectingKYC.backPhotoUrl} alt="Back" className="w-full h-24 object-cover rounded-xl" />
                <span className="absolute bottom-1 right-1 p-1 rounded-full bg-black/50 text-white"><ZoomIn size={11} /></span>
              </button>
              <button type="button" onClick={() => openKycLightbox(inspectingKYC, inspectingKYC.selfieWithDocUrl)} className="relative block w-full cursor-zoom-in" title={txText('Tap to enlarge', 'Appuyer pour agrandir')}>
                <img src={inspectingKYC.selfieWithDocUrl} alt="Selfie" className="w-full h-24 object-cover rounded-xl" />
                <span className="absolute bottom-1 right-1 p-1 rounded-full bg-black/50 text-white"><ZoomIn size={11} /></span>
              </button>
            </div>
            {inspectingKYC.status === 'pending' && (
              <>
                <input
                  type="text"
                  value={kycRejectReason}
                  onChange={(e) => setKycRejectReason(e.target.value)}
                  placeholder={txText('Rejection reason (if rejecting)...', 'Motif du rejet (si rejet)...')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewKYC(inspectingKYC.id, false)}
                    className="py-2 px-3.5 rounded-full bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {txText('Confirm Reject', 'Confirmer le Rejet')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewKYC(inspectingKYC.id, true)}
                    className="py-2 px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {txText('Approve KYC', 'Approuver KYC')}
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
                {txText('Report History:', 'Historique des Signalements :')} {historyUser.displayName}
              </h3>
              <button type="button" onClick={() => setHistoryUser(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-2">
              {reports.filter((r) => r.targetUserId === historyUser.id).length === 0 ? (
                <p className="text-xs text-[#8A767E]">{txText('Clean record — 0 moderation reports.', 'Dossier propre — 0 signalement.')}</p>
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
              <span className="text-xs font-bold">{txText('Screenshot Proof', 'Preuve de paiement')}</span>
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
              <h3 className="text-sm font-bold text-[#2D151E]">{txText('Provide Rejection / Refund Reason', 'Motif du rejet / remboursement')}</h3>
            </div>
            <textarea
              rows={3}
              value={rejectingTx.reason}
              onChange={(e) => setRejectingTx({ ...rejectingTx, reason: e.target.value })}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectingTx(null)} className="py-2 px-3 rounded-full bg-[#FAF4F0] text-xs font-bold cursor-pointer">
                {txText('Cancel', 'Annuler')}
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
                {txText('Confirm', 'Confirmer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KYC LIGHTBOX (WhatsApp-style full-screen image viewer) */}
      {kycLightbox && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex flex-col"
          onClick={() => setKycLightbox(null)}
        >
          <div className="flex items-center justify-between px-4 py-3 text-white shrink-0">
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                {kycLightbox.images[kycLightbox.index]?.label}
              </p>
              <p className="text-[10px] text-white/60">
                {kycLightbox.index + 1} / {kycLightbox.images.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setKycLightbox(null)}
              aria-label={txText('Close', 'Fermer')}
              className="p-2 rounded-full bg-white/10 cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          </div>

          <div className="relative flex-1 flex items-center justify-center px-2 pb-4 min-h-0" onClick={(e) => e.stopPropagation()}>
            {kycLightbox.images.length > 1 && (
              <button
                type="button"
                aria-label={txText('Previous image', 'Image précédente')}
                onClick={() =>
                  setKycLightbox((prev) =>
                    prev
                      ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length }
                      : prev
                  )
                }
                className="absolute left-2 z-10 p-2.5 rounded-full bg-white/15 text-white cursor-pointer"
              >
                <ChevronLeft size={22} />
              </button>
            )}
            <img
              src={kycLightbox.images[kycLightbox.index]?.url}
              alt={kycLightbox.images[kycLightbox.index]?.label}
              className="max-w-full max-h-[78vh] object-contain rounded-xl"
            />
            {kycLightbox.images.length > 1 && (
              <button
                type="button"
                aria-label={txText('Next image', 'Image suivante')}
                onClick={() =>
                  setKycLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : prev
                  )
                }
                className="absolute right-2 z-10 p-2.5 rounded-full bg-white/15 text-white cursor-pointer"
              >
                <ChevronRight size={22} />
              </button>
            )}
          </div>

          {kycLightbox.images.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pb-4 shrink-0" onClick={(e) => e.stopPropagation()}>
              {kycLightbox.images.map((image, index) => (
                <button
                  key={image.url}
                  type="button"
                  aria-label={image.label}
                  onClick={() => setKycLightbox({ ...kycLightbox, index })}
                  className={`w-2 h-2 rounded-full cursor-pointer ${
                    index === kycLightbox.index ? 'bg-white' : 'bg-white/35'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {viewingProfile && (
        <ProfileDetailModal user={viewingProfile} onClose={() => setViewingProfile(null)} />
      )}

      {evidencePhotoPreview && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setEvidencePhotoPreview(null)}>
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="p-3.5 flex justify-between items-center border-b border-[#EFE3DB]">
              <span className="text-xs font-bold text-[#2D151E]">{txText('Report Evidence', 'Preuve du Signalement')}</span>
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
