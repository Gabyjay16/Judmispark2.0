import React, { useEffect, useState } from 'react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { useTranslation } from '../utils/i18n';

interface GoogleSignInActionProps {
  onCredential: (credential: string) => void;
  disabled?: boolean;
  label?: 'signup_with' | 'signin_with' | 'continue_with';
  className?: string;
}

// Loads the public Google client id lazily and renders the official Google
// button. Registration is Google-only, so this is the single entry point for
// creating an account.
export const GoogleSignInAction: React.FC<GoogleSignInActionProps> = ({
  onCredential,
  disabled = false,
  label = 'signup_with',
  className = ''
}) => {
  const { lang } = useTranslation();
  const [clientId, setClientId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/config', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json().catch(() => ({})))
      .then((data) => {
        if (active) {
          setClientId(typeof data?.googleClientId === 'string' && data.googleClientId ? data.googleClientId : null);
          setChecked(true);
        }
      })
      .catch(() => {
        if (active) setChecked(true);
      });
    return () => { active = false; };
  }, []);

  if (clientId) {
    return (
      <div className={className}>
        <GoogleSignInButton clientId={clientId} onCredential={onCredential} disabled={disabled} label={label} />
      </div>
    );
  }

  return (
    <div className={`text-center text-[11px] ${className}`}>
      {checked
        ? (lang === 'fr'
          ? 'La connexion Google nest pas encore configurée.'
          : 'Google sign-in is not configured yet.')
        : (lang === 'fr' ? 'Chargement de Google…' : 'Loading Google…')}
    </div>
  );
};
