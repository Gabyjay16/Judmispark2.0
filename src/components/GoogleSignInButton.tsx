import React, { useEffect, useRef } from 'react';

interface GoogleSignInButtonProps {
  clientId: string;
  onCredential: (credential: string) => void;
  disabled?: boolean;
  label?: 'signup_with' | 'signin_with' | 'continue_with';
}

const GIS_SCRIPT_ID = 'judmispark-gis-script';

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  clientId,
  onCredential,
  disabled = false,
  label = 'signup_with'
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    let cancelled = false;

    const renderButton = () => {
      if (cancelled || !containerRef.current) return;
      const google = (window as any).google;
      if (!google?.accounts?.id) return;

      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response: any) => {
          if (response?.credential) callbackRef.current(response.credential);
        },
        ux_mode: 'popup',
        auto_select: false
      });
      containerRef.current.innerHTML = '';
      google.accounts.id.renderButton(containerRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: label,
        shape: 'pill',
        width: Math.min(containerRef.current.clientWidth || 320, 420),
        locale: 'en'
      });
    };

    if ((window as any).google?.accounts?.id) {
      renderButton();
      return () => {
        cancelled = true;
      };
    }

    let script = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = GIS_SCRIPT_ID;
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', renderButton);

    return () => {
      cancelled = true;
      script?.removeEventListener('load', renderButton);
    };
  }, [clientId, label]);

  return (
    <div
      ref={containerRef}
      className={`w-full flex justify-center min-h-[42px] ${
        disabled ? 'pointer-events-none opacity-50' : ''
      }`}
    />
  );
};
