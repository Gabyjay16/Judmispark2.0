import React, { useState } from 'react';
import { Camera, MapPin, X } from 'lucide-react';
import { useTranslation } from '../utils/i18n';
import { GoogleSignInAction } from './GoogleSignInAction';

interface GoogleRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegistered: (user: any) => void;
}

// The only way to create a JudmiSpark account: Google sign-in followed by
// uploading a real profile photo and choosing a town (ProfileCompletionGate).
// Full registration for the Match section is offered after onboarding.
export const GoogleRegistrationModal: React.FC<GoogleRegistrationModalProps> = ({
  isOpen,
  onClose,
  onRegistered
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCredential = async (credential: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credential,
          language: lang,
          referralCode: new URLSearchParams(window.location.search).get('ref') || ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.authenticated || !data?.user?.id) {
        setError(data?.error || txText('Google sign-in failed. Please try again.', 'Connexion Google impossible. Réessayez.'));
        return;
      }
      onRegistered(data.user);
      onClose();
    } catch {
      setError(txText('Network error during Google sign-in.', 'Erreur réseau lors de la connexion Google.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] text-white flex items-center justify-center font-black shadow-md shadow-rose-500/20">
              J
            </div>
            <div>
              <h2 className="text-base font-black text-[#2D151E]">
                {txText('Join JudmiSpark', 'Rejoindre JudmiSpark')}
              </h2>
              <p className="text-[10px] text-[#8A767E]">
                {txText('Google sign-up + photo & town', 'Inscription Google + photo & ville')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-[#FAF4F0] text-[#8A767E] flex items-center justify-center cursor-pointer"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>

        <p className="text-xs text-[#7A666F] leading-relaxed">
          {txText(
            'Sign up with Google, then upload a real profile photo and select your town to complete your registration.',
            'Inscrivez-vous avec Google, puis téléversez une vraie photo de profil et choisissez votre ville pour terminer votre inscription.'
          )}
        </p>

        <div className="space-y-2 rounded-2xl bg-[#FAF4F0] border border-[#EFE3DB] p-3">
          <div className="flex items-center gap-2.5 text-[11px] font-bold text-[#2D151E]">
            <Camera size={14} className="text-[#FF4A70] shrink-0" />
            {txText('Real profile photo', 'Vraie photo de profil')}
          </div>
          <div className="flex items-center gap-2.5 text-[11px] font-bold text-[#2D151E]">
            <MapPin size={14} className="text-[#FF4A70] shrink-0" />
            {txText('Your town / location', 'Votre ville / localisation')}
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 text-[11px] font-semibold">
            {error}
          </p>
        )}

        <GoogleSignInAction onCredential={(c) => void handleCredential(c)} disabled={busy} label="signup_with" />

        <p className="text-[10px] text-[#8A767E] text-center leading-relaxed">
          {txText(
            'Want to use Match? You can continue to Full Registration with a voice intro after signing up.',
            'Pour utiliser Match, vous pourrez terminer l’inscription complète avec une note vocale après votre inscription.'
          )}
        </p>
      </div>
    </div>
  );
};
