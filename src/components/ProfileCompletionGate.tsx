import React, { useRef, useState } from 'react';
import { Camera, Check, MapPin, ShieldCheck, Sparkles, X } from 'lucide-react';
import { UserProfile } from '../types';
import { useTranslation } from '../utils/i18n';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';

interface ProfileCompletionGateProps {
  currentUser: UserProfile;
  onCompleted: (user: UserProfile) => void;
}

// Mandatory first-run gate for Google sign-ups. Covers the whole screen with no
// close/backdrop dismiss: a real uploaded photo and town are required before
// the member can enter the app (and before they appear on Discover).
export const ProfileCompletionGate: React.FC<ProfileCompletionGateProps> = ({
  currentUser,
  onCompleted
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const existingPhoto = String(currentUser.profilePicture || '').trim();
  const hasExistingPhoto = Boolean(existingPhoto) && existingPhoto !== '/default-avatar.png' && existingPhoto !== '/default-avatar';
  const [photoUrl, setPhotoUrl] = useState(hasExistingPhoto ? existingPhoto : '');
  const [town, setTown] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhoto = async (file?: File) => {
    if (!file) return;
    setError(null);
    setUploading(true);
    const url = await processAndUploadMediaFile(file, { publicUpload: true });
    setUploading(false);
    if (url) setPhotoUrl(url);
    else setError(txText('Could not upload that photo. Try another image.', 'Impossible de téléverser cette photo. Essayez une autre image.'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!hasExistingPhoto && !photoUrl) {
      setError(txText('Upload a profile photo to continue.', 'Téléversez une photo de profil pour continuer.'));
      return;
    }
    if (!town) {
      setError(txText('Select your town to continue.', 'Choisissez votre ville pour continuer.'));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/auth/complete-google-profile', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profilePicture: photoUrl, town })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.user?.id) {
        setError(data?.error || txText('Could not save your profile. Please try again.', 'Impossible d’enregistrer votre profil. Réessayez.'));
        return;
      }
      onCompleted(data.user as UserProfile);
    } catch {
      setError(txText('Network error. Please try again.', 'Erreur réseau. Réessayez.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-[#FAF4F0] overflow-y-auto">
      <div className="max-w-md mx-auto min-h-full px-4 py-6 flex flex-col justify-center space-y-4">
        <div className="text-center space-y-1.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] text-white flex items-center justify-center mx-auto shadow-lg shadow-rose-500/20">
            <Sparkles size={26} />
          </div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#FF4A70]">
            {txText('Welcome to JudmiSpark', 'Bienvenue sur JudmiSpark')}
          </p>
          <h1 className="text-xl font-black text-[#2D151E]">
            {txText('Complete your profile to continue', 'Complétez votre profil pour continuer')}
          </h1>
          <p className="text-xs text-[#7A666F] leading-relaxed">
            {txText(
              'Complete the missing details so members can find you on Discover. If you already uploaded a photo, keep it?there is no need to upload it again.',
              'Votre photo Google ne peut pas être utilisée. Téléversez une vraie photo de profil et choisissez votre ville pour apparaître sur Discover.'
            )}
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="rounded-3xl bg-white border border-[#EFE3DB] p-4 space-y-4 shadow-[0_6px_24px_rgba(45,21,30,0.06)]">
          <div>
            {hasExistingPhoto ? (
              <div className="flex items-center gap-3 rounded-2xl border border-[#E7E8D8] bg-[#F8FAF2] p-3">
                <img src={existingPhoto} alt="Your profile" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#2D151E]">{txText('Profile photo saved', 'Photo de profil enregistr?e')}</p>
                  <p className="text-[10px] text-[#7A666F] mt-0.5">{txText('You already uploaded this during simple registration. No need to upload it again.', 'Vous l?avez d?j? t?l?vers?e lors de l?inscription simple. Aucun nouveau t?l?versement n?cessaire.')}</p>
                </div>
                <Check size={17} className="text-emerald-600 shrink-0" />
              </div>
            ) : (
              <>
                <label className="block text-xs font-extrabold text-[#2D151E] mb-2">
                  {txText('Upload a profile photo (required)', 'T?l?verser une photo de profil (obligatoire)')}
                </label>
                <div className="flex items-center gap-3">
                  <label className="relative w-20 h-20 rounded-2xl border border-dashed border-[#FF4A70]/60 bg-[#FFF8F5] flex items-center justify-center cursor-pointer overflow-hidden shrink-0">
                    {photoUrl ? (
                      <><img src={photoUrl} alt="Profile" className="w-full h-full object-cover" /><span className="absolute bottom-0 right-0 w-5 h-5 rounded-tl-lg bg-[#FF4A70] text-white flex items-center justify-center"><Check size={11} /></span></>
                    ) : <Camera size={22} className="text-[#FF4A70]" />}
                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void handlePhoto(e.target.files?.[0])} />
                  </label>
                  <div className="min-w-0">
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="px-3.5 py-2 rounded-full bg-[#2D151E] text-white text-[11px] font-extrabold cursor-pointer">
                      {uploading ? txText('Uploading?', 'T?l?versement?') : photoUrl ? txText('Change photo', 'Changer la photo') : txText('Choose a photo', 'Choisir une photo')}
                    </button>
                    <p className="text-[10px] text-[#8A767E] mt-1.5 leading-relaxed">{txText('A real photo keeps the community safe and puts you on Discover.', 'Une vraie photo prot?ge la communaut? et vous rend visible sur Discover.')}</p>
                  </div>
                </div>
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold text-[#2D151E] mb-1.5">
              {txText('Your town (required)', 'Votre ville (obligatoire)')}
            </label>
            <div className="relative">
              <MapPin size={14} className="absolute left-3 top-3 text-[#FF4A70]" />
              <select
                required
                value={town}
                onChange={(e) => setTown(e.target.value)}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs font-bold text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              >
                <option value="">{txText('Select your town', 'Choisissez votre ville')}</option>
                {CAMEROON_TOWN_NAMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 text-[11px] font-semibold">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving || uploading || (!hasExistingPhoto && !photoUrl) || !town}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-lg shadow-rose-500/20 hover:opacity-95 transition cursor-pointer disabled:opacity-50"
          >
            {saving ? txText('Saving…', 'Enregistrement…') : txText('Upload & continue', 'Téléverser et continuer')}
          </button>
          <p className="text-[10px] text-[#8A767E] text-center flex items-center justify-center gap-1">
            <ShieldCheck size={12} className="text-[#FF4A70]" />
            {txText('You can complete full registration with a voice intro later.', 'Vous pourrez terminer l’inscription complète avec votre voix plus tard.')}
          </p>
        </form>
      </div>
    </div>
  );
};
