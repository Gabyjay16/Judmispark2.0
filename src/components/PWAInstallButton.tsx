import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';
import { useTranslation } from '../utils/i18n';

interface PWAInstallButtonProps {
  variant?: 'banner' | 'compact' | 'card';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact', className = '' }) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const { isInstalled, isIOS, isDismissed, installApp, dismissBanner } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  if (isInstalled) return null;
  if (variant === 'banner' && isDismissed) return null;

  const handleInstallClick = async () => {
    if (isInstalling) return;
    setIsInstalling(true);
    try {
      const result = await installApp();
      if (result === 'ios' || result === 'manual') {
        setShowGuideModal(true);
      }
    } finally {
      setIsInstalling(false);
    }
  };

  return (
    <>
      {variant === 'compact' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F2E7DF] hover:bg-[#EBDED6] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${className}`}
          title={txText('Install Judmi App', 'Installer l’application Judmi')}
        >
          <Download size={13} className="text-[#FF4A70]" />
          <span className="hidden sm:inline">{txText('Install App', 'Installer')}</span>
        </button>
      )}

      {variant === 'banner' && (
        <div className={`bg-white border border-[#EBDED6] rounded-2xl p-3.5 shadow-sm flex items-center justify-between gap-3 ${className}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Smartphone size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#2D151E] truncate">
                {txText('Add Judmi to Home Screen', 'Ajouter Judmi à l’écran d’accueil')}
              </p>
              <p className="text-[11px] text-[#7A636C] truncate">
                {txText('Instant launch, offline shell & native alerts', 'Lancement rapide, mode hors ligne et alertes')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="px-3 py-2 rounded-xl bg-[#FF4A70] hover:bg-[#e63e62] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              {txText('Install', 'Installer')}
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              className="p-1.5 rounded-lg text-[#9D858E] hover:text-[#2D151E] hover:bg-[#FAF4F0] cursor-pointer"
              aria-label={txText('Dismiss install prompt', 'Fermer l’invitation d’installation')}
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {variant === 'card' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className={`w-full flex items-center justify-between p-4 bg-white border border-[#EBDED6] hover:border-[#FF4A70]/40 rounded-2xl transition cursor-pointer text-left ${className}`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF0F3] text-[#FF4A70] flex items-center justify-center shrink-0">
              <Smartphone size={18} />
            </div>
            <div>
              <p className="text-sm font-bold text-[#2D151E]">
                {txText('Install Mobile App (PWA)', 'Installer l’Application Mobile (PWA)')}
              </p>
              <p className="text-xs text-[#7A636C]">
                {txText('Add Judmi to your phone or desktop screen', 'Ajoutez Judmi sur votre téléphone ou ordinateur')}
              </p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-[#2D151E] text-white text-xs font-bold whitespace-nowrap">
            {txText('Install', 'Installer')}
          </span>
        </button>
      )}

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-[#F0E2DA]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center">
                  <Smartphone size={18} />
                </div>
                <h3 className="text-base font-extrabold text-[#2D151E]">
                  {txText('Install Judmi', 'Installer Judmi')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-full hover:bg-[#FAF4F0] text-[#7A636C] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-[#59444B]">
                <p className="font-medium">
                  {txText('To add Judmi to your iPhone or iPad Home Screen:', 'Pour ajouter Judmi à votre écran d’accueil iPhone ou iPad :')}
                </p>
                <div className="p-3 rounded-2xl bg-[#FAF4F0] flex items-center gap-3">
                  <Share size={18} className="text-[#FF4A70] shrink-0" />
                  <span>
                    {lang === 'fr' ? (
                      <>1. Appuyez sur le bouton <strong>Partager</strong> dans Safari.</>
                    ) : (
                      <>1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</>
                    )}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FAF4F0] flex items-center gap-3">
                  <PlusSquare size={18} className="text-[#FF4A70] shrink-0" />
                  <span>
                    {lang === 'fr' ? (
                      <>2. Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>.</>
                    ) : (
                      <>2. Scroll down and select <strong>Add to Home Screen</strong>.</>
                    )}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FAF4F0] flex items-center gap-3">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <span>
                    {lang === 'fr' ? (
                      <>3. Appuyez sur <strong>Ajouter</strong> pour lancer Judmi en plein écran.</>
                    ) : (
                      <>3. Tap <strong>Add</strong> to launch Judmi full-screen.</>
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-[#59444B]">
                <p className="font-medium">
                  {txText('Install Judmi directly from your browser:', 'Installez Judmi directement depuis votre navigateur :')}
                </p>
                <div className="p-3 rounded-2xl bg-[#FAF4F0]">
                  {lang === 'fr' ? (
                    <>Ouvrez le menu du navigateur (<strong className="text-[#2D151E]">⋮</strong> ou icône d’installation) et sélectionnez <strong className="text-[#2D151E]">Installer l’application</strong> ou <strong className="text-[#2D151E]">Ajouter à l’écran d’accueil</strong>.</>
                  ) : (
                    <>Open your browser menu (<strong className="text-[#2D151E]">⋮</strong> or address bar install icon) and select <strong className="text-[#2D151E]">Install app</strong> or <strong className="text-[#2D151E]">Add to Home screen</strong>.</>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full py-3 rounded-2xl bg-[#FF4A70] text-white text-sm font-bold cursor-pointer hover:bg-[#e63e62] transition"
            >
              {txText('Got it', 'Compris')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
