import React, { useState } from 'react';
import { UserProfile, WalletTransaction } from '../types';
import { storage } from '../utils/storage';
import { cfaToLocalAmount, formatMoney, getCurrencyMeta, localToCfaAmount } from '../utils/currency';
import { useTranslation } from '../utils/i18n';
import { Gift, X, CheckCircle2 } from 'lucide-react';

interface GiftSparkModalProps {
  currentUser: UserProfile;
  recipient: UserProfile;
  onClose: () => void;
  onGiftSent: () => void;
}

const PRESET_CFA_AMOUNTS = [500, 1000, 2500, 5000];

export const GiftSparkModal: React.FC<GiftSparkModalProps> = ({
  currentUser,
  recipient,
  onClose,
  onGiftSent
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [amountCfa, setAmountCfa] = useState(1000);
  const [amountInput, setAmountInput] = useState(() => String(cfaToLocalAmount(1000, currentUser)));
  const [note, setNote] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const balanceCfa = storage.calculateAvailableBalanceCfa(currentUser.id);
  const currencyMeta = getCurrencyMeta(currentUser);

  const handleSelectPreset = (cfaVal: number) => {
    setAmountCfa(cfaVal);
    setAmountInput(String(cfaToLocalAmount(cfaVal, currentUser)));
  };

  const handleSendGift = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (amountCfa < 100) {
      setError(
        txText(
          `Minimum gift is ${formatMoney(100, currentUser)}.`,
          `Le cadeau minimum est de ${formatMoney(100, currentUser)}.`
        )
      );
      return;
    }
    if (balanceCfa < amountCfa) {
      setError(
        txText(
          'Insufficient available wallet balance. Please top up in your Wallet.',
          'Solde disponible insuffisant. Veuillez recharger votre portefeuille.'
        )
      );
      return;
    }

    const now = new Date().toISOString();
    const ref = `GIFT-${Date.now().toString().slice(-6)}`;
    const sparksCompat = Math.round(amountCfa / 500);

    const debitTx: WalletTransaction = {
      id: `tx_gft_deb_${Date.now()}`,
      walletId: currentUser.walletId,
      userId: currentUser.id,
      transactionType: 'GIFT',
      sparks: sparksCompat,
      cfaAmount: amountCfa,
      senderId: currentUser.id,
      receiverId: recipient.id,
      senderWalletId: currentUser.walletId,
      receiverWalletId: recipient.walletId,
      reference: ref,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      createdAt: now,
      note: `Gifted ${amountCfa.toLocaleString()} CFA to ${recipient.displayName}${note ? ` (${note})` : ''}`
    };

    const creditTx: WalletTransaction = {
      id: `tx_gft_crd_${Date.now()}`,
      walletId: recipient.walletId,
      userId: recipient.id,
      transactionType: 'GIFT',
      sparks: sparksCompat,
      cfaAmount: amountCfa,
      senderId: currentUser.id,
      receiverId: recipient.id,
      senderWalletId: currentUser.walletId,
      receiverWalletId: recipient.walletId,
      reference: ref,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      createdAt: now,
      note: `Received a gift of ${amountCfa.toLocaleString()} CFA from ${currentUser.displayName}${note ? ` (${note})` : ''}`
    };

    storage.addTransaction(debitTx);
    storage.addTransaction(creditTx);

    storage.addNotification({
      id: `notif_${Date.now()}`,
      userId: recipient.id,
      title: txText('You received a Gift! 🎁', 'Vous avez reçu un cadeau ! 🎁'),
      message: txText(
        `${currentUser.displayName} gifted you ${formatMoney(amountCfa, recipient)}.`,
        `${currentUser.displayName} vous a offert ${formatMoney(amountCfa, recipient)}.`
      ),
      type: 'spark_received',
      read: false,
      createdAt: now
    });

    setSuccess(true);
    setTimeout(() => {
      onGiftSent();
    }, 1400);
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
          <div className="flex items-center gap-2 text-[#FF4A70] font-bold text-sm">
            <Gift size={18} />
            <span>{txText(`Send Gift to ${recipient.displayName}`, `Offrir un cadeau à ${recipient.displayName}`)}</span>
          </div>
          <button type="button" onClick={onClose} className="text-[#8A767E] hover:text-[#2D151E] text-xs cursor-pointer">
            <X size={16} />
          </button>
        </div>

        {success ? (
          <div className="py-6 text-center space-y-2">
            <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
            <h4 className="text-sm font-bold text-[#2D151E]">{txText('Gift Sent!', 'Cadeau envoyé !')}</h4>
            <p className="text-xs text-[#8A767E]">
              {txText(
                `${formatMoney(amountCfa, currentUser)} gifted to ${recipient.displayName}.`,
                `${formatMoney(amountCfa, currentUser)} offerts à ${recipient.displayName}.`
              )}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSendGift} className="space-y-4">
            <div className="flex items-center gap-3 bg-[#FAF4F0] p-3 rounded-2xl border border-[#E5D7CE]">
              <img
                src={recipient.profilePicture}
                alt={recipient.displayName}
                className="w-12 h-12 rounded-xl object-cover border border-[#FF4A70]"
              />
              <div>
                <h4 className="text-xs font-bold text-[#2D151E]">{recipient.displayName}</h4>
                <span className="text-[11px] text-[#8A767E]">📍 {recipient.town}</span>
                <span className="text-[11px] text-[#FF4A70] font-semibold block mt-0.5">
                  {txText('Your balance:', 'Votre solde :')} {formatMoney(balanceCfa, currentUser)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-2">
                {txText(`Choose Gift Amount (${currencyMeta.label})`, `Montant du cadeau (${currencyMeta.label})`)}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {PRESET_CFA_AMOUNTS.map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => handleSelectPreset(val)}
                    className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      amountCfa === val
                        ? 'bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white border-transparent shadow-xs'
                        : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E] hover:text-[#2D151E]'
                    }`}
                  >
                    {formatMoney(val, currentUser)}
                  </button>
                ))}
              </div>
              <input
                type="number"
                min={cfaToLocalAmount(100, currentUser)}
                step={currencyMeta.isDecimal ? '0.01' : '50'}
                value={amountInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setAmountInput(raw);
                  const parsed = parseFloat(raw);
                  setAmountCfa(Number.isFinite(parsed) && parsed > 0 ? localToCfaAmount(parsed, currentUser) : 0);
                }}
                className="w-full mt-2 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-bold text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                placeholder={txText(`Custom amount (${currencyMeta.label})`, `Montant personnalisé (${currencyMeta.label})`)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {txText('Warm Note (Optional)', 'Petit mot (Optionnel)')}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={txText('e.g. For great conversation!', 'ex. Pour cette belle conversation !')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={balanceCfa < amountCfa || amountCfa < 100}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 disabled:opacity-40 text-white font-extrabold text-xs shadow-md shadow-rose-500/20 transition cursor-pointer"
            >
              {txText(`Send ${formatMoney(amountCfa, currentUser)} Gift`, `Envoyer ${formatMoney(amountCfa, currentUser)}`)}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
