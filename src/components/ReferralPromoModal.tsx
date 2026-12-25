import React, { useEffect, useState } from 'react';
import { Check, Copy, Gift, Send, ShieldAlert, Wallet, X } from 'lucide-react';
import { UserProfile } from '../types';
import { useTranslation } from '../utils/i18n';

interface ReferralPromoModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  onClose: () => void;
  onNavigateToProfile?: () => void;
}

interface ReferralStatus {
  enabled: boolean;
  referralCode: string;
  rewardCfa: number;
  minWithdrawCfa: number;
  earningsCfa: number;
  withdrawnCfa: number;
  availableCfa: number;
  referralCount: number;
  qualified: boolean;
}

const fmt = (n: number) => `${Math.round(n || 0).toLocaleString()} CFA`;

export const ReferralPromoModal: React.FC<ReferralPromoModalProps> = ({
  isOpen,
  currentUser,
  onClose,
  onNavigateToProfile
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [status, setStatus] = useState<ReferralStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [phone, setPhone] = useState('');
  const [medium, setMedium] = useState('MTN');
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const code = status?.referralCode || currentUser.referralCode || `JUDMI${currentUser.id.slice(-4).toUpperCase()}`;
  const inviteLink = `https://judmispark.com/?ref=${encodeURIComponent(code)}`;
  const shareText = txText(
    `Join me on JudmiSpark — real voices, real people. Use my code "${code}" to sign up: ${inviteLink}`,
    `Rejoins-moi sur JudmiSpark — vraies voix, vraies personnes. Utilise mon code « ${code} » : ${inviteLink}`
  );

  const load = async () => {
    try {
      const res = await fetch('/api/referrals', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) setStatus(await res.json());
    } catch { /* keep last state */ }
  };

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccess(null);
      void load();
    }
  }, [isOpen, currentUser.id]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
    } catch {
      const el = document.createElement('textarea');
      el.value = inviteLink;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (withdrawing) return;
    setWithdrawing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/referrals/payout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountCfa: status?.availableCfa || 5000,
          phone,
          medium,
          recipientName: currentUser.displayName,
          requestId: crypto.randomUUID()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || txText('Could not process this withdrawal.', 'Impossible de traiter ce retrait.'));
        return;
      }
      setSuccess(data?.processing
        ? txText('Withdrawal queued — you will be paid shortly.', 'Retrait en attente — vous serez payé bientôt.')
        : txText('Referral payout sent via Fapshi!', 'Paiement des parrainages envoyé via Fapshi !'));
      setShowWithdraw(false);
      setPhone('');
      await load();
    } catch {
      setError(txText('Network error. Please try again.', 'Erreur réseau. Réessayez.'));
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative bg-white border border-[#EFE3DB] rounded-3xl w-full max-w-sm p-5 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-[#FAF4F0] text-[#8A767E] flex items-center justify-center cursor-pointer hover:text-[#2D151E] z-10"
          title={txText('Close', 'Fermer')}
        >
          <X size={15} />
        </button>

        {status && !status.enabled ? (
          <div className="text-center space-y-3 py-4">
            <div className="w-14 h-14 rounded-2xl bg-[#FAF4F0] text-[#8A767E] flex items-center justify-center mx-auto">
              <ShieldAlert size={26} />
            </div>
            <h3 className="text-lg font-black text-[#2D151E]">
              {txText('Referral payment program has stopped', 'Le programme de paiement des parrainages est arrêté')}
            </h3>
            <p className="text-xs text-[#7A666F] leading-relaxed">
              {txText(
                'New sign-ups and referral payouts are currently paused. Thank you for being part of JudmiSpark.',
                'Les inscriptions par parrainage et les paiements sont actuellement suspendus. Merci de faire partie de JudmiSpark.'
              )}
            </p>
            <button type="button" onClick={onClose} className="px-6 py-2.5 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer">
              {txText('Close', 'Fermer')}
            </button>
          </div>
        ) : (
          <>
            <div className="text-center space-y-1.5">
              <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] text-white flex items-center justify-center mx-auto shadow-lg shadow-rose-500/20">
                <Gift size={24} />
              </div>
              <h3 className="text-lg font-black text-[#2D151E]">
                {txText('Earn 150 CFA per referral', 'Gagnez 150 CFA par parrainage')}
              </h3>
              <p className="text-xs text-[#7A666F] leading-relaxed">
                {txText(
                  'Share your link. Each friend who registers with it adds 150 CFA to your separate referral balance.',
                  'Partagez votre lien. Chaque ami qui s’inscrit ajoute 150 CFA à votre solde parrainage séparé.'
                )}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFF8F5] border border-[#EFE3DB] p-3 space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF4A70]">
                {txText('Your referral link', 'Votre lien de parrainage')}
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={inviteLink}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-white border border-[#E5D7CE] rounded-xl px-2.5 py-2 text-[11px] font-bold text-[#2D151E]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="px-3 py-2 rounded-xl bg-[#2D151E] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? txText('Copied', 'Copié') : txText('Copy', 'Copier')}
                </button>
              </div>
              {navigator.share && (
                <button
                  type="button"
                  onClick={() => void navigator.share({ title: 'JudmiSpark', text: shareText, url: inviteLink }).catch(() => undefined)}
                  className="w-full py-2 rounded-xl bg-white border border-[#E5D7CE] text-xs font-bold text-[#5C454F] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send size={12} /> {txText('Share link', 'Partager le lien')}
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold text-[#8A767E]">{txText('Referral balance', 'Solde parrainage')}</p>
                <p className="text-lg font-black text-[#2D151E]">{fmt(status?.availableCfa || 0)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-[#8A767E]">{txText('Friends joined', 'Amis inscrits')}</p>
                <p className="text-sm font-extrabold text-[#FF4A70]">{status?.referralCount || 0}</p>
              </div>
            </div>
            <p className="text-[10px] font-semibold text-[#8A767E] text-center">
              {txText('Withdrawals start from 5,000 CFA via Fapshi.', 'Les retraits commencent ? 5 000 CFA via Fapshi.')}
            </p>

            {!showWithdraw && (
              <button
                type="button"
                disabled={!status?.qualified}
                onClick={() => setShowWithdraw(true)}
                className={`w-full py-3 rounded-full font-extrabold text-xs flex items-center justify-center gap-1.5 transition ${
                  status?.qualified
                    ? 'bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white shadow-md cursor-pointer'
                    : 'bg-[#F2E7DF] text-[#9A848E] cursor-not-allowed'
                }`}
              >
                <Wallet size={14} />
                {status?.qualified
                  ? txText('Withdraw referral balance via Fapshi', 'Retirer le solde parrainage via Fapshi')
                  : txText('Withdraw (available at 5,000 CFA)', 'Retirer (disponible d?s 5 000 CFA)')}
              </button>
            )}

            {showWithdraw && (
              <form onSubmit={(e) => void handleWithdraw(e)} className="space-y-2.5 rounded-2xl border border-[#EFE3DB] p-3">
                <p className="text-xs font-extrabold text-[#2D151E]">
                  {txText('Withdraw', 'Retirer')} {fmt(status?.availableCfa || 0)}
                </p>
                <select
                  value={medium}
                  onChange={(e) => setMedium(e.target.value)}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs font-bold text-[#2D151E]"
                >
                  <option value="MTN">MTN MoMo</option>
                  <option value="ORANGE">Orange Money</option>
                </select>
                <input
                  type="tel" required value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={txText('Mobile money number', 'Numéro Mobile Money')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E]"
                />
                <button
                  type="submit" disabled={withdrawing}
                  className="w-full py-2.5 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {withdrawing ? txText('Sending…', 'Envoi…') : txText('Confirm Fapshi payout', 'Confirmer le paiement Fapshi')}
                </button>
              </form>
            )}

            {error && <p className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 text-[11px] font-semibold">{error}</p>}
            {success && <p className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2 text-[11px] font-semibold">{success}</p>}

            <button type="button" onClick={onClose} className="w-full py-2 text-xs font-bold text-[#8A767E] cursor-pointer">
              {txText('Close', 'Fermer')}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
