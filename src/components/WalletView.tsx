import React, { useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  WalletTransaction,
  EscrowContract,
  EscrowPlan,
  SavingsVault,
  JointSavingsVault,
  JointSavingsContractMode,
  AllowanceScheduleType
} from '../types';
import { storage } from '../utils/storage';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { useTranslation } from '../utils/i18n';
import { EscrowConfirmModal } from './EscrowConfirmModal';
import {
  cfaToLocalAmount,
  formatMoney,
  getCurrencyMeta,
  isCameroonUser,
  localToCfaAmount
} from '../utils/currency';
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeft,
  Send,
  Download,
  CheckCircle2,
  ShieldCheck,
  Copy,
  Check,
  AlertCircle,
  Plus,
  Upload,
  Image as ImageIcon,
  X,
  Info,
  Lock,
  PiggyBank,
  Users,
  Scale,
  Crown,
  MapPin,
  Search,
  Gift,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Bell,
  BellOff,
  Wallet,
  Settings,
  UserPlus,
  Smartphone,
  ExternalLink,
  Loader2,
  History
} from 'lucide-react';

interface MemberLookupInputProps {
  value: string;
  onChange: (value: string) => void;
  currentUserId: string;
  placeholder: string;
  required?: boolean;
  label?: string;
  lang?: 'en' | 'fr';
}

const resolveMemberFromQuery = (query: string, currentUserId: string): UserProfile | undefined => {
  const trimmed = query.trim();
  if (!trimmed) return undefined;
  const byUsernameOrWallet = storage.findUserByUsernameOrWallet(trimmed);
  if (byUsernameOrWallet && byUsernameOrWallet.id !== currentUserId) {
    return byUsernameOrWallet;
  }
  const clean = trimmed.toLowerCase().replace(/^@/, '');
  return storage.getUsers().find(
    (u) =>
      u.id !== currentUserId &&
      u.status === 'active' &&
      ((u.username || '').toLowerCase() === clean ||
        u.walletId.toLowerCase() === clean ||
        (u.email && u.email.toLowerCase() === clean) ||
        u.phoneNumber === trimmed ||
        u.displayName.toLowerCase() === clean ||
        u.fullName.toLowerCase() === clean)
  );
};

const MemberLookupInput: React.FC<MemberLookupInputProps> = ({
  value,
  onChange,
  currentUserId,
  placeholder,
  required,
  label,
  lang = 'en'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  const allCandidates = storage
    .getUsers()
    .filter((u) => u.id !== currentUserId && u.status === 'active');

  const q = value.trim().toLowerCase().replace(/^@/, '');
  const filteredMembers = !q
    ? allCandidates
    : allCandidates.filter((u) => {
        const uname = (u.username || '').toLowerCase();
        const dname = (u.displayName || '').toLowerCase();
        const fname = (u.fullName || '').toLowerCase();
        const wid = (u.walletId || '').toLowerCase();
        const town = (u.town || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        const phone = (u.phoneNumber || '').toLowerCase();
        return (
          uname.includes(q) ||
          dname.includes(q) ||
          fname.includes(q) ||
          wid.includes(q) ||
          town.includes(q) ||
          email.includes(q) ||
          phone.includes(q)
        );
      });

  const selectedMember = resolveMemberFromQuery(value, currentUserId);

  const handleSelectMember = (member: UserProfile) => {
    onChange(member.username ? `@${member.username}` : member.walletId);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label && (
        <label className="block text-[11px] font-bold text-[#8A767E]">{label}</label>
      )}

      <div className="relative">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A767E] pointer-events-none"
        />
        <input
          type="text"
          required={required}
          value={value}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full bg-[#FAF4F0] border border-[#E5D7CE] focus:border-[#FF4A70] focus:outline-none rounded-xl py-2.5 pl-8 pr-8 text-xs text-[#2D151E]"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setIsOpen(true);
            }}
            aria-label={lang === 'fr' ? 'Effacer' : 'Clear member'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A767E] hover:text-[#2D151E] cursor-pointer p-0.5"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-[#E5D7CE] rounded-2xl shadow-xl overflow-hidden">
          <div className="px-3 py-1.5 bg-[#FAF4F0] border-b border-[#EFE3DB] flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
            <span>
              {lang === 'fr' ? 'Choisir un membre' : 'Select Member'} ({filteredMembers.length})
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
            >
              {lang === 'fr' ? 'Fermer' : 'Close'}
            </button>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="p-3.5 text-center text-xs text-[#8A767E]">
              {lang === 'fr'
                ? `Aucun membre actif trouvé pour "${value.trim()}"`
                : `No active members match "${value.trim()}"`}
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-[#F5EAE3]">
              {filteredMembers.map((member) => {
                const isSelected = selectedMember?.id === member.id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => handleSelectMember(member)}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 transition cursor-pointer ${
                      isSelected ? 'bg-[#FF4A70]/10' : 'hover:bg-[#FAF4F0]'
                    }`}
                  >
                    {member.profilePicture ? (
                      <img
                        src={member.profilePicture}
                        alt={member.displayName}
                        className="w-9 h-9 rounded-full object-cover border border-[#E5D7CE] shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] font-extrabold text-xs flex items-center justify-center shrink-0">
                        {(member.displayName || member.fullName || 'U').charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-xs font-extrabold text-[#2D151E] truncate">
                          {member.fullName || member.displayName}
                        </span>
                        {member.kycStatus === 'approved' && (
                          <ShieldCheck size={12} className="text-sky-500 shrink-0" />
                        )}
                        {storage.hasVipAccess(member) && (
                          <Crown size={11} className="text-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-[#8A767E] truncate">
                        <span className="font-mono font-bold text-[#FF4A70]">
                          @{member.username || 'member'}
                        </span>
                        <span>•</span>
                        <span className="font-mono">{member.walletId}</span>
                        {member.town && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <MapPin size={9} />
                              {member.town}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] shrink-0">
                      {isSelected
                        ? lang === 'fr'
                          ? 'Sélectionné'
                          : 'Selected'
                        : lang === 'fr'
                        ? 'Choisir'
                        : 'Pick'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {selectedMember && !isOpen && (
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-emerald-50/70 border border-emerald-200">
          {selectedMember.profilePicture ? (
            <img
              src={selectedMember.profilePicture}
              alt={selectedMember.displayName}
              className="w-7 h-7 rounded-full object-cover border border-emerald-300 shrink-0"
            />
          ) : (
            <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[11px] flex items-center justify-center shrink-0">
              {selectedMember.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-extrabold text-[#2D151E] truncate">
              {selectedMember.fullName || selectedMember.displayName}
            </p>
            <p className="text-[10px] text-emerald-700 font-mono truncate">
              @{selectedMember.username} • {selectedMember.walletId} • {selectedMember.town}
            </p>
          </div>
          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
        </div>
      )}
    </div>
  );
};

const normalizePayoutPhoneInput = (value: string): string => {
  const digits = String(value || '').replace(/\D/g, '');
  if (/^6\d{8}$/.test(digits)) return digits;
  if (/^2376\d{8}$/.test(digits)) return digits.slice(3);
  if (/^002376\d{8}$/.test(digits)) return digits.slice(5);
  return '';
};

const payoutMediumToProvider = (medium: 'MTN' | 'ORANGE'): string => {
  return medium === 'MTN' ? 'mobile money' : 'orange money';
};

export type WalletTabType = 'overview' | 'buy' | 'send' | 'withdraw' | 'escrow' | 'savings' | 'allowances';

export interface ServerEscrowContract extends EscrowContract {
  latestProof?: { kind: string; note: string; mediaUrls: string[]; createdAt: string } | null;
  autoReleaseAt?: string | null;
  autoRefundAt?: string | null;
  hasOpenDispute?: boolean;
}

interface WalletViewProps {
  currentUser: UserProfile;
  onRefreshUser: () => void;
  onBack?: () => void;
  onOpenKYC?: () => void;
  onOpenDjangi?: () => void;
  initialTab?: WalletTabType;
}

export const WalletView: React.FC<WalletViewProps> = ({
  currentUser,
  onRefreshUser,
  onBack,
  onOpenKYC,
  onOpenDjangi,
  initialTab = 'overview'
}) => {
  const { lang } = useTranslation();
  const [activeTab, setActiveTab] = useState<WalletTabType>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [copiedWalletId, setCopiedWalletId] = useState(false);
  const [copiedBtc, setCopiedBtc] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');
  const [viewingScreenshot, setViewingScreenshot] = useState<string | null>(null);

  const isCameroon = isCameroonUser(currentUser);
  const isKYCApproved = currentUser.kycStatus === 'approved';
  const currencyMeta = getCurrencyMeta(currentUser);

  const intlConfig = storage.getIntlPaymentConfig();

  // Hosted mobile money wallet top-ups
  const [instantTopupCfaStr, setInstantTopupCfaStr] = useState<string>('2500');
  const instantTopupCfa = Math.max(0, Number(instantTopupCfaStr) || 0);
  const [fapshiConfigured, setFapshiConfigured] = useState<boolean | null>(null);
  const [fapshiCollectionActive, setFapshiCollectionActive] = useState(false);
  const [fapshiPayoutActive, setFapshiPayoutActive] = useState(false);
  const [fapshiLoading, setFapshiLoading] = useState(false);
  const [fapshiChecking, setFapshiChecking] = useState(false);
  const [fapshiError, setFapshiError] = useState<string | null>(null);
  const [walletAuthSession, setWalletAuthSession] = useState<{
    appUserId: string;
    walletId: string;
    email: string;
  } | null>(null);
  const [serverWalletSummary, setServerWalletSummary] = useState<{
    walletId: string;
    confirmedTopupsCfa: number;
    confirmedTopupCount: number;
    receivedTransfersCfa?: number;
    sentTransfersCfa?: number;
    withdrawnCfa?: number;
    withdrawnTodayCfa?: number;
    balanceCfa?: number;
    payouts?: Array<{
      payoutId: string;
      transId?: string;
      grossCfa: number;
      feeCfa: number;
      netCfa: number;
      phone: string;
      medium?: string;
      recipientName?: string;
      status: string;
      createdAt: string;
      confirmedAt?: string;
      failedAt?: string;
    }>;
    ledger: Array<{
      id: string;
      type: 'TOPUP';
      provider: string;
      reference: string;
      amountCfa: number;
      createdAt: string;
    }>;
    transfers?: Array<{
      id: string;
      kind: 'TRANSFER' | 'GIFT';
      direction: 'in' | 'out';
      amountCfa: number;
      senderId: string;
      senderWalletId: string;
      senderName?: string;
      recipientId: string;
      recipientWalletId: string;
      recipientName?: string;
      note?: string;
      createdAt: string;
    }>;
  } | null>(null);
  const [walletSummaryLoading, setWalletSummaryLoading] = useState(true);
  const [fapshiPendingTx, setFapshiPendingTx] = useState<{
    orderId: string;
    transId?: string;
    status: string;
    link?: string;
    amountCfa: number;
    createdAt?: string;
  } | null>(null);
  const [showTopupHistory, setShowTopupHistory] = useState(false);
  const [topupHistory, setTopupHistory] = useState<Array<{
    orderId: string;
    transId?: string;
    amountCfa: number;
    status: string;
    medium?: string;
    link?: string;
    createdAt: string;
    confirmedAt?: string;
  }>>([]);
  const [topupHistoryLoading, setTopupHistoryLoading] = useState(false);
  const [historyCheckingId, setHistoryCheckingId] = useState<string | null>(null);
  const [payoutHistory, setPayoutHistory] = useState<Array<{
    payoutId: string;
    transId?: string;
    grossCfa: number;
    feeCfa: number;
    netCfa: number;
    phone: string;
    medium?: string;
    recipientName?: string;
    status: string;
    providerMessage?: string;
    createdAt: string;
    confirmedAt?: string;
    failedAt?: string;
  }>>([]);
  const [payoutHistoryLoading, setPayoutHistoryLoading] = useState(false);
  const [payoutCheckingId, setPayoutCheckingId] = useState<string | null>(null);
  const walletAuthMatchesCurrentUser = walletAuthSession?.appUserId === currentUser.id;

  // International Manual Deposit Form State
  const [intlDeposit, setIntlDeposit] = useState({
    localAmountStr: String(cfaToLocalAmount(5000, currentUser)),
    senderRef: '',
    screenshotUrl: '',
    note: ''
  });
  const intlDepositLocalNum = parseFloat(intlDeposit.localAmountStr) || 0;

  // Send / Transfer Form State
  const [sendForm, setSendForm] = useState({
    recipientQuery: '',
    localAmountStr: String(cfaToLocalAmount(1000, currentUser)),
    note: ''
  });
  const sendLocalNum = parseFloat(sendForm.localAmountStr) || 0;

  // Withdraw Form State (Fapshi mobile money payout)
  const [withdrawForm, setWithdrawForm] = useState({
    localAmountStr: String(cfaToLocalAmount(2000, currentUser)),
    phone: currentUser.phoneNumber || '',
    phoneConfirm: currentUser.phoneNumber || '',
    medium: 'MTN' as 'MTN' | 'ORANGE',
    recipientName: ''
  });
  const withdrawLocalNum = parseFloat(withdrawForm.localAmountStr) || 0;

  // Escrow State
  const [escrowForm, setEscrowForm] = useState({
    workerQuery: '',
    title: '',
    localAmountStr: String(cfaToLocalAmount(5000, currentUser)),
    plan: 'full_hold' as EscrowPlan
  });
  const escrowLocalNum = parseFloat(escrowForm.localAmountStr) || 0;
  const [pendingEscrowConfirm, setPendingEscrowConfirm] = useState<{
    worker: UserProfile;
    title: string;
    totalCfa: number;
    plan: EscrowPlan;
    requestId: string;
  } | null>(null);
  const [serverEscrows, setServerEscrows] = useState<ServerEscrowContract[]>([]);
  const [proofForEscrow, setProofForEscrow] = useState<EscrowContract | null>(null);
  const [proofNote, setProofNote] = useState('');
  const [proofMediaUrls, setProofMediaUrls] = useState<string[]>([]);
  const [proofUploading, setProofUploading] = useState(false);
  const [changesEscrow, setChangesEscrow] = useState<EscrowContract | null>(null);
  const [changesNote, setChangesNote] = useState('');
  const [serverEscrowIds, setServerEscrowIds] = useState<string[]>([]);

  const refreshServerEscrows = async () => {
    try {
      const response = await fetch('/api/escrow', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data?.contracts)) return;
      const mapped: ServerEscrowContract[] = data.contracts.map((c: any) => ({
        id: c.id,
        clientId: c.clientId,
        clientName: c.clientName,
        workerId: c.workerId,
        workerName: c.workerName,
        workerWalletId: c.workerWalletId,
        title: c.title,
        totalSparks: Math.round((c.totalCfa || 0) / 500),
        releasedSparks: Math.round((c.releasedCfa || 0) / 500),
        lockedSparks: Math.round((c.lockedCfa || 0) / 500),
        totalCfa: c.totalCfa,
        releasedCfa: c.releasedCfa,
        lockedCfa: c.lockedCfa,
        plan: c.plan,
        status: c.status === 'released' ? 'completed' : c.status,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        latestProof: c.latestProof || null,
        autoReleaseAt: c.autoReleaseAt || null,
        autoRefundAt: c.autoRefundAt || null,
        hasOpenDispute: Boolean(c.hasOpenDispute)
      }));
      setServerEscrows(mapped);
      setServerEscrowIds(mapped.map((c) => c.id));
    } catch {
      // Keep local escrows when the server list is unavailable.
    }
  };
  const [partialReleaseStrById, setPartialReleaseStrById] = useState<Record<string, string>>({});
  const [disputingEscrow, setDisputingEscrow] = useState<EscrowContract | null>(null);
  const [escrowDisputeReason, setEscrowDisputeReason] = useState('');

  // Savings State
  const [savingsType, setSavingsType] = useState<'personal' | 'joint'>('personal');
  const [personalForm, setPersonalForm] = useState({
    title: '',
    targetLocalStr: String(cfaToLocalAmount(10000, currentUser)),
    targetDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  });
  const [jointForm, setJointForm] = useState({
    partnerQuery: '',
    extraPartnerQuery: '',
    title: '',
    targetLocalStr: String(cfaToLocalAmount(20000, currentUser)),
    targetDate: new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0],
    contractMode: 'all_agree' as JointSavingsContractMode,
    partnerPctStr: '10',
    extraPartnerPctStr: '10'
  });
  const [depositAmtLocalStrByVault, setDepositAmtLocalStrByVault] = useState<Record<string, string>>({});

  // Controlled Joint Savings States
  const [ctrlWithdrawAmtStrByVault, setCtrlWithdrawAmtStrByVault] = useState<Record<string, string>>({});
  const [ctrlWithdrawReasonByVault, setCtrlWithdrawReasonByVault] = useState<Record<string, string>>({});
  const [ctrlAdminOpenByVault, setCtrlAdminOpenByVault] = useState<Record<string, boolean>>({});
  const [addMemberQueryByVault, setAddMemberQueryByVault] = useState<Record<string, string>>({});
  const [addMemberPctStrByVault, setAddMemberPctStrByVault] = useState<Record<string, string>>({});
  const [editLimitsByVault, setEditLimitsByVault] = useState<Record<string, Record<string, string>>>({});
  const [editModeByVault, setEditModeByVault] = useState<Record<string, JointSavingsContractMode>>({});

  // Scheduled Allowances State
  const [allowanceTab, setAllowanceTab] = useState<'send' | 'received' | 'sent'>('received');
  const [allowanceForm, setAllowanceForm] = useState({
    recipientQuery: '',
    totalLocalStr: String(cfaToLocalAmount(10000, currentUser)),
    scheduleType: 'daily' as AllowanceScheduleType,
    perPeriodLocalStr: String(cfaToLocalAmount(1000, currentUser)),
    releaseDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    note: ''
  });
  const allowanceTotalLocalNum = parseFloat(allowanceForm.totalLocalStr) || 0;
  const allowancePerPeriodLocalNum = parseFloat(allowanceForm.perPeriodLocalStr) || 0;

  const [withdrawAllowanceAmtStrById, setWithdrawAllowanceAmtStrById] = useState<Record<string, string>>({});
  const [extraReqOpenById, setExtraReqOpenById] = useState<Record<string, boolean>>({});
  const [extraReqAmtStrById, setExtraReqAmtStrById] = useState<Record<string, string>>({});
  const [extraReqReasonById, setExtraReqReasonById] = useState<Record<string, string>>({});
  const [partialApproveStrByReqId, setPartialApproveStrByReqId] = useState<Record<string, string>>({});

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalBalanceCfa = storage.calculateCfaBalance(currentUser.id);
  const lockedEscrowCfa = storage.calculateLockedEscrowCfa(currentUser.id);
  const availableBalanceCfa = storage.calculateAvailableBalanceCfa(currentUser.id);
  const dailyWithdrawnCfa = storage.getDailyWithdrawnCfa(currentUser.id);
  const serverTransferIds = new Set((serverWalletSummary?.transfers || []).map((t) => t.id));
  const serverTopupTransactions: WalletTransaction[] = (serverWalletSummary?.ledger || []).map((entry) => ({
    id: entry.id,
    walletId: currentUser.walletId,
    userId: currentUser.id,
    transactionType: 'DEPOSIT',
    sparks: Math.round(entry.amountCfa / 500),
    cfaAmount: entry.amountCfa,
    reference: entry.reference,
    provider: entry.provider === 'FAPSHI' ? 'FAPSHI' : undefined,
    status: 'COMPLETED',
    note: lang === 'fr' ? 'Recharge Mobile Money' : 'Mobile Money Top-Up',
    createdAt: entry.createdAt
  }));
  const serverTransferTransactions: WalletTransaction[] = (serverWalletSummary?.transfers || []).map((tr) => ({
    id: tr.id,
    walletId: currentUser.walletId,
    userId: currentUser.id,
    transactionType: tr.kind === 'GIFT' ? 'GIFT' : 'TRANSFER',
    sparks: Math.round(tr.amountCfa / 500),
    cfaAmount: tr.amountCfa,
    senderId: tr.senderId,
    receiverId: tr.recipientId,
    senderWalletId: tr.senderWalletId,
    receiverWalletId: tr.recipientWalletId,
    reference: tr.id.slice(-8).toUpperCase(),
    provider: 'INTERNAL',
    status: 'COMPLETED',
    note: tr.direction === 'in'
      ? `${lang === 'fr' ? 'Reçu de' : 'Received from'} ${tr.senderName || tr.senderWalletId}${tr.note ? ` (${tr.note})` : ''}`
      : `${tr.kind === 'GIFT' ? (lang === 'fr' ? 'Cadeau envoyé à' : 'Gifted to') : (lang === 'fr' ? 'Envoyé à' : 'Sent to')} ${tr.recipientName || tr.recipientWalletId}${tr.note ? ` (${tr.note})` : ''}`,
    createdAt: tr.createdAt
  }));
  const localUserTransactions: WalletTransaction[] = storage
    .getTransactions()
    .filter(
      (tx) =>
        (tx.userId === currentUser.id || tx.senderId === currentUser.id || tx.receiverId === currentUser.id) &&
        !(tx.transactionType === 'DEPOSIT' && tx.provider === 'FAPSHI') &&
        !serverTransferIds.has(tx.id)
    );
  const transactions: WalletTransaction[] = [
    ...serverTopupTransactions,
    ...serverTransferTransactions,
    ...localUserTransactions
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const localEscrows = storage
    .getEscrows()
    .filter((e) => e.clientId === currentUser.id || e.workerId === currentUser.id);
  const escrows: ServerEscrowContract[] = [
    ...serverEscrows,
    ...localEscrows.filter((e) => !serverEscrowIds.includes(e.id))
  ];
  const personalVaults = storage
    .getSavingsVaults()
    .filter((v) => v.userId === currentUser.id);
  const jointVaults = storage
    .getJointSavingsVaults()
    .filter(
      (v) =>
        v.creatorId === currentUser.id ||
        v.partnerId === currentUser.id ||
        (v.memberIds && v.memberIds.includes(currentUser.id))
    );

  const allAllowances = storage.getAllowanceGifts();
  const receivedAllowances = allAllowances.filter((g) => g.recipientId === currentUser.id);
  const sentAllowances = allAllowances.filter((g) => g.gifterId === currentUser.id);

  const handleCopyWalletId = () => {
    navigator.clipboard.writeText(currentUser.walletId);
    setCopiedWalletId(true);
    setTimeout(() => setCopiedWalletId(false), 2000);
  };

  const handleCopyBtc = () => {
    navigator.clipboard.writeText(intlConfig.bitcoinAddressOrLink);
    setCopiedBtc(true);
    setTimeout(() => setCopiedBtc(false), 2000);
  };

  const handleIntlScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez importer une image valide (PNG, JPG, JPEG).'
            : 'Please upload a valid image file (PNG, JPG, JPEG).'
      });
      return;
    }
    void processAndUploadMediaFile(file).then((result) => {
      if (result) {
        setIntlDeposit((prev) => ({ ...prev, screenshotUrl: result }));
        setFeedback(null);
      }
    });
  };

  const fapshiRequestIds = useRef(new Map<number, string>());
  const payoutRequestIds = useRef(new Map<number, string>());
  const pendingRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastInitialAutoCheckOrderRef = useRef<string | null>(null);

  const refreshTopupHistory = async () => {
    setTopupHistoryLoading(true);
    try {
      const response = await fetch('/api/fapshi/orders/history', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data?.orders)) {
        setTopupHistory(data.orders);
      }
    } catch {
      // Keep previous top-up history if request fails.
    } finally {
      setTopupHistoryLoading(false);
    }
  };

  const refreshPayoutHistory = async () => {
    setPayoutHistoryLoading(true);
    try {
      const response = await fetch('/api/fapshi/payout/history', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data?.payouts)) {
        setPayoutHistory(data.payouts);
      }
    } catch {
      // Keep previous withdrawal history if request fails.
    } finally {
      setPayoutHistoryLoading(false);
    }
  };

  const handleCheckPayoutStatus = async (payoutId: string) => {
    setPayoutCheckingId(payoutId);
    try {
      const response = await fetch(`/api/fapshi/payout/status/${encodeURIComponent(payoutId)}`, {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 202) {
        setFeedback({
          type: 'error',
          message: data?.error || (lang === 'fr'
            ? 'Impossible de vérifier ce retrait pour le moment.'
            : 'Unable to check this withdrawal yet.')
        });
        return;
      }
      await Promise.allSettled([refreshPayoutHistory(), refreshServerWalletSummary()]);
    } catch {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Erreur réseau lors de la vérification du retrait.'
          : 'Network error while checking the withdrawal.'
      });
    } finally {
      setPayoutCheckingId(null);
    }
  };

  const refreshServerWalletSummary = async () => {
    const response = await fetch('/api/wallet/summary', {
      credentials: 'same-origin',
      cache: 'no-store'
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data?.walletId !== 'string' || !data.walletId) {
      throw new Error(data?.error || 'Unable to load your wallet summary.');
    }
    if (data.walletId !== currentUser.walletId) {
      storage.setCurrentUser({ ...currentUser, walletId: data.walletId });
    }
    storage.setServerWalletSummary(currentUser.id, data);
    setServerWalletSummary(data);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('judmispark_wallet_updated'));
    }
  };

  useEffect(() => {
    let active = true;
    setWalletSummaryLoading(true);
    setServerWalletSummary(null);
    fetch('/api/fapshi/config', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => response.json())
      .then((data) => {
        if (!active) return;
        setFapshiConfigured(data?.configured === true);
        setFapshiCollectionActive(data?.collectionEnabled === true);
        setFapshiPayoutActive(data?.payoutEnabled === true);
      })
      .catch(() => {
        if (active) {
          setFapshiConfigured(false);
          setFapshiCollectionActive(false);
          setFapshiPayoutActive(false);
        }
      });

    fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        const session = data?.authenticated && data?.session ? data.session : null;
        if (session?.appUserId !== currentUser.id) {
          setWalletAuthSession(null);
          setServerWalletSummary(null);
          setWalletSummaryLoading(false);
          return;
        }
        setWalletAuthSession(session);
        void refreshPayoutHistory();
        void refreshServerEscrows();
        const [pendingResponse, summaryResponse] = await Promise.all([
          fetch('/api/fapshi/orders/pending', {
            credentials: 'same-origin',
            cache: 'no-store'
          }),
          fetch('/api/wallet/summary', {
            credentials: 'same-origin',
            cache: 'no-store'
          })
        ]);
        const [pendingData, summaryData] = await Promise.all([
          pendingResponse.json().catch(() => ({})),
          summaryResponse.json().catch(() => ({}))
        ]);
        if (active && pendingResponse.ok && pendingData?.order?.orderId) {
          setFapshiPendingTx(pendingData.order);
        }
        if (active && summaryResponse.ok && typeof summaryData?.walletId === 'string' && summaryData.walletId) {
          if (summaryData.walletId !== currentUser.walletId) {
            storage.setCurrentUser({ ...currentUser, walletId: summaryData.walletId });
          }
          storage.setServerWalletSummary(currentUser.id, summaryData);
          setServerWalletSummary(summaryData);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('judmispark_wallet_updated'));
          }
        }
        if (active) setWalletSummaryLoading(false);
      })
      .catch(() => {
        if (active) {
          setWalletAuthSession(null);
          setServerWalletSummary(null);
          setWalletSummaryLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [currentUser.id, currentUser.walletId]);

  const clearFapshiRequestKey = (amount: number) => {
    fapshiRequestIds.current.delete(amount);
  };

  const clearPendingRetryTimer = () => {
    if (pendingRetryTimerRef.current) {
      clearTimeout(pendingRetryTimerRef.current);
      pendingRetryTimerRef.current = null;
    }
  };

  const verifyFapshiStatus = async (orderId: string, silent = false) => {
    if (!orderId || fapshiChecking || !walletAuthMatchesCurrentUser) return;
    setFapshiChecking(true);
    clearPendingRetryTimer();
    try {
      const res = await fetch(`/api/fapshi/status/${encodeURIComponent(orderId)}`, { credentials: 'same-origin', cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (res.status === 429) {
        const waitSec = Math.max(2, Number(data?.retryAfterSeconds) || 12);
        pendingRetryTimerRef.current = setTimeout(() => {
          void verifyFapshiStatus(orderId, true);
        }, waitSec * 1000);
        if (!silent) {
          setFapshiError(lang === 'fr'
            ? `Vérification en cours dans ${waitSec} secondes…`
            : `Checking again automatically in ${waitSec} seconds…`);
        }
        return;
      }
      if (!res.ok && res.status !== 202) {
        if (!silent) setFapshiError(data?.error || (lang === 'fr' ? 'Impossible de vérifier le statut du paiement.' : 'Unable to check payment status.'));
        return;
      }

      const nextStatus = String(data.status || 'PENDING').toUpperCase();
      if (nextStatus === 'SUCCESSFUL') {
        if (data.credited !== true || typeof data.transId !== 'string') {
          setFapshiError(lang === 'fr'
            ? 'Paiement confirmé, mise à jour du solde en cours. Vérifiez à nouveau dans un instant.'
            : 'Payment confirmed, updating your balance shortly. Please verify again in a moment.');
          return;
        }
        const confirmedAmount = Number(data.amountCfa);
        if (!Number.isSafeInteger(confirmedAmount) || confirmedAmount < 550) {
          setFapshiError(lang === 'fr' ? 'Montant de paiement invalide.' : 'Invalid confirmed payment amount.');
          return;
        }
        clearFapshiRequestKey(fapshiPendingTx?.amountCfa || confirmedAmount);
        setFapshiPendingTx(null);
        setFapshiError(null);
        try {
          await refreshServerWalletSummary();
          if (showTopupHistory) void refreshTopupHistory();
          onRefreshUser();
        } catch {
          setFapshiError(lang === 'fr'
            ? 'Le paiement a été confirmé, mais votre solde n’a pas pu être actualisé pour le moment.'
            : 'Payment was confirmed, but your balance could not be refreshed right now.');
        }
        setFeedback({
          type: 'success',
          message: lang === 'fr'
            ? `${confirmedAmount.toLocaleString()} CFA ajoutés à votre portefeuille !`
            : `${confirmedAmount.toLocaleString()} CFA added to your wallet!`
        });
        setActiveTab('overview');
        return;
      }

      if (nextStatus === 'FAILED' || nextStatus === 'EXPIRED') {
        // There is no "expired" outcome for users: an unsuccessful payment is
        // simply failed. Clear the pending card and show it in history instead.
        clearFapshiRequestKey(fapshiPendingTx?.amountCfa || instantTopupCfa);
        setFapshiPendingTx(null);
        setFapshiError(lang === 'fr'
          ? 'Le paiement a échoué ou a été annulé. Consultez l’historique des transactions.'
          : 'Payment failed or was canceled. See your transaction history.');
        setShowTopupHistory(true);
        void refreshTopupHistory();
        void refreshServerWalletSummary().catch(() => undefined);
        return;
      }

      if (nextStatus === 'REVIEW_REQUIRED') {
        setFapshiPendingTx((prev) => (prev && prev.orderId === orderId ? { ...prev, status: nextStatus } : prev));
        setFapshiError(data?.error || (lang === 'fr' ? 'Ce paiement doit être vérifié par le support.' : 'This payment needs support review.'));
        if (showTopupHistory) void refreshTopupHistory();
        return;
      }

      setFapshiPendingTx((prev) => (prev && prev.orderId === orderId ? {
        ...prev,
        status: nextStatus,
        transId: typeof data.transId === 'string' ? data.transId : prev.transId,
        link: typeof data.link === 'string' ? data.link : prev.link
      } : prev));
      if (!silent && typeof data.error === 'string') setFapshiError(data.error);
    } catch {
      if (!silent) setFapshiError(lang === 'fr' ? 'Erreur réseau lors de la vérification du paiement.' : 'Network error while verifying payment.');
    } finally {
      setFapshiChecking(false);
    }
  };

  useEffect(() => {
    if (!fapshiPendingTx || !walletAuthMatchesCurrentUser) return;
    if (['FAILED', 'EXPIRED', 'REVIEW_REQUIRED'].includes(fapshiPendingTx.status)) return;
    const checkNow = () => {
      void verifyFapshiStatus(fapshiPendingTx.orderId, true);
    };
    if (lastInitialAutoCheckOrderRef.current !== fapshiPendingTx.orderId) {
      lastInitialAutoCheckOrderRef.current = fapshiPendingTx.orderId;
      checkNow();
    }
    const timer = setInterval(checkNow, 15_000);
    const onFocus = () => {
      if (document.visibilityState === 'visible') checkNow();
    };
    window.addEventListener('focus', checkNow);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      clearInterval(timer);
      clearPendingRetryTimer();
      window.removeEventListener('focus', checkNow);
      document.removeEventListener('visibilitychange', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fapshiPendingTx?.orderId, fapshiPendingTx?.status, walletAuthMatchesCurrentUser]);

  useEffect(() => {
    if (activeTab === 'buy' && fapshiPendingTx && walletAuthMatchesCurrentUser) {
      if (!['FAILED', 'EXPIRED', 'REVIEW_REQUIRED'].includes(fapshiPendingTx.status)) {
        void verifyFapshiStatus(fapshiPendingTx.orderId, true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Instant mobile money top-up: launches hosted payment gateway directly on submit.
  const handleStartInstantTopup = async (event: React.FormEvent) => {
    event.preventDefault();
    setFapshiError(null);
    setFeedback(null);

    if (!fapshiCollectionActive) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'La recharge instantanée est actuellement indisponible.'
          : 'Instant top-up is currently unavailable.'
      });
      return;
    }
    if (!isCameroon) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'La recharge mobile instantanée arrive bientôt dans votre pays.'
          : 'Instant mobile money top-up is coming soon to your country.'
      });
      return;
    }
    if (!Number.isSafeInteger(instantTopupCfa) || instantTopupCfa < 550) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Le montant minimum de recharge est de 550 CFA.'
          : 'Minimum top-up amount is 550 CFA.'
      });
      return;
    }
    if (!walletAuthMatchesCurrentUser) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Veuillez vous reconnecter pour effectuer une recharge.'
          : 'Please sign in again before starting a top-up.'
      });
      return;
    }

    const checkoutWindow = typeof window !== 'undefined' ? window.open('about:blank', '_blank') : null;
    setFapshiLoading(true);
    let requestId = fapshiRequestIds.current.get(instantTopupCfa) || '';
    if (!requestId) {
      requestId = crypto.randomUUID();
      fapshiRequestIds.current.set(instantTopupCfa, requestId);
    }

    try {
      const res = await fetch('/api/fapshi/initiate-pay', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: instantTopupCfa, requestId })
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, any>;
      if (!res.ok || !data?.orderId) {
        if (checkoutWindow && !checkoutWindow.closed) checkoutWindow.close();
        if (data?.safeToRetry) clearFapshiRequestKey(instantTopupCfa);
        if (data?.outcomeUnknown && typeof data.orderId === 'string') {
          setFapshiPendingTx({ orderId: data.orderId, status: 'UNKNOWN', amountCfa: instantTopupCfa });
        }
        setFapshiError(data?.error || (lang === 'fr' ? 'Impossible de démarrer le paiement. Veuillez réessayer.' : 'Unable to start payment checkout. Please try again.'));
        return;
      }
      if (data.alreadyCompleted) {
        if (checkoutWindow && !checkoutWindow.closed) checkoutWindow.close();
        setFapshiPendingTx({
          orderId: String(data.orderId),
          transId: String(data.transId || ''),
          status: 'SUCCESSFUL',
          amountCfa: Number(data.amountCfa) || instantTopupCfa
        });
        await verifyFapshiStatus(String(data.orderId));
        return;
      }
      if (typeof data.link !== 'string' || typeof data.transId !== 'string') {
        if (checkoutWindow && !checkoutWindow.closed) checkoutWindow.close();
        setFapshiPendingTx({ orderId: String(data.orderId), status: 'UNKNOWN', amountCfa: instantTopupCfa });
        setFapshiError(lang === 'fr'
          ? 'Le paiement a été créé, mais le lien de paiement est indisponible. Vérifiez cette tentative avant de réessayer.'
          : 'The payment was created, but its checkout link is unavailable. Please verify this attempt before retrying.');
        return;
      }

      const checkoutLink = String(data.link);
      setFapshiPendingTx({
        orderId: String(data.orderId),
        transId: String(data.transId),
        status: String(data.status || 'CREATED'),
        link: checkoutLink,
        amountCfa: Number(data.amountCfa) || instantTopupCfa
      });

      if (checkoutWindow && !checkoutWindow.closed) {
        checkoutWindow.opener = null;
        checkoutWindow.location.replace(checkoutLink);
      } else if (typeof window !== 'undefined') {
        window.location.assign(checkoutLink);
      }
    } catch {
      if (checkoutWindow && !checkoutWindow.closed) checkoutWindow.close();
      setFapshiError(lang === 'fr'
        ? 'La connexion a échoué. Vérifiez cette tentative avant de démarrer un autre paiement.'
        : 'Connection failed. Check this attempt before starting another payment.');
    } finally {
      setFapshiLoading(false);
    }
  };

  // International Manual Deposit Submit
  const handleIntlDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cfaAmt = localToCfaAmount(intlDepositLocalNum, currentUser);
    if (cfaAmt < 500) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? `Le dépôt minimum est de ${formatMoney(500, currentUser)}.`
            : `Minimum deposit is ${formatMoney(500, currentUser)}.`
      });
      return;
    }
    if (!intlDeposit.senderRef.trim() || !intlDeposit.screenshotUrl) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'La référence de transaction et la capture de paiement sont requises.'
            : 'Transaction hash/reference and payment screenshot are required.'
      });
      return;
    }

    setIsSubmitting(true);
    try {
      storage.createIntlDepositRequest({
        userId: currentUser.id,
        walletId: currentUser.walletId,
        cfaAmount: cfaAmt,
        displayAmountText: formatMoney(cfaAmt, currentUser),
        senderRef: intlDeposit.senderRef.trim(),
        screenshotUrl: intlDeposit.screenshotUrl,
        note: intlDeposit.note.trim() || undefined
      });
      setFeedback({
        type: 'success',
        message:
          lang === 'fr'
            ? `Preuve de dépôt (${formatMoney(cfaAmt, currentUser)}) envoyée à l'Admin ! Traitement sous 2 heures.`
            : `Deposit proof for ${formatMoney(cfaAmt, currentUser)} sent to Admin! Processed within 2 hours.`
      });
      setIntlDeposit({
        localAmountStr: String(cfaToLocalAmount(5000, currentUser)),
        senderRef: '',
        screenshotUrl: '',
        note: ''
      });
      onRefreshUser();
      setTimeout(() => {
        setActiveTab('overview');
        setIsSubmitting(false);
      }, 1200);
    } catch (err: unknown) {
      setIsSubmitting(false);
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : lang === 'fr'
            ? "Échec de l'envoi de la demande de dépôt."
            : 'Failed to submit deposit request.'
      });
    }
  };

  // Transfer Money
  const handleSendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCfa = localToCfaAmount(sendLocalNum, currentUser);
    if (amountCfa < 100) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? `Le transfert minimum est de ${formatMoney(100, currentUser)}.`
            : `Minimum transfer is ${formatMoney(100, currentUser)}.`
      });
      return;
    }
    if (availableBalanceCfa < amountCfa) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? `Solde disponible insuffisant (${formatMoney(availableBalanceCfa, currentUser)} disponible).`
            : `Insufficient available balance (${formatMoney(availableBalanceCfa, currentUser)} available).`
      });
      return;
    }

    const recipientQuery = sendForm.recipientQuery.trim();
    if (!recipientQuery) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez saisir le destinataire (@pseudo, ID portefeuille, e-mail ou téléphone).'
            : 'Please enter a recipient (@username, Wallet ID, email, or phone).'
      });
      return;
    }

    const localRecipient =
      resolveMemberFromQuery(recipientQuery, currentUser.id) ||
      storage.findUserByUsernameOrWallet(recipientQuery);

    if (localRecipient?.id === currentUser.id) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Vous ne pouvez pas vous transférer de l’argent à vous-même.'
            : 'You cannot transfer money to yourself.'
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/wallet/transfer', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientId: localRecipient?.id,
          recipientQuery,
          amountCfa: Math.round(amountCfa),
          kind: 'TRANSFER',
          note: sendForm.note.trim(),
          requestId: crypto.randomUUID()
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFeedback({
          type: 'error',
          message:
            data?.error ||
            (lang === 'fr' ? 'Transfert impossible. Vérifiez le destinataire.' : 'Transfer failed. Please check the recipient and try again.')
        });
        return;
      }

      const recipientName = data?.transfer?.recipientName || localRecipient?.displayName || recipientQuery;
      const recipientId = data?.transfer?.recipientId || localRecipient?.id;
      if (recipientId) {
        storage.addNotification({
          id: `notif_${Date.now()}`,
          userId: recipientId,
          title: 'Money Received! 💰',
          message: `${currentUser.displayName} sent you ${formatMoney(amountCfa, localRecipient || currentUser)}.`,
          type: 'spark_received',
          read: false,
          createdAt: new Date().toISOString()
        });
      }

      await refreshServerWalletSummary().catch(() => undefined);
      setFeedback({
        type: 'success',
        message:
          lang === 'fr'
            ? `${formatMoney(amountCfa, currentUser)} envoyé à ${recipientName} !`
            : `Sent ${formatMoney(amountCfa, currentUser)} to ${recipientName}!`
      });
      setSendForm({
        recipientQuery: '',
        localAmountStr: String(cfaToLocalAmount(1000, currentUser)),
        note: ''
      });
      onRefreshUser();
      setActiveTab('overview');
    } catch {
      setFeedback({
        type: 'error',
        message: lang === 'fr' ? 'Erreur réseau lors du transfert.' : 'Network error during transfer.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Withdraw Submit (Fapshi mobile money payout)
  const requestedWithdrawCfa = localToCfaAmount(withdrawLocalNum, currentUser);
  const serverWithdrawableCfa = Math.max(0, Number(serverWalletSummary?.balanceCfa || 0));
  const serverWithdrawnTodayCfa = Math.max(
    0,
    Number(serverWalletSummary?.withdrawnTodayCfa ?? dailyWithdrawnCfa)
  );
  const wouldExceedDailyNoKyc = serverWithdrawnTodayCfa + requestedWithdrawCfa > 15000;
  const kycBlockedForThisAmount = wouldExceedDailyNoKyc && !isKYCApproved;

  const totalFeeCfa = Math.round(requestedWithdrawCfa * 0.05);
  const netWithdrawCfa = Math.max(0, requestedWithdrawCfa - totalFeeCfa);
  const normalizedWithdrawPhone = normalizePayoutPhoneInput(withdrawForm.phone);
  const normalizedWithdrawPhoneConfirm = normalizePayoutPhoneInput(withdrawForm.phoneConfirm);
  const withdrawPhonesMatch = Boolean(
    normalizedWithdrawPhone &&
    normalizedWithdrawPhone === normalizedWithdrawPhoneConfirm
  );

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletAuthMatchesCurrentUser) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Veuillez vous reconnecter à votre portefeuille avant de retirer.'
          : 'Please sign in to your wallet again before withdrawing.'
      });
      return;
    }
    if (!fapshiPayoutActive) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Les retraits Mobile Money ne sont pas encore configurés sur le serveur.'
          : 'Mobile money withdrawals are not configured on the server yet.'
      });
      return;
    }
    if (requestedWithdrawCfa < 550) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? `Le retrait minimum est de ${formatMoney(550, currentUser)}.`
          : `Minimum withdrawal is ${formatMoney(550, currentUser)}.`
      });
      return;
    }
    if (netWithdrawCfa < 100) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Le montant après frais doit être d’au moins 100 CFA.'
          : 'The amount after the fee must be at least 100 CFA.'
      });
      return;
    }
    if (requestedWithdrawCfa > 500000) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Chaque retrait est limité à 500 000 CFA.'
          : 'Each withdrawal is limited to 500,000 CFA.'
      });
      return;
    }
    if (requestedWithdrawCfa > serverWithdrawableCfa) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? `Solde retirable insuffisant (${formatMoney(serverWithdrawableCfa, currentUser)} disponible).`
          : `Insufficient withdrawable balance (${formatMoney(serverWithdrawableCfa, currentUser)} available).`
      });
      return;
    }
    if (!withdrawPhonesMatch) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Saisissez un numéro Mobile Money camerounais valide et confirmez-le.'
          : 'Enter a valid Cameroon mobile money number and confirm it.'
      });
      return;
    }

    let requestId = payoutRequestIds.current.get(requestedWithdrawCfa) || '';
    if (!requestId) {
      requestId = crypto.randomUUID();
      payoutRequestIds.current.set(requestedWithdrawCfa, requestId);
    }

    setFapshiLoading(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/fapshi/payout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          amountCfa: requestedWithdrawCfa,
          requestId,
          phone: normalizedWithdrawPhone,
          medium: payoutMediumToProvider(withdrawForm.medium),
          recipientName: withdrawForm.recipientName.trim() || undefined
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data?.safeToRetry) payoutRequestIds.current.delete(requestedWithdrawCfa);
        setFeedback({
          type: 'error',
          message: data?.error || (lang === 'fr'
            ? 'Impossible de créer la demande de retrait.'
            : 'Unable to create the withdrawal request.')
        });
        return;
      }

      payoutRequestIds.current.delete(requestedWithdrawCfa);
      setFeedback({
        type: 'success',
        message: data?.processing && data?.message
          ? data.message
          : lang === 'fr'
          ? `Retrait de ${formatMoney(Number(data.netCfa) || netWithdrawCfa, currentUser)} envoyé à ${normalizedWithdrawPhone}. Statut : ${data.status || 'PENDING'}.`
          : `Withdrawal of ${formatMoney(Number(data.netCfa) || netWithdrawCfa, currentUser)} submitted to ${normalizedWithdrawPhone}. Status: ${data.status || 'PENDING'}.`
      });
      await Promise.allSettled([refreshServerWalletSummary(), refreshPayoutHistory()]);
    } catch {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Erreur réseau lors de la demande de retrait.'
          : 'Network error while requesting the withdrawal.'
      });
    } finally {
      setFapshiLoading(false);
    }
  };

  // Escrow Handlers (with Item 7 Confirmation Prompt)
  const handleCreateEscrow = (e: React.FormEvent) => {
    e.preventDefault();
    const worker = resolveMemberFromQuery(escrowForm.workerQuery, currentUser.id);
    if (!worker) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Membre introuvable avec ce @pseudo ou ID portefeuille.'
            : 'Member not found by that @username or Wallet ID.'
      });
      return;
    }
    if (!escrowForm.title.trim()) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez saisir un titre de contrat ou de tâche.'
            : 'Please enter a contract / milestone title.'
      });
      return;
    }
    const totalCfa = localToCfaAmount(escrowLocalNum, currentUser);
    if (totalCfa < 500) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? `Le montant minimum du séquestre est de ${formatMoney(500, currentUser)}.`
            : `Minimum escrow amount is ${formatMoney(500, currentUser)}.`
      });
      return;
    }
    if (availableBalanceCfa < totalCfa) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? `Solde insuffisant (${formatMoney(availableBalanceCfa, currentUser)} disponible).`
            : `Insufficient balance (${formatMoney(availableBalanceCfa, currentUser)} available).`
      });
      return;
    }

    setPendingEscrowConfirm({
      worker,
      title: escrowForm.title.trim(),
      totalCfa,
      plan: escrowForm.plan,
      requestId: crypto.randomUUID()
    });
  };

  const handleConfirmCreateEscrow = async () => {
    if (!pendingEscrowConfirm) return;
    const { worker, title, totalCfa, plan, requestId } = pendingEscrowConfirm;
    setPendingEscrowConfirm(null);

    let serverError: string | null = null;
    try {
      const response = await fetch('/api/escrow/create', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workerId: worker.id, title, amountCfa: totalCfa, plan, requestId })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setFeedback({
          type: 'success',
          message: lang === 'fr'
            ? 'Séquestre financé en toute sécurité sur le serveur !'
            : 'Escrow funded securely on the server!'
        });
        setEscrowForm({
          workerQuery: '',
          title: '',
          localAmountStr: String(cfaToLocalAmount(5000, currentUser)),
          plan: 'full_hold'
        });
        await Promise.allSettled([
          refreshServerEscrows(),
          refreshServerWalletSummary().catch(() => undefined)
        ]);
        onRefreshUser();
        return;
      }
      serverError = data?.error || 'Could not create this escrow on the server.';
    } catch {
      serverError = null; // Network unavailable: fall back to the on-device contract below.
    }
    if (serverError) {
      setFeedback({ type: 'error', message: serverError });
      return;
    }

    const res = storage.createEscrowContract({
      client: currentUser,
      worker,
      title,
      totalCfa,
      plan
    });
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setEscrowForm({
        workerQuery: '',
        title: '',
        localAmountStr: String(cfaToLocalAmount(5000, currentUser)),
        plan: 'full_hold'
      });
      onRefreshUser();
    }
  };

  const handleReleaseEscrow = async (contractId: string, localAmt: number, completeAll: boolean) => {
    const target = escrows.find((e) => e.id === contractId);
    if (target && target.clientId !== currentUser.id) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Seul le client qui a créé ce séquestre peut libérer les fonds.'
          : 'Only the client who created this escrow can release its funds.'
      });
      return;
    }
    const cfaAmt = localToCfaAmount(localAmt, currentUser);
    if (serverEscrowIds.includes(contractId)) {
      try {
        const response = await fetch('/api/escrow/release', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contractId,
            amountCfa: completeAll ? undefined : cfaAmt,
            completeAll,
            requestId: crypto.randomUUID()
          })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error || 'Could not release these escrow funds.');
        setFeedback({
          type: 'success',
          message: lang === 'fr' ? 'Fonds libérés depuis le séquestre !' : 'Funds released from escrow!'
        });
        await Promise.allSettled([
          refreshServerEscrows(),
          refreshServerWalletSummary().catch(() => undefined)
        ]);
        onRefreshUser();
        return;
      } catch (error) {
        setFeedback({
          type: 'error',
          message: error instanceof Error ? error.message : 'Could not release these escrow funds.'
        });
        return;
      }
    }
    const res = storage.releaseEscrowCfa(contractId, cfaAmt, completeAll, currentUser.id);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    onRefreshUser();
  };

  const handleCancelServerEscrow = async (contractId: string) => {
    const target = escrows.find((e) => e.id === contractId);
    if (target && target.clientId !== currentUser.id) {
      setFeedback({
        type: 'error',
        message: lang === 'fr'
          ? 'Seul le client qui a créé ce séquestre peut l’annuler.'
          : 'Only the client who created this escrow can cancel it.'
      });
      return;
    }
    try {
      const response = await fetch('/api/escrow/cancel', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractId })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not cancel this escrow.');
      setFeedback({
        type: 'success',
        message: lang === 'fr' ? 'Séquestre annulé. Les fonds sont revenus dans votre portefeuille.' : 'Escrow canceled. Funds returned to your wallet.'
      });
      await Promise.allSettled([
        refreshServerEscrows(),
        refreshServerWalletSummary().catch(() => undefined)
      ]);
      onRefreshUser();
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not cancel this escrow.'
      });
    }
  };

  const handleProofFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setProofUploading(true);
    files.forEach((file) => {
      void processAndUploadMediaFile(file, { publicUpload: true }).then((res) => {
        if (res) setProofMediaUrls((prev) => (prev.length < 4 ? [...prev, res] : prev));
      }).finally(() => setProofUploading(false));
    });
    e.target.value = '';
  };

  const handleSubmitEscrowProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofForEscrow) return;
    if (proofForEscrow.workerId !== currentUser.id) {
      setFeedback({ type: 'error', message: lang === 'fr' ? 'Seul le prestataire de ce séquestre peut envoyer une preuve de livraison.' : 'Only this escrow\'s provider can submit delivery proof.' });
      return;
    }
    try {
      const response = await fetch('/api/escrow/proof', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractId: proofForEscrow.id,
          note: proofNote.trim(),
          mediaUrls: proofMediaUrls
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not submit delivery proof.');
      setProofForEscrow(null);
      setProofNote('');
      setProofMediaUrls([]);
      setFeedback({
        type: 'success',
        message: lang === 'fr' ? 'Preuve de livraison envoyée au client !' : 'Delivery proof sent to the client!'
      });
      await refreshServerEscrows();
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not submit delivery proof.'
      });
    }
  };

  const handleSubmitChangesRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changesEscrow || !changesNote.trim()) return;
    if (changesEscrow.clientId !== currentUser.id) {
      setFeedback({ type: 'error', message: lang === 'fr' ? 'Seul le client qui a créé ce séquestre peut demander des modifications.' : 'Only the client who created this escrow can request changes.' });
      return;
    }
    try {
      const response = await fetch('/api/escrow/request-changes', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractId: changesEscrow.id, note: changesNote.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Could not send this change request.');
      setChangesEscrow(null);
      setChangesNote('');
      setFeedback({
        type: 'success',
        message: lang === 'fr' ? 'Demande de modifications envoyée au prestataire.' : 'Change request sent to the provider.'
      });
      await refreshServerEscrows();
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Could not send this change request.'
      });
    }
  };

  const handleSubmitEscrowDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputingEscrow || !escrowDisputeReason.trim()) return;
    if (disputingEscrow.clientId !== currentUser.id) {
      setFeedback({ type: 'error', message: lang === 'fr' ? 'Seul le client qui a créé ce séquestre peut ouvrir un litige.' : 'Only the client who created this escrow can open a dispute.' });
      return;
    }

    if (serverEscrowIds.includes(disputingEscrow.id)) {
      try {
        const response = await fetch('/api/escrow/dispute', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contractId: disputingEscrow.id, reason: escrowDisputeReason.trim() })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data?.error || 'Could not open this dispute.');
        setDisputingEscrow(null);
        setEscrowDisputeReason('');
        setFeedback({
          type: 'success',
          message:
            lang === 'fr'
              ? "Séquestre marqué comme litigieux et envoyé à l'arbitrage Admin."
              : 'Escrow marked disputed and sent to Admin Arbitration.'
        });
        await refreshServerEscrows();
        onRefreshUser();
        return;
      } catch (error) {
        setFeedback({
          type: 'error',
          message: error instanceof Error ? error.message : 'Could not open this dispute.'
        });
        return;
      }
    }

    storage.disputeEscrow(disputingEscrow.id, escrowDisputeReason.trim(), currentUser.id);
    setDisputingEscrow(null);
    setEscrowDisputeReason('');
    setFeedback({
      type: 'success',
      message:
        lang === 'fr'
          ? "Séquestre marqué comme litigieux et envoyé à l'arbitrage Admin."
          : 'Escrow marked disputed and sent to Admin Arbitration.'
    });
    onRefreshUser();
  };

  // Savings Handlers
  const handleCreatePersonalVault = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalForm.title.trim()) return;
    const targetCfa = Math.max(500, localToCfaAmount(parseFloat(personalForm.targetLocalStr) || 0, currentUser));
    const vault: SavingsVault = {
      id: `sav_${Date.now()}`,
      userId: currentUser.id,
      title: personalForm.title.trim(),
      targetSparks: Math.round(targetCfa / 500),
      currentSparks: 0,
      targetCfa,
      currentCfa: 0,
      targetDate: personalForm.targetDate,
      status: 'active',
      createdAt: new Date().toISOString()
    };
    storage.setSavingsVaults([vault, ...storage.getSavingsVaults()]);
    setPersonalForm({ ...personalForm, title: '' });
    setFeedback({
      type: 'success',
      message:
        lang === 'fr'
          ? `Coffre personnel "${vault.title}" créé !`
          : `Created personal vault "${vault.title}"!`
    });
    onRefreshUser();
  };

  const handleCreateJointVault = (e: React.FormEvent) => {
    e.preventDefault();
    const partner = resolveMemberFromQuery(jointForm.partnerQuery, currentUser.id);
    if (!partner || partner.id === currentUser.id) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez sélectionner un partenaire valide (@pseudo ou ID portefeuille).'
            : 'Please select a valid partner @username or Wallet ID.'
      });
      return;
    }
    const extraPartner = jointForm.extraPartnerQuery.trim()
      ? resolveMemberFromQuery(jointForm.extraPartnerQuery, currentUser.id)
      : undefined;

    if (!jointForm.title.trim()) return;

    const memberIds = Array.from(
      new Set([currentUser.id, partner.id, ...(extraPartner && extraPartner.id !== partner.id ? [extraPartner.id] : [])])
    );
    const targetCfa = Math.max(1000, localToCfaAmount(parseFloat(jointForm.targetLocalStr) || 0, currentUser));

    const pctMap: Record<string, number> = {};
    if (jointForm.contractMode === 'controlled_percentage') {
      pctMap[partner.id] = Math.max(0, Math.min(100, parseFloat(jointForm.partnerPctStr) || 0));
      if (extraPartner && extraPartner.id !== partner.id) {
        pctMap[extraPartner.id] = Math.max(0, Math.min(100, parseFloat(jointForm.extraPartnerPctStr) || 0));
      }
    }

    const vault: JointSavingsVault = {
      id: `jsav_${Date.now()}`,
      creatorId: currentUser.id,
      creatorName: currentUser.displayName,
      partnerId: partner.id,
      partnerName: partner.displayName,
      memberIds,
      contractMode: jointForm.contractMode,
      memberDailyPercentLimits: jointForm.contractMode === 'controlled_percentage' ? pctMap : undefined,
      title: jointForm.title.trim(),
      targetSparks: Math.round(targetCfa / 500),
      targetCfa,
      creatorContributedSparks: 0,
      partnerContributedSparks: 0,
      contributionsByUserCfa: Object.fromEntries(memberIds.map((id) => [id, 0])),
      targetDate: jointForm.targetDate,
      inviteStatus: 'accepted',
      withdrawalApprovals: {},
      transactions: [],
      status: 'active',
      createdAt: new Date().toISOString()
    };
    storage.setJointSavingsVaults([vault, ...storage.getJointSavingsVaults()]);
    memberIds
      .filter((id) => id !== currentUser.id)
      .forEach((uid) => {
        storage.addNotification({
          id: `notif_jsav_${Date.now()}_${uid}`,
          userId: uid,
          title: '🤝 Joint Savings Created',
          message:
            jointForm.contractMode === 'controlled_percentage'
              ? `${currentUser.displayName} added you to Controlled Joint Savings "${vault.title}" (${pctMap[uid] ?? 0}% daily withdrawal limit).`
              : `${currentUser.displayName} started a shared joint savings vault with you: "${vault.title}". All parties must agree before withdrawal.`,
          type: 'savings_invite',
          relatedId: vault.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      });
    setJointForm({
      ...jointForm,
      partnerQuery: '',
      extraPartnerQuery: '',
      title: ''
    });
    setFeedback({
      type: 'success',
      message:
        lang === 'fr'
          ? `Le coffre conjoint "${vault.title}" est maintenant actif !`
          : `Joint vault "${vault.title}" is now active!`
    });
    onRefreshUser();
  };

  const handleDepositVault = (vaultId: string, isJoint: boolean) => {
    const rawStr = depositAmtLocalStrByVault[vaultId];
    const localAmt =
      rawStr !== undefined ? parseFloat(rawStr) || 0 : cfaToLocalAmount(1000, currentUser);
    const cfaAmt = localToCfaAmount(localAmt, currentUser);
    const res = storage.depositToSavingsCfa(currentUser, vaultId, cfaAmt, isJoint);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    onRefreshUser();
  };

  const handleControlledJointWithdraw = (jv: JointSavingsVault) => {
    const rawStr = ctrlWithdrawAmtStrByVault[jv.id];
    const localAmt =
      rawStr !== undefined ? parseFloat(rawStr) || 0 : cfaToLocalAmount(1000, currentUser);
    const cfaAmt = localToCfaAmount(localAmt, currentUser);
    const reason = ctrlWithdrawReasonByVault[jv.id] || '';
    const res = storage.withdrawControlledJointSavings(currentUser, jv.id, cfaAmt, reason);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setCtrlWithdrawAmtStrByVault((prev) => ({ ...prev, [jv.id]: '' }));
      setCtrlWithdrawReasonByVault((prev) => ({ ...prev, [jv.id]: '' }));
      onRefreshUser();
    }
  };

  const handleAddJointMember = (jv: JointSavingsVault) => {
    const query = addMemberQueryByVault[jv.id] || '';
    const member = resolveMemberFromQuery(query, currentUser.id);
    if (!member) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Membre introuvable. Sélectionnez un membre valide.'
            : 'Member not found. Please select a valid active member.'
      });
      return;
    }
    const pct = parseFloat(addMemberPctStrByVault[jv.id] ?? '10') || 0;
    const res = storage.addMemberToJointVault(currentUser.id, jv.id, member.id, pct);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setAddMemberQueryByVault((prev) => ({ ...prev, [jv.id]: '' }));
      onRefreshUser();
    }
  };

  const handleSaveControlledLimits = (jv: JointSavingsVault) => {
    const members = jv.memberIds && jv.memberIds.length >= 2 ? jv.memberIds : [jv.creatorId, jv.partnerId];
    const drafts = editLimitsByVault[jv.id] || {};
    const parsedLimits: Record<string, number> = {};
    members.forEach((mid) => {
      if (mid === jv.creatorId) return;
      const str = drafts[mid];
      parsedLimits[mid] =
        str !== undefined
          ? Math.max(0, Math.min(100, parseFloat(str) || 0))
          : jv.memberDailyPercentLimits?.[mid] ?? 0;
    });
    const nextMode = editModeByVault[jv.id] || jv.contractMode || 'controlled_percentage';
    const res = storage.updateControlledJointVaultSettings(currentUser.id, jv.id, {
      contractMode: nextMode,
      memberDailyPercentLimits: parsedLimits
    });
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      onRefreshUser();
    }
  };

  // Scheduled Allowances Handlers
  const handleCreateAllowance = (e: React.FormEvent) => {
    e.preventDefault();
    const recipient = resolveMemberFromQuery(allowanceForm.recipientQuery, currentUser.id);
    if (!recipient) {
      setFeedback({
        type: 'error',
        message: lang === 'fr' ? 'Sélectionnez un destinataire valide.' : 'Select a valid recipient member.'
      });
      return;
    }
    const totalCfa = localToCfaAmount(allowanceTotalLocalNum, currentUser);
    const perPeriodCfa =
      allowanceForm.scheduleType === 'target_date'
        ? totalCfa
        : localToCfaAmount(allowancePerPeriodLocalNum, currentUser);

    const res = storage.createAllowanceGift({
      gifter: currentUser,
      recipient,
      totalCfa,
      scheduleType: allowanceForm.scheduleType,
      allowancePerPeriodCfa: perPeriodCfa,
      releaseDate: allowanceForm.scheduleType === 'target_date' ? allowanceForm.releaseDate : undefined,
      note: allowanceForm.note
    });
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setAllowanceForm({
        ...allowanceForm,
        recipientQuery: '',
        note: ''
      });
      setAllowanceTab('sent');
      onRefreshUser();
    }
  };

  const filteredTransactions = transactions.filter((t: WalletTransaction) => {
    if (filterType === 'all') return true;
    if (filterType === 'pending') return t.status === 'PENDING' || t.status === 'QUEUED_LOW_FLOAT';
    if (filterType === 'purchase') return t.transactionType === 'DEPOSIT';
    if (filterType === 'transfer') return t.transactionType === 'TRANSFER' || t.transactionType === 'GIFT';
    if (filterType === 'withdrawal') return t.transactionType === 'WITHDRAWAL';
    return true;
  });

  const allUsers = storage.getUsers();

  const txFilterLabels: Record<string, string> = {
    all: lang === 'fr' ? 'Tout' : 'All',
    pending: lang === 'fr' ? 'En attente' : 'Pending',
    purchase: lang === 'fr' ? 'Dépôts' : 'Deposits',
    transfer: lang === 'fr' ? 'Transferts' : 'Transfers',
    withdrawal: lang === 'fr' ? 'Retraits' : 'Withdrawals'
  };

  return (
    <div id="wallet-page-view" className="max-w-md md:max-w-xl mx-auto w-full px-4 py-3 space-y-4 pb-24">
      {/* Top Bar */}
      <div className="flex items-center justify-between pb-1">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs text-[#2D151E] bg-white hover:bg-[#F2E7DF] border border-[#E5D7CE] px-3 py-1.5 rounded-xl transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>{lang === 'fr' ? 'Retour' : 'Back'}</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2 text-[11px] font-bold text-[#8A767E]">
          <span>{currencyMeta.currency}</span>
          <span>·</span>
          <span className={isCameroon ? 'text-emerald-700' : 'text-amber-700'}>
            {isCameroon ? '🇨🇲 Cameroun' : `🌍 ${currentUser.nationality || (lang === 'fr' ? 'International' : 'International')}`}
          </span>
        </div>
      </div>

      {!isCameroon && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2.5">
          <Info size={16} className="shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-bold">
              {lang === 'fr'
                ? `Avis Portefeuille (${currentUser.nationality || 'International'})`
                : `Wallet Service Notice (${currentUser.nationality || 'International'})`}
            </p>
            <p className="text-[11px] mt-0.5 leading-relaxed">
              {lang === 'fr'
                ? 'La recharge mobile instantanée arrive bientôt dans votre pays. Vous pouvez toujours déposer ou retirer via Flutterwave ou l’Admin Plateforme (sous 2h).'
                : 'Instant local mobile topup is coming soon to your country. You can still deposit manually through Admin or withdraw via Flutterwave / Admin (within 2 hours).'}
            </p>
          </div>
        </div>
      )}

      {/* Wallet Balance Card */}
      <div className="bg-gradient-to-r from-[#FA4468] via-[#FF586E] to-[#FF7558] rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-white/15 rounded-full blur-2xl -mr-10 -mt-10" />

        <div className="flex items-center justify-between mb-4 relative z-10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-black text-white">
              <Wallet size={17} />
            </div>
            <span className="text-xs font-black tracking-wider uppercase text-white/95">
              {lang === 'fr' ? 'Portefeuille Judmispark' : 'Judmispark Wallet'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyWalletId}
            className="flex items-center gap-1.5 bg-white/20 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-mono cursor-pointer hover:bg-white/30 transition text-white"
          >
            <span>{currentUser.walletId}</span>
            {copiedWalletId ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>

        <div className="relative z-10">
          <div className="flex items-center justify-between flex-wrap gap-1">
            <span className="text-xs font-semibold text-white/90">
              {lang === 'fr' ? 'Solde disponible' : 'Available Balance'}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white tabular-nums">
              {walletSummaryLoading
                ? (lang === 'fr' ? 'Chargement…' : 'Loading…')
                : formatMoney(availableBalanceCfa, currentUser)}
            </h1>
          </div>
          {lockedEscrowCfa > 0 && (
            <p className="text-[11px] font-semibold text-white/90 mt-1">
              {lang === 'fr'
                ? `Total : ${formatMoney(totalBalanceCfa, currentUser)} · Séquestre : ${formatMoney(lockedEscrowCfa, currentUser)}`
                : `Total: ${formatMoney(totalBalanceCfa, currentUser)} · In Escrow: ${formatMoney(lockedEscrowCfa, currentUser)}`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 mt-6 pt-4 border-t border-white/20 relative z-10">
          <button
            type="button"
            onClick={() => setActiveTab('buy')}
            className="py-2.5 rounded-xl bg-[#2D151E] text-white font-bold text-xs flex items-center justify-center gap-1 shadow-md hover:bg-black transition cursor-pointer"
          >
            <Plus size={13} className="text-[#FF7B60]" />
            <span>{lang === 'fr' ? 'Recharger' : 'Top Up'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('send')}
            className="py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Send size={13} />
            <span>{lang === 'fr' ? 'Transférer' : 'Transfer'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('withdraw')}
            className="py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Download size={13} />
            <span>{lang === 'fr' ? 'Retirer' : 'Withdraw'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl p-3 rounded-2xl text-xs flex items-start justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 7-Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-[#F2E7DF] border border-[#E9DDD5] rounded-2xl text-[11px] font-semibold overflow-x-auto no-scrollbar">
        {[
          { id: 'overview', label: lang === 'fr' ? 'Historique' : 'Ledger' },
          { id: 'buy', label: lang === 'fr' ? 'Recharger' : 'Top Up' },
          { id: 'send', label: lang === 'fr' ? 'Transférer' : 'Transfer' },
          { id: 'withdraw', label: lang === 'fr' ? 'Retirer' : 'Withdraw' },
          { id: 'escrow', label: lang === 'fr' ? 'Séquestre' : 'Escrow' },
          { id: 'savings', label: lang === 'fr' ? 'Épargne' : 'Savings' },
          { id: 'allowances', label: lang === 'fr' ? 'Dons / Allocations' : 'Allowances' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as WalletTabType)}
            className={`px-3 py-2 rounded-xl transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-[#FF4A70] font-bold shadow-xs'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW / LEDGER */}
      {activeTab === 'overview' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[#8A767E] uppercase tracking-wider shrink-0">
              {lang === 'fr' ? 'Transactions' : 'Transactions'}
            </h3>
            <div className="flex items-center gap-1 text-[11px] overflow-x-auto">
              {['all', 'pending', 'purchase', 'transfer', 'withdrawal'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  className={`px-2 py-0.5 rounded-lg transition cursor-pointer whitespace-nowrap ${
                    filterType === type
                      ? 'bg-white text-[#2D151E] font-bold shadow-2xs'
                      : 'text-[#8A767E] hover:text-[#2D151E]'
                  }`}
                >
                  {txFilterLabels[type]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredTransactions.length === 0 ? (
              <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
                {walletSummaryLoading
                  ? (lang === 'fr' ? 'Chargement des transactions…' : 'Loading transactions…')
                  : lang === 'fr'
                  ? 'Aucune transaction dans cette vue.'
                  : 'No transactions found in this view.'}
              </div>
            ) : (
              filteredTransactions.map((tx: WalletTransaction) => {
                const isCredit =
                  tx.transactionType === 'DEPOSIT' ||
                  tx.transactionType === 'REFUND' ||
                  tx.transactionType === 'ESCROW_RELEASE' ||
                  tx.transactionType === 'SAVINGS_WITHDRAWAL' ||
                  (tx.transactionType === 'TRANSFER' && tx.receiverId === currentUser.id) ||
                  (tx.transactionType === 'GIFT' && tx.receiverId === currentUser.id) ||
                  (tx.transactionType === 'ADMIN_ADJUSTMENT' && tx.cfaAmount >= 0);

                const absCfa = Math.abs(tx.cfaAmount || (tx.sparks || 0) * 500);

                return (
                  <div
                    key={tx.id}
                    className="p-3.5 bg-white border border-[#EFE3DB] rounded-2xl flex flex-col gap-2 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            isCredit
                              ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                              : 'bg-rose-50 text-rose-600 border border-rose-200'
                          }`}
                        >
                          {isCredit ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-[#2D151E]">
                              {tx.transactionType.replace(/_/g, ' ')}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                                tx.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : tx.status === 'QUEUED_LOW_FLOAT'
                                  ? 'bg-orange-100 text-orange-700'
                                  : tx.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {tx.status === 'QUEUED_LOW_FLOAT'
                                ? lang === 'fr'
                                  ? 'FILE PRIORITAIRE'
                                  : 'LOW-FLOAT QUEUE'
                                : tx.status}
                            </span>
                          </div>
                          <span className="text-[10px] text-[#8A767E] block mt-0.5 truncate">
                            {new Date(tx.createdAt).toLocaleDateString()} • Réf: {tx.reference}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className={`text-xs font-black tabular-nums ${isCredit ? 'text-emerald-600' : 'text-[#2D151E]'}`}>
                          {isCredit ? '+' : '-'}{absCfa.toLocaleString()} CFA
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#F2E7DF] text-[11px] text-[#8A767E]">
                      <span className="truncate max-w-[240px]">
                        {tx.note || (tx.provider === 'FAPSHI' ? (lang === 'fr' ? 'Recharge Instantanée' : 'Instant Topup') : tx.provider)}
                      </span>
                      {tx.screenshotUrl && (
                        <button
                          type="button"
                          onClick={() => setViewingScreenshot(tx.screenshotUrl!)}
                          className="flex items-center gap-1 text-[10px] font-bold text-[#FF4A70] bg-[#FF4A70]/10 px-2 py-0.5 rounded-md cursor-pointer shrink-0"
                        >
                          <ImageIcon size={11} />
                          <span>{lang === 'fr' ? 'Preuve' : 'Proof'}</span>
                        </button>
                      )}
                    </div>

                    {tx.status === 'REJECTED' && tx.adminRejectionReason && (
                      <div className="text-[11px] bg-rose-50 border border-rose-200 text-rose-700 p-2 rounded-xl">
                        <strong>{lang === 'fr' ? 'Motif :' : 'Reason:'}</strong> {tx.adminRejectionReason}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: TOP UP */}
      {activeTab === 'buy' && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          {isCameroon ? (
            <form onSubmit={handleStartInstantTopup} className="space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#2D151E]">
                  {lang === 'fr' ? 'Recharge Instantanée' : 'Instant Top Up'}
                </h3>
                <p className="text-xs text-[#8A767E] mt-0.5">
                  {lang === 'fr'
                    ? 'Crédit immédiat du portefeuille via MTN MoMo ou Orange Money.'
                    : 'Instant mobile money wallet top-up via MTN MoMo or Orange Money.'}
                </p>
              </div>

              {fapshiConfigured === false && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                  {lang === 'fr'
                    ? 'La recharge instantanée est actuellement indisponible.'
                    : 'Instant top-up is currently unavailable.'}
                </div>
              )}

              {fapshiError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {fapshiError}
                </div>
              )}

              {fapshiPendingTx && (
                <div className={`p-3.5 rounded-2xl border space-y-2.5 ${
                  ['REVIEW_REQUIRED'].includes(fapshiPendingTx.status)
                    ? 'bg-rose-50 border-rose-200'
                    : 'bg-sky-50 border-sky-200'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-extrabold flex items-center gap-1.5 ${
                      ['REVIEW_REQUIRED'].includes(fapshiPendingTx.status)
                        ? 'text-rose-950'
                        : 'text-sky-950'
                    }`}>
                      {['REVIEW_REQUIRED'].includes(fapshiPendingTx.status)
                        ? <AlertCircle size={14} className="text-rose-600" />
                        : <Loader2 size={14} className="animate-spin text-sky-600" />}
                      <span>
                        {fapshiChecking
                          ? (lang === 'fr' ? 'Vérification du statut…' : 'Checking payment status…')
                          : (lang === 'fr' ? 'Paiement en attente' : 'Pending Top-Up')}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white text-sky-700 border border-sky-200">
                        {fapshiPendingTx.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearPendingRetryTimer();
                          setFapshiPendingTx(null);
                          setFapshiError(null);
                        }}
                        aria-label={lang === 'fr' ? 'Fermer' : 'Dismiss'}
                        className="p-0.5 rounded-full text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#2D151E]/80">
                    {fapshiPendingTx.amountCfa.toLocaleString()} CFA · Ref: <span className="font-mono font-bold">{fapshiPendingTx.transId || fapshiPendingTx.orderId}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {fapshiPendingTx.link && !['REVIEW_REQUIRED'].includes(fapshiPendingTx.status) && (
                      <a
                        href={fapshiPendingTx.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-1.5 px-3 rounded-full bg-sky-600 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <span>{lang === 'fr' ? 'Ouvrir la page de paiement' : 'Open Payment Page'}</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                    {!['REVIEW_REQUIRED'].includes(fapshiPendingTx.status) && (
                      <button
                        type="button"
                        onClick={() => void verifyFapshiStatus(fapshiPendingTx.orderId)}
                        disabled={fapshiChecking || !walletAuthMatchesCurrentUser}
                        className="py-1.5 px-3 rounded-full bg-white border border-sky-300 text-sky-900 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        {fapshiChecking
                          ? lang === 'fr'
                            ? 'Vérification...'
                            : 'Checking...'
                          : lang === 'fr'
                            ? 'Vérifier maintenant'
                            : 'Verify Payment'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-[#8A767E]">
                    {lang === 'fr' ? 'Montant à recharger (CFA)' : 'Amount to Top Up (CFA)'}
                  </label>
                  <span className="text-[10px] font-bold text-[#8A767E]">
                    {lang === 'fr' ? 'Minimum : 550 CFA' : 'Minimum: 550 CFA'}
                  </span>
                </div>
                <input
                  type="number"
                  min={550}
                  step={1}
                  required
                  value={instantTopupCfaStr}
                  onChange={(e) => setInstantTopupCfaStr(e.target.value)}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-3 text-sm font-black text-[#2D151E]"
                />
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {[550, 1000, 2500, 5000].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setInstantTopupCfaStr(String(n))}
                      className={`py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        instantTopupCfa === n
                          ? 'bg-[#FF4A70]/10 border-[#FF4A70] text-[#FF4A70]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'
                      }`}
                    >
                      {n.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={fapshiLoading || !fapshiCollectionActive || instantTopupCfa < 550}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {fapshiLoading && <Loader2 size={14} className="animate-spin" />}
                <span>
                  {fapshiLoading
                    ? lang === 'fr'
                      ? 'Ouverture du paiement…'
                      : 'Opening payment gateway…'
                    : lang === 'fr'
                      ? `Recharger (${instantTopupCfa.toLocaleString()} CFA)`
                      : `Top Up (${instantTopupCfa.toLocaleString()} CFA)`}
                </span>
              </button>
              {!fapshiCollectionActive && fapshiConfigured === true && (
                <p className="text-[10px] leading-relaxed text-amber-800 text-center">
                  {lang === 'fr'
                    ? 'La recharge instantanée est actuellement indisponible.'
                    : 'Instant top-up is currently unavailable.'}
                </p>
              )}

              <div className="pt-2 border-t border-[#F2E7DF]">
                <button
                  type="button"
                  onClick={() => {
                    const next = !showTopupHistory;
                    setShowTopupHistory(next);
                    if (next) void refreshTopupHistory();
                  }}
                  className="w-full py-2.5 px-4 rounded-2xl bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <History size={14} className="text-[#FF4A70]" />
                  <span>
                    {showTopupHistory
                      ? (lang === 'fr' ? 'Masquer l’historique des recharges' : 'Hide Top-Up History')
                      : (lang === 'fr' ? 'Voir l’historique des recharges' : 'Show Top-Up History')}
                  </span>
                </button>

                {showTopupHistory && (
                  <div className="mt-3 space-y-2">
                    {topupHistoryLoading ? (
                      <div className="p-4 rounded-2xl bg-[#FAF4F0] text-center text-xs text-[#8A767E] flex items-center justify-center gap-2">
                        <Loader2 size={14} className="animate-spin text-[#FF4A70]" />
                        <span>{lang === 'fr' ? 'Chargement de l’historique…' : 'Loading top-up history…'}</span>
                      </div>
                    ) : topupHistory.length === 0 ? (
                      <div className="p-4 rounded-2xl bg-[#FAF4F0] text-center text-xs text-[#8A767E]">
                        {lang === 'fr' ? 'Aucune recharge trouvée.' : 'No top-up history yet.'}
                      </div>
                    ) : (
                      topupHistory.map((item) => {
                        const isSuccess = item.status === 'SUCCESSFUL';
                        const isFailed = item.status === 'FAILED' || item.status === 'CREATE_FAILED' || item.status === 'EXPIRED';
                        const isPending = !isSuccess && !isFailed;
                        return (
                          <div
                            key={item.orderId}
                            className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-black text-[#2D151E]">
                                  {item.amountCfa.toLocaleString()} CFA
                                </span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  isSuccess
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : isFailed
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-sky-100 text-sky-700'
                                }`}>
                                  {isSuccess
                                    ? (lang === 'fr' ? 'Réussie' : 'Successful')
                                    : isFailed
                                      ? (lang === 'fr' ? 'Échouée' : 'Failed')
                                      : (lang === 'fr' ? 'En attente' : 'Pending')}
                                </span>
                              </div>
                              <p className="text-[10px] text-[#8A767E] truncate mt-0.5">
                                {new Date(item.createdAt).toLocaleString()} · {item.transId || item.orderId.slice(0, 8)}
                                {item.medium ? ` · ${item.medium}` : ''}
                              </p>
                            </div>
                            {isPending && (
                              <button
                                type="button"
                                disabled={historyCheckingId === item.orderId || fapshiChecking}
                                onClick={async () => {
                                  setHistoryCheckingId(item.orderId);
                                  await verifyFapshiStatus(item.orderId, false);
                                  await refreshTopupHistory();
                                  setHistoryCheckingId(null);
                                }}
                                className="py-1 px-2.5 rounded-full bg-white border border-sky-300 text-sky-900 text-[10px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                              >
                                {historyCheckingId === item.orderId
                                  ? (lang === 'fr' ? 'Vérif…' : 'Checking…')
                                  : (lang === 'fr' ? 'Vérifier' : 'Check')}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleIntlDepositSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <h3 className="text-xs font-extrabold">
                  {lang === 'fr'
                    ? `Recharge instantanée bientôt disponible (${currentUser.nationality || 'International'})`
                    : `Instant Topup Coming Soon to ${currentUser.nationality || 'Your Country'}`}
                </h3>
                <p className="text-[11px] leading-relaxed">
                  {lang === 'fr'
                    ? `La recharge mobile automatique est actuellement disponible au Cameroun uniquement. Utilisez les instructions Admin ci-dessous et envoyez votre capture — crédité sous ${intlConfig.processingEtaText}.`
                    : `Local automated topup is currently available in Cameroon only. Use the Admin payment instructions below and upload your screenshot proof — Admin will credit your wallet within ${intlConfig.processingEtaText}.`}
                </p>
              </div>

              <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3.5 space-y-2">
                <span className="text-[11px] font-extrabold text-[#2D151E] block">
                  {intlConfig.bitcoinLabel || (lang === 'fr' ? 'Lien Bitcoin / Paiement Admin' : 'Admin Bitcoin / Payment Link')}
                </span>
                <div
                  onClick={handleCopyBtc}
                  className="bg-white border border-[#E5D7CE] p-2.5 rounded-xl cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="font-mono text-xs font-bold text-[#2D151E] break-all">
                    {intlConfig.bitcoinAddressOrLink}
                  </span>
                  {copiedBtc ? <Check size={14} className="text-emerald-600 shrink-0" /> : <Copy size={14} className="shrink-0" />}
                </div>
                <p className="text-[11px] text-[#8A767E] leading-relaxed">
                  {lang === 'fr' ? intlConfig.instructionsFr : intlConfig.instructionsEn}
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? `Montant du dépôt (${currencyMeta.label})` : `Deposit Amount (${currencyMeta.label})`}
                  </label>
                  <input
                    type="number"
                    min={cfaToLocalAmount(500, currentUser)}
                    step="any"
                    required
                    value={intlDeposit.localAmountStr}
                    onChange={(e) =>
                      setIntlDeposit({ ...intlDeposit, localAmountStr: e.target.value })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
                  />
                  <span className="text-[10px] text-[#8A767E] mt-1 block">
                    {lang === 'fr' ? 'Équivalent :' : 'Equivalent:'}{' '}
                    {localToCfaAmount(intlDepositLocalNum, currentUser).toLocaleString()} CFA
                  </span>
                </div>

                <input
                  type="text"
                  required
                  value={intlDeposit.senderRef}
                  onChange={(e) => setIntlDeposit({ ...intlDeposit, senderRef: e.target.value })}
                  placeholder={lang === 'fr' ? 'Hash / Référence de transaction' : 'Transaction Hash / Payment Reference'}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono text-[#2D151E]"
                />

                <input
                  type="text"
                  value={intlDeposit.note}
                  onChange={(e) => setIntlDeposit({ ...intlDeposit, note: e.target.value })}
                  placeholder={lang === 'fr' ? "Note facultative pour l'Admin" : 'Optional note for Admin'}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />

                {intlDeposit.screenshotUrl ? (
                  <div className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE]">
                    <img src={intlDeposit.screenshotUrl} alt="Proof" className="w-12 h-12 rounded-xl object-cover" />
                    <button
                      type="button"
                      onClick={() => setIntlDeposit({ ...intlDeposit, screenshotUrl: '' })}
                      className="text-xs font-bold text-rose-600 cursor-pointer"
                    >
                      {lang === 'fr' ? 'Retirer la capture' : 'Remove Screenshot'}
                    </button>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-[#E5D7CE] rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 bg-[#FAF4F0] cursor-pointer text-xs font-bold text-[#2D151E]">
                    <Upload size={18} className="text-[#FF4A70]" />
                    <span>
                      {lang === 'fr'
                        ? "Importer la capture de paiement pour vérification"
                        : 'Upload Payment Screenshot for Admin Verification'}
                    </span>
                    <input type="file" accept="image/*" onChange={handleIntlScreenshotChange} className="hidden" />
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                {isSubmitting
                  ? lang === 'fr'
                    ? 'Envoi en cours...'
                    : 'Submitting...'
                  : lang === 'fr'
                  ? "Envoyer la preuve à l'Admin"
                  : 'Submit Deposit Proof to Admin'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: DIRECT TRANSFER */}
      {activeTab === 'send' && (
        <form onSubmit={handleSendSubmit} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          <div>
            <h3 className="text-sm font-bold text-[#2D151E] mb-1">
              {lang === 'fr' ? 'Transfert Direct de Portefeuille' : 'Direct Wallet Transfer'}
            </h3>
            <p className="text-xs text-[#8A767E]">
              {lang === 'fr'
                ? 'Envoyez instantanément par @pseudo, ID portefeuille, e-mail ou téléphone.'
                : 'Send money instantly by `@username`, Wallet ID, email, or phone.'}
            </p>
          </div>
          <MemberLookupInput
            required
            lang={lang}
            currentUserId={currentUser.id}
            value={sendForm.recipientQuery}
            onChange={(val) => setSendForm({ ...sendForm, recipientQuery: val })}
            placeholder={lang === 'fr' ? 'Choisir un membre ou taper @pseudo...' : 'Tap to pick member or type @username...'}
          />
          <div>
            <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
              {lang === 'fr' ? `Montant (${currencyMeta.label})` : `Amount (${currencyMeta.label})`}
            </label>
            <input
              type="number"
              min={cfaToLocalAmount(100, currentUser)}
              step="any"
              required
              value={sendForm.localAmountStr}
              onChange={(e) => setSendForm({ ...sendForm, localAmountStr: e.target.value })}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
            />
          </div>
          <input
            type="text"
            value={sendForm.note}
            onChange={(e) => setSendForm({ ...sendForm, note: e.target.value })}
            placeholder={lang === 'fr' ? 'Note (facultatif)' : 'Note (optional)'}
            className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
          />
          <button
            type="submit"
            disabled={isSubmitting || sendLocalNum <= 0 || availableBalanceCfa < localToCfaAmount(sendLocalNum, currentUser)}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSubmitting && <Loader2 size={14} className="animate-spin" />}
            <span>
              {lang === 'fr' ? 'Envoyer' : 'Send'}{' '}
              {formatMoney(localToCfaAmount(sendLocalNum, currentUser), currentUser)}
            </span>
          </button>
        </form>
      )}

      {/* TAB 4: WITHDRAW (FAPSHI MOBILE MONEY PAYOUT) */}
      {activeTab === 'withdraw' && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          <form onSubmit={handleWithdrawSubmit} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                  <Smartphone size={15} className="text-[#FF4A70]" />
                  <span>
                    {lang === 'fr' ? 'Retrait vers Mobile Money' : 'Withdraw to Mobile Money'}
                  </span>
                </h3>
                <p className="text-xs text-[#8A767E] mt-0.5">
                  {lang === 'fr'
                    ? `Paiement MTN MoMo / Orange Money via Fapshi. ${formatMoney(15000, currentUser)}/jour sans KYC, frais de 5%.`
                    : `MTN MoMo / Orange Money payout via Fapshi. ${formatMoney(15000, currentUser)}/day without KYC, 5% fee.`}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[10px] font-black text-[#2D151E] shrink-0">
                Fapshi
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="px-3 py-2 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-[11px]">
                <span className="text-[#8A767E] block">
                  {lang === 'fr' ? 'Retirable (confirmé) :' : 'Withdrawable (confirmed):'}
                </span>
                <span className="font-black text-[#2D151E]">
                  {walletSummaryLoading ? '…' : formatMoney(serverWithdrawableCfa, currentUser)}
                </span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-[11px]">
                <span className="text-[#8A767E] block">
                  {lang === 'fr' ? "Retiré aujourd'hui :" : 'Withdrawn today:'}
                </span>
                <span className="font-black text-[#2D151E]">
                  {formatMoney(serverWithdrawnTodayCfa, currentUser)} / {formatMoney(15000, currentUser)}
                </span>
              </div>
            </div>

            {!fapshiPayoutActive && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] leading-relaxed text-amber-900">
                {lang === 'fr'
                  ? 'Les retraits Mobile Money ne sont pas encore activés sur le serveur. Aucun paiement ne sera envoyé.'
                  : 'Mobile money withdrawals are not enabled on the server yet. No payout will be sent.'}
              </p>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-[#8A767E]">
                  {lang === 'fr'
                    ? `Montant à retirer (${currencyMeta.label})`
                    : `Amount to Withdraw (${currencyMeta.label})`}
                </label>
                <span className="text-[10px] font-bold text-[#8A767E]">
                  {lang === 'fr' ? 'Min :' : 'Min:'} {formatMoney(550, currentUser)}
                </span>
              </div>
              <input
                type="number"
                min={cfaToLocalAmount(550, currentUser)}
                max={cfaToLocalAmount(500000, currentUser)}
                step="any"
                required
                value={withdrawForm.localAmountStr}
                onChange={(e) =>
                  setWithdrawForm({ ...withdrawForm, localAmountStr: e.target.value })
                }
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
              />

              <div className="p-3 bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl mt-2 text-[11px] space-y-1 text-[#8A767E]">
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Montant brut :' : 'Gross Amount:'}</span>
                  <span className="text-[#2D151E] font-bold">
                    {formatMoney(requestedWithdrawCfa, currentUser)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>{lang === 'fr' ? 'Frais de service (5%) :' : 'Service Fee (5%):'}</span>
                  <span className="text-rose-600 font-semibold">
                    -{formatMoney(totalFeeCfa, currentUser)}
                  </span>
                </div>
                <div className="flex justify-between font-black border-t border-[#E5D7CE] pt-1 text-[#FF4A70] text-xs">
                  <span>{lang === 'fr' ? 'Montant net reçu :' : 'Net Payout You Receive:'}</span>
                  <span>{formatMoney(netWithdrawCfa, currentUser)}</span>
                </div>
              </div>
            </div>

            {kycBlockedForThisAmount ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2.5">
                <ShieldCheck size={28} className="mx-auto text-[#FF4A70]" />
                <p className="text-xs font-extrabold text-[#2D151E]">
                  {lang === 'fr'
                    ? `Vérification d'identité requise au-delà de ${formatMoney(15000, currentUser)}/jour`
                    : `ID Verification Required Above ${formatMoney(15000, currentUser)}/Day`}
                </p>
                <p className="text-[11px] text-[#8A767E]">
                  {lang === 'fr'
                    ? `Vérifiez votre identité pour retirer plus de ${formatMoney(15000, currentUser)} en une journée, ou réduisez le montant.`
                    : `Verify your ID to withdraw more than ${formatMoney(15000, currentUser)} in a single day, or lower your withdrawal amount.`}
                </p>
                {onOpenKYC && (
                  <button
                    type="button"
                    onClick={onOpenKYC}
                    className="py-2 px-5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-sm"
                  >
                    {lang === 'fr' ? 'Vérifier mon identité' : 'Verify ID Now'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Réseau Mobile Money' : 'Mobile Money Network'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'MTN', label: 'MTN MoMo' },
                      { id: 'ORANGE', label: 'Orange' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setWithdrawForm({
                            ...withdrawForm,
                            medium: m.id as 'MTN' | 'ORANGE'
                          })
                        }
                        className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                          withdrawForm.medium === m.id
                            ? 'bg-[#2D151E] text-white border-[#2D151E]'
                            : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                      {lang === 'fr' ? 'Numéro de téléphone *' : 'Phone Number *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={withdrawForm.phone}
                      onChange={(e) => setWithdrawForm({ ...withdrawForm, phone: e.target.value })}
                      placeholder={lang === 'fr' ? 'Ex : 671234567' : 'Enter phone number (e.g. 671234567)'}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                      {lang === 'fr'
                        ? 'Retapez le numéro de téléphone pour confirmer *'
                        : 'Re-type Phone Number to Confirm *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={withdrawForm.phoneConfirm}
                      onChange={(e) =>
                        setWithdrawForm({ ...withdrawForm, phoneConfirm: e.target.value })
                      }
                      placeholder={
                        lang === 'fr'
                          ? 'Confirmez votre numéro de téléphone *'
                          : 'Re-type phone number to verify accuracy *'
                      }
                      className={`w-full bg-[#FAF4F0] border rounded-xl p-2.5 text-xs text-[#2D151E] ${
                        withdrawForm.phoneConfirm && !withdrawPhonesMatch
                          ? 'border-rose-400'
                          : 'border-[#E5D7CE]'
                      }`}
                    />
                    {withdrawForm.phoneConfirm && !withdrawPhonesMatch && (
                      <p className="text-[10px] text-rose-600 font-semibold mt-1">
                        {lang === 'fr'
                          ? 'Saisissez un numéro camerounais valide et identique dans les deux champs.'
                          : 'Enter the same valid Cameroon number in both fields.'}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                      {lang === 'fr' ? 'Nom du bénéficiaire (optionnel)' : 'Recipient Name (optional)'}
                    </label>
                    <input
                      type="text"
                      value={withdrawForm.recipientName}
                      onChange={(e) =>
                        setWithdrawForm({ ...withdrawForm, recipientName: e.target.value })
                      }
                      placeholder={lang === 'fr' ? 'Nom sur le compte MoMo' : 'Name on the MoMo account'}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                    />
                  </div>
                </div>
              </>
            )}

            <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] leading-relaxed text-amber-900">
              {lang === 'fr'
                ? 'Seuls les fonds confirmés par Fapshi (recharges et transferts reçus) peuvent être retirés automatiquement. Les retraits sont définitifs : vérifiez bien le numéro. Le solde de l’opérateur peut prendre quelques minutes.'
                : 'Only funds confirmed through Fapshi (top-ups and received transfers) can be withdrawn automatically. Withdrawals are final, so double-check the number. The operator may take a few minutes to confirm.'}
            </p>
            <button
              type="submit"
              disabled={
                fapshiLoading ||
                !fapshiPayoutActive ||
                !walletAuthMatchesCurrentUser ||
                requestedWithdrawCfa < 550 ||
                requestedWithdrawCfa > serverWithdrawableCfa ||
                !withdrawPhonesMatch
              }
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {fapshiLoading && <Loader2 size={14} className="animate-spin" />}
              {lang === 'fr'
                ? `Retirer ${formatMoney(netWithdrawCfa, currentUser)}`
                : `Withdraw ${formatMoney(netWithdrawCfa, currentUser)}`}
            </button>
          </form>

          <div className="pt-3 border-t border-[#EFE3DB] space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-[#2D151E] flex items-center gap-1.5">
                <History size={13} className="text-[#FF4A70]" />
                <span>{lang === 'fr' ? 'Retraits récents' : 'Recent Withdrawals'}</span>
              </h4>
              <button
                type="button"
                onClick={() => void refreshPayoutHistory()}
                disabled={payoutHistoryLoading}
                className="text-[10px] font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer disabled:opacity-50 flex items-center gap-1"
              >
                {payoutHistoryLoading && <Loader2 size={11} className="animate-spin" />}
                {lang === 'fr' ? 'Actualiser' : 'Refresh'}
              </button>
            </div>

            {payoutHistoryLoading && payoutHistory.length === 0 ? (
              <p className="text-[11px] text-[#8A767E]">
                {lang === 'fr' ? 'Chargement des retraits…' : 'Loading withdrawals…'}
              </p>
            ) : payoutHistory.length === 0 ? (
              <p className="text-[11px] text-[#8A767E]">
                {lang === 'fr' ? 'Aucun retrait pour le moment.' : 'No withdrawals yet.'}
              </p>
            ) : (
              <div className="space-y-2">
                {payoutHistory.map((item) => {
                  const pending = ['CREATING', 'CREATED', 'PENDING', 'UNKNOWN', 'PROCESSING'].includes(item.status);
                  const failed = ['FAILED', 'CREATE_FAILED', 'EXPIRED'].includes(item.status);
                  return (
                    <div
                      key={item.payoutId}
                      className="p-2.5 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#2D151E]">
                          {formatMoney(item.netCfa, currentUser)}
                          <span className="text-[#8A767E] font-normal"> → {item.phone}</span>
                        </p>
                        <p className="text-[10px] text-[#8A767E]">
                          {new Date(item.createdAt).toLocaleString()}
                          {item.feeCfa > 0 ? ` · ${lang === 'fr' ? 'frais' : 'fee'} ${formatMoney(item.feeCfa, currentUser)}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black ${
                            item.status === 'SUCCESSFUL'
                              ? 'bg-emerald-100 text-emerald-700'
                              : failed
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.status === 'EXPIRED'
                            ? 'FAILED'
                            : item.status === 'PROCESSING'
                            ? (lang === 'fr' ? 'EN COURS (≤1h)' : 'PROCESSING (≤1h)')
                            : item.status}
                        </span>
                        {pending && (
                          <button
                            type="button"
                            onClick={() => void handleCheckPayoutStatus(item.payoutId)}
                            disabled={payoutCheckingId === item.payoutId}
                            className="text-[9px] font-bold text-[#FF4A70] cursor-pointer disabled:opacity-50 flex items-center gap-1"
                          >
                            {payoutCheckingId === item.payoutId && (
                              <Loader2 size={9} className="animate-spin" />
                            )}
                            {lang === 'fr' ? 'Vérifier' : 'Check'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: ESCROW SERVICE */}
      {activeTab === 'escrow' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateEscrow} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3.5 shadow-sm">
            <div>
              <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                <Scale size={15} className="text-[#FF4A70]" />
                <span>
                  {lang === 'fr'
                    ? 'Créer un Contrat Séquestre Protégé'
                    : 'Create Protected Escrow Contract'}
                </span>
              </h3>
              <p className="text-[11px] text-[#8A767E]">
                {lang === 'fr'
                  ? 'Trouvez un membre par @pseudo ou ID portefeuille et choisissez 1 des 3 options de libération.'
                  : 'Find member by `@username` or Wallet ID and choose 1 of the 3 escrow release plans.'}
              </p>
            </div>

            <MemberLookupInput
              required
              lang={lang}
              currentUserId={currentUser.id}
              value={escrowForm.workerQuery}
              onChange={(val) => setEscrowForm({ ...escrowForm, workerQuery: val })}
              placeholder={
                lang === 'fr'
                  ? 'Choisir un prestataire ou taper @pseudo...'
                  : 'Tap to pick worker or type @username...'
              }
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={escrowForm.title}
                onChange={(e) => setEscrowForm({ ...escrowForm, title: e.target.value })}
                placeholder={lang === 'fr' ? 'Titre du service / mission' : 'Job / Service Title'}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
              <input
                type="number"
                min={cfaToLocalAmount(500, currentUser)}
                step="any"
                value={escrowForm.localAmountStr}
                onChange={(e) =>
                  setEscrowForm({ ...escrowForm, localAmountStr: e.target.value })
                }
                placeholder={lang === 'fr' ? `Montant (${currencyMeta.label})` : `Amount (${currencyMeta.label})`}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[#8A767E]">
                {lang === 'fr' ? 'Option de libération des fonds' : 'Payment Release Plan'}
              </label>
              {[
                {
                  id: 'full_hold',
                  title:
                    lang === 'fr'
                      ? '1. Blocage Total (100% Séquestré)'
                      : '1. Full Hold (100% Held)',
                  desc:
                    lang === 'fr'
                      ? 'Conservé sous séquestre jusqu’à ce que le client valide la fin du travail.'
                      : 'Held in escrow until client marks work complete.'
                },
                {
                  id: 'split_30_70',
                  title:
                    lang === 'fr'
                      ? '2. Plan 30% / 70%'
                      : '2. 30/70 Plan',
                  desc:
                    lang === 'fr'
                      ? '30% libérés immédiatement au démarrage, 70% à la livraison.'
                      : '30% released upfront on start, 70% upon completion.'
                },
                {
                  id: 'upfront_locked',
                  title:
                    lang === 'fr'
                      ? '3. Crédit Immédiat (Verrouillé)'
                      : '3. Upfront Credit (Locked Wallet)',
                  desc:
                    lang === 'fr'
                      ? 'Envoyez le montant total au portefeuille du prestataire. Il peut le voir mais ne peut pas l’utiliser tant que vous ne l’approuvez pas.'
                      : "Send the full amount to service provider's wallet. He can see it but can't use the money till you approve."
                }
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setEscrowForm({ ...escrowForm, plan: p.id as EscrowPlan })}
                  className={`w-full text-left p-2.5 rounded-2xl border transition cursor-pointer ${
                    escrowForm.plan === p.id
                      ? 'bg-[#FF4A70]/10 border-[#FF4A70]'
                      : 'bg-[#FAF4F0] border-[#E5D7CE]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-[#2D151E]">{p.title}</p>
                  <p className="text-[10px] text-[#8A767E]">{p.desc}</p>
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {lang === 'fr'
                ? `Financer le séquestre (${formatMoney(localToCfaAmount(escrowLocalNum, currentUser), currentUser)})`
                : `Fund ${formatMoney(localToCfaAmount(escrowLocalNum, currentUser), currentUser)} Escrow`}
            </button>
          </form>

          {escrows.map((esc) => {
            const isClient = esc.clientId === currentUser.id;
            const totalCfa = esc.totalCfa ?? (esc.totalSparks || 0) * 500;
            const releasedCfa = esc.releasedCfa ?? (esc.releasedSparks || 0) * 500;
            const lockedCfa = esc.lockedCfa ?? (esc.lockedSparks || 0) * 500;
            const partialStr =
              partialReleaseStrById[esc.id] !== undefined
                ? partialReleaseStrById[esc.id]
                : String(cfaToLocalAmount(Math.min(1000, lockedCfa), currentUser));
            const partialNum = parseFloat(partialStr) || 0;

            return (
              <div key={esc.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-[#2D151E]">{esc.title}</h4>
                    <p className="text-[10px] text-[#8A767E]">
                      {lang === 'fr' ? 'Client :' : 'Client:'} {esc.clientName} ↔{' '}
                      {lang === 'fr' ? 'Prestataire :' : 'Worker:'} {esc.workerName} · {esc.plan}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#FF4A70] uppercase">
                    {esc.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF4F0] rounded-2xl p-2.5 text-[11px]">
                  <div>
                    <span className="text-[#8A767E] block">Total</span>
                    <strong className="text-[#2D151E]">{formatMoney(totalCfa, currentUser)}</strong>
                  </div>
                  <div>
                    <span className="text-[#8A767E] block">{lang === 'fr' ? 'Libéré' : 'Released'}</span>
                    <strong className="text-emerald-600">{formatMoney(releasedCfa, currentUser)}</strong>
                  </div>
                  <div>
                    <span className="text-[#8A767E] block">{lang === 'fr' ? 'Bloqué' : 'Held'}</span>
                    <strong className="text-[#FF4A70]">{formatMoney(lockedCfa, currentUser)}</strong>
                  </div>
                </div>

                {serverEscrowIds.includes(esc.id) && (
                  <div className="space-y-2">
                    {esc.hasOpenDispute && (
                      <p className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                        {lang === 'fr' ? 'Litige ouvert — en attente de la décision d’un admin.' : 'Dispute open — awaiting admin resolution.'}
                      </p>
                    )}
                    {esc.latestProof && (
                      <div className="rounded-2xl bg-white border border-[#E5D7CE] p-3 space-y-1.5">
                        <p className="text-[11px] font-bold text-[#2D151E]">
                          {esc.latestProof.kind === 'delivery'
                            ? lang === 'fr' ? 'Preuve de livraison' : 'Delivery proof'
                            : lang === 'fr' ? 'Modifications demandées' : 'Changes requested'}
                          {' · '}
                          {new Date(esc.latestProof.createdAt).toLocaleString()}
                        </p>
                        {esc.latestProof.note && (
                          <p className="text-[11px] text-[#5C454F]">{esc.latestProof.note}</p>
                        )}
                        {esc.latestProof.mediaUrls?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {esc.latestProof.mediaUrls.map((url, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setViewingScreenshot(url)}
                                className="w-16 h-16 rounded-xl overflow-hidden border border-[#E5D7CE] cursor-pointer"
                              >
                                <img src={url} alt="Proof" className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {esc.autoReleaseAt && new Date(esc.autoReleaseAt).getTime() > Date.now() && (
                      <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        {lang === 'fr'
                          ? `Libération automatique dans moins de ${Math.ceil((new Date(esc.autoReleaseAt).getTime() - Date.now()) / 3600000)} h si aucune réponse.`
                          : `Auto-releases in under ${Math.ceil((new Date(esc.autoReleaseAt).getTime() - Date.now()) / 3600000)} h if there is no response.`}
                      </p>
                    )}
                    {esc.autoRefundAt && new Date(esc.autoRefundAt).getTime() > Date.now() && (
                      <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        {lang === 'fr'
                          ? `Remboursement automatique dans moins de ${Math.ceil((new Date(esc.autoRefundAt).getTime() - Date.now()) / 86400000)} j si aucune preuve n’est soumise.`
                          : `Auto-refunds in under ${Math.ceil((new Date(esc.autoRefundAt).getTime() - Date.now()) / 86400000)} d if no proof is submitted.`}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {!isClient && ['active', 'partially_released'].includes(esc.status) && !esc.hasOpenDispute && (
                        <button
                          type="button"
                          onClick={() => { setProofForEscrow(esc); setProofNote(''); setProofMediaUrls([]); }}
                          className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'fr' ? 'Envoyer la preuve de livraison' : 'Submit delivery proof'}
                        </button>
                      )}
                      {isClient && esc.latestProof?.kind === 'delivery' && !esc.hasOpenDispute && (
                        <button
                          type="button"
                          onClick={() => { setChangesEscrow(esc); setChangesNote(''); }}
                          className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'fr' ? 'Demander des modifications' : 'Request changes'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {lockedCfa > 0 && esc.status !== 'disputed' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isClient && (
                      <>
                        <input
                          type="number"
                          min={cfaToLocalAmount(100, currentUser)}
                          max={cfaToLocalAmount(lockedCfa, currentUser)}
                          step="any"
                          value={partialStr}
                          onChange={(e) =>
                            setPartialReleaseStrById({
                              ...partialReleaseStrById,
                              [esc.id]: e.target.value
                            })
                          }
                          className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReleaseEscrow(esc.id, partialNum, false)}
                          className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'fr' ? 'Libération partielle' : 'Partial Release'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleReleaseEscrow(esc.id, cfaToLocalAmount(lockedCfa, currentUser), true)
                          }
                          className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'fr' ? 'Valider & Libérer tout' : 'Mark Complete & Unlock'}
                        </button>
                      </>
                    )}
                    {isClient && releasedCfa === 0 && esc.status === 'active' && serverEscrowIds.includes(esc.id) && (
                      <button
                        type="button"
                        onClick={() => void handleCancelServerEscrow(esc.id)}
                        className="py-1.5 px-3 rounded-full bg-white border border-[#E5D7CE] text-[#8A767E] text-[11px] font-bold cursor-pointer"
                      >
                        {lang === 'fr' ? 'Annuler le séquestre' : 'Cancel Escrow'}
                      </button>
                    )}
                    {isClient && (
                      <button
                        type="button"
                        onClick={() => setDisputingEscrow(esc)}
                        className="py-1.5 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer ml-auto"
                      >
                        {lang === 'fr' ? 'Signaler litige' : 'Dispute'}
                      </button>
                    )}
                  </div>
                )}

                {esc.resolutionNotes && (
                  <p className="text-[11px] text-emerald-700 bg-emerald-50 p-2 rounded-xl">
                    {esc.resolutionNotes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 6: SAVINGS & JOINT SAVINGS */}
      {activeTab === 'savings' && (
        <div className="space-y-4">
          {onOpenDjangi && (
            <button
              type="button"
              onClick={onOpenDjangi}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2 shadow-sm"
            >
              <PiggyBank size={16} />
              {lang === 'fr' ? 'Ouvrir Djangi (Individuel & Groupe)' : 'Open Djangi (Personal & Group)'}
            </button>
          )}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-[#EFE3DB] rounded-2xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setSavingsType('personal')}
              className={`py-2 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 ${
                savingsType === 'personal' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
              }`}
            >
              <PiggyBank size={14} />{' '}
              {lang === 'fr' ? 'Coffres Personnels' : 'Personal Vaults'}
            </button>
            <button
              type="button"
              onClick={() => setSavingsType('joint')}
              className={`py-2 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 ${
                savingsType === 'joint' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
              }`}
            >
              <Users size={14} />{' '}
              {lang === 'fr' ? 'Épargne Conjointe' : 'Joint Savings'}
            </button>
          </div>

          {savingsType === 'personal' ? (
            <div className="space-y-3">
              <form onSubmit={handleCreatePersonalVault} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-2xs">
                <h4 className="text-xs font-extrabold text-[#2D151E]">
                  {lang === 'fr' ? 'Créer un Coffre Personnel' : 'Create Personal Savings Vault'}
                </h4>
                <input
                  type="text"
                  required
                  value={personalForm.title}
                  onChange={(e) => setPersonalForm({ ...personalForm, title: e.target.value })}
                  placeholder={lang === 'fr' ? 'Objectif (ex: Voyage Décembre)' : 'Goal Title (e.g. December Travel Fund)'}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={cfaToLocalAmount(500, currentUser)}
                    step="any"
                    value={personalForm.targetLocalStr}
                    onChange={(e) =>
                      setPersonalForm({ ...personalForm, targetLocalStr: e.target.value })
                    }
                    placeholder={lang === 'fr' ? `Objectif (${currencyMeta.label})` : `Target (${currencyMeta.label})`}
                    className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold"
                  />
                  <input
                    type="date"
                    value={personalForm.targetDate}
                    onChange={(e) => setPersonalForm({ ...personalForm, targetDate: e.target.value })}
                    className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-full bg-[#2D151E] text-white text-xs font-bold cursor-pointer">
                  {lang === 'fr' ? 'Créer le Coffre Personnel' : 'Create Personal Vault'}
                </button>
              </form>

              {personalVaults.map((v) => {
                const currCfa = v.currentCfa ?? (v.currentSparks || 0) * 500;
                const tgtCfa = v.targetCfa ?? (v.targetSparks || 0) * 500;
                const depStr =
                  depositAmtLocalStrByVault[v.id] !== undefined
                    ? depositAmtLocalStrByVault[v.id]
                    : String(cfaToLocalAmount(1000, currentUser));
                return (
                  <div key={v.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-xs font-extrabold text-[#2D151E]">{v.title}</p>
                        <p className="text-[10px] text-[#8A767E]">
                          {lang === 'fr' ? 'Date cible :' : 'Target Date:'} {v.targetDate}
                        </p>
                      </div>
                      <strong className="text-xs text-[#FF4A70]">
                        {formatMoney(currCfa, currentUser)} / {formatMoney(tgtCfa, currentUser)}
                      </strong>
                    </div>
                    {v.status !== 'withdrawn' && (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={cfaToLocalAmount(100, currentUser)}
                          step="any"
                          value={depStr}
                          onChange={(e) =>
                            setDepositAmtLocalStrByVault({
                              ...depositAmtLocalStrByVault,
                              [v.id]: e.target.value
                            })
                          }
                          className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleDepositVault(v.id, false)}
                          className="py-1.5 px-3 rounded-full bg-[#FF4A70] text-white text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'fr' ? 'Déposer' : 'Deposit'}
                        </button>
                        {currCfa > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = storage.withdrawPersonalSavings(currentUser, v.id);
                              setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                              onRefreshUser();
                            }}
                            className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold cursor-pointer ml-auto"
                          >
                            {lang === 'fr' ? 'Tout retirer' : 'Withdraw All'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <form onSubmit={handleCreateJointVault} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-2xs">
                <h4 className="text-xs font-extrabold text-[#2D151E]">
                  {lang === 'fr' ? 'Démarrer une Épargne Conjointe (2+ Personnes)' : 'Start Joint Savings (2+ People)'}
                </h4>

                {/* Contract Mode Selector (Item 16) */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-[#8A767E]">
                    {lang === 'fr' ? 'Mode de contrôle du contrat' : 'Contract Governance Mode'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setJointForm({ ...jointForm, contractMode: 'all_agree' })}
                      className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                        jointForm.contractMode === 'all_agree'
                          ? 'bg-[#FF4A70]/10 border-[#FF4A70]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#2D151E]">
                        {lang === 'fr' ? '1. Accord Unanime' : '1. Unanimous Approval'}
                      </p>
                      <p className="text-[10px] text-[#8A767E] mt-0.5">
                        {lang === 'fr'
                          ? 'Tous les membres doivent approuver avant tout retrait.'
                          : 'All members must agree before funds can be withdrawn.'}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJointForm({ ...jointForm, contractMode: 'controlled_percentage' })}
                      className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                        jointForm.contractMode === 'controlled_percentage'
                          ? 'bg-[#7C3AED]/10 border-[#7C3AED]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#2D151E]">
                        {lang === 'fr' ? '2. Accès Contrôlé (Admin + %/jour)' : '2. Controlled Access (Admin + %/day)'}
                      </p>
                      <p className="text-[10px] text-[#8A767E] mt-0.5">
                        {lang === 'fr'
                          ? 'Vous restez Admin (100%). Les membres retirent jusqu’à leur % quotidien avec motif obligatoire.'
                          : 'Creator has full Admin control. Members withdraw up to a daily % limit with mandatory reason.'}
                      </p>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <MemberLookupInput
                    required
                    lang={lang}
                    currentUserId={currentUser.id}
                    value={jointForm.partnerQuery}
                    onChange={(val) => setJointForm({ ...jointForm, partnerQuery: val })}
                    placeholder={
                      lang === 'fr'
                        ? 'Choisir le partenaire #2 (@pseudo ou ID) *'
                        : 'Pick partner #2 (@username or Wallet ID) *'
                    }
                  />
                  {jointForm.contractMode === 'controlled_percentage' && (
                    <div className="flex items-center gap-2 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2">
                      <span className="text-[11px] font-bold text-[#5C454F] flex-1">
                        {lang === 'fr'
                          ? 'Limite quotidienne Partenaire #2 (%) :'
                          : 'Partner #2 Daily Withdrawal Limit (%):'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={jointForm.partnerPctStr}
                        onChange={(e) => setJointForm({ ...jointForm, partnerPctStr: e.target.value })}
                        className="w-20 bg-white border border-[#E5D7CE] rounded-lg px-2 py-1 text-xs font-extrabold text-right text-[#2D151E]"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <MemberLookupInput
                    lang={lang}
                    currentUserId={currentUser.id}
                    value={jointForm.extraPartnerQuery}
                    onChange={(val) => setJointForm({ ...jointForm, extraPartnerQuery: val })}
                    placeholder={
                      lang === 'fr'
                        ? 'Partenaire #3 facultatif (@pseudo ou ID)'
                        : 'Optional partner #3 (@username or Wallet ID)'
                    }
                  />
                  {jointForm.contractMode === 'controlled_percentage' && jointForm.extraPartnerQuery.trim() && (
                    <div className="flex items-center gap-2 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2">
                      <span className="text-[11px] font-bold text-[#5C454F] flex-1">
                        {lang === 'fr'
                          ? 'Limite quotidienne Partenaire #3 (%) :'
                          : 'Partner #3 Daily Withdrawal Limit (%):'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        value={jointForm.extraPartnerPctStr}
                        onChange={(e) => setJointForm({ ...jointForm, extraPartnerPctStr: e.target.value })}
                        className="w-20 bg-white border border-[#E5D7CE] rounded-lg px-2 py-1 text-xs font-extrabold text-right text-[#2D151E]"
                      />
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={jointForm.title}
                  onChange={(e) => setJointForm({ ...jointForm, title: e.target.value })}
                  placeholder={lang === 'fr' ? 'Objectif commun (ex: Caution Appartement)' : 'Shared Goal (e.g. Apartment Deposit)'}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={cfaToLocalAmount(1000, currentUser)}
                    step="any"
                    value={jointForm.targetLocalStr}
                    onChange={(e) =>
                      setJointForm({ ...jointForm, targetLocalStr: e.target.value })
                    }
                    className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold"
                  />
                  <input
                    type="date"
                    value={jointForm.targetDate}
                    onChange={(e) => setJointForm({ ...jointForm, targetDate: e.target.value })}
                    className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-bold cursor-pointer">
                  {lang === 'fr' ? 'Créer le Coffre Conjoint' : 'Create Joint Savings Vault'}
                </button>
              </form>

              {jointVaults.map((jv) => {
                const members = jv.memberIds && jv.memberIds.length >= 2 ? jv.memberIds : [jv.creatorId, jv.partnerId];
                const contribMap = jv.contributionsByUserCfa || {
                  [jv.creatorId]: (jv.creatorContributedSparks || 0) * 500,
                  [jv.partnerId]: (jv.partnerContributedSparks || 0) * 500
                };
                const totalSavedCfa = storage.getJointVaultTotalCfa(jv);
                const targetCfa = jv.targetCfa ?? (jv.targetSparks || 0) * 500;
                const isControlled = jv.contractMode === 'controlled_percentage';
                const isCreator = currentUser.id === jv.creatorId;
                const iApproved = Boolean(jv.withdrawalApprovals[currentUser.id]);
                const approvedCount = members.filter((id) => Boolean(jv.withdrawalApprovals[id])).length;
                const jointTxs = jv.transactions || [];

                const myRemainingDailyCfa = isControlled
                  ? storage.getMemberRemainingDailyAllowanceCfa(jv, currentUser.id)
                  : totalSavedCfa;
                const myPctLimit = isCreator ? 100 : jv.memberDailyPercentLimits?.[currentUser.id] ?? 0;

                const depStr =
                  depositAmtLocalStrByVault[jv.id] !== undefined
                    ? depositAmtLocalStrByVault[jv.id]
                    : String(cfaToLocalAmount(1000, currentUser));

                const ctrlWithdrawStr =
                  ctrlWithdrawAmtStrByVault[jv.id] !== undefined
                    ? ctrlWithdrawAmtStrByVault[jv.id]
                    : '';

                return (
                  <div key={jv.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-2xs">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-xs font-extrabold text-[#2D151E]">{jv.title}</p>
                          <span
                            className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase ${
                              isControlled
                                ? 'bg-[#7C3AED]/10 text-[#7C3AED] border border-[#7C3AED]/20'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {isControlled
                              ? lang === 'fr'
                                ? 'Accès Contrôlé'
                                : 'Controlled Access'
                              : lang === 'fr'
                              ? 'Accord Unanime'
                              : 'All-Agree'}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#8A767E] mt-0.5">
                          {members.length} {lang === 'fr' ? 'membres' : 'members'} ·{' '}
                          {lang === 'fr' ? 'Objectif :' : 'Target:'} {formatMoney(targetCfa, currentUser)}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-[#FF4A70] block">
                          {formatMoney(totalSavedCfa, currentUser)}
                        </span>
                        <span className="text-[10px] text-[#8A767E]">
                          {lang === 'fr' ? 'Solde Conjoint' : 'Joint Balance'}
                        </span>
                      </div>
                    </div>

                    {/* Per-member contribution & limit summary */}
                    <div className="bg-[#FAF4F0] border border-[#EFE3DB] rounded-2xl p-2.5 space-y-1.5 text-[11px]">
                      {members.map((mid) => {
                        const u = allUsers.find((usr) => usr.id === mid);
                        const name =
                          u?.displayName ||
                          (mid === jv.creatorId ? jv.creatorName : mid === jv.partnerId ? jv.partnerName : 'Member');
                        const pct = mid === jv.creatorId ? 100 : jv.memberDailyPercentLimits?.[mid] ?? 0;
                        const remCfa = isControlled
                          ? storage.getMemberRemainingDailyAllowanceCfa(jv, mid)
                          : 0;
                        return (
                          <div key={mid} className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                              <span className="text-[#2D151E] font-semibold truncate">
                                {name}{' '}
                                {!isControlled && jv.withdrawalApprovals[mid]
                                  ? lang === 'fr'
                                    ? '✓ Approuvé'
                                    : '✓ Approved'
                                  : ''}
                              </span>
                              {mid === jv.creatorId && isControlled && (
                                <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-[#2D151E] text-white">
                                  {lang === 'fr' ? 'Admin (100%)' : 'Admin (100%)'}
                                </span>
                              )}
                              {mid !== jv.creatorId && isControlled && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-white border border-[#E5D7CE] text-[#7C3AED]">
                                  {pct}%/{lang === 'fr' ? 'jour' : 'day'} ({formatMoney(remCfa, currentUser)}{' '}
                                  {lang === 'fr' ? 'dispo' : 'left'})
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-[#8A767E] shrink-0">
                              {formatMoney(contribMap[mid] || 0, currentUser)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {jv.status === 'active' && (
                      <div className="space-y-2.5">
                        {/* Deposit / Contribute row */}
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={cfaToLocalAmount(100, currentUser)}
                            step="any"
                            value={depStr}
                            onChange={(e) =>
                              setDepositAmtLocalStrByVault({
                                ...depositAmtLocalStrByVault,
                                [jv.id]: e.target.value
                              })
                            }
                            className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleDepositVault(jv.id, true)}
                            className="py-1.5 px-3 rounded-full bg-[#FF4A70] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {lang === 'fr' ? 'Contribuer' : 'Contribute'}
                          </button>

                          {!isControlled && totalSavedCfa > 0 && (
                            <button
                              type="button"
                              disabled={iApproved}
                              onClick={() => {
                                const res = storage.approveJointSavingsWithdrawal(currentUser, jv.id);
                                setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                onRefreshUser();
                              }}
                              className="py-1.5 px-3 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer ml-auto disabled:opacity-50"
                            >
                              {iApproved
                                ? lang === 'fr'
                                  ? `Approuvé (${approvedCount}/${members.length})`
                                  : `Agreed (${approvedCount}/${members.length})`
                                : lang === 'fr'
                                ? 'Approuver Retrait'
                                : 'Agree to Withdraw'}
                            </button>
                          )}
                        </div>

                        {!isControlled ? (
                          <p className="text-[10px] text-[#8A767E]">
                            {lang === 'fr'
                              ? `Les ${members.length} membres doivent approuver (${approvedCount}/${members.length}) avant le retrait.`
                              : `All ${members.length} involved members must agree (${approvedCount}/${members.length}) before withdrawal.`}
                          </p>
                        ) : (
                          /* Controlled Mode Withdrawal Box */
                          <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-[#2D151E]">
                                {isCreator
                                  ? lang === 'fr'
                                    ? 'Retrait Admin (jusqu’à 100%)'
                                    : 'Admin Withdrawal (up to 100%)'
                                  : lang === 'fr'
                                  ? `Retrait Membre (max ${myPctLimit}%/jour)`
                                  : `Member Withdrawal (max ${myPctLimit}%/day)`}
                              </span>
                              <span className="font-extrabold text-[#7C3AED]">
                                {lang === 'fr' ? 'Max dispo :' : 'Max today:'}{' '}
                                {formatMoney(myRemainingDailyCfa, currentUser)}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="number"
                                min={1}
                                step="any"
                                value={ctrlWithdrawStr}
                                onChange={(e) =>
                                  setCtrlWithdrawAmtStrByVault((prev) => ({
                                    ...prev,
                                    [jv.id]: e.target.value
                                  }))
                                }
                                placeholder={
                                  lang === 'fr'
                                    ? `Montant (${currencyMeta.label})`
                                    : `Amount (${currencyMeta.label})`
                                }
                                className="bg-white border border-[#E5D7CE] rounded-xl px-2.5 py-2 text-xs font-bold text-[#2D151E]"
                              />
                              <input
                                type="text"
                                value={ctrlWithdrawReasonByVault[jv.id] || ''}
                                onChange={(e) =>
                                  setCtrlWithdrawReasonByVault((prev) => ({
                                    ...prev,
                                    [jv.id]: e.target.value
                                  }))
                                }
                                placeholder={
                                  lang === 'fr'
                                    ? 'Motif obligatoire du retrait *'
                                    : 'Mandatory withdrawal reason *'
                                }
                                className="bg-white border border-[#E5D7CE] rounded-xl px-2.5 py-2 text-xs text-[#2D151E]"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={totalSavedCfa <= 0 || (!isCreator && myRemainingDailyCfa <= 0)}
                              onClick={() => handleControlledJointWithdraw(jv)}
                              className="w-full py-2 rounded-full bg-[#2D151E] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-45"
                            >
                              {lang === 'fr'
                                ? 'Retirer vers mon Portefeuille'
                                : 'Withdraw to My Wallet'}
                            </button>
                          </div>
                        )}

                        {/* Creator Admin Controls (Add Members & Edit % Limits / Mode) */}
                        {isCreator && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCtrlAdminOpenByVault((prev) => ({
                                  ...prev,
                                  [jv.id]: !prev[jv.id]
                                }))
                              }
                              className="text-[11px] font-bold text-[#7C3AED] flex items-center gap-1 cursor-pointer"
                            >
                              <Settings size={12} />
                              <span>
                                {ctrlAdminOpenByVault[jv.id]
                                  ? lang === 'fr'
                                    ? 'Masquer les paramètres Admin'
                                    : 'Hide Creator Admin Controls'
                                  : lang === 'fr'
                                  ? 'Gérer membres & limites % (Admin)'
                                  : 'Manage Members & Daily % Limits (Creator Admin)'}
                              </span>
                            </button>

                            {ctrlAdminOpenByVault[jv.id] && (
                              <div className="p-3 rounded-2xl bg-white border border-[#E5D7CE] space-y-3">
                                {/* Add Member */}
                                <div className="space-y-2">
                                  <p className="text-[11px] font-extrabold text-[#2D151E] flex items-center gap-1">
                                    <UserPlus size={12} className="text-[#FF4A70]" />
                                    <span>{lang === 'fr' ? 'Ajouter un membre' : 'Add Member to Contract'}</span>
                                  </p>
                                  <MemberLookupInput
                                    lang={lang}
                                    currentUserId={currentUser.id}
                                    value={addMemberQueryByVault[jv.id] || ''}
                                    onChange={(val) =>
                                      setAddMemberQueryByVault((prev) => ({ ...prev, [jv.id]: val }))
                                    }
                                    placeholder={
                                      lang === 'fr' ? 'Chercher membre (@pseudo)...' : 'Search member (@username)...'
                                    }
                                  />
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      step="any"
                                      value={addMemberPctStrByVault[jv.id] ?? '10'}
                                      onChange={(e) =>
                                        setAddMemberPctStrByVault((prev) => ({
                                          ...prev,
                                          [jv.id]: e.target.value
                                        }))
                                      }
                                      className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                                      placeholder="%"
                                    />
                                    <span className="text-[10px] text-[#8A767E]">
                                      {lang === 'fr' ? '% max / jour' : '% daily limit'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleAddJointMember(jv)}
                                      className="ml-auto py-1.5 px-3 rounded-full bg-[#FF4A70] text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      {lang === 'fr' ? 'Ajouter' : 'Add Member'}
                                    </button>
                                  </div>
                                </div>

                                {/* Adjust Existing Member Limits & Contract Mode */}
                                <div className="border-t border-[#EFE3DB] pt-2.5 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-extrabold text-[#2D151E]">
                                      {lang === 'fr' ? 'Mode du contrat :' : 'Contract Mode:'}
                                    </span>
                                    <select
                                      value={editModeByVault[jv.id] || jv.contractMode || 'all_agree'}
                                      onChange={(e) =>
                                        setEditModeByVault((prev) => ({
                                          ...prev,
                                          [jv.id]: e.target.value as JointSavingsContractMode
                                        }))
                                      }
                                      className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-lg px-2 py-1 text-[11px] font-bold text-[#2D151E]"
                                    >
                                      <option value="all_agree">
                                        {lang === 'fr' ? 'Accord Unanime' : 'Unanimous Approval'}
                                      </option>
                                      <option value="controlled_percentage">
                                        {lang === 'fr' ? 'Accès Contrôlé (%/jour)' : 'Controlled (Daily %)'}
                                      </option>
                                    </select>
                                  </div>

                                  {members
                                    .filter((mid) => mid !== jv.creatorId)
                                    .map((mid) => {
                                      const u = allUsers.find((usr) => usr.id === mid);
                                      const name =
                                        u?.displayName || (mid === jv.partnerId ? jv.partnerName : 'Member');
                                      const draftPct =
                                        editLimitsByVault[jv.id]?.[mid] !== undefined
                                          ? editLimitsByVault[jv.id][mid]
                                          : String(jv.memberDailyPercentLimits?.[mid] ?? 10);
                                      return (
                                        <div key={mid} className="flex items-center justify-between gap-2 text-[11px]">
                                          <span className="font-semibold text-[#2D151E] truncate">{name}</span>
                                          <div className="flex items-center gap-1.5">
                                            <input
                                              type="number"
                                              min={0}
                                              max={100}
                                              step="any"
                                              value={draftPct}
                                              onChange={(e) =>
                                                setEditLimitsByVault((prev) => ({
                                                  ...prev,
                                                  [jv.id]: {
                                                    ...(prev[jv.id] || {}),
                                                    [mid]: e.target.value
                                                  }
                                                }))
                                              }
                                              className="w-16 bg-[#FAF4F0] border border-[#E5D7CE] rounded-lg px-2 py-1 text-xs font-bold text-right"
                                            />
                                            <span className="text-[#8A767E]">%/{lang === 'fr' ? 'j' : 'd'}</span>
                                          </div>
                                        </div>
                                      );
                                    })}

                                  <button
                                    type="button"
                                    onClick={() => handleSaveControlledLimits(jv)}
                                    className="w-full py-2 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    {lang === 'fr' ? 'Enregistrer les paramètres' : 'Save Contract Settings'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Joint Savings Only Transaction History */}
                    <div className="border-t border-[#EFE3DB] pt-2.5 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E] block">
                        {lang === 'fr' ? 'Historique Conjoint' : 'Joint Savings History'} ({jointTxs.length})
                      </span>
                      {jointTxs.length === 0 ? (
                        <p className="text-[10px] text-[#8A767E]">
                          {lang === 'fr'
                            ? 'Aucun dépôt ou retrait conjoint pour le moment.'
                            : 'No joint deposits or withdrawals yet.'}
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {jointTxs.map((jtx) => (
                            <div
                              key={jtx.id}
                              className="text-[11px] bg-[#FAF4F0] px-2.5 py-2 rounded-xl space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#2D151E] font-semibold truncate">
                                  {jtx.userName} ·{' '}
                                  {jtx.type === 'deposit'
                                    ? lang === 'fr'
                                      ? 'Dépôt'
                                      : 'Deposited'
                                    : lang === 'fr'
                                    ? 'Retrait'
                                    : 'Withdrew'}
                                </span>
                                <span className={`font-bold shrink-0 ${jtx.type === 'deposit' ? 'text-emerald-600' : 'text-[#FF4A70]'}`}>
                                  {jtx.type === 'deposit' ? '+' : '-'}{formatMoney(jtx.cfaAmount, currentUser)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[10px] text-[#8A767E]">
                                <span>
                                  {new Date(jtx.createdAt).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                                {jtx.reason && (
                                  <span className="text-[#5C454F] italic truncate max-w-[220px]">
                                    {lang === 'fr' ? 'Motif :' : 'Reason:'} &ldquo;{jtx.reason}&rdquo;
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 7: SCHEDULED ALLOWANCES */}
      {activeTab === 'allowances' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-[#EFE3DB] rounded-2xl text-xs font-bold">
            {[
              { id: 'received', label: `${lang === 'fr' ? 'Reçus' : 'Received'} (${receivedAllowances.length})` },
              { id: 'sent', label: `${lang === 'fr' ? 'Envoyés' : 'Sent'} (${sentAllowances.length})` },
              { id: 'send', label: lang === 'fr' ? '+ Nouveau Don' : '+ New Gift' }
            ].map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setAllowanceTab(sub.id as 'send' | 'received' | 'sent')}
                className={`py-2 rounded-xl cursor-pointer transition ${
                  allowanceTab === sub.id ? 'bg-[#7C3AED] text-white' : 'text-[#8A767E]'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {allowanceTab === 'send' && (
            <form onSubmit={handleCreateAllowance} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3.5 shadow-sm">
              <div>
                <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                  <Gift size={16} className="text-[#7C3AED]" />
                  <span>
                    {lang === 'fr' ? 'Envoyer un Don / Allocation Programmé' : 'Send Scheduled Allowance Gift'}
                  </span>
                </h3>
                <p className="text-[11px] text-[#8A767E] mt-0.5">
                  {lang === 'fr'
                    ? 'Contrôlez le plafond retirable par heure, par jour ou à une date précise. Les montants non utilisés s’accumulent.'
                    : 'Control how much the recipient can withdraw hourly, daily, or all on a set date. Unused funds roll over automatically, and you stay in full control.'}
                </p>
              </div>

              <MemberLookupInput
                required
                lang={lang}
                currentUserId={currentUser.id}
                value={allowanceForm.recipientQuery}
                onChange={(val) => setAllowanceForm({ ...allowanceForm, recipientQuery: val })}
                placeholder={
                  lang === 'fr'
                    ? 'Choisir un bénéficiaire (@pseudo ou ID)'
                    : 'Pick recipient (@username or Wallet ID)'
                }
              />

              <div>
                <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                  {lang === 'fr'
                    ? `Enveloppe Totale (${currencyMeta.label})`
                    : `Total Gift Pool (${currencyMeta.label})`}
                </label>
                <input
                  type="number"
                  min={cfaToLocalAmount(500, currentUser)}
                  step="any"
                  required
                  value={allowanceForm.totalLocalStr}
                  onChange={(e) =>
                    setAllowanceForm({ ...allowanceForm, totalLocalStr: e.target.value })
                  }
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#8A767E] mb-1.5">
                  {lang === 'fr' ? 'Calendrier de décaissement' : 'Disbursement Schedule'}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'hourly', label: lang === 'fr' ? 'Par Heure' : 'Hourly Limit' },
                    { id: 'daily', label: lang === 'fr' ? 'Par Jour' : 'Daily Limit' },
                    { id: 'target_date', label: lang === 'fr' ? 'Date Fixe' : 'Full on Date' }
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAllowanceForm({ ...allowanceForm, scheduleType: opt.id as AllowanceScheduleType })
                      }
                      className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        allowanceForm.scheduleType === opt.id
                          ? 'bg-[#7C3AED] text-white border-[#7C3AED]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#2D151E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {allowanceForm.scheduleType === 'target_date' ? (
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Date de déblocage complet' : 'Full Release Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={allowanceForm.releaseDate}
                    onChange={(e) => setAllowanceForm({ ...allowanceForm, releaseDate: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr'
                      ? `Plafond par ${allowanceForm.scheduleType === 'hourly' ? 'heure' : 'jour'} (${currencyMeta.label})`
                      : `Max Withdrawable per ${allowanceForm.scheduleType === 'hourly' ? 'Hour' : 'Day'} (${currencyMeta.label})`}
                  </label>
                  <input
                    type="number"
                    min={cfaToLocalAmount(100, currentUser)}
                    step="any"
                    required
                    value={allowanceForm.perPeriodLocalStr}
                    onChange={(e) =>
                      setAllowanceForm({ ...allowanceForm, perPeriodLocalStr: e.target.value })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
                  />
                </div>
              )}

              <input
                type="text"
                value={allowanceForm.note}
                onChange={(e) => setAllowanceForm({ ...allowanceForm, note: e.target.value })}
                placeholder={lang === 'fr' ? 'Note (ex: Argent de poche / Transport)' : 'Note (e.g. Monthly upkeep / Transport)'}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />

              <button
                type="submit"
                disabled={
                  allowanceTotalLocalNum <= 0 ||
                  availableBalanceCfa < localToCfaAmount(allowanceTotalLocalNum, currentUser)
                }
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                {lang === 'fr' ? 'Envoyer l’allocation de' : 'Send'}{' '}
                {formatMoney(localToCfaAmount(allowanceTotalLocalNum, currentUser), currentUser)}{' '}
                {lang === 'fr' ? '' : 'Allowance'}
              </button>
            </form>
          )}

          {allowanceTab === 'received' && (
            <div className="space-y-3">
              {receivedAllowances.length === 0 ? (
                <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 text-center text-xs text-[#8A767E]">
                  {lang === 'fr'
                    ? 'Aucune allocation programmée reçue pour le moment.'
                    : 'No scheduled allowance gifts received yet.'}
                </div>
              ) : (
                receivedAllowances.map((gift) => {
                  const statusInfo = storage.computeAllowanceStatus(gift);
                  const wStr =
                    withdrawAllowanceAmtStrById[gift.id] !== undefined
                      ? withdrawAllowanceAmtStrById[gift.id]
                      : String(cfaToLocalAmount(statusInfo.withdrawableNowCfa, currentUser));
                  const wNum = parseFloat(wStr) || 0;

                  const exStr =
                    extraReqAmtStrById[gift.id] !== undefined
                      ? extraReqAmtStrById[gift.id]
                      : String(cfaToLocalAmount(Math.min(2000, statusInfo.remainingPoolCfa), currentUser));
                  const exNum = parseFloat(exStr) || 0;

                  return (
                    <div key={gift.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#2D151E]">
                            {lang === 'fr' ? `De ${gift.gifterName}` : `From ${gift.gifterName}`}
                          </p>
                          <p className="text-[11px] text-[#8A767E]">
                            {gift.scheduleType === 'target_date'
                              ? lang === 'fr'
                                ? `Déblocage total le ${gift.releaseDate}`
                                : `Full payout on ${gift.releaseDate}`
                              : `${formatMoney(gift.allowancePerPeriodCfa, currentUser)} / ${
                                  gift.scheduleType === 'hourly'
                                    ? lang === 'fr'
                                      ? 'h'
                                      : 'hr'
                                    : lang === 'fr'
                                    ? 'jour'
                                    : 'day'
                                } (${lang === 'fr' ? 'cumulable' : 'unused rolls over'})`}
                          </p>
                          {gift.note && <p className="text-[11px] text-[#5C454F] mt-0.5 italic">"{gift.note}"</p>}
                        </div>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#7C3AED]">
                          {gift.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF4F0] rounded-2xl p-2.5 text-[11px]">
                        <div>
                          <span className="text-[#8A767E] block">{lang === 'fr' ? 'Reste Total' : 'Pool Left'}</span>
                          <strong className="text-[#2D151E]">{formatMoney(statusInfo.remainingPoolCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">{lang === 'fr' ? 'Retiré' : 'Withdrawn'}</span>
                          <strong className="text-[#5C454F]">{formatMoney(gift.withdrawnCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">{lang === 'fr' ? 'Dispo' : 'Due Now'}</span>
                          <strong className="text-emerald-600">{formatMoney(statusInfo.withdrawableNowCfa, currentUser)}</strong>
                        </div>
                      </div>

                      {gift.status === 'active' && statusInfo.remainingPoolCfa > 0 && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {statusInfo.withdrawableNowCfa > 0 && (
                              <>
                                <input
                                  type="number"
                                  min={cfaToLocalAmount(100, currentUser)}
                                  max={cfaToLocalAmount(statusInfo.withdrawableNowCfa, currentUser)}
                                  step="any"
                                  value={wStr}
                                  onChange={(e) =>
                                    setWithdrawAllowanceAmtStrById({
                                      ...withdrawAllowanceAmtStrById,
                                      [gift.id]: e.target.value
                                    })
                                  }
                                  className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = storage.withdrawAllowance(
                                      gift.id,
                                      currentUser,
                                      localToCfaAmount(wNum, currentUser)
                                    );
                                    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                    onRefreshUser();
                                  }}
                                  className="py-1.5 px-3.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  {lang === 'fr' ? 'Retirer le dû' : 'Withdraw Due'}
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setExtraReqOpenById({
                                  ...extraReqOpenById,
                                  [gift.id]: !extraReqOpenById[gift.id]
                                })
                              }
                              className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold cursor-pointer"
                            >
                              {lang === 'fr' ? 'Demander plus' : 'Request Extra'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const muted = storage.toggleAllowanceNotificationMute(gift.id, currentUser.id);
                                setFeedback({
                                  type: 'success',
                                  message: muted
                                    ? lang === 'fr'
                                      ? 'Alertes désactivées pour cette allocation.'
                                      : 'Due-time notifications muted for this allowance.'
                                    : lang === 'fr'
                                    ? 'Alertes activées.'
                                    : 'Due-time notifications enabled.'
                                });
                                onRefreshUser();
                              }}
                              className="py-1.5 px-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] text-[11px] font-bold cursor-pointer ml-auto flex items-center gap-1"
                              title={
                                gift.notificationsMutedByRecipient
                                  ? lang === 'fr'
                                    ? 'Activer les alertes'
                                    : 'Enable due alerts'
                                  : lang === 'fr'
                                  ? 'Couper les alertes'
                                  : 'Mute due alerts'
                              }
                            >
                              {gift.notificationsMutedByRecipient ? <BellOff size={12} /> : <Bell size={12} />}
                              <span>
                                {gift.notificationsMutedByRecipient
                                  ? lang === 'fr'
                                    ? 'Muet'
                                    : 'Muted'
                                  : lang === 'fr'
                                  ? 'Alertes'
                                  : 'Alerts On'}
                              </span>
                            </button>
                          </div>

                          {extraReqOpenById[gift.id] && (
                            <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                              <p className="text-[11px] font-bold text-[#2D151E]">
                                {lang === 'fr'
                                  ? `Demander un montant supplémentaire à ${gift.gifterName} :`
                                  : `Request more than scheduled limit from ${gift.gifterName}:`}
                              </p>
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  min={cfaToLocalAmount(100, currentUser)}
                                  max={cfaToLocalAmount(statusInfo.remainingPoolCfa, currentUser)}
                                  step="any"
                                  value={exStr}
                                  onChange={(e) =>
                                    setExtraReqAmtStrById({
                                      ...extraReqAmtStrById,
                                      [gift.id]: e.target.value
                                    })
                                  }
                                  className="w-28 bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs font-bold"
                                  placeholder={lang === 'fr' ? `Montant (${currencyMeta.label})` : `Amount (${currencyMeta.label})`}
                                />
                                <input
                                  type="text"
                                  value={extraReqReasonById[gift.id] || ''}
                                  onChange={(e) =>
                                    setExtraReqReasonById({ ...extraReqReasonById, [gift.id]: e.target.value })
                                  }
                                  placeholder={lang === 'fr' ? 'Motif (facultatif)' : 'Reason (optional)'}
                                  className="flex-1 bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = storage.requestOverLimitAllowance(
                                    gift.id,
                                    currentUser,
                                    localToCfaAmount(exNum, currentUser),
                                    extraReqReasonById[gift.id]
                                  );
                                  setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                  setExtraReqOpenById({ ...extraReqOpenById, [gift.id]: false });
                                  onRefreshUser();
                                }}
                                className="w-full py-2 rounded-full bg-[#7C3AED] text-white text-xs font-bold cursor-pointer"
                              >
                                {lang === 'fr'
                                  ? `Envoyer la demande à ${gift.gifterName}`
                                  : `Send Approval Request to ${gift.gifterName}`}
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {gift.overLimitRequests.length > 0 && (
                        <div className="space-y-1 border-t border-[#EFE3DB] pt-2">
                          <span className="text-[10px] font-bold text-[#8A767E] uppercase">
                            {lang === 'fr' ? 'Demandes supplémentaires' : 'Extra Requests'}
                          </span>
                          {gift.overLimitRequests.map((req) => (
                            <div key={req.id} className="text-[11px] flex justify-between bg-[#FAF4F0] px-2.5 py-1.5 rounded-xl">
                              <span>
                                {lang === 'fr' ? 'Demandé :' : 'Requested'} {formatMoney(req.requestedCfa, currentUser)}
                                {req.reason ? ` (${req.reason})` : ''}
                              </span>
                              <strong className="capitalize text-[#7C3AED]">
                                {req.status.replace('_', ' ')}
                                {req.approvedCfa ? ` (${formatMoney(req.approvedCfa, currentUser)})` : ''}
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {allowanceTab === 'sent' && (
            <div className="space-y-3">
              {sentAllowances.length === 0 ? (
                <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 text-center text-xs text-[#8A767E]">
                  {lang === 'fr'
                    ? 'Vous n’avez pas encore créé d’allocation programmée.'
                    : 'You have not created any scheduled allowance gifts yet.'}
                </div>
              ) : (
                sentAllowances.map((gift) => {
                  const statusInfo = storage.computeAllowanceStatus(gift);
                  const pendingReqs = gift.overLimitRequests.filter((r) => r.status === 'pending');

                  return (
                    <div key={gift.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#2D151E]">
                            {lang === 'fr' ? `À ${gift.recipientName}` : `To ${gift.recipientName}`}
                          </p>
                          <p className="text-[11px] text-[#8A767E]">
                            {gift.scheduleType === 'target_date'
                              ? lang === 'fr'
                                ? `Déblocage total le ${gift.releaseDate}`
                                : `Releases full on ${gift.releaseDate}`
                              : `${formatMoney(gift.allowancePerPeriodCfa, currentUser)} / ${
                                  gift.scheduleType === 'hourly'
                                    ? lang === 'fr'
                                      ? 'h'
                                      : 'hr'
                                    : lang === 'fr'
                                    ? 'jour'
                                    : 'day'
                                }`}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#7C3AED]">
                          {gift.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF4F0] rounded-2xl p-2.5 text-[11px]">
                        <div>
                          <span className="text-[#8A767E] block">Total</span>
                          <strong className="text-[#2D151E]">{formatMoney(gift.totalCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">{lang === 'fr' ? 'Retiré' : 'Withdrawn'}</span>
                          <strong className="text-emerald-600">{formatMoney(gift.withdrawnCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">{lang === 'fr' ? 'Reste' : 'Remaining'}</span>
                          <strong className="text-[#FF4A70]">{formatMoney(statusInfo.remainingPoolCfa, currentUser)}</strong>
                        </div>
                      </div>

                      {/* Pending Over-Limit Requests from Recipient */}
                      {pendingReqs.map((req) => {
                        const partStr =
                          partialApproveStrByReqId[req.id] !== undefined
                            ? partialApproveStrByReqId[req.id]
                            : String(cfaToLocalAmount(Math.round(req.requestedCfa / 2), currentUser));
                        const partNum = parseFloat(partStr) || 0;

                        return (
                          <div key={req.id} className="p-3 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                            <p className="text-xs font-bold text-amber-900">
                              {gift.recipientName}{' '}
                              {lang === 'fr' ? 'demande en plus :' : 'wants extra:'}{' '}
                              {formatMoney(req.requestedCfa, currentUser)}
                              {req.reason ? ` — "${req.reason}"` : ''}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const res = storage.resolveOverLimitRequest(gift.id, req.id, currentUser, 'full');
                                  setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                  onRefreshUser();
                                }}
                                className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {lang === 'fr' ? 'Tout approuver' : 'Approve Full'}
                              </button>
                              <input
                                type="number"
                                min={cfaToLocalAmount(100, currentUser)}
                                max={cfaToLocalAmount(statusInfo.remainingPoolCfa, currentUser)}
                                step="any"
                                value={partStr}
                                onChange={(e) =>
                                  setPartialApproveStrByReqId({
                                    ...partialApproveStrByReqId,
                                    [req.id]: e.target.value
                                  })
                                }
                                className="w-20 bg-white border border-amber-300 rounded-xl px-2 py-1 text-xs font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const res = storage.resolveOverLimitRequest(
                                    gift.id,
                                    req.id,
                                    currentUser,
                                    'partial',
                                    localToCfaAmount(partNum, currentUser)
                                  );
                                  setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                  onRefreshUser();
                                }}
                                className="py-1.5 px-3 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer"
                              >
                                {lang === 'fr' ? 'Approuver partie' : 'Approve Partial'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const res = storage.resolveOverLimitRequest(gift.id, req.id, currentUser, 'reject');
                                  setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                  onRefreshUser();
                                }}
                                className="py-1.5 px-3 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer ml-auto"
                              >
                                {lang === 'fr' ? 'Refuser' : 'Decline'}
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {(gift.status === 'active' || gift.status === 'paused') && statusInfo.remainingPoolCfa > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              storage.toggleAllowancePause(gift.id, currentUser.id);
                              onRefreshUser();
                            }}
                            className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            {gift.status === 'paused' ? (
                              <>
                                <PlayCircle size={13} className="text-emerald-600" />
                                <span>{lang === 'fr' ? 'Reprendre' : 'Resume Disbursement'}</span>
                              </>
                            ) : (
                              <>
                                <PauseCircle size={13} className="text-amber-600" />
                                <span>{lang === 'fr' ? 'Mettre en pause' : 'Pause Disbursement'}</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const res = storage.reclaimAllowanceRemaining(gift.id, currentUser);
                              setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                              onRefreshUser();
                            }}
                            className="py-1.5 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer ml-auto"
                          >
                            <RotateCcw size={12} />
                            <span>
                              {lang === 'fr' ? 'Récupérer' : 'Reclaim Left'} (
                              {formatMoney(statusInfo.remainingPoolCfa, currentUser)})
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* ESCROW CONFIRMATION MODAL (Item 7) */}
      <EscrowConfirmModal
        isOpen={Boolean(pendingEscrowConfirm)}
        title={pendingEscrowConfirm?.title}
        amountLabel={
          pendingEscrowConfirm ? formatMoney(pendingEscrowConfirm.totalCfa, currentUser) : ''
        }
        recipientLabel={pendingEscrowConfirm?.worker.displayName}
        details={
          pendingEscrowConfirm
            ? `${lang === 'fr' ? 'Plan :' : 'Plan:'} ${pendingEscrowConfirm.plan.replace(/_/g, ' ')}`
            : undefined
        }
        onConfirm={handleConfirmCreateEscrow}
        onCancel={() => setPendingEscrowConfirm(null)}
      />

      {/* DELIVERY PROOF MODAL */}
      {proofForEscrow && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSubmitEscrowProof} className="bg-[#FAF4F0] border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {lang === 'fr' ? 'Envoyer la preuve de livraison' : 'Submit Delivery Proof'}
              </h3>
              <button type="button" onClick={() => setProofForEscrow(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-[11px] font-bold text-[#FF4A70]">{proofForEscrow.title}</p>

            {proofMediaUrls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {proofMediaUrls.map((url, idx) => (
                  <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E5D7CE]">
                    <img src={url} alt="Proof" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      aria-label={lang === 'fr' ? 'Retirer' : 'Remove'}
                      onClick={() => setProofMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 text-white cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {proofMediaUrls.length < 4 && (
              <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-white text-[11px] font-bold text-[#2D151E] cursor-pointer">
                <ImageIcon size={13} className="text-[#FF4A70]" />
                <span>
                  {proofUploading
                    ? lang === 'fr' ? 'Téléversement…' : 'Uploading…'
                    : `${lang === 'fr' ? 'Ajouter des photos/preuves' : 'Add proof photos'} (${proofMediaUrls.length}/4)`}
                </span>
                <input type="file" accept="image/*,video/*" multiple onChange={handleProofFileUpload} className="hidden" />
              </label>
            )}

            <textarea
              rows={3}
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder={lang === 'fr' ? 'Décrivez le travail terminé…' : 'Describe the completed work…'}
              className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] resize-none"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setProofForEscrow(null)}
                className="flex-1 py-2.5 rounded-full border border-[#E5D7CE] bg-white text-[#5C454F] font-bold text-xs cursor-pointer"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={proofUploading || (!proofMediaUrls.length && !proofNote.trim())}
                className="flex-1 py-2.5 rounded-full bg-emerald-600 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {lang === 'fr' ? 'Envoyer la preuve' : 'Submit Proof'}
              </button>
            </div>
            <p className="text-[10px] text-[#8A767E] leading-relaxed">
              {lang === 'fr'
                ? 'Le client a 72 heures pour répondre avant la libération automatique des fonds.'
                : 'The client has 72 hours to respond before funds auto-release to you.'}
            </p>
          </form>
        </div>
      )}

      {/* REQUEST CHANGES MODAL */}
      {changesEscrow && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSubmitChangesRequest} className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {lang === 'fr' ? 'Demander des modifications' : 'Request Changes'}
              </h3>
              <button type="button" onClick={() => setChangesEscrow(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-[11px] font-bold text-[#FF4A70]">{changesEscrow.title}</p>
            <textarea
              rows={3}
              required
              value={changesNote}
              onChange={(e) => setChangesNote(e.target.value)}
              placeholder={lang === 'fr' ? 'Que faut-il corriger ou améliorer ?' : 'What needs to be fixed or improved?'}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setChangesEscrow(null)}
                className="flex-1 py-2.5 rounded-full border border-[#E5D7CE] bg-white text-[#5C454F] font-bold text-xs cursor-pointer"
              >
                {lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-full bg-[#2D151E] text-white font-bold text-xs cursor-pointer"
              >
                {lang === 'fr' ? 'Envoyer au prestataire' : 'Send to Provider'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ESCROW DISPUTE MODAL */}
      {disputingEscrow && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSubmitEscrowDispute} className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {lang === 'fr' ? 'Contester le Contrat Séquestre' : 'Dispute Escrow Contract'}
              </h3>
              <button type="button" onClick={() => setDisputingEscrow(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={escrowDisputeReason}
              onChange={(e) => setEscrowDisputeReason(e.target.value)}
              placeholder={
                lang === 'fr'
                  ? "Expliquez la raison de votre demande d'arbitrage Admin..."
                  : 'Explain why you are requesting admin escrow arbitration...'
              }
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <button type="submit" className="w-full py-3 rounded-full bg-rose-600 text-white text-xs font-extrabold cursor-pointer">
              {lang === 'fr' ? "Envoyer le litige à l'Admin" : 'Submit Dispute to Admin'}
            </button>
          </form>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {viewingScreenshot && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl flex flex-col">
            <div className="p-3.5 border-b border-[#F2E7DF] flex items-center justify-between">
              <span className="text-xs font-bold text-[#2D151E]">
                {lang === 'fr' ? 'Preuve de paiement' : 'Payment Screenshot Proof'}
              </span>
              <button type="button" onClick={() => setViewingScreenshot(null)} className="cursor-pointer">
                <X size={15} />
              </button>
            </div>
            <div className="p-3 flex items-center justify-center bg-[#FAF4F0]">
              <img src={viewingScreenshot} alt="Proof" className="max-h-[60vh] rounded-2xl object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
