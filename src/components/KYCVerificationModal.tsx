import React, { useState } from 'react';
import { KYCSubmission, UserProfile } from '../types';
import { storage } from '../utils/storage';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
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
  const [documentType, setDocumentType] = useState<'national_id' | 'passport' | 'drivers_license'>('national_id');
  const [frontPhotoUrl, setFrontPhotoUrl] = useState('');
  const [backPhotoUrl, setBackPhotoUrl] = useState('');
  const [selfieWithDocUrl, setSelfieWithDocUrl] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!isOpen) return null;

  const existingSubmissions = storage
    .getKYCSubmissions()
    .filter((s) => s.userId === currentUser.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  const latestSubmission = existingSubmissions[0];

  const handlePhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (JPG, PNG, WEBP).');
      return;
    }

    if (file.size > 6 * 1024 * 1024) {
      setError('Each photo must be under 6MB.');
      return;
    }

    void processAndUploadMediaFile(file).then((url) => {
      if (url) {
        setter(url);
        setError('');
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!frontPhotoUrl || !backPhotoUrl || !selfieWithDocUrl) {
      setError('All 3 mandatory KYC photos (Front, Back, and Live Selfie holding ID at chin level) are required.');
      return;
    }

    const submission: KYCSubmission = {
      id: `kyc_${Date.now()}`,
      userId: currentUser.id,
      userName: currentUser.fullName || currentUser.displayName,
      documentType,
      frontPhotoUrl,
      backPhotoUrl,
      selfieWithDocUrl,
      status: 'pending',
      submittedAt: new Date().toISOString()
    };

    storage.submitKYC(submission);
    setSuccessMsg('Your 3-photo KYC verification package has been submitted for audited review.');
    onSubmitted();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md border-b border-[#EFE3DB] px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] text-[#FF4A70] flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#2D151E]">ID Verification (KYC)</h3>
              <p className="text-[11px] text-[#8A767E]">Unlock verified badge, ride offers & wallet withdrawals</p>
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
          {/* Current Status Banner */}
          {currentUser.kycStatus === 'approved' && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-emerald-800">
                  Identity Verified ({currentUser.kycBadgeTier === 'gold' ? 'Gold Badge' : 'Blue Badge'})
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Your KYC is approved. You have full access to high-limit wallet withdrawals, creating pages, and offering rides in Travel.
                </p>
              </div>
            </div>
          )}

          {currentUser.kycStatus === 'pending' && !successMsg && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3">
              <Clock size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-amber-800">Verification Under Review</p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  Submitted {latestSubmission ? new Date(latestSubmission.submittedAt).toLocaleString() : 'recently'}. An admin or assigned moderator is reviewing your documents.
                </p>
              </div>
            </div>
          )}

          {currentUser.kycStatus === 'rejected' && latestSubmission?.rejectionReason && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-rose-800">Previous Submission Rejected</p>
                <p className="text-[11px] text-rose-700 mt-0.5">
                  Reason: {latestSubmission.rejectionReason}. Please re-upload clear photos below.
                </p>
              </div>
            </div>
          )}

          {successMsg && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs font-extrabold text-emerald-800">KYC Submitted!</p>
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

          {currentUser.kycStatus !== 'approved' && !successMsg && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Document Type */}
              <div>
                <label className="block text-xs font-bold text-[#2D151E] mb-1.5">
                  1. Select Official Document Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'national_id', label: 'National ID' },
                    { id: 'passport', label: 'Passport' },
                    { id: 'drivers_license', label: "Driver's License" }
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

              {/* 3 Mandatory Photos */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-[#2D151E]">
                  2. Mandatory 3-Photo Upload
                </label>

                {/* Photo 1: Front */}
                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                      <FileCheck2 size={14} className="text-[#FF4A70]" />
                      <span>Photo 1: Front of Document *</span>
                    </span>
                    {frontPhotoUrl && (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 size={12} /> Uploaded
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
                        Remove & Retake
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#D7C4B8] bg-white hover:border-[#FF4A70] text-xs font-semibold text-[#8A767E] cursor-pointer transition">
                      <Upload size={14} className="text-[#FF4A70]" />
                      <span>Upload Front Side Photo</span>
                      <input type="file" accept="image/*" onChange={(e) => handlePhotoUpload(e, setFrontPhotoUrl)} className="hidden" />
                    </label>
                  )}
                </div>

                {/* Photo 2: Back */}
                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                      <FileCheck2 size={14} className="text-[#FF4A70]" />
                      <span>Photo 2: Back of Document *</span>
                    </span>
                    {backPhotoUrl && (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 size={12} /> Uploaded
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
                        Remove & Retake
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#D7C4B8] bg-white hover:border-[#FF4A70] text-xs font-semibold text-[#8A767E] cursor-pointer transition">
                      <Upload size={14} className="text-[#FF4A70]" />
                      <span>Upload Back Side Photo</span>
                      <input type="file" accept="image/*" onChange={(e) => handlePhotoUpload(e, setBackPhotoUrl)} className="hidden" />
                    </label>
                  )}
                </div>

                {/* Photo 3: Live Selfie Holding ID at Chin Level */}
                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                      <Camera size={14} className="text-[#FF4A70]" />
                      <span>Photo 3: Live Selfie Holding ID at Chin Level *</span>
                    </span>
                    {selfieWithDocUrl && (
                      <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 size={12} /> Uploaded
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#8A767E] mb-2">
                    Hold your document clearly next to your chin so your face and ID photo are both legible.
                  </p>
                  {selfieWithDocUrl ? (
                    <div className="flex items-center gap-3">
                      <img src={selfieWithDocUrl} alt="Selfie with ID" className="w-16 h-16 object-cover rounded-xl border border-[#E5D7CE]" />
                      <button
                        type="button"
                        onClick={() => setSelfieWithDocUrl('')}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove & Retake
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#D7C4B8] bg-white hover:border-[#FF4A70] text-xs font-semibold text-[#8A767E] cursor-pointer transition">
                      <Camera size={14} className="text-[#FF4A70]" />
                      <span>Take or Upload Selfie with ID</span>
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
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md shadow-rose-500/25 hover:opacity-95 transition cursor-pointer"
              >
                Submit KYC Documents for Verification
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
