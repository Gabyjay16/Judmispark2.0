import React, { useEffect, useState } from 'react';
import { Link2, ShieldCheck, ArrowRight } from 'lucide-react';
import { UserProfile } from '../types';
import { useTranslation } from '../utils/i18n';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SharedLinkAuthGateProps {
  label: string;
  onGoogleCredential: (credential: string) => Promise<void>;
  onExistingMemberSignIn: () => void;
  error?: string | null;
}

// Gate for shared deep links (jobs, services, events, groups, etc.):
// non-members must sign up with Google before the linked page is revealed.
export const SharedLinkAuthGate: React.FC<SharedLinkAuthGateProps> = ({
  label,
  onGoogleCredential,
  onExistingMemberSignIn,
  error
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [clientId, setClientId] = useState<string>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/auth/config', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => r.json().catch(() => ({})))
      .then((data) => setClientId(typeof data?.googleClientId === 'string' ? data.googleClientId : ''))
      .catch(() => undefined);
  }, []);

  const handleCredential = async (credential: string) => {
    if (busy) return;
    setBusy(true);
    await onGoogleCredential(credential);
    setBusy(false);
  };

  return (
    <div className="max-w-md mx-auto w-full px-4 py-8">
      <div className="rounded-3xl bg-white border border-[#EFE3DB] p-5 space-y-4 shadow-[0_8px_28px_rgba(45,21,30,0.07)] text-center">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] text-white flex items-center justify-center mx-auto shadow-lg shadow-rose-500/20">
          <Link2 size={26} />
        </div>
        <div className="space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#FF4A70]">{label}</p>
          <h2 className="text-xl font-black text-[#2D151E]">
            {txText('Join JudmiSpark to view this', 'Rejoignez JudmiSpark pour voir ceci')}
          </h2>
          <p className="text-xs text-[#7A666F] leading-relaxed">
            {txText(
              'Sign up with Google to continue to the shared page. You will upload a profile photo and pick your town first.',
              'Inscrivez-vous avec Google pour accéder à la page partagée. Vous téléverserez une photo de profil et choisirez votre ville avant de continuer.'
            )}
          </p>
        </div>

        {clientId ? (
          <GoogleSignInButton
            clientId={clientId}
            onCredential={(credential) => void handleCredential(credential)}
            disabled={busy}
            label="signup_with"
          />
        ) : (
          <p className="text-xs text-rose-600 font-semibold">
            {txText('Google sign-in is currently unavailable.', 'La connexion Google est momentanément indisponible.')}
          </p>
        )}
        {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}

        <div className="pt-2 border-t border-[#F2E7DF]">
          <button
            type="button"
            onClick={onExistingMemberSignIn}
            className="text-xs font-bold text-[#8A767E] hover:text-[#FF4A70] flex items-center justify-center gap-1 cursor-pointer mx-auto"
          >
            {txText('Already a member? Sign in', 'Déjà membre ? Se connecter')}
            <ArrowRight size={12} />
          </button>
        </div>
        <p className="text-[10px] text-[#8A767E] flex items-center justify-center gap-1">
          <ShieldCheck size={11} className="text-[#FF4A70]" />
          {txText('Real people, real voices, zero catfish.', 'Vraies personnes, vraies voix, zéro catfish.')}
        </p>
      </div>
    </div>
  );
};
