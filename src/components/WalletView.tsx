import React, { useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  WalletTransaction,
  EscrowContract,
  EscrowPlan,
  SavingsVault,
  JointSavingsVault,
  AllowanceScheduleType
} from '../types';
import { storage } from '../utils/storage';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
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
  Clock,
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
  Wallet
} from 'lucide-react';

interface MemberLookupInputProps {
  value: string;
  onChange: (value: string) => void;
  currentUserId: string;
  placeholder: string;
  required?: boolean;
  label?: string;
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
  label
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
            aria-label="Clear member"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A767E] hover:text-[#2D151E] cursor-pointer p-0.5"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-[#E5D7CE] rounded-2xl shadow-xl overflow-hidden">
          <div className="px-3 py-1.5 bg-[#FAF4F0] border-b border-[#EFE3DB] flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
            <span>Select Member ({filteredMembers.length})</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
            >
              Close
            </button>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="p-3.5 text-center text-xs text-[#8A767E]">
              No active members match "{value.trim()}"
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
                        {member.isPremium && (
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
                      {isSelected ? 'Selected' : 'Pick'}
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

export type WalletTabType = 'overview' | 'buy' | 'send' | 'withdraw' | 'escrow' | 'savings' | 'allowances';

interface WalletViewProps {
  currentUser: UserProfile;
  onRefreshUser: () => void;
  onBack?: () => void;
  onOpenKYC?: () => void;
  initialTab?: WalletTabType;
}

export const WalletView: React.FC<WalletViewProps> = ({
  currentUser,
  onRefreshUser,
  onBack,
  onOpenKYC,
  initialTab = 'overview'
}) => {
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

  const gatewayConfig = storage.getGatewayConfig();
  const intlConfig = storage.getIntlPaymentConfig();

  // Instant Topup (Cameroon)
  const [instantTopupCfa, setInstantTopupCfa] = useState<number>(2500);
  const [instantChannel, setInstantChannel] = useState<'MTN_MOMO' | 'ORANGE_MONEY'>('MTN_MOMO');
  const [instantCheckoutOpen, setInstantCheckoutOpen] = useState(false);

  // International Manual Deposit Form State
  const [intlDeposit, setIntlDeposit] = useState({
    localAmount: cfaToLocalAmount(5000, currentUser),
    senderRef: '',
    screenshotUrl: '',
    note: ''
  });

  // Send / Transfer Form State
  const [sendForm, setSendForm] = useState({
    recipientQuery: '',
    localAmount: cfaToLocalAmount(1000, currentUser),
    note: ''
  });

  // Withdraw Form State
  const [withdrawForm, setWithdrawForm] = useState({
    localAmount: cfaToLocalAmount(2000, currentUser),
    provider: 'MTN_MOMO' as 'MTN_MOMO' | 'ORANGE_MONEY',
    momoNumber: currentUser.phoneNumber || '',
    momoNumberConfirm: currentUser.phoneNumber || '',
    momoAccountName: currentUser.fullName || currentUser.displayName || '',
    intlMethod: 'BITCOIN' as 'BITCOIN' | 'INTL_MANUAL',
    intlAddress: '',
    intlAddressConfirm: ''
  });

  // Escrow State
  const [escrowForm, setEscrowForm] = useState({
    workerQuery: '',
    title: '',
    localAmount: cfaToLocalAmount(5000, currentUser),
    plan: 'full_hold' as EscrowPlan
  });
  const [partialReleaseById, setPartialReleaseById] = useState<Record<string, number>>({});
  const [disputingEscrow, setDisputingEscrow] = useState<EscrowContract | null>(null);
  const [escrowDisputeReason, setEscrowDisputeReason] = useState('');

  // Savings State
  const [savingsType, setSavingsType] = useState<'personal' | 'joint'>('personal');
  const [personalForm, setPersonalForm] = useState({
    title: '',
    targetLocal: cfaToLocalAmount(10000, currentUser),
    targetDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]
  });
  const [jointForm, setJointForm] = useState({
    partnerQuery: '',
    extraPartnerQuery: '',
    title: '',
    targetLocal: cfaToLocalAmount(20000, currentUser),
    targetDate: new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0]
  });
  const [depositAmtLocalByVault, setDepositAmtLocalByVault] = useState<Record<string, number>>({});

  // Scheduled Allowances State
  const [allowanceTab, setAllowanceTab] = useState<'send' | 'received' | 'sent'>('received');
  const [allowanceForm, setAllowanceForm] = useState({
    recipientQuery: '',
    totalLocal: cfaToLocalAmount(10000, currentUser),
    scheduleType: 'daily' as AllowanceScheduleType,
    perPeriodLocal: cfaToLocalAmount(1000, currentUser),
    releaseDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
    note: ''
  });
  const [withdrawAllowanceAmtById, setWithdrawAllowanceAmtById] = useState<Record<string, number>>({});
  const [extraReqOpenById, setExtraReqOpenById] = useState<Record<string, boolean>>({});
  const [extraReqAmtById, setExtraReqAmtById] = useState<Record<string, number>>({});
  const [extraReqReasonById, setExtraReqReasonById] = useState<Record<string, string>>({});
  const [partialApproveByReqId, setPartialApproveByReqId] = useState<Record<string, number>>({});

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalBalanceCfa = storage.calculateCfaBalance(currentUser.id);
  const lockedEscrowCfa = storage.calculateLockedEscrowCfa(currentUser.id);
  const availableBalanceCfa = storage.calculateAvailableBalanceCfa(currentUser.id);
  const dailyWithdrawnCfa = storage.getDailyWithdrawnCfa(currentUser.id);
  const transactions = storage.getUserTransactions(currentUser.id);

  const escrows = storage
    .getEscrows()
    .filter((e) => e.clientId === currentUser.id || e.workerId === currentUser.id);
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
      setFeedback({ type: 'error', message: 'Please upload a valid image file (PNG, JPG, JPEG).' });
      return;
    }
    void processAndUploadMediaFile(file).then((result) => {
      if (result) {
        setIntlDeposit((prev) => ({ ...prev, screenshotUrl: result }));
        setFeedback(null);
      }
    });
  };

  // Instant Topup Submit (Cameroon ONLY)
  const handleStartInstantTopup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCameroon) {
      setFeedback({
        type: 'error',
        message: 'Instant mobile money topup is coming soon to your country.'
      });
      return;
    }
    if (instantTopupCfa < 500) {
      setFeedback({ type: 'error', message: 'Minimum instant topup is 500 CFA.' });
      return;
    }
    setInstantCheckoutOpen(true);
  };

  const handleCompleteInstantTopup = () => {
    storage.processInstantTopUp(currentUser.id, currentUser.walletId, instantTopupCfa, instantChannel);
    setInstantCheckoutOpen(false);
    setFeedback({
      type: 'success',
      message: `${formatMoney(instantTopupCfa, currentUser)} credited via Instant Topup!`
    });
    onRefreshUser();
    setActiveTab('overview');
  };

  // International Manual Deposit Submit
  const handleIntlDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cfaAmt = localToCfaAmount(intlDeposit.localAmount, currentUser);
    if (cfaAmt < 500) {
      setFeedback({
        type: 'error',
        message: `Minimum deposit is ${formatMoney(500, currentUser)}.`
      });
      return;
    }
    if (!intlDeposit.senderRef.trim() || !intlDeposit.screenshotUrl) {
      setFeedback({
        type: 'error',
        message: 'Transaction hash/reference and payment screenshot are required.'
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
        message: `Deposit proof for ${formatMoney(cfaAmt, currentUser)} sent to Admin! Processed within 2 hours.`
      });
      setIntlDeposit({
        localAmount: cfaToLocalAmount(5000, currentUser),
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
        message: err instanceof Error ? err.message : 'Failed to submit deposit request.'
      });
    }
  };

  // Transfer Money
  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCfa = localToCfaAmount(sendForm.localAmount, currentUser);
    if (amountCfa < 100) {
      setFeedback({ type: 'error', message: `Minimum transfer is ${formatMoney(100, currentUser)}.` });
      return;
    }
    if (availableBalanceCfa < amountCfa) {
      setFeedback({
        type: 'error',
        message: `Insufficient available balance (${formatMoney(availableBalanceCfa, currentUser)} available).`
      });
      return;
    }

    const recipient =
      resolveMemberFromQuery(sendForm.recipientQuery, currentUser.id) ||
      storage.findUserByUsernameOrWallet(sendForm.recipientQuery);

    if (!recipient) {
      setFeedback({ type: 'error', message: 'Recipient @username, Wallet ID, email, or phone not found.' });
      return;
    }
    if (recipient.id === currentUser.id) {
      setFeedback({ type: 'error', message: 'You cannot transfer money to yourself.' });
      return;
    }

    const now = new Date().toISOString();
    const ref = `TRF-${Date.now().toString().slice(-6)}`;
    const compatSparks = Math.round(amountCfa / 500);

    storage.addTransaction({
      id: `tx_snd_${Date.now()}`,
      walletId: currentUser.walletId,
      userId: currentUser.id,
      transactionType: 'TRANSFER',
      sparks: compatSparks,
      cfaAmount: amountCfa,
      senderId: currentUser.id,
      receiverId: recipient.id,
      senderWalletId: currentUser.walletId,
      receiverWalletId: recipient.walletId,
      reference: ref,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      createdAt: now,
      note: `Sent ${amountCfa.toLocaleString()} CFA to ${recipient.displayName}${sendForm.note ? ` (${sendForm.note})` : ''}`
    });

    storage.addTransaction({
      id: `tx_rcv_${Date.now()}`,
      walletId: recipient.walletId,
      userId: recipient.id,
      transactionType: 'TRANSFER',
      sparks: compatSparks,
      cfaAmount: amountCfa,
      senderId: currentUser.id,
      receiverId: recipient.id,
      senderWalletId: currentUser.walletId,
      receiverWalletId: recipient.walletId,
      reference: ref,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      createdAt: now,
      note: `Received ${amountCfa.toLocaleString()} CFA from ${currentUser.displayName}${sendForm.note ? ` (${sendForm.note})` : ''}`
    });

    storage.addNotification({
      id: `notif_${Date.now()}`,
      userId: recipient.id,
      title: 'Money Received! 💰',
      message: `${currentUser.displayName} sent you ${formatMoney(amountCfa, recipient)}.`,
      type: 'spark_received',
      read: false,
      createdAt: now
    });

    setFeedback({
      type: 'success',
      message: `Sent ${formatMoney(amountCfa, currentUser)} to ${recipient.displayName}!`
    });
    setSendForm({ recipientQuery: '', localAmount: cfaToLocalAmount(1000, currentUser), note: '' });
    onRefreshUser();
    setActiveTab('overview');
  };

  // Withdraw Submit (KYC only required if daily total > 15,000 CFA)
  const requestedWithdrawCfa = localToCfaAmount(withdrawForm.localAmount, currentUser);
  const wouldExceedDailyNoKyc = dailyWithdrawnCfa + requestedWithdrawCfa > 15000;
  const kycBlockedForThisAmount = wouldExceedDailyNoKyc && !isKYCApproved;

  const gatewayFeeCfa = Math.round(requestedWithdrawCfa * 0.03);
  const platformFeeCfa = Math.round(requestedWithdrawCfa * 0.05);
  const totalFeeCfa = gatewayFeeCfa + platformFeeCfa;
  const netWithdrawCfa = Math.max(0, requestedWithdrawCfa - totalFeeCfa);

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (requestedWithdrawCfa < 500) {
      setFeedback({ type: 'error', message: `Minimum withdrawal is ${formatMoney(500, currentUser)}.` });
      return;
    }
    if (kycBlockedForThisAmount) {
      setFeedback({
        type: 'error',
        message: `ID Verification (KYC) is required before withdrawing more than ${formatMoney(15000, currentUser)} in a single day.`
      });
      return;
    }
    if (availableBalanceCfa < requestedWithdrawCfa) {
      setFeedback({
        type: 'error',
        message: `Insufficient available balance (${formatMoney(availableBalanceCfa, currentUser)} available).`
      });
      return;
    }

    if (isCameroon) {
      const cleanPhone = withdrawForm.momoNumber.replace(/\s+/g, '');
      const cleanConfirm = withdrawForm.momoNumberConfirm.replace(/\s+/g, '');
      if (!cleanPhone || cleanPhone !== cleanConfirm) {
        setFeedback({ type: 'error', message: 'Phone numbers do not match! Please confirm your MoMo number.' });
        return;
      }
      if (!withdrawForm.momoAccountName.trim()) {
        setFeedback({ type: 'error', message: 'Please enter the registered MoMo account name.' });
        return;
      }

      const res = storage.createWithdrawalRequest({
        userId: currentUser.id,
        walletId: currentUser.walletId,
        cfaAmount: requestedWithdrawCfa,
        feeCfa: totalFeeCfa,
        netCfaAmount: netWithdrawCfa,
        provider: withdrawForm.provider,
        momoNumber: cleanPhone,
        momoAccountName: withdrawForm.momoAccountName.trim()
      });

      if (res.success) {
        setFeedback({
          type: 'success',
          message: res.queuedLowFloat
            ? `Gateway float is low — your ${formatMoney(netWithdrawCfa, currentUser)} cashout entered the priority queue.`
            : `Withdrawal request for ${formatMoney(netWithdrawCfa, currentUser)} net sent to ${cleanPhone}!`
        });
        onRefreshUser();
        setActiveTab('overview');
      } else {
        setFeedback({ type: 'error', message: res.message || 'Failed to submit withdrawal request.' });
      }
    } else {
      const addr = withdrawForm.intlAddress.trim();
      const addrConfirm = withdrawForm.intlAddressConfirm.trim();
      if (!addr || addr !== addrConfirm) {
        setFeedback({ type: 'error', message: 'Payout destination addresses do not match.' });
        return;
      }
      const res = storage.createWithdrawalRequest({
        userId: currentUser.id,
        walletId: currentUser.walletId,
        cfaAmount: requestedWithdrawCfa,
        feeCfa: totalFeeCfa,
        netCfaAmount: netWithdrawCfa,
        provider: withdrawForm.intlMethod,
        momoNumber: addr,
        momoAccountName: withdrawForm.momoAccountName.trim() || currentUser.displayName
      });

      if (res.success) {
        setFeedback({
          type: 'success',
          message: `International withdrawal of ${formatMoney(netWithdrawCfa, currentUser)} sent to Platform Admin (processed within 2 hours).`
        });
        onRefreshUser();
        setActiveTab('overview');
      } else {
        setFeedback({ type: 'error', message: res.message || 'Failed to submit withdrawal request.' });
      }
    }
  };

  // Escrow Handlers
  const handleCreateEscrow = (e: React.FormEvent) => {
    e.preventDefault();
    const worker = resolveMemberFromQuery(escrowForm.workerQuery, currentUser.id);
    if (!worker) {
      setFeedback({ type: 'error', message: 'Member not found by that @username or Wallet ID.' });
      return;
    }
    if (!escrowForm.title.trim()) {
      setFeedback({ type: 'error', message: 'Please enter a contract / milestone title.' });
      return;
    }
    const totalCfa = localToCfaAmount(escrowForm.localAmount, currentUser);
    const res = storage.createEscrowContract({
      client: currentUser,
      worker,
      title: escrowForm.title.trim(),
      totalCfa,
      plan: escrowForm.plan
    });
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setEscrowForm({
        workerQuery: '',
        title: '',
        localAmount: cfaToLocalAmount(5000, currentUser),
        plan: 'full_hold'
      });
      onRefreshUser();
    }
  };

  const handleReleaseEscrow = (contractId: string, localAmt: number, completeAll: boolean) => {
    const cfaAmt = localToCfaAmount(localAmt, currentUser);
    const res = storage.releaseEscrowCfa(contractId, cfaAmt, completeAll);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    onRefreshUser();
  };

  const handleSubmitEscrowDispute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputingEscrow || !escrowDisputeReason.trim()) return;
    storage.disputeEscrow(disputingEscrow.id, escrowDisputeReason.trim());
    setDisputingEscrow(null);
    setEscrowDisputeReason('');
    setFeedback({ type: 'success', message: 'Escrow marked disputed and sent to Admin Arbitration.' });
    onRefreshUser();
  };

  // Savings Handlers
  const handleCreatePersonalVault = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalForm.title.trim()) return;
    const targetCfa = Math.max(500, localToCfaAmount(personalForm.targetLocal, currentUser));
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
    setFeedback({ type: 'success', message: `Created personal vault "${vault.title}"!` });
    onRefreshUser();
  };

  const handleCreateJointVault = (e: React.FormEvent) => {
    e.preventDefault();
    const partner = resolveMemberFromQuery(jointForm.partnerQuery, currentUser.id);
    if (!partner || partner.id === currentUser.id) {
      setFeedback({ type: 'error', message: 'Please select a valid partner @username or Wallet ID.' });
      return;
    }
    const extraPartner = jointForm.extraPartnerQuery.trim()
      ? resolveMemberFromQuery(jointForm.extraPartnerQuery, currentUser.id)
      : undefined;

    if (!jointForm.title.trim()) return;

    const memberIds = Array.from(
      new Set([currentUser.id, partner.id, ...(extraPartner && extraPartner.id !== partner.id ? [extraPartner.id] : [])])
    );
    const targetCfa = Math.max(1000, localToCfaAmount(jointForm.targetLocal, currentUser));

    const vault: JointSavingsVault = {
      id: `jsav_${Date.now()}`,
      creatorId: currentUser.id,
      creatorName: currentUser.displayName,
      partnerId: partner.id,
      partnerName: partner.displayName,
      memberIds,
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
          message: `${currentUser.displayName} started a shared joint savings vault with you: "${vault.title}". All parties must agree before withdrawal.`,
          type: 'savings_invite',
          relatedId: vault.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      });
    setJointForm({ ...jointForm, partnerQuery: '', extraPartnerQuery: '', title: '' });
    setFeedback({ type: 'success', message: `Joint vault "${vault.title}" is now active!` });
    onRefreshUser();
  };

  const handleDepositVault = (vaultId: string, isJoint: boolean) => {
    const localAmt = depositAmtLocalByVault[vaultId] || cfaToLocalAmount(1000, currentUser);
    const cfaAmt = localToCfaAmount(localAmt, currentUser);
    const res = storage.depositToSavingsCfa(currentUser, vaultId, cfaAmt, isJoint);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    onRefreshUser();
  };

  // Scheduled Allowances Handlers
  const handleCreateAllowance = (e: React.FormEvent) => {
    e.preventDefault();
    const recipient = resolveMemberFromQuery(allowanceForm.recipientQuery, currentUser.id);
    if (!recipient) {
      setFeedback({ type: 'error', message: 'Select a valid recipient member.' });
      return;
    }
    const totalCfa = localToCfaAmount(allowanceForm.totalLocal, currentUser);
    const perPeriodCfa =
      allowanceForm.scheduleType === 'target_date'
        ? totalCfa
        : localToCfaAmount(allowanceForm.perPeriodLocal, currentUser);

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
            <span>Back</span>
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2 text-[11px] font-bold text-[#8A767E]">
          <span>{currencyMeta.currency}</span>
          <span>·</span>
          <span className={isCameroon ? 'text-emerald-700' : 'text-amber-700'}>
            {isCameroon ? '🇨🇲 Cameroon' : `🌍 ${currentUser.nationality || 'International'}`}
          </span>
        </div>
      </div>

      {!isCameroon && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2.5">
          <Info size={16} className="shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-bold">Wallet Service Notice ({currentUser.nationality || 'International'})</p>
            <p className="text-[11px] mt-0.5 leading-relaxed">
              Instant local mobile topup is coming soon to your country. You can still deposit or withdraw manually through Platform Admin (processed within 2 hours).
            </p>
          </div>
        </div>
      )}

      {/* Main Balance Card */}
      <div className="bg-gradient-to-r from-[#FA4468] via-[#FF586E] to-[#FF7558] rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-48 h-48 bg-white/15 rounded-full blur-2xl -mr-10 -mt-10" />

        <div className="flex items-center justify-between mb-4 relative z-10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-black text-white">
              <Wallet size={17} />
            </div>
            <span className="text-xs font-black tracking-wider uppercase text-white/95">
              Judmi Wallet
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
            <span className="text-xs font-semibold text-white/90">Available Balance</span>
            <div className="flex items-center gap-1.5">
              {lockedEscrowCfa > 0 && (
                <span className="text-[10px] font-bold bg-black/25 px-2 py-0.5 rounded-full text-white flex items-center gap-1">
                  <Lock size={10} /> {formatMoney(lockedEscrowCfa, currentUser)} Locked in Escrow
                </span>
              )}
              {totalBalanceCfa - lockedEscrowCfa > availableBalanceCfa && (
                <span className="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full text-white">
                  {formatMoney(totalBalanceCfa - lockedEscrowCfa - availableBalanceCfa, currentUser)} pending
                </span>
              )}
            </div>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white tabular-nums">
              {formatMoney(availableBalanceCfa, currentUser)}
            </h1>
          </div>
          {!isCameroon && (
            <p className="text-xs font-semibold text-white/90 mt-1">
              ≈ {availableBalanceCfa.toLocaleString()} CFA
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
            <span>Top Up</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('send')}
            className="py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Send size={13} />
            <span>Transfer</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('withdraw')}
            className="py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Download size={13} />
            <span>Withdraw</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl text-xs flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
          ) : (
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* 7-Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-[#F2E7DF] border border-[#E9DDD5] rounded-2xl text-[11px] font-semibold overflow-x-auto no-scrollbar">
        {[
          { id: 'overview', label: 'Ledger' },
          { id: 'buy', label: 'Top Up' },
          { id: 'send', label: 'Transfer' },
          { id: 'withdraw', label: 'Withdraw' },
          { id: 'escrow', label: 'Escrow' },
          { id: 'savings', label: 'Savings' },
          { id: 'allowances', label: 'Allowances' }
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
              Transactions
            </h3>
            <div className="flex items-center gap-1 text-[11px] overflow-x-auto">
              {['all', 'pending', 'purchase', 'transfer', 'withdrawal'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  className={`px-2 py-0.5 rounded-lg capitalize transition cursor-pointer whitespace-nowrap ${
                    filterType === type
                      ? 'bg-white text-[#2D151E] font-bold shadow-2xs'
                      : 'text-[#8A767E] hover:text-[#2D151E]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {filteredTransactions.length === 0 ? (
              <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center text-xs text-[#8A767E]">
                No transactions found in this view.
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
                              {tx.status === 'QUEUED_LOW_FLOAT' ? 'LOW-FLOAT QUEUE' : tx.status}
                            </span>
                          </div>
                          <span className="text-[10px] text-[#8A767E] block mt-0.5 truncate">
                            {new Date(tx.createdAt).toLocaleDateString()} • Ref: {tx.reference}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className={`text-xs font-black tabular-nums ${isCredit ? 'text-emerald-600' : 'text-[#2D151E]'}`}>
                          {isCredit ? '+' : '-'}{formatMoney(absCfa, currentUser)}
                        </div>
                        {!isCameroon && (
                          <span className="text-[10px] text-[#8A767E] block">
                            {absCfa.toLocaleString()} CFA
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#F2E7DF] text-[11px] text-[#8A767E]">
                      <span className="truncate max-w-[240px]">
                        {tx.note || (tx.provider === 'FAPSHI' ? 'Instant Topup' : tx.provider)}
                      </span>
                      {tx.screenshotUrl && (
                        <button
                          type="button"
                          onClick={() => setViewingScreenshot(tx.screenshotUrl!)}
                          className="flex items-center gap-1 text-[10px] font-bold text-[#FF4A70] bg-[#FF4A70]/10 px-2 py-0.5 rounded-md cursor-pointer shrink-0"
                        >
                          <ImageIcon size={11} />
                          <span>Proof</span>
                        </button>
                      )}
                    </div>

                    {tx.status === 'REJECTED' && tx.adminRejectionReason && (
                      <div className="text-[11px] bg-rose-50 border border-rose-200 text-rose-700 p-2 rounded-xl">
                        <strong>Reason:</strong> {tx.adminRejectionReason}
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
                  Instant Topup
                </h3>
                <p className="text-xs text-[#8A767E] mt-0.5">
                  Instant wallet credit via MTN MoMo or Orange Money.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#8A767E] mb-1">
                  Amount to Top Up (CFA)
                </label>
                <input
                  type="number"
                  min={500}
                  step={100}
                  required
                  value={instantTopupCfa}
                  onChange={(e) => setInstantTopupCfa(parseInt(e.target.value, 10) || 500)}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-3 text-sm font-black text-[#2D151E]"
                />
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {[1000, 2500, 5000, 10000].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setInstantTopupCfa(n)}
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
                disabled={!gatewayConfig.fapshiEnabled}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md cursor-pointer disabled:opacity-50"
              >
                Continue to Instant Topup ({instantTopupCfa.toLocaleString()} CFA)
              </button>
            </form>
          ) : (
            <form onSubmit={handleIntlDepositSubmit} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <h3 className="text-xs font-extrabold">
                  Instant Topup Coming Soon to {currentUser.nationality || 'Your Country'}
                </h3>
                <p className="text-[11px] leading-relaxed">
                  Local automated topup is currently available in Cameroon only. Use the Admin payment instructions below and upload your screenshot proof — Admin will credit your wallet within <strong>{intlConfig.processingEtaText}</strong>.
                </p>
              </div>

              <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3.5 space-y-2">
                <span className="text-[11px] font-extrabold text-[#2D151E] block">
                  {intlConfig.bitcoinLabel || 'Admin Bitcoin / Payment Link'}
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
                  {currentUser.preferredLanguage === 'fr' ? intlConfig.instructionsFr : intlConfig.instructionsEn}
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    Deposit Amount ({currencyMeta.label})
                  </label>
                  <input
                    type="number"
                    min={cfaToLocalAmount(500, currentUser)}
                    step={currencyMeta.isDecimal ? '0.01' : '50'}
                    required
                    value={intlDeposit.localAmount}
                    onChange={(e) =>
                      setIntlDeposit({ ...intlDeposit, localAmount: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
                  />
                  <span className="text-[10px] text-[#8A767E] mt-1 block">
                    Equivalent: {localToCfaAmount(intlDeposit.localAmount, currentUser).toLocaleString()} CFA
                  </span>
                </div>

                <input
                  type="text"
                  required
                  value={intlDeposit.senderRef}
                  onChange={(e) => setIntlDeposit({ ...intlDeposit, senderRef: e.target.value })}
                  placeholder="Transaction Hash / Payment Reference"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono text-[#2D151E]"
                />

                <input
                  type="text"
                  value={intlDeposit.note}
                  onChange={(e) => setIntlDeposit({ ...intlDeposit, note: e.target.value })}
                  placeholder="Optional note for Admin"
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
                      Remove Screenshot
                    </button>
                  </div>
                ) : (
                  <label className="border-2 border-dashed border-[#E5D7CE] rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 bg-[#FAF4F0] cursor-pointer text-xs font-bold text-[#2D151E]">
                    <Upload size={18} className="text-[#FF4A70]" />
                    <span>Upload Payment Screenshot for Admin Verification</span>
                    <input type="file" accept="image/*" onChange={handleIntlScreenshotChange} className="hidden" />
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Deposit Proof to Admin'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: DIRECT TRANSFER */}
      {activeTab === 'send' && (
        <form onSubmit={handleSendSubmit} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          <div>
            <h3 className="text-sm font-bold text-[#2D151E] mb-1">Direct Wallet Transfer</h3>
            <p className="text-xs text-[#8A767E]">
              Send money instantly by `@username`, Wallet ID, email, or phone.
            </p>
          </div>
          <MemberLookupInput
            required
            currentUserId={currentUser.id}
            value={sendForm.recipientQuery}
            onChange={(val) => setSendForm({ ...sendForm, recipientQuery: val })}
            placeholder="Tap to pick member or type @username..."
          />
          <div>
            <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
              Amount ({currencyMeta.label})
            </label>
            <input
              type="number"
              min={cfaToLocalAmount(100, currentUser)}
              step={currencyMeta.isDecimal ? '0.01' : '50'}
              required
              value={sendForm.localAmount}
              onChange={(e) => setSendForm({ ...sendForm, localAmount: parseFloat(e.target.value) || 0 })}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
            />
          </div>
          <input
            type="text"
            value={sendForm.note}
            onChange={(e) => setSendForm({ ...sendForm, note: e.target.value })}
            placeholder="Note (optional)"
            className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
          />
          <button
            type="submit"
            disabled={availableBalanceCfa < localToCfaAmount(sendForm.localAmount, currentUser)}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
          >
            Send {formatMoney(localToCfaAmount(sendForm.localAmount, currentUser), currentUser)}
          </button>
        </form>
      )}

      {/* TAB 4: WITHDRAW */}
      {activeTab === 'withdraw' && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          <form onSubmit={handleWithdrawSubmit} className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#2D151E]">
                {isCameroon ? 'Withdraw to Mobile Money' : 'Request Manual Withdrawal (Admin)'}
              </h3>
              <p className="text-xs text-[#8A767E] mt-0.5">
                {isCameroon
                  ? `Withdraw up to ${formatMoney(15000, currentUser)}/day without KYC. Transparent 8% fee.`
                  : `Manual payouts processed by Admin within ${intlConfig.processingEtaText}. Up to ${formatMoney(15000, currentUser)}/day without KYC.`}
              </p>
              <div className="mt-2 px-3 py-2 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] flex items-center justify-between">
                <span className="text-[#8A767E]">Withdrawn today:</span>
                <span className="font-bold text-[#2D151E]">
                  {formatMoney(dailyWithdrawnCfa, currentUser)} / {formatMoney(15000, currentUser)} (no KYC)
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8A767E] mb-1">
                Amount to Withdraw ({currencyMeta.label})
              </label>
              <input
                type="number"
                min={cfaToLocalAmount(500, currentUser)}
                step={currencyMeta.isDecimal ? '0.01' : '100'}
                required
                value={withdrawForm.localAmount}
                onChange={(e) =>
                  setWithdrawForm({ ...withdrawForm, localAmount: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
              />

              <div className="p-3 bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl mt-2 text-[11px] space-y-1 text-[#8A767E]">
                <div className="flex justify-between">
                  <span>Gross Amount:</span>
                  <span className="text-[#2D151E] font-bold">{formatMoney(requestedWithdrawCfa, currentUser)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Service Fee (8%):</span>
                  <span className="text-rose-600 font-semibold">-{formatMoney(totalFeeCfa, currentUser)}</span>
                </div>
                <div className="flex justify-between font-black border-t border-[#E5D7CE] pt-1 text-[#FF4A70] text-xs">
                  <span>Net Payout You Receive:</span>
                  <span>{formatMoney(netWithdrawCfa, currentUser)}</span>
                </div>
              </div>
            </div>

            {kycBlockedForThisAmount ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2.5">
                <ShieldCheck size={28} className="mx-auto text-[#FF4A70]" />
                <p className="text-xs font-extrabold text-[#2D151E]">
                  ID Verification Required Above {formatMoney(15000, currentUser)}/Day
                </p>
                <p className="text-[11px] text-[#8A767E]">
                  Verify your ID to withdraw more than {formatMoney(15000, currentUser)} in a single day, or lower your withdrawal amount.
                </p>
                {onOpenKYC && (
                  <button
                    type="button"
                    onClick={onOpenKYC}
                    className="py-2 px-5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-sm"
                  >
                    Verify ID Now
                  </button>
                )}
              </div>
            ) : isCameroon ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {(['MTN_MOMO', 'ORANGE_MONEY'] as const).map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setWithdrawForm({ ...withdrawForm, provider: prov })}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        withdrawForm.provider === prov
                          ? 'bg-[#2D151E] text-white border-[#2D151E]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'
                      }`}
                    >
                      {prov === 'MTN_MOMO' ? 'MTN MoMo' : 'Orange Money'}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <input
                    type="tel"
                    required
                    value={withdrawForm.momoNumber}
                    onChange={(e) => setWithdrawForm({ ...withdrawForm, momoNumber: e.target.value })}
                    placeholder="Mobile Money Number (e.g. 671234567)"
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                  <input
                    type="tel"
                    required
                    value={withdrawForm.momoNumberConfirm}
                    onChange={(e) =>
                      setWithdrawForm({ ...withdrawForm, momoNumberConfirm: e.target.value })
                    }
                    placeholder="Retype Mobile Money Number to Confirm *"
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                  <input
                    type="text"
                    required
                    value={withdrawForm.momoAccountName}
                    onChange={(e) =>
                      setWithdrawForm({ ...withdrawForm, momoAccountName: e.target.value })
                    }
                    placeholder="Registered MoMo SIM Account Name"
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'BITCOIN', label: 'Bitcoin Address' },
                    { id: 'INTL_MANUAL', label: 'Bank / Remittance' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setWithdrawForm({ ...withdrawForm, intlMethod: m.id as 'BITCOIN' | 'INTL_MANUAL' })}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        withdrawForm.intlMethod === m.id
                          ? 'bg-[#2D151E] text-white border-[#2D151E]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={withdrawForm.intlAddress}
                  onChange={(e) => setWithdrawForm({ ...withdrawForm, intlAddress: e.target.value })}
                  placeholder={withdrawForm.intlMethod === 'BITCOIN' ? 'Your Bitcoin wallet address' : 'Bank IBAN / Remittance account'}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
                <input
                  type="text"
                  required
                  value={withdrawForm.intlAddressConfirm}
                  onChange={(e) => setWithdrawForm({ ...withdrawForm, intlAddressConfirm: e.target.value })}
                  placeholder="Confirm payout address / account *"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={kycBlockedForThisAmount || availableBalanceCfa < requestedWithdrawCfa || requestedWithdrawCfa < 500}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs shadow-md cursor-pointer disabled:opacity-50"
            >
              Request {formatMoney(netWithdrawCfa, currentUser)} Withdrawal
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: ESCROW SERVICE */}
      {activeTab === 'escrow' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateEscrow} className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3.5 shadow-sm">
            <div>
              <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                <Scale size={15} className="text-[#FF4A70]" />
                <span>Create Protected Escrow Contract</span>
              </h3>
              <p className="text-[11px] text-[#8A767E]">
                Find member by `@username` or Wallet ID and choose 1 of the 3 escrow release plans.
              </p>
            </div>

            <MemberLookupInput
              required
              currentUserId={currentUser.id}
              value={escrowForm.workerQuery}
              onChange={(val) => setEscrowForm({ ...escrowForm, workerQuery: val })}
              placeholder="Tap to pick worker or type @username..."
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={escrowForm.title}
                onChange={(e) => setEscrowForm({ ...escrowForm, title: e.target.value })}
                placeholder="Job / Service Title"
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
              <input
                type="number"
                min={cfaToLocalAmount(500, currentUser)}
                step={currencyMeta.isDecimal ? '0.01' : '100'}
                value={escrowForm.localAmount}
                onChange={(e) =>
                  setEscrowForm({ ...escrowForm, localAmount: parseFloat(e.target.value) || 0 })
                }
                placeholder={`Amount (${currencyMeta.label})`}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-[#8A767E]">Payment Release Plan</label>
              {[
                { id: 'full_hold', title: '1. Full Hold (100% Held)', desc: 'Held in escrow until client marks work complete.' },
                { id: 'split_30_70', title: '2. 30/70 Plan', desc: '30% released upfront on start, 70% upon completion.' },
                { id: 'upfront_locked', title: '3. Upfront Credit (Locked Wallet)', desc: '100% credited to worker wallet immediately, locked until client approval.' }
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
              Fund {formatMoney(localToCfaAmount(escrowForm.localAmount, currentUser), currentUser)} Escrow
            </button>
          </form>

          {escrows.map((esc) => {
            const isClient = esc.clientId === currentUser.id;
            const totalCfa = esc.totalCfa ?? (esc.totalSparks || 0) * 500;
            const releasedCfa = esc.releasedCfa ?? (esc.releasedSparks || 0) * 500;
            const lockedCfa = esc.lockedCfa ?? (esc.lockedSparks || 0) * 500;

            return (
              <div key={esc.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-[#2D151E]">{esc.title}</h4>
                    <p className="text-[10px] text-[#8A767E]">
                      Client: {esc.clientName} ↔ Worker: {esc.workerName} · {esc.plan}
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
                    <span className="text-[#8A767E] block">Released</span>
                    <strong className="text-emerald-600">{formatMoney(releasedCfa, currentUser)}</strong>
                  </div>
                  <div>
                    <span className="text-[#8A767E] block">Held</span>
                    <strong className="text-[#FF4A70]">{formatMoney(lockedCfa, currentUser)}</strong>
                  </div>
                </div>

                {lockedCfa > 0 && esc.status !== 'disputed' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isClient && (
                      <>
                        <input
                          type="number"
                          min={cfaToLocalAmount(100, currentUser)}
                          max={cfaToLocalAmount(lockedCfa, currentUser)}
                          value={partialReleaseById[esc.id] ?? cfaToLocalAmount(Math.min(1000, lockedCfa), currentUser)}
                          onChange={(e) =>
                            setPartialReleaseById({
                              ...partialReleaseById,
                              [esc.id]: parseFloat(e.target.value) || 0
                            })
                          }
                          className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleReleaseEscrow(
                              esc.id,
                              partialReleaseById[esc.id] ?? cfaToLocalAmount(Math.min(1000, lockedCfa), currentUser),
                              false
                            )
                          }
                          className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold cursor-pointer"
                        >
                          Partial Release
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReleaseEscrow(esc.id, cfaToLocalAmount(lockedCfa, currentUser), true)}
                          className="py-1.5 px-3 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Mark Complete & Unlock
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setDisputingEscrow(esc)}
                      className="py-1.5 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer ml-auto"
                    >
                      Dispute
                    </button>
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
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-[#EFE3DB] rounded-2xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setSavingsType('personal')}
              className={`py-2 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 ${
                savingsType === 'personal' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
              }`}
            >
              <PiggyBank size={14} /> Personal Vaults
            </button>
            <button
              type="button"
              onClick={() => setSavingsType('joint')}
              className={`py-2 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 ${
                savingsType === 'joint' ? 'bg-[#FF4A70] text-white' : 'text-[#8A767E]'
              }`}
            >
              <Users size={14} /> Joint Savings
            </button>
          </div>

          {savingsType === 'personal' ? (
            <div className="space-y-3">
              <form onSubmit={handleCreatePersonalVault} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-2xs">
                <h4 className="text-xs font-extrabold text-[#2D151E]">Create Personal Savings Vault</h4>
                <input
                  type="text"
                  required
                  value={personalForm.title}
                  onChange={(e) => setPersonalForm({ ...personalForm, title: e.target.value })}
                  placeholder="Goal Title (e.g. December Travel Fund)"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={cfaToLocalAmount(500, currentUser)}
                    step={currencyMeta.isDecimal ? '0.01' : '500'}
                    value={personalForm.targetLocal}
                    onChange={(e) =>
                      setPersonalForm({ ...personalForm, targetLocal: parseFloat(e.target.value) || 0 })
                    }
                    placeholder={`Target (${currencyMeta.label})`}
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
                  Create Personal Vault
                </button>
              </form>

              {personalVaults.map((v) => {
                const currCfa = v.currentCfa ?? (v.currentSparks || 0) * 500;
                const tgtCfa = v.targetCfa ?? (v.targetSparks || 0) * 500;
                return (
                  <div key={v.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-xs font-extrabold text-[#2D151E]">{v.title}</p>
                        <p className="text-[10px] text-[#8A767E]">Target Date: {v.targetDate}</p>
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
                          value={depositAmtLocalByVault[v.id] ?? cfaToLocalAmount(1000, currentUser)}
                          onChange={(e) =>
                            setDepositAmtLocalByVault({
                              ...depositAmtLocalByVault,
                              [v.id]: parseFloat(e.target.value) || 0
                            })
                          }
                          className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleDepositVault(v.id, false)}
                          className="py-1.5 px-3 rounded-full bg-[#FF4A70] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Deposit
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
                            Withdraw All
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
                  Start Joint Savings (2+ People)
                </h4>
                <p className="text-[11px] text-[#8A767E]">
                  Starts immediately with 2+ people. Every involved member can see the joint balance & joint history, and all must agree before withdrawal.
                </p>
                <MemberLookupInput
                  required
                  currentUserId={currentUser.id}
                  value={jointForm.partnerQuery}
                  onChange={(val) => setJointForm({ ...jointForm, partnerQuery: val })}
                  placeholder="Pick partner #2 (@username or Wallet ID) *"
                />
                <MemberLookupInput
                  currentUserId={currentUser.id}
                  value={jointForm.extraPartnerQuery}
                  onChange={(val) => setJointForm({ ...jointForm, extraPartnerQuery: val })}
                  placeholder="Optional partner #3 (@username or Wallet ID)"
                />
                <input
                  type="text"
                  required
                  value={jointForm.title}
                  onChange={(e) => setJointForm({ ...jointForm, title: e.target.value })}
                  placeholder="Shared Goal (e.g. Apartment Deposit)"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={cfaToLocalAmount(1000, currentUser)}
                    value={jointForm.targetLocal}
                    onChange={(e) =>
                      setJointForm({ ...jointForm, targetLocal: parseFloat(e.target.value) || 0 })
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
                  Create Joint Savings Vault
                </button>
              </form>

              {jointVaults.map((jv) => {
                const members = jv.memberIds && jv.memberIds.length >= 2 ? jv.memberIds : [jv.creatorId, jv.partnerId];
                const contribMap = jv.contributionsByUserCfa || {
                  [jv.creatorId]: (jv.creatorContributedSparks || 0) * 500,
                  [jv.partnerId]: (jv.partnerContributedSparks || 0) * 500
                };
                const totalSavedCfa = members.reduce((sum, id) => sum + (contribMap[id] || 0), 0);
                const targetCfa = jv.targetCfa ?? (jv.targetSparks || 0) * 500;
                const iApproved = Boolean(jv.withdrawalApprovals[currentUser.id]);
                const approvedCount = members.filter((id) => Boolean(jv.withdrawalApprovals[id])).length;
                const jointTxs = jv.transactions || [];

                return (
                  <div key={jv.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-2xs">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#2D151E]">{jv.title}</p>
                        <p className="text-[10px] text-[#8A767E]">
                          {members.length} members · Target: {formatMoney(targetCfa, currentUser)}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black text-[#FF4A70] block">
                          {formatMoney(totalSavedCfa, currentUser)}
                        </span>
                        <span className="text-[10px] text-[#8A767E]">Joint Balance</span>
                      </div>
                    </div>

                    {/* Per-member contribution summary */}
                    <div className="bg-[#FAF4F0] border border-[#EFE3DB] rounded-2xl p-2.5 space-y-1 text-[11px]">
                      {members.map((mid) => {
                        const u = allUsers.find((usr) => usr.id === mid);
                        const name =
                          u?.displayName ||
                          (mid === jv.creatorId ? jv.creatorName : mid === jv.partnerId ? jv.partnerName : 'Member');
                        return (
                          <div key={mid} className="flex items-center justify-between">
                            <span className="text-[#2D151E] font-semibold">
                              {name} {jv.withdrawalApprovals[mid] ? '✓ Approved' : ''}
                            </span>
                            <span className="font-bold text-[#8A767E]">
                              {formatMoney(contribMap[mid] || 0, currentUser)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {jv.status === 'active' && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={cfaToLocalAmount(100, currentUser)}
                            value={depositAmtLocalByVault[jv.id] ?? cfaToLocalAmount(1000, currentUser)}
                            onChange={(e) =>
                              setDepositAmtLocalByVault({
                                ...depositAmtLocalByVault,
                                [jv.id]: parseFloat(e.target.value) || 0
                              })
                            }
                            className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleDepositVault(jv.id, true)}
                            className="py-1.5 px-3 rounded-full bg-[#FF4A70] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Contribute
                          </button>
                          {totalSavedCfa > 0 && (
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
                              {iApproved ? `Agreed (${approvedCount}/${members.length})` : 'Agree to Withdraw'}
                            </button>
                          )}
                        </div>
                        <p className="text-[10px] text-[#8A767E]">
                          All {members.length} involved members must agree ({approvedCount}/{members.length}) before withdrawal.
                        </p>
                      </div>
                    )}

                    {/* Joint Savings Only Transaction History */}
                    <div className="border-t border-[#EFE3DB] pt-2.5 space-y-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E] block">
                        Joint Savings History ({jointTxs.length})
                      </span>
                      {jointTxs.length === 0 ? (
                        <p className="text-[10px] text-[#8A767E]">No joint deposits or withdrawals yet.</p>
                      ) : (
                        <div className="space-y-1 max-h-36 overflow-y-auto">
                          {jointTxs.map((jtx) => (
                            <div
                              key={jtx.id}
                              className="flex items-center justify-between text-[11px] bg-[#FAF4F0] px-2.5 py-1.5 rounded-xl"
                            >
                              <span className="text-[#2D151E] truncate">
                                {jtx.userName} · {jtx.type === 'deposit' ? 'Deposited' : 'Withdrew'}
                              </span>
                              <span className={`font-bold ${jtx.type === 'deposit' ? 'text-emerald-600' : 'text-[#FF4A70]'}`}>
                                {jtx.type === 'deposit' ? '+' : '-'}{formatMoney(jtx.cfaAmount, currentUser)}
                              </span>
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
              { id: 'received', label: `Received (${receivedAllowances.length})` },
              { id: 'sent', label: `Sent (${sentAllowances.length})` },
              { id: 'send', label: '+ New Gift' }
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
                  <span>Send Scheduled Allowance Gift</span>
                </h3>
                <p className="text-[11px] text-[#8A767E] mt-0.5">
                  Control how much the recipient can withdraw hourly, daily, or all on a set date. Unused funds roll over automatically, and you stay in full control.
                </p>
              </div>

              <MemberLookupInput
                required
                currentUserId={currentUser.id}
                value={allowanceForm.recipientQuery}
                onChange={(val) => setAllowanceForm({ ...allowanceForm, recipientQuery: val })}
                placeholder="Pick recipient (@username or Wallet ID)"
              />

              <div>
                <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                  Total Gift Pool ({currencyMeta.label})
                </label>
                <input
                  type="number"
                  min={cfaToLocalAmount(500, currentUser)}
                  step={currencyMeta.isDecimal ? '0.01' : '100'}
                  required
                  value={allowanceForm.totalLocal}
                  onChange={(e) =>
                    setAllowanceForm({ ...allowanceForm, totalLocal: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#8A767E] mb-1.5">
                  Disbursement Schedule
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'hourly', label: 'Hourly Limit' },
                    { id: 'daily', label: 'Daily Limit' },
                    { id: 'target_date', label: 'Full on Date' }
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
                    Full Release Date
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
                    Max Withdrawable per {allowanceForm.scheduleType === 'hourly' ? 'Hour' : 'Day'} ({currencyMeta.label})
                  </label>
                  <input
                    type="number"
                    min={cfaToLocalAmount(100, currentUser)}
                    step={currencyMeta.isDecimal ? '0.01' : '100'}
                    required
                    value={allowanceForm.perPeriodLocal}
                    onChange={(e) =>
                      setAllowanceForm({ ...allowanceForm, perPeriodLocal: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E]"
                  />
                </div>
              )}

              <input
                type="text"
                value={allowanceForm.note}
                onChange={(e) => setAllowanceForm({ ...allowanceForm, note: e.target.value })}
                placeholder="Note (e.g. Monthly upkeep / Transport)"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />

              <button
                type="submit"
                disabled={availableBalanceCfa < localToCfaAmount(allowanceForm.totalLocal, currentUser)}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                Send {formatMoney(localToCfaAmount(allowanceForm.totalLocal, currentUser), currentUser)} Allowance
              </button>
            </form>
          )}

          {allowanceTab === 'received' && (
            <div className="space-y-3">
              {receivedAllowances.length === 0 ? (
                <div className="bg-white border border-[#EFE3DB] rounded-3xl p-6 text-center text-xs text-[#8A767E]">
                  No scheduled allowance gifts received yet.
                </div>
              ) : (
                receivedAllowances.map((gift) => {
                  const statusInfo = storage.computeAllowanceStatus(gift);
                  return (
                    <div key={gift.id} className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-2xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-[#2D151E]">
                            From {gift.gifterName}
                          </p>
                          <p className="text-[11px] text-[#8A767E]">
                            {gift.scheduleType === 'target_date'
                              ? `Full payout on ${gift.releaseDate}`
                              : `${formatMoney(gift.allowancePerPeriodCfa, currentUser)} / ${gift.scheduleType === 'hourly' ? 'hr' : 'day'} (unused rolls over)`}
                          </p>
                          {gift.note && <p className="text-[11px] text-[#5C454F] mt-0.5 italic">"{gift.note}"</p>}
                        </div>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#7C3AED]">
                          {gift.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-[#FAF4F0] rounded-2xl p-2.5 text-[11px]">
                        <div>
                          <span className="text-[#8A767E] block">Pool Left</span>
                          <strong className="text-[#2D151E]">{formatMoney(statusInfo.remainingPoolCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">Withdrawn</span>
                          <strong className="text-[#5C454F]">{formatMoney(gift.withdrawnCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">Due Now</span>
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
                                  value={
                                    withdrawAllowanceAmtById[gift.id] ??
                                    cfaToLocalAmount(statusInfo.withdrawableNowCfa, currentUser)
                                  }
                                  onChange={(e) =>
                                    setWithdrawAllowanceAmtById({
                                      ...withdrawAllowanceAmtById,
                                      [gift.id]: parseFloat(e.target.value) || 0
                                    })
                                  }
                                  className="w-24 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2.5 py-1.5 text-xs font-bold"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const localAmt =
                                      withdrawAllowanceAmtById[gift.id] ??
                                      cfaToLocalAmount(statusInfo.withdrawableNowCfa, currentUser);
                                    const res = storage.withdrawAllowance(
                                      gift.id,
                                      currentUser,
                                      localToCfaAmount(localAmt, currentUser)
                                    );
                                    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                    onRefreshUser();
                                  }}
                                  className="py-1.5 px-3.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Withdraw Due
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
                              Request Extra
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const muted = storage.toggleAllowanceNotificationMute(gift.id, currentUser.id);
                                setFeedback({
                                  type: 'success',
                                  message: muted
                                    ? 'Due-time notifications muted for this allowance.'
                                    : 'Due-time notifications enabled.'
                                });
                                onRefreshUser();
                              }}
                              className="py-1.5 px-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] text-[11px] font-bold cursor-pointer ml-auto flex items-center gap-1"
                              title={gift.notificationsMutedByRecipient ? 'Enable due alerts' : 'Mute due alerts'}
                            >
                              {gift.notificationsMutedByRecipient ? <BellOff size={12} /> : <Bell size={12} />}
                              <span>{gift.notificationsMutedByRecipient ? 'Muted' : 'Alerts On'}</span>
                            </button>
                          </div>

                          {extraReqOpenById[gift.id] && (
                            <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                              <p className="text-[11px] font-bold text-[#2D151E]">
                                Request more than scheduled limit from {gift.gifterName}:
                              </p>
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  min={cfaToLocalAmount(100, currentUser)}
                                  max={cfaToLocalAmount(statusInfo.remainingPoolCfa, currentUser)}
                                  value={
                                    extraReqAmtById[gift.id] ??
                                    cfaToLocalAmount(Math.min(2000, statusInfo.remainingPoolCfa), currentUser)
                                  }
                                  onChange={(e) =>
                                    setExtraReqAmtById({
                                      ...extraReqAmtById,
                                      [gift.id]: parseFloat(e.target.value) || 0
                                    })
                                  }
                                  className="w-28 bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs font-bold"
                                  placeholder={`Amount (${currencyMeta.label})`}
                                />
                                <input
                                  type="text"
                                  value={extraReqReasonById[gift.id] || ''}
                                  onChange={(e) =>
                                    setExtraReqReasonById({ ...extraReqReasonById, [gift.id]: e.target.value })
                                  }
                                  placeholder="Reason (optional)"
                                  className="flex-1 bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const localVal =
                                    extraReqAmtById[gift.id] ??
                                    cfaToLocalAmount(Math.min(2000, statusInfo.remainingPoolCfa), currentUser);
                                  const res = storage.requestOverLimitAllowance(
                                    gift.id,
                                    currentUser,
                                    localToCfaAmount(localVal, currentUser),
                                    extraReqReasonById[gift.id]
                                  );
                                  setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                  setExtraReqOpenById({ ...extraReqOpenById, [gift.id]: false });
                                  onRefreshUser();
                                }}
                                className="w-full py-2 rounded-full bg-[#7C3AED] text-white text-xs font-bold cursor-pointer"
                              >
                                Send Approval Request to {gift.gifterName}
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {gift.overLimitRequests.length > 0 && (
                        <div className="space-y-1 border-t border-[#EFE3DB] pt-2">
                          <span className="text-[10px] font-bold text-[#8A767E] uppercase">Extra Requests</span>
                          {gift.overLimitRequests.map((req) => (
                            <div key={req.id} className="text-[11px] flex justify-between bg-[#FAF4F0] px-2.5 py-1.5 rounded-xl">
                              <span>
                                Requested {formatMoney(req.requestedCfa, currentUser)}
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
                  You have not created any scheduled allowance gifts yet.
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
                            To {gift.recipientName}
                          </p>
                          <p className="text-[11px] text-[#8A767E]">
                            {gift.scheduleType === 'target_date'
                              ? `Releases full on ${gift.releaseDate}`
                              : `${formatMoney(gift.allowancePerPeriodCfa, currentUser)} / ${gift.scheduleType === 'hourly' ? 'hr' : 'day'}`}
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
                          <span className="text-[#8A767E] block">Withdrawn</span>
                          <strong className="text-emerald-600">{formatMoney(gift.withdrawnCfa, currentUser)}</strong>
                        </div>
                        <div>
                          <span className="text-[#8A767E] block">Remaining</span>
                          <strong className="text-[#FF4A70]">{formatMoney(statusInfo.remainingPoolCfa, currentUser)}</strong>
                        </div>
                      </div>

                      {/* Pending Over-Limit Requests from Recipient */}
                      {pendingReqs.map((req) => (
                        <div key={req.id} className="p-3 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                          <p className="text-xs font-bold text-amber-900">
                            {gift.recipientName} wants extra: {formatMoney(req.requestedCfa, currentUser)}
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
                              Approve Full
                            </button>
                            <input
                              type="number"
                              min={cfaToLocalAmount(100, currentUser)}
                              max={cfaToLocalAmount(statusInfo.remainingPoolCfa, currentUser)}
                              value={partialApproveByReqId[req.id] ?? cfaToLocalAmount(Math.round(req.requestedCfa / 2), currentUser)}
                              onChange={(e) =>
                                setPartialApproveByReqId({
                                  ...partialApproveByReqId,
                                  [req.id]: parseFloat(e.target.value) || 0
                                })
                              }
                              className="w-20 bg-white border border-amber-300 rounded-xl px-2 py-1 text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const localPart =
                                  partialApproveByReqId[req.id] ??
                                  cfaToLocalAmount(Math.round(req.requestedCfa / 2), currentUser);
                                const res = storage.resolveOverLimitRequest(
                                  gift.id,
                                  req.id,
                                  currentUser,
                                  'partial',
                                  localToCfaAmount(localPart, currentUser)
                                );
                                setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
                                onRefreshUser();
                              }}
                              className="py-1.5 px-3 rounded-full bg-[#2D151E] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Approve Partial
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
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}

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
                                <span>Resume Disbursement</span>
                              </>
                            ) : (
                              <>
                                <PauseCircle size={13} className="text-amber-600" />
                                <span>Pause Disbursement</span>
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
                            <span>Reclaim Left ({formatMoney(statusInfo.remainingPoolCfa, currentUser)})</span>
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

      {/* INSTANT TOPUP CHECKOUT MODAL */}
      {instantCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">Instant Topup</h3>
              <button type="button" onClick={() => setInstantCheckoutOpen(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] text-center">
              <p className="text-xs text-[#8A767E]">Amount Due</p>
              <p className="text-2xl font-black text-[#FF4A70]">
                {instantTopupCfa.toLocaleString()} CFA
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInstantChannel('MTN_MOMO')}
                className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  instantChannel === 'MTN_MOMO' ? 'bg-amber-500 text-white border-amber-500' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                }`}
              >
                MTN MoMo
              </button>
              <button
                type="button"
                onClick={() => setInstantChannel('ORANGE_MONEY')}
                className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  instantChannel === 'ORANGE_MONEY' ? 'bg-orange-500 text-white border-orange-500' : 'bg-[#FAF4F0] border-[#E5D7CE]'
                }`}
              >
                Orange Money
              </button>
            </div>
            <button
              type="button"
              onClick={handleCompleteInstantTopup}
              className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs cursor-pointer"
            >
              Confirm Instant Topup
            </button>
          </div>
        </div>
      )}

      {/* ESCROW DISPUTE MODAL */}
      {disputingEscrow && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSubmitEscrowDispute} className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">Dispute Escrow Contract</h3>
              <button type="button" onClick={() => setDisputingEscrow(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={escrowDisputeReason}
              onChange={(e) => setEscrowDisputeReason(e.target.value)}
              placeholder="Explain why you are requesting admin escrow arbitration..."
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs"
            />
            <button type="submit" className="w-full py-3 rounded-full bg-rose-600 text-white text-xs font-extrabold cursor-pointer">
              Submit Dispute to Admin
            </button>
          </form>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {viewingScreenshot && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl flex flex-col">
            <div className="p-3.5 border-b border-[#F2E7DF] flex items-center justify-between">
              <span className="text-xs font-bold text-[#2D151E]">Payment Screenshot Proof</span>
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
