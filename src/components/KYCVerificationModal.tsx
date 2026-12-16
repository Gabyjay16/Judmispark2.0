import React, { useEffect, useState } from 'react';
import { KYCSubmission, UserProfile } from '../types';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { useTranslation } from '../utils/i18n';
import {
  X,
  ShieldCheck,
  Upload,
  CheckCircle2,
  AlertCircle,
  Camera,
  CreditCard,
  FileCheck2,
  Clock
} from 'lucide-react';

interface KycStatusRecord {
  id: string;
  documentType: KYCSubmission['documentType'];
  status: KYCSubmission['status'];
  submittedAt: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

interface KYCVerificationModalProps {
  currentUser: UserProfile;
  isOpen: boolean;
  onClose: () => void;
  onSubmitted: () => void;
}

export const KYCVerificationModal: React.FC<KYCVerificationModalProps> = ({
  currentUser,
  isOpen,
  onClose,
  onSubmitted
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [documentType, setDocumentType] = useState<'national_id' | 'passport' | 'drivers_license'>('national_id');
  const [frontPhotoUrl, setFrontPhotoUrl] = useState('');
  const [backPhotoUrl, setBackPhotoUrl] = useState('');
  const [selfieWithDocUrl, setSelfieWithDocUrl] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [latestSubmission, setLatestSubmission] = useState<KycStatusRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setError('');
    setSuccessMsg('');
    setLatestSubmission(null);
    setStatusLoaded(false);
    fetch('/api/kyc/submissions', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'Verification status is unavailable.');
        if (active) setLatestSubmission(payload.submission || null);
      })
      .catch((fetchError) => {
        if (active) setError(fetchError instanceof Error ? fetchError.message : 'Verification status is unavailable.');
      })
      .finally(() => {
        if (active) setStatusLoaded(true);
      });
    return () => { active = false; };
  }, [isOpen, currentUser.id]);

  if (!isOpen) return null;

  const handlePhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())) {
      setError(txText('Please upload a valid image file (JPG, PNG, WEBP).', 'Veuillez téléverser une image valide (JPG, PNG, WEBP).'));
      return;
    }

    if (file.size > 6 * 1024 * 1024) {
      setError(txText('Each photo must be under 6MB.', 'Chaque photo doit faire moins de 6 Mo.'));
      return;
    }

    void processAndUploadMediaFile(file).then((url) => {
      if (url) {
        setter(url);
        setError('');
      }
    }).catch(() => setError(txText('The image could not be read. Please choose another file.', 'Impossible de lire l’image. Veuillez en choisir une autre.')));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!frontPhotoUrl || !backPhotoUrl || !selfieWithDocUrl) {
      setError(
        txText(
          'All 3 mandatory KYC photos (Front, Back, and Live Selfie holding ID at chin level) are required.',
          'Les 3 photos KYC obligatoires (Recto, Verso et Selfie en direct avec la pièce) sont requises.'
        )
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/kyc/submissions', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType,
          frontPhotoDataUrl: frontPhotoUrl,
          backPhotoDataUrl: backPhotoUrl,
          selfiePhotoDataUrl: selfieWithDocUrl
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'The verification request could not be submitted.');
      setLatestSubmission(payload.submission || null);
      setSuccessMsg(txText(
        'Your documents were saved securely and your verification is pending review.',
        'Vos documents ont été enregistrés de manière sécurisée et votre vérification est en attente.'
      ));
      setFrontPhotoUrl('');
      setBackPhotoUrl('');
      setSelfieWithDocUrl('');
      onSubmitted();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The verification request could not be submitted.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-lg w-full max-h-[var(--app-vh,100dvh)] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-[#EFE3DB] px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] text-[#FF4A70] flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#2D151E]">{txText('ID Verification (KYC)', 'Vérification d’identité (KYC)')}</h3>
              <p className="text-[11px] text-[#8A767E]">{txText('Unlock verified badge, ride offers & wallet withdrawals', 'Débloquez le badge vérifié, trajets & retraits')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {(currentUser.kycStatus === 'approved' || latestSubmission?.status === 'approved') && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-emerald-800">
                  {txText(
                    `Identity Verified (${currentUser.kycBadgeTier === 'gold' ? 'Gold Badge' : 'Blue Badge'})`,
                    `Identité vérifiée (${currentUser.kycBadgeTier === 'gold' ? 'Badge Or' : 'Badge Bleu'})`
                  )}
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  {txText(
                    'Your KYC is approved. You have full access to high-limit wallet withdrawals, creating pages, and offering rides in Travel.',
                    'Votre KYC est approuvé. Vous avez accès aux retraits élevés, à la création de pages et aux trajets.'
                  )}
                </p>
              </div>
            </div>
          )}

          {(currentUser.kycStatus === 'pending' || latestSubmission?.status === 'pending') && !successMsg && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <Clock size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-amber-800">{txText('Verification Under Review', 'Vérification en cours')}</p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  {txText(
                    `Submitted ${latestSubmission ? new Date(latestSubmission.submittedAt).toLocaleString() : 'recently'}. An admin or assigned moderator is reviewing your documents.`,
                    `Soumis ${latestSubmission ? new Date(latestSubmission.submittedAt).toLocaleString() : 'récemment'}. Un administrateur examine vos documents.`
                  )}
                </p>
              </div>
            </div>
          )}

          {(currentUser.kycStatus === 'rejected' || latestSubmission?.status === 'rejected') && latestSubmission?.rejectionReason && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-rose-800">{txText('Previous Submission Rejected', 'Soumission précédente rejetée')}</p>
                <p className="text-[11px] text-rose-700 mt-0.5">
                  {txText(
                    `Reason: ${latestSubmission.rejectionReason}. Please re-upload clear photos below.`,
                    `Motif : ${latestSubmission.rejectionReason}. Veuillez renvoyer des photos nettes ci-dessous.`
                  )}
                </p>
              </div>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs font-extrabold text-emerald-800">{txText('KYC Submitted!', 'KYC soumis !')}</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">{successMsg}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {currentUser.kycStatus !== 'approved' && currentUser.kycStatus !== 'pending' && latestSubmission?.status !== 'approved' && latestSubmission?.status !== 'pending' && statusLoaded && !successMsg && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#2D151E] mb-1.5">
                  {txText('1. Select Official Document Type', '1. Type de pièce officielle')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'national_id', label: txText('National ID', 'CNI') },
                    { id: 'passport', label: txText('Passport', 'Passeport') },
                    { id: 'drivers_license', label: txText("Driver's License", 'Permis') }
                  ].map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setDocumentType(doc.id as KYCSubmission['documentType'])}
                      className={`py-2.5 px-2 rounded-xl border text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1 ${
                        documentType === doc.id
                          ? 'bg-[#FF4A70]/10 border-[#FF4A70] text-[#FF4A70]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E] hover:text-[#2D151E]'
                      }`}
                    >
                      <CreditCard size={12} />
                      <span>{doc.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-bold text-[#2D151E]">
                  {txText('2. Mandatory 3-Photo Upload', '2. Téléversement obligatoire (3 photos)')}
                </label>

                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                      <FileCheck2 size={14} className="text-[#FF4A70]" />
                      <span>{txText('Photo 1: Front of Document *', 'Photo 1 : Recto du document *')}</span>
                    </span>
                    {frontPhotoUrl && (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 size={12} /> {txText('Uploaded', 'Téléversé')}
                      </span>
                    )}
                  </div>
                  {frontPhotoUrl ? (
                    <div className="flex items-center gap-3">
                      <img src={frontPhotoUrl} alt="Document Front" className="w-20 h-14 object-cover rounded-xl border border-[#E5D7CE]" />
                      <button
                        type="button"
                        onClick={() => setFrontPhotoUrl('')}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {txText('Remove & Retake', 'Supprimer et reprendre')}
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#D7C4B8] bg-white hover:border-[#FF4A70] text-xs font-semibold text-[#8A767E] cursor-pointer transition">
                      <Upload size={14} className="text-[#FF4A70]" />
                      <span>{txText('Upload Front Side Photo', 'Téléverser le recto')}</span>
                      <input type="file" accept="image/*" onChange={(e) => handlePhotoUpload(e, setFrontPhotoUrl)} className="hidden" />
                    </label>
                  )}
                </div>

                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                      <FileCheck2 size={14} className="text-[#FF4A70]" />
                      <span>{txText('Photo 2: Back of Document *', 'Photo 2 : Verso du document *')}</span>
                    </span>
                    {backPhotoUrl && (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 size={12} /> {txText('Uploaded', 'Téléversé')}
                      </span>
                    )}
                  </div>
                  {backPhotoUrl ? (
                    <div className="flex items-center gap-3">
                      <img src={backPhotoUrl} alt="Document Back" className="w-20 h-14 object-cover rounded-xl border border-[#E5D7CE]" />
                      <button
                        type="button"
                        onClick={() => setBackPhotoUrl('')}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {txText('Remove & Retake', 'Supprimer et reprendre')}
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#D7C4B8] bg-white hover:border-[#FF4A70] text-xs font-semibold text-[#8A767E] cursor-pointer transition">
                      <Upload size={14} className="text-[#FF4A70]" />
                      <span>{txText('Upload Back Side Photo', 'Téléverser le verso')}</span>
                      <input type="file" accept="image/*" onChange={(e) => handlePhotoUpload(e, setBackPhotoUrl)} className="hidden" />
                    </label>
                  )}
                </div>

                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                      <Camera size={14} className="text-[#FF4A70]" />
                      <span>{txText('Photo 3: Live Selfie Holding ID at Chin Level *', 'Photo 3 : Selfie avec la pièce au niveau du menton *')}</span>
                    </span>
                    {selfieWithDocUrl && (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 size={12} /> {txText('Uploaded', 'Téléversé')}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#8A767E] mb-2">
                    {txText(
                      'Hold your document clearly next to your chin so your face and ID photo are both legible.',
                      'Tenez votre document près du menton afin que votre visage et la pièce soient lisibles.'
                    )}
                  </p>
                  {selfieWithDocUrl ? (
                    <div className="flex items-center gap-3">
                      <img src={selfieWithDocUrl} alt="Selfie with ID" className="w-16 h-16 object-cover rounded-xl border border-[#E5D7CE]" />
                      <button
                        type="button"
                        onClick={() => setSelfieWithDocUrl('')}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        {txText('Remove & Retake', 'Supprimer et reprendre')}
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#D7C4B8] bg-white hover:border-[#FF4A70] text-xs font-semibold text-[#8A767E] cursor-pointer transition">
                      <Camera size={14} className="text-[#FF4A70]" />
                      <span>{txText('Take or Upload Selfie with ID', 'Prendre ou téléverser le selfie')}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        onChange={(e) => handlePhotoUpload(e, setSelfieWithDocUrl)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md shadow-rose-500/25 hover:opacity-95 transition cursor-pointer"
              >
                {isSubmitting
                  ? txText('Saving securely…', 'Enregistrement sécurisé…')
                  : txText('Submit KYC Documents for Verification', 'Soumettre mes documents KYC')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
