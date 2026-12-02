import React from 'react';
import { ShieldCheck, X, AlertCircle } from 'lucide-react';
import { useTranslation } from '../utils/i18n';

interface EscrowConfirmModalProps {
  isOpen: boolean;
  title?: string;
  amountLabel: string;
  recipientLabel?: string;
  details?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const EscrowConfirmModal: React.FC<EscrowConfirmModalProps> = ({
  isOpen,
  title,
  amountLabel,
  recipientLabel,
  details,
  onConfirm,
  onCancel
}) => {
  const { lang } = useTranslation();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#2D151E]/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm bg-white border border-[#EFE3DB] rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#FF4A70]/10 border border-[#FF4A70]/20 text-[#FF4A70] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {title || (lang === 'fr' ? 'Confirmer le Paiement Séquestre' : 'Confirm Escrow Payment')}
              </h3>
              <p className="text-[11px] text-[#8A767E]">
                {lang === 'fr' ? 'Vérification avant blocage des fonds' : 'Review before funds are locked'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="w-8 h-8 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#8A767E] font-medium">
              {lang === 'fr' ? 'Montant :' : 'Amount:'}
            </span>
            <span className="font-black text-[#2D151E] text-sm tabular-nums">{amountLabel}</span>
          </div>
          {recipientLabel && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#8A767E] font-medium">
                {lang === 'fr' ? 'Destinataire :' : 'Recipient:'}
              </span>
              <span className="font-bold text-[#2D151E] text-right">{recipientLabel}</span>
            </div>
          )}
          {details && (
            <p className="text-[11px] text-[#5C454F] pt-1 border-t border-[#E5D7CE] leading-relaxed">
              {details}
            </p>
          )}
        </div>

        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold flex items-start gap-2">
          <AlertCircle size={15} className="text-amber-600 shrink-0 mt-0.5" />
          <span>
            {lang === 'fr'
              ? 'Êtes-vous sûr de vouloir continuer ? Les fonds seront débités de votre solde disponible et sécurisés sous séquestre.'
              : 'Are you sure you want to proceed? Funds will be deducted from your available wallet balance and held safely in escrow.'}
          </span>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 px-4 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border border-[#E5D7CE] text-xs font-bold cursor-pointer transition"
          >
            {lang === 'fr' ? 'Annuler' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-extrabold shadow-md shadow-rose-500/20 hover:opacity-95 cursor-pointer transition"
          >
            {lang === 'fr' ? 'OK, Continuer' : 'OK, Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
