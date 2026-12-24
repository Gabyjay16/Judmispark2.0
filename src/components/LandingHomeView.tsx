import React, { useState, useEffect } from 'react';
import {
  Mic,
  Eye,
  EyeOff,
  Mail,
  Briefcase,
  Car,
  ArrowRight,
  Crown,
  Zap
} from 'lucide-react';
import { UserProfile } from '../types';
import { useTranslation } from '../utils/i18n';
import { PWAInstallButton } from './PWAInstallButton';
import { GoogleSignInButton } from './GoogleSignInButton';

interface LandingHomeViewProps {
  onOpenRegister: (mode?: 'simple' | 'full') => void;
  onLoginSuccess: (user: UserProfile) => void;
  onBrowseTravel?: () => void;
  onBrowseJobs?: () => void;
}

export const LandingHomeView: React.FC<LandingHomeViewProps> = ({
  onOpenRegister,
  onLoginSuccess,
  onBrowseTravel,
  onBrowseJobs
}) => {
  const { lang, setLang, t } = useTranslation();
  const [emailInput, setEmailInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    if (!isLoginModalOpen) return;
    let active = true;
    fetch('/api/auth/config', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => response.json().catch(() => ({})))
      .then((data) => {
        if (active) {
          setGoogleClientId(
            typeof data?.googleClientId === 'string' && data.googleClientId ? data.googleClientId : null
          );
        }
      })
      .catch(() => {
        if (active) setGoogleClientId(null);
      });
    return () => {
      active = false;
    };
  }, [isLoginModalOpen]);

  const handleGoogleCredential = async (credential: string) => {
    setGoogleBusy(true);
    setLoginError(null);
    try {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, language: lang, referralCode: new URLSearchParams(window.location.search).get('ref') || '' })
      });
      const data = await response.json().catch(() => ({}));
      const user = data?.user as UserProfile | undefined;
      if (!response.ok || !user?.id || !data?.authenticated) {
        setLoginError(data?.error || (lang === 'fr' ? 'Connexion Google impossible.' : 'Google sign-in failed.'));
        return;
      }
      setIsLoginModalOpen(false);
      setPinInput('');
      onLoginSuccess(user);
    } catch {
      setLoginError(lang === 'fr' ? 'Erreur réseau lors de la connexion Google.' : 'Network error during Google sign-in.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const toggleLanguage = () => {
    setLang(lang === 'en' ? 'fr' : 'en');
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) {
      setLoginError(lang === 'fr' ? 'Veuillez entrer votre email ou téléphone' : 'Please enter your email or phone');
      return;
    }
    if (!pinInput.trim()) {
      setLoginError(lang === 'fr' ? 'Veuillez entrer votre mot de passe' : 'Please enter your password');
      return;
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: emailInput.trim(), password: pinInput })
      });
      const data = await response.json().catch(() => ({}));
      const user = data?.user as UserProfile | undefined;
      if (!response.ok || !user?.id || !data?.authenticated) {
        setLoginError(data?.error || (lang === 'fr' ? 'Identifiants incorrects.' : 'Incorrect login credentials.'));
        return;
      }
      setLoginError(null);
      setIsLoginModalOpen(false);
      setPinInput('');
      onLoginSuccess(user);
    } catch {
      setLoginError(lang === 'fr' ? 'Erreur réseau pendant la connexion.' : 'Network error during sign-in.');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF4F0] text-[#2D151E] flex flex-col font-['Plus_Jakarta_Sans',sans-serif] selection:bg-[#FF4A70] selection:text-white">
      {/* TOP HEADER NAVIGATION */}
      <header className="sticky top-0 z-40 bg-[#FAF4F0]/90 backdrop-blur-md border-b border-[#F0E2DA] w-full">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 select-none">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] flex items-center justify-center text-white font-black text-sm shadow-md shadow-rose-500/20 shrink-0">
              J
            </div>
            <span className="text-lg font-black tracking-tight text-[#2D151E] whitespace-nowrap">
              Judmispark
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="py-1.5 px-3 rounded-full bg-[#F2E7DF] hover:bg-[#EBDED6] text-[#2D151E] text-xs font-bold transition cursor-pointer flex items-center gap-1 border border-[#E5D7CE] whitespace-nowrap"
              title={lang === 'en' ? 'Passer en Français' : 'Switch to English'}
            >
              <span className={lang === 'en' ? 'text-[#FF4A70]' : 'text-[#8A767E]'}>EN</span>
              <span className="text-[#8A767E] text-[10px]">/</span>
              <span className={lang === 'fr' ? 'text-[#FF4A70]' : 'text-[#8A767E]'}>FR</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLoginError(null);
                setIsLoginModalOpen(true);
              }}
              className="py-1.5 px-3.5 rounded-full bg-white hover:bg-[#F8EFE9] text-[#2D151E] text-xs font-bold border border-[#EADBD2] shadow-xs transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              {t.signIn}
            </button>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-5 pt-7 pb-14 flex flex-col justify-between gap-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          <div className="space-y-5">
            <h1 className="text-4xl sm:text-5xl font-black text-[#2D151E] tracking-tight leading-[1.08] text-balance">
              {t.heroTitleLine1} <br />
              {t.heroTitleLine2} <br />
              <span className="text-[#FF4A70]">{t.heroTitleAccent}</span>
            </h1>

            <p className="text-[#7A666F] text-sm sm:text-base leading-relaxed">
              {t.heroSubtitle}
            </p>

            {/* Voice Card */}
            <div className="bg-white/95 rounded-[24px] border border-[#F2E5DD] p-4 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/25">
                <Mic size={20} className="stroke-[2.5]" />
              </div>

              <div className="flex-1 min-w-0">
                <span className="text-[10px] font-bold tracking-widest text-[#937F87] uppercase block mb-1.5">
                  {lang === 'fr' ? 'CHAQUE PROFIL EN A UNE' : 'EVERY PROFILE HAS ONE'}
                </span>
                <div className="flex items-end gap-1 h-6">
                  {[8, 14, 22, 10, 18, 6, 12, 24, 16, 8, 12, 20, 14, 6, 10].map((h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className="w-1 bg-[#FF4A70] rounded-full transition-all duration-300"
                    />
                  ))}
                </div>
              </div>
            </div>

            <ul className="space-y-2.5 pt-1 text-[#7A666F] text-sm font-medium">
              <li className="flex items-center gap-3">
                <span className="text-base text-[#937F87]">⦿</span>
                <span className="text-[#2D151E] font-semibold">
                  {lang === 'fr' ? 'Découvrez des personnes dans votre ville' : 'Discover people in your town'}
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="text-base">⚡</span>
                <span className="text-[#2D151E] font-semibold">
                  {lang === 'fr' ? 'Rencontrez des personnes libres aujourd’hui' : 'Link Up with anyone free today'}
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="text-base">⊞</span>
                <span className="text-[#2D151E] font-semibold">
                  {lang === 'fr' ? 'Trajets, emplois protégés par escrow & événements' : 'Rides, escrow-protected jobs & local events'}
                </span>
              </li>
            </ul>
          </div>

          {/* RIGHT / GUEST ACCESS & REGISTRATION CARDS */}
          <div className="space-y-4">
            {/* PUBLIC GUEST ACCESS: TRAVEL + JOBS & SERVICES */}
            <div className="bg-white rounded-[26px] border border-[#EFE3DB] p-4 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-black text-[#2D151E]">
                  {t.exploreWithoutSignup}
                </h2>
                <p className="text-[11px] text-[#7A666F] mt-0.5">
                  {t.exploreSubtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onBrowseTravel}
                  className="p-3.5 rounded-2xl bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-left transition cursor-pointer flex items-center justify-between gap-2 group min-h-[56px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white border border-[#E5D7CE] text-[#FF4A70] flex items-center justify-center shrink-0">
                      <Car size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#2D151E] truncate">{t.browseTravel}</p>
                      <p className="text-[10px] text-[#8A767E] truncate">
                        {lang === 'fr' ? 'Voir les trajets' : 'View open rides'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight size={15} className="text-[#8A767E] group-hover:text-[#FF4A70] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onBrowseJobs}
                  className="p-3.5 rounded-2xl bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-left transition cursor-pointer flex items-center justify-between gap-2 group min-h-[56px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white border border-[#E5D7CE] text-[#FF4A70] flex items-center justify-center shrink-0">
                      <Briefcase size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#2D151E] truncate">{t.browseJobs}</p>
                      <p className="text-[10px] text-[#8A767E] truncate">
                        {lang === 'fr' ? 'Emplois & Services' : 'Escrow jobs & talent'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight size={15} className="text-[#8A767E] group-hover:text-[#FF4A70] shrink-0" />
                </button>
              </div>
            </div>

            {/* ACCOUNT REGISTRATION OPTIONS */}
            <div className="bg-white rounded-[26px] border border-[#EFE3DB] p-4 shadow-sm space-y-2.5">
              <PWAInstallButton variant="banner" />

              <button
                type="button"
                onClick={() => onOpenRegister('simple')}
                className="w-full py-3.5 px-5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-sm shadow-lg shadow-rose-500/25 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Zap size={16} />
                <span>{t.simpleRegisterTitle}</span>
              </button>
              <p className="text-[11px] text-center text-[#7A666F]">
                {t.simpleRegisterDesc}
              </p>

              <button
                type="button"
                onClick={() => onOpenRegister('full')}
                className="w-full py-3.5 px-5 rounded-full bg-[#2D151E] hover:bg-black text-white font-extrabold text-sm shadow-sm transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Crown size={15} className="text-amber-400" />
                <span>{t.fullRegisterTitle}</span>
              </button>
              <p className="text-[11px] text-center text-[#7A666F]">
                {t.fullRegisterDesc}
              </p>

              <button
                type="button"
                onClick={() => {
                  setLoginError(null);
                  setIsLoginModalOpen(true);
                }}
                className="w-full py-3 px-5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] font-extrabold text-xs border border-[#EADBD2] transition cursor-pointer text-center"
              >
                {lang === 'fr' ? 'J’ai déjà un compte' : 'I already have an account'}
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* LOGIN MODAL */}
      {isLoginModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF4F0] border border-[#EBDED6] rounded-[28px] max-w-sm w-full p-6 space-y-5 shadow-2xl animate-fade-in relative">
            <div className="flex items-center justify-between pb-2 border-b border-[#EFE3DB]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center font-bold text-sm">
                  J
                </div>
                <h3 className="text-base font-extrabold text-[#2D151E]">
                  {t.signInTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLoginModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[#F2E7DF] text-[#7A666F] hover:text-[#2D151E] flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {loginError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {loginError}
              </div>
            )}

            {googleClientId && (
              <div className="space-y-2.5">
                <GoogleSignInButton
                  clientId={googleClientId}
                  onCredential={handleGoogleCredential}
                  disabled={googleBusy}
                  label="signin_with"
                />
                <div className="flex items-center gap-2 py-0.5">
                  <div className="h-px flex-1 bg-[#EFE3DB]" />
                  <span className="text-[10px] font-bold uppercase text-[#8A767E]">
                    {lang === 'fr' ? 'ou' : 'or'}
                  </span>
                  <div className="h-px flex-1 bg-[#EFE3DB]" />
                </div>
              </div>
            )}

            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A767E] mb-1.5">
                  {lang === 'fr' ? 'Email ou Numéro de Téléphone' : 'Email or Phone Number'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="e.g. gabyjay16@gmail.com or +237..."
                    className="w-full bg-white border border-[#E5D7CE] rounded-2xl py-3 px-4 text-xs font-medium text-[#2D151E] placeholder:text-[#A8969E] focus:outline-none focus:border-[#FF4A70]"
                  />
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8A767E]">
                    <Mail size={16} />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A767E] mb-1.5">
                  {lang === 'fr' ? 'Mot de passe' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type={showPin ? 'text' : 'password'}
                    required
                    maxLength={128}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="••••••"
                    className="w-full bg-white border border-[#E5D7CE] rounded-2xl py-3 px-4 text-xs font-medium text-[#2D151E] placeholder:text-[#A8969E] focus:outline-none focus:border-[#FF4A70]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                  >
                    {showPin ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-sm shadow-md shadow-rose-500/25 transition cursor-pointer hover:opacity-95"
              >
                {t.signIn}
              </button>
            </form>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsLoginModalOpen(false);
                  setIsRecoveryOpen(true);
                }}
                className="text-xs font-semibold text-[#7A666F] hover:text-[#2D151E] cursor-pointer"
              >
                {lang === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsLoginModalOpen(false);
                  onOpenRegister('simple');
                }}
                className="text-xs font-bold text-[#FF4A70] hover:underline cursor-pointer"
              >
                {t.noAccount}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACCOUNT RECOVERY / PASSWORD RESET MODAL */}
      {isRecoveryOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF4F0] border border-[#EBDED6] rounded-[28px] max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#EFE3DB]">
              <h3 className="text-base font-extrabold text-[#2D151E]">
                {lang === 'fr' ? 'Récupération du compte' : 'Account Recovery'}
              </h3>
              <button
                type="button"
                onClick={() => setIsRecoveryOpen(false)}
                className="w-7 h-7 rounded-full bg-[#F2E7DF] text-[#7A666F] hover:text-[#2D151E] flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#7A666F]">
              {lang === 'fr'
                ? 'La récupération sécurisée du mot de passe n’est pas encore disponible. Aucun code ne sera généré dans votre navigateur. Contactez le support de la plateforme pour obtenir de l’aide.'
                : 'Secure password recovery is not available yet. A reset code cannot be generated in your browser. Please contact platform support for assistance.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
