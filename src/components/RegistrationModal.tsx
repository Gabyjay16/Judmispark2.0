import React, { useState, useEffect } from 'react';
import {
  TownLocation,
  RelationshipIntention,
  UserProfile
} from '../types';
import { AudioRecorder } from './AudioRecorder';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RecordedAudioData } from '../utils/audio';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { isDefaultAvatar } from '../utils/avatars';
import { COUNTRIES, getCountryByName, CountryData } from '../utils/countries';
import { setStoredLanguage, SupportedLanguage, useTranslation } from '../utils/i18n';
import {
  User,
  Calendar,
  Lock,
  Phone,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Crown,
  Globe,
  Languages,
  Eye,
  EyeOff,
  Mail,
  AtSign,
  Camera,
  Zap,
  Mic
} from 'lucide-react';

interface RegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegistered: (user: UserProfile) => void;
  initialMode?: 'simple' | 'full' | 'upgrade';
  existingUser?: UserProfile | null;
}

interface IntentionOption {
  value: RelationshipIntention;
  icon: string;
  labelEn: string;
  labelFr: string;
  descEn: string;
  descFr: string;
}

const RELATIONSHIP_INTENTIONS_LIST: IntentionOption[] = [
  {
    value: 'Relationship',
    icon: 'â¤ï¸',
    labelEn: 'Relationship',
    labelFr: 'Relation',
    descEn: 'Committed love & deep bond',
    descFr: 'Amour sincÃ¨re & durable'
  },
  {
    value: 'Marriage',
    icon: 'ðŸ’',
    labelEn: 'Marriage',
    labelFr: 'Mariage',
    descEn: 'Intentional future together',
    descFr: 'Projet de vie & mariage'
  },
  {
    value: 'Friendship',
    icon: 'ðŸ¤',
    labelEn: 'Friendship',
    labelFr: 'AmitiÃ©',
    descEn: 'Authentic & trusted friends',
    descFr: 'Vrais amis & confiance'
  },
  {
    value: 'Casual social connection',
    icon: 'â˜•',
    labelEn: 'Casual Connection',
    labelFr: 'Sorties & DÃ©tente',
    descEn: 'Hangouts & good company',
    descFr: 'Sorties, cafÃ©s & dÃ©tente'
  },
  {
    value: 'Networking',
    icon: 'ðŸ’¼',
    labelEn: 'Networking',
    labelFr: 'RÃ©seautage',
    descEn: 'Career & creative contacts',
    descFr: 'OpportunitÃ©s & projets'
  },
  {
    value: 'Just meeting people',
    icon: 'âœ¨',
    labelEn: 'Just Meeting People',
    labelFr: 'Faire des rencontres',
    descEn: 'Spontaneous conversations',
    descFr: 'Ã‰changes sans prise de tÃªte'
  }
];

const INTEREST_OPTIONS = [
  'Music', 'Acoustic', 'Technology', 'Startups', 'Travel',
  'Foodie', 'Art', 'Fashion', 'Fitness', 'Hiking',
  'Photography', 'Gaming', 'Books', 'Coffee', 'Basketball'
];

const nicknameToUsername = (value: string): string =>
  value.trim().toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 24);

const DEFAULT_AVATARS: Record<string, string> = {
  female: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
  male: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80',
  'non-binary': 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=500&auto=format&fit=crop&q=80',
  other: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=500&auto=format&fit=crop&q=80'
};

export const RegistrationModal: React.FC<RegistrationModalProps> = ({
  isOpen,
  onClose,
  onRegistered,
  initialMode = 'simple',
  existingUser = null
}) => {
  const { lang, setLang } = useTranslation();
  const [mode, setMode] = useState<'simple' | 'full' | 'upgrade'>(initialMode);
  const [step, setStep] = useState<1 | 2>(1);

  // Simple registration state (Nickname, Email or Phone, Country, Town, Language, Password)
  const [simpleForm, setSimpleForm] = useState({
    nickname: '',
    contact: '',
    nationality: 'Cameroon',
    town: 'Bamenda' as TownLocation,
    customTown: '',
    language: lang as SupportedLanguage,
    password: '',
    confirmPassword: ''
  });
  const [simplePhotoUrl, setSimplePhotoUrl] = useState('');

  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [nicknameCheck, setNicknameCheck] = useState<{
    checking: boolean;
    available: boolean | null;
    suggestions: string[];
  }>({ checking: false, available: null, suggestions: [] });

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/auth/config', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => response.json().catch(() => ({})))
      .then((data) => {
        if (active) setGoogleClientId(typeof data?.googleClientId === 'string' && data.googleClientId ? data.googleClientId : null);
      })
      .catch(() => {
        if (active) setGoogleClientId(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (mode !== 'simple') return;
    const candidate = nicknameToUsername(simpleForm.nickname);
    if (candidate.length < 3) {
      setNicknameCheck({ checking: false, available: null, suggestions: [] });
      return;
    }
    let active = true;
    setNicknameCheck({ checking: true, available: null, suggestions: [] });
    const timer = window.setTimeout(() => {
      fetch(`/api/auth/username-available?username=${encodeURIComponent(candidate)}`, {
        credentials: 'same-origin',
        cache: 'no-store'
      })
        .then((response) => response.json().catch(() => ({})))
        .then((data) => {
          if (active) {
            setNicknameCheck({
              checking: false,
              available: data?.available === true,
              suggestions: Array.isArray(data?.suggestions) ? data.suggestions : []
            });
          }
        })
        .catch(() => {
          if (active) setNicknameCheck({ checking: false, available: null, suggestions: [] });
        });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [simpleForm.nickname, mode]);

  // Full / Upgrade registration state
  const [formData, setFormData] = useState({
    fullName: '',
    displayName: '',
    username: '',
    email: '',
    phoneNumber: '',
    pin: '',
    confirmPin: '',
    referralCode: '',
    dateOfBirth: '2000-01-01',
    gender: 'female' as 'male' | 'female' | 'non-binary' | 'other',
    genderPreference: 'everyone' as 'everyone' | 'women' | 'men',
    nationality: 'Cameroon',
    town: 'Bamenda' as TownLocation,
    customTown: '',
    neighborhood: '',
    profilePhotoUrl: '',
    bio: '',
    interests: ['Music', 'Travel'] as string[],
    relationshipIntentions: [] as RelationshipIntention[]
  });

  const [recordedVoice, setRecordedVoice] = useState<RecordedAudioData | null>(null);
  // Simple/Google accounts must upload a real profile photo during full
  // registration â€” a default/Google avatar must never satisfy the requirement.
  // A real uploaded photo is required exactly once. Simple registration already
  // collects photo + town, so upgrading to full must NOT ask for the photo again.
  const existingRealPhoto = Boolean(
    existingUser?.profilePicture &&
    !isDefaultAvatar(existingUser.profilePicture)
  );
  const [profilePhotoUploaded, setProfilePhotoUploaded] = useState(existingRealPhoto);
  const requiresPhotoUpload = !existingRealPhoto;
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setStep(1);
    setError(null);
    setSimplePhotoUrl('');
    setProfilePhotoUploaded(existingRealPhoto);
    if (existingUser) {
      const country = getCountryByName(existingUser.nationality || 'Cameroon');
      setFormData(prev => ({
        ...prev,
        fullName: existingUser.fullName || existingUser.displayName,
        displayName: existingUser.displayName,
        username: existingUser.username || existingUser.displayName.toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(10 + Math.random() * 89),
        email: existingUser.email || '',
        phoneNumber: existingUser.phoneNumber || '',
        pin: '',
        confirmPin: '',
        nationality: country.name,
        town: existingUser.town || country.towns[0] || 'Bamenda',
        // Reuse the real photo already uploaded during simple registration;
        // never pre-fill from a default/Google avatar.
        profilePhotoUrl: existingRealPhoto ? (existingUser?.profilePicture || '') : '',
        bio: existingUser.bio || '',
        relationshipIntentions: existingUser.relationshipIntentions || ['Relationship']
      }));
    }
  }, [isOpen, initialMode, existingUser]);

  if (!isOpen) return null;

  const activeNationality = mode === 'simple' ? simpleForm.nationality : formData.nationality;
  const currentCountry: CountryData = getCountryByName(activeNationality);

  const toggleLang = (target?: SupportedLanguage) => {
    const nextLang: SupportedLanguage = target || (lang === 'en' ? 'fr' : 'en');
    setLang(nextLang);
    setStoredLanguage(nextLang);
    setSimpleForm(prev => ({ ...prev, language: nextLang }));
  };

  const handleSimpleCountryChange = (countryName: string) => {
    const c = getCountryByName(countryName);
    setSimpleForm(prev => ({
      ...prev,
      nationality: c.name,
      town: c.towns[0] || 'Bamenda',
      customTown: ''
    }));
  };

  const handleCountryChange = (countryName: string) => {
    const country = getCountryByName(countryName);
    const defaultTown = country.towns[0] || 'Bamenda';
    setFormData({
      ...formData,
      nationality: country.name,
      town: defaultTown,
      customTown: '',
      phoneNumber: formData.phoneNumber.startsWith('+') ? formData.phoneNumber : country.dialCode + ' '
    });
  };

  const handleInterestToggle = (interest: string) => {
    if (formData.interests.includes(interest)) {
      setFormData({ ...formData, interests: formData.interests.filter(i => i !== interest) });
    } else if (formData.interests.length < 6) {
      setFormData({ ...formData, interests: [...formData.interests, interest] });
    }
  };

  const handleIntentionToggle = (intent: RelationshipIntention) => {
    const current = formData.relationshipIntentions;
    if (current.includes(intent)) {
      setFormData({ ...formData, relationshipIntentions: current.filter(i => i !== intent) });
    } else if (current.length < 2) {
      setFormData({ ...formData, relationshipIntentions: [...current, intent] });
    } else {
      setFormData({ ...formData, relationshipIntentions: [current[0], intent] });
    }
  };

  // ================= SIMPLE REGISTRATION SUBMIT =================
  const handleSimpleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNickname = simpleForm.nickname.trim();
    const cleanContact = simpleForm.contact.trim();
    if (cleanNickname.length < 2) {
      setError(lang === 'fr' ? 'Veuillez entrer un surnom (au moins 2 caractÃ¨res).' : 'Please enter your nickname (at least 2 characters).');
      return;
    }
    const usernameCandidate = nicknameToUsername(cleanNickname);
    if (usernameCandidate.length >= 3 && nicknameCheck.available === false) {
      setError(
        lang === 'fr'
          ? `Ce pseudo est dÃ©jÃ  utilisÃ©. Choisissez-en un autre${nicknameCheck.suggestions.length ? ` : ${nicknameCheck.suggestions.join(' ou ')}` : ''}.`
          : `That nickname is already taken. Please choose another${nicknameCheck.suggestions.length ? `: ${nicknameCheck.suggestions.join(' or ')}` : ''}.`
      );
      return;
    }
    if (!cleanContact) {
      setError(lang === 'fr' ? 'Veuillez entrer votre email ou numÃ©ro de tÃ©lÃ©phone.' : 'Please enter your email or phone number.');
      return;
    }
    const isEmail = cleanContact.includes('@');
    if (isEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContact.toLowerCase())) {
        setError(lang === 'fr' ? 'Adresse email invalide.' : 'Please enter a valid email address.');
        return;
      }
    } else {
      const digits = cleanContact.replace(/[^0-9]/g, '');
      if (digits.length < 6) {
        setError(lang === 'fr' ? 'NumÃ©ro de tÃ©lÃ©phone invalide.' : 'Please enter a valid phone number.');
        return;
      }
    }

    if (simpleForm.password.length < 10) {
      setError(lang === 'fr' ? 'Le mot de passe doit contenir au moins 10 caractÃ¨res.' : 'Password must be at least 10 characters.');
      return;
    }
        if (!simplePhotoUrl) {
      setError(lang === 'fr'
        ? 'Veuillez ajouter une photo de profil pour continuer.'
        : 'Please upload a profile photo to continue.');
      return;
    }
if (simpleForm.password !== simpleForm.confirmPassword) {
      setError(lang === 'fr' ? 'Les mots de passe ne correspondent pas.' : 'Passwords do not match.');
      return;
    }

    const country = getCountryByName(simpleForm.nationality);
    const finalTown = simpleForm.town === 'custom' ? (simpleForm.customTown.trim() || country.towns[0]) : simpleForm.town;
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: simpleForm.password,
          profile: {
            fullName: cleanNickname,
            displayName: cleanNickname,
            username: usernameCandidate.length >= 3 ? usernameCandidate : undefined,
            email: isEmail ? cleanContact.toLowerCase() : '',
            phoneNumber: isEmail ? '' : cleanContact,
            nationality: country.name,
            countryCode: country.code,
            currency: country.currency,
            preferredLanguage: simpleForm.language,
            town: finalTown,
profilePicture: simplePhotoUrl,
            photos: [simplePhotoUrl],
            bio: simpleForm.language === 'fr' ? 'Nouveau membre sur la plateforme.' : 'New community member.',
            interests: ['Networking', 'Travel'],
            relationshipIntention: 'Networking',
            relationshipIntentions: ['Networking'],
            registrationTier: 'simple',
            referralCode: new URLSearchParams(window.location.search).get('ref') || ''
          }
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.authenticated || !data?.user?.id) {
        setError(data?.error || (lang === 'fr' ? 'Impossible de crÃ©er le compte.' : 'Unable to create your account.'));
        return;
      }
      setStoredLanguage(simpleForm.language);
      setLang(simpleForm.language);
      onRegistered(data.user as UserProfile);
    } catch {
      setError(lang === 'fr' ? 'Erreur rÃ©seau pendant lâ€™inscription.' : 'Network error during registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, language: simpleForm.language, referralCode: new URLSearchParams(window.location.search).get('ref') || '' })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.authenticated || !data?.user?.id) {
        setError(data?.error || (lang === 'fr' ? 'Connexion Google impossible.' : 'Google sign-in failed.'));
        return;
      }
      setStoredLanguage(simpleForm.language);
      setLang(simpleForm.language);
      onRegistered(data.user as UserProfile);
    } catch {
      setError(lang === 'fr' ? 'Erreur rÃ©seau lors de la connexion Google.' : 'Network error during Google sign-in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ================= FULL / UPGRADE STEP 1 =================
  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim()) {
      setError(lang === 'fr' ? 'Veuillez renseigner votre nom complet' : 'Please enter your full name');
      return;
    }
    if (requiresPhotoUpload && !profilePhotoUploaded) {
      setError(lang === 'fr'
        ? 'Vous devez tÃ©lÃ©verser une photo de profil pour terminer lâ€™inscription complÃ¨te.'
        : 'You must upload a profile photo to complete full registration.');
      return;
    }
    if (!formData.profilePhotoUrl) {
      setError(lang === 'fr' ? 'Une photo de profil est obligatoire.' : 'A profile photo is required.');
      return;
    }
    const cleanEmail = formData.email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(lang === 'fr' ? 'Veuillez entrer une adresse email valide' : 'Please enter a valid email address');
      return;
    }
    if (!formData.phoneNumber.trim()) {
      setError(lang === 'fr' ? 'Veuillez entrer votre numÃ©ro de tÃ©lÃ©phone mobile' : 'Please enter your mobile phone number');
      return;
    }
    if (formData.town === 'custom' && !formData.customTown.trim()) {
      setError(lang === 'fr' ? 'Veuillez entrer le nom de votre ville' : 'Please enter your town/city name');
      return;
    }
    if (formData.relationshipIntentions.length === 0) {
      setError(lang === 'fr' ? 'Veuillez cocher au moins une intention relationnelle (jusquâ€™Ã  2)' : 'Please select at least one relationship intention (up to 2)');
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleFinalSubmit = async () => {
    if (requiresPhotoUpload && !profilePhotoUploaded) {
      setError(lang === 'fr'
        ? 'Vous devez tÃ©lÃ©verser une photo de profil pour terminer lâ€™inscription complÃ¨te.'
        : 'You must upload a profile photo to complete full registration.');
      return;
    }
    if (!recordedVoice) {
      setError(lang === 'fr' ? "Un enregistrement vocal de prÃ©sentation est obligatoire." : 'A permanent registration voice recording is required before completing registration.');
      return;
    }
    const finalTown = formData.town === 'custom' ? formData.customTown.trim() : formData.town;
    // Never fall back to a stock/Google avatar for full registration. The
    // upload flag guarantees profilePhotoUrl is a real uploaded photo here.
    if (!formData.profilePhotoUrl || isDefaultAvatar(formData.profilePhotoUrl)) {
      setError(lang === 'fr'
        ? 'Vous devez tÃ©lÃ©verser une vraie photo de profil.'
        : 'You must upload a real profile photo.');
      return;
    }
    const defaultPic = formData.profilePhotoUrl;
    const finalIntentions = formData.relationshipIntentions.length > 0
      ? formData.relationshipIntentions
      : (['Relationship'] as RelationshipIntention[]);
    const finalIntentionString = finalIntentions.join(' & ');
    const finalDisplayName =
      existingUser?.displayName ||
      formData.displayName ||
      formData.fullName.trim().split(/\s+/)[0] ||
      'Member';
    const finalUsername =
      existingUser?.username ||
      nicknameToUsername(formData.username || finalDisplayName) ||
      `member_${crypto.randomUUID().slice(0, 8).replace(/-/g, '')}`;
    const generatedPassword = `${crypto.randomUUID()}${crypto.randomUUID()}`;

    // The recorded voice is a local blob: URL that the server cannot store.
    // Upload it to media storage first so the saved URL actually persists.
    let voiceUrl = recordedVoice.blobUrl;
    try {
      const voiceBlob =
        recordedVoice.blob ||
        (await (await fetch(recordedVoice.blobUrl)).blob());
      const voiceFile = new File([voiceBlob], 'registration-voice.webm', {
        type: voiceBlob.type || 'audio/webm'
      });
      voiceUrl = await processAndUploadMediaFile(voiceFile, { publicUpload: true });
    } catch {
      voiceUrl = recordedVoice.blobUrl;
    }
    if (voiceUrl.startsWith('data:')) {
      setError(
        lang === 'fr'
          ? 'Impossible dâ€™enregistrer votre voix. VÃ©rifiez votre connexion et rÃ©essayez.'
          : 'Could not save your voice recording. Check your connection and try again.'
      );
      return;
    }

    const profile = {
      fullName: formData.fullName.trim(),
      displayName: finalDisplayName,
      username: finalUsername,
      email: formData.email.trim().toLowerCase(),
      phoneNumber: formData.phoneNumber,
      dateOfBirth: formData.dateOfBirth,
      gender: formData.gender,
      genderPreference: formData.genderPreference,
      nationality: formData.nationality,
      countryCode: currentCountry.code,
      currency: currentCountry.currency,
      preferredLanguage: lang,
      town: finalTown,
      neighborhood: formData.neighborhood,
      profilePicture: defaultPic,
      photos: existingUser?.photos?.length ? existingUser.photos : [defaultPic],
      bio: formData.bio || (lang === 'fr' ? 'Membre prÃªt Ã  se connecter.' : 'Community member ready to connect.'),
      interests: formData.interests.length > 0 ? formData.interests : ['Music', 'Travel'],
      relationshipIntention: finalIntentionString,
      relationshipIntentions: finalIntentions,
      registrationTier: 'full',
      registrationVoiceUrl: voiceUrl,
      registrationVoiceDuration: recordedVoice.duration
    };

    setIsSubmitting(true);
    setError(null);
    try {
      const response = await fetch(existingUser ? '/api/auth/profile' : '/api/auth/register', {
        method: existingUser ? 'PUT' : 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(existingUser ? { profile } : { profile, password: generatedPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.user?.id || (existingUser ? !data.authenticated : !data.authenticated)) {
        setError(data?.error || (lang === 'fr' ? 'Impossible de terminer lâ€™inscription.' : 'Unable to complete registration.'));
        return;
      }
      onRegistered(data.user as UserProfile);
    } catch {
      setError(lang === 'fr' ? 'Erreur rÃ©seau pendant lâ€™inscription.' : 'Network error during registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 bg-black/75 backdrop-blur-md overflow-y-auto py-4 sm:py-8 px-3 sm:px-4 flex justify-center items-start"
      style={{ height: 'var(--app-vh, 100dvh)' }}
    >
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-lg w-full p-4 sm:p-6 space-y-4 shadow-2xl relative my-auto animate-in fade-in zoom-in-95 duration-200">

        {/* Top Header & Language Switcher */}
        <div className="flex items-center justify-between pb-3 border-b border-[#EFE3DB]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#F73B66] via-[#FF5864] to-[#FF874F] flex items-center justify-center text-white font-black text-sm shadow-xs">
              {mode === 'simple' ? <Zap size={15} /> : <Crown size={15} />}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#2D151E]">
                {mode === 'upgrade'
                  ? (lang === 'fr' ? 'ComplÃ©ter le profil' : 'Complete Full Registration')
                  : mode === 'simple'
                  ? (lang === 'fr' ? 'Inscription Rapide' : 'Simple Registration')
                  : (lang === 'fr' ? 'Inscription ComplÃ¨te' : 'Full Registration')}
              </h2>
              <p className="text-[10px] text-[#8A767E]">
                {mode === 'simple'
                  ? (lang === 'fr' ? 'AccÃ¨s rapide aux discussions, trajets, avis & favoris' : 'Quick access to chat, saves, reviews & ride bookings')
                  : (lang === 'fr' ? 'ComplÃ©tez votre profil pour publier des emplois et services' : 'Complete your profile to post Jobs & Services')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleLang()}
              className="py-1 px-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] text-xs font-bold border border-[#E5D7CE] flex items-center gap-1.5 transition cursor-pointer"
              title="Switch language / Changer de langue"
            >
              <Languages size={13} className="text-[#FF4A70]" />
              <span>{lang === 'en' ? 'EN' : 'FR'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="text-[#8A767E] hover:text-[#2D151E] text-xs font-bold px-2 py-1 rounded-full hover:bg-[#FAF4F0] cursor-pointer"
            >
              âœ•
            </button>
          </div>
        </div>

        {/* Mode Switcher (unless upgrading existing simple account) */}
        {mode !== 'upgrade' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE]">
            <button
              type="button"
              onClick={() => {
                setMode('simple');
                setError(null);
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'simple'
                  ? 'bg-white text-[#2D151E] shadow-xs border border-[#EFE3DB]'
                  : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              <Zap size={13} className="text-[#FF4A70]" />
              <span>{lang === 'fr' ? 'Simple (Rapide)' : 'Simple (Quick)'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('full');
                setStep(1);
                setError(null);
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                mode === 'full'
                  ? 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white shadow-xs'
                  : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              <Crown size={13} />
              <span>{lang === 'fr' ? 'ComplÃ¨te' : 'Full'}</span>
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
            {error}
          </div>
        )}

        {/* ================= SIMPLE REGISTRATION FORM ================= */}
        {mode === 'simple' && (
          <>
            {googleClientId && (
              <div className="space-y-2 pb-3 border-b border-[#EFE3DB]">
                <GoogleSignInButton
                  clientId={googleClientId}
                  onCredential={handleGoogleCredential}
                  disabled={isSubmitting}
                />
                <p className="text-center text-[10px] text-[#8A767E]">
                  {lang === 'fr'
                    ? 'Un compte simple est crÃ©Ã© avec votre email Google vÃ©rifiÃ©.'
                    : 'A simple account is created with your verified Google email.'}
                </p>
              </div>
            )}
            {googleClientId && (
              <div className="flex items-center gap-2 py-1">
                <div className="h-px flex-1 bg-[#EFE3DB]" />
                <span className="text-[10px] font-bold uppercase text-[#8A767E]">
                  {lang === 'fr' ? 'ou' : 'or'}
                </span>
                <div className="h-px flex-1 bg-[#EFE3DB]" />
              </div>
            )}
            <form onSubmit={handleSimpleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {lang === 'fr' ? 'Surnom / Pseudo' : 'Nickname'}
              </label>
              <div className="relative">
                <User size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={simpleForm.nickname}
                  onChange={(e) => setSimpleForm({ ...simpleForm, nickname: e.target.value })}
                  placeholder={lang === 'fr' ? 'ex: Sparky237' : 'e.g. Sparky237'}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>
              {nicknameToUsername(simpleForm.nickname).length >= 3 && (
                <div className="mt-1.5 text-[10px] flex flex-wrap items-center gap-1.5">
                  {nicknameCheck.checking && (
                    <span className="text-[#8A767E]">
                      {lang === 'fr' ? 'VÃ©rification du pseudoâ€¦' : 'Checking nicknameâ€¦'}
                    </span>
                  )}
                  {!nicknameCheck.checking && nicknameCheck.available === true && (
                    <span className="text-emerald-600 font-bold">
                      âœ“ {lang === 'fr' ? 'Pseudo disponible' : 'Nickname available'}
                    </span>
                  )}
                  {!nicknameCheck.checking && nicknameCheck.available === false && (
                    <>
                      <span className="text-rose-600 font-bold">
                        {lang === 'fr' ? 'DÃ©jÃ  utilisÃ©. Essayez :' : 'Already taken. Try:'}
                      </span>
                      {nicknameCheck.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setSimpleForm((prev) => ({ ...prev, nickname: suggestion }))}
                          className="px-2 py-0.5 rounded-full border border-[#FF4A70] text-[#FF4A70] font-bold cursor-pointer"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {lang === 'fr' ? 'Photo de profil (obligatoire)' : 'Profile photo (required)'}
              </label>
              <label className="flex items-center gap-2 bg-[#FAF4F0] border border-dashed border-[#E5D7CE] hover:border-[#FF4A70] rounded-xl py-2.5 px-3 text-xs text-[#5C454F] cursor-pointer transition">
                <Camera size={14} className="text-[#FF4A70] shrink-0" />
                <span className="truncate">
                  {simplePhotoUrl
                    ? (lang === 'fr' ? 'Photo ajoutee' : 'Photo added')
                    : (lang === 'fr' ? 'Ajouter une photo' : 'Upload a photo')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void processAndUploadMediaFile(file, { publicUpload: true }).then((url) => {
                      if (url) setSimplePhotoUrl(url);
                    });
                  }}
                />
              </label>
              <p className="text-[10px] text-[#8A767E] mt-1 leading-relaxed">
                {lang === 'fr'
                  ? "Ajoute une vraie photo pour apparaitre sur Discover. Termine l'inscription complete pour debloquer messages, likes et appels."
                  : "Add a real photo to appear on Discover. Complete full registration to unlock messages, likes and calls."}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {lang === 'fr' ? 'Email ou NumÃ©ro de TÃ©lÃ©phone' : 'Email or Phone Number'}
              </label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                <input
                  type="text"
                  required
                  value={simpleForm.contact}
                  onChange={(e) => setSimpleForm({ ...simpleForm, contact: e.target.value })}
                  placeholder="you@email.com or +237 671..."
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {lang === 'fr' ? 'Pays' : 'Country'}
                </label>
                <select
                  value={simpleForm.nationality}
                  onChange={(e) => handleSimpleCountryChange(e.target.value)}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70] cursor-pointer"
                >
                  {COUNTRIES.map(c => (
                    <option key={c.code} value={c.name}>
                      {c.flag} {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {lang === 'fr' ? `Ville (${currentCountry.name})` : `Town (${currentCountry.name})`}
                </label>
                <select
                  value={simpleForm.town}
                  onChange={(e) => setSimpleForm({ ...simpleForm, town: e.target.value as TownLocation })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70] cursor-pointer"
                >
                  {currentCountry.towns.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                  <option value="custom">{lang === 'fr' ? 'Autre ville...' : 'Other City...'}</option>
                </select>
                {simpleForm.town === 'custom' && (
                  <input
                    type="text"
                    required
                    value={simpleForm.customTown}
                    onChange={(e) => setSimpleForm({ ...simpleForm, customTown: e.target.value })}
                    placeholder={lang === 'fr' ? 'Nom de la ville' : 'Enter town name'}
                    className="mt-1.5 w-full bg-[#FAF4F0] border border-[#FF4A70] rounded-xl py-2 px-3 text-xs text-[#2D151E]"
                  />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                {lang === 'fr' ? 'Langue prÃ©fÃ©rÃ©e' : 'Preferred Language'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['en', 'fr'] as SupportedLanguage[]).map(code => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleLang(code)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition ${
                      simpleForm.language === code
                        ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                        : 'bg-[#FAF4F0] text-[#5C454F] border-[#E5D7CE]'
                    }`}
                  >
                    {code === 'en' ? 'English (EN)' : 'FranÃ§ais (FR)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {lang === 'fr' ? 'Mot de passe (10+ car.)' : 'Password (10+ chars)'}
                </label>
                <div className="relative">
                  <Lock size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={10}
                    value={simpleForm.password}
                    onChange={(e) => setSimpleForm({ ...simpleForm, password: e.target.value })}
                    placeholder="â€¢â€¢â€¢â€¢â€¢â€¢"
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-9 text-xs text-[#2D151E]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-[#8A767E] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {lang === 'fr' ? 'Confirmer mot de passe' : 'Confirm Password'}
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={10}
                  value={simpleForm.confirmPassword}
                  onChange={(e) => setSimpleForm({ ...simpleForm, confirmPassword: e.target.value })}
                  placeholder="â€¢â€¢â€¢â€¢â€¢â€¢"
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-rose-500/20 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{lang === 'fr' ? 'CrÃ©er mon compte rapide' : 'Create Simple Account'}</span>
              <ArrowRight size={14} />
            </button>
            </form>
          </>
        )}

        {/* ================= FULL / UPGRADE REGISTRATION ================= */}
        {mode !== 'simple' && (
          <>
            <div className="flex items-center justify-between text-xs font-bold text-[#8A767E] px-1">
              <div className="flex items-center gap-2">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                  step === 1 ? 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white shadow-2xs' : 'bg-emerald-600 text-white'
                }`}>
                  {step === 1 ? '1' : 'âœ“'}
                </span>
                <span className={step === 1 ? 'text-[#2D151E]' : 'text-[#8A767E]'}>
                  {lang === 'fr' ? 'Profil & LocalitÃ©' : 'Profile & Location'}
                </span>
              </div>

              <div className="h-0.5 flex-1 mx-3 bg-[#EFE3DB]" />

              <div className="flex items-center gap-2">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                  step === 2 ? 'bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white shadow-2xs' : 'bg-[#FAF4F0] text-[#8A767E] border border-[#E5D7CE]'
                }`}>
                  2
                </span>
                <span className={step === 2 ? 'text-[#2D151E]' : 'text-[#8A767E]'}>
                  {lang === 'fr' ? 'Empreinte Vocale' : 'Voice Identity'}
                </span>
              </div>
            </div>

            {step === 1 && (
              <form onSubmit={handleStep1Next} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {lang === 'fr' ? 'Nom Complet (comme sur votre carte dâ€™identitÃ©)' : 'Full Name (exactly as on your ID card)'}
                  </label>
                  <div className="relative">
                    <User size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                    <input
                      type="text"
                      required
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      placeholder="e.g. Sarah Nfor"
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                    />
                  </div>
                  <p className="text-[10px] text-amber-700 mt-1 leading-relaxed">
                    {lang === 'fr'
                      ? 'Utilisez exactement les noms figurant sur votre carte dâ€™identitÃ©. Si les noms ne correspondent pas lors du KYC, vous pourriez perdre votre compte.'
                      : 'Use exactly the names shown on your ID card. If the names do not match during KYC, you could lose your account.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {existingRealPhoto
                        ? (lang === 'fr' ? 'Photo de profil (d?j? enregistr?e)' : 'Profile photo (already saved)')
                        : (lang === 'fr' ? 'Photo de Profil (Obligatoire)' : 'Profile Photo (Required)')}
                    </label>
                    <label className="flex items-center gap-2 bg-[#FAF4F0] border border-dashed border-[#E5D7CE] hover:border-[#FF4A70] rounded-xl py-2 px-3 text-xs text-[#5C454F] cursor-pointer transition">
                      <Camera size={14} className="text-[#FF4A70] shrink-0" />
                      <span className="truncate">
                        {formData.profilePhotoUrl
                          ? (lang === 'fr' ? 'Photo ajout?e ?' : 'Photo attached ?')
                          : (lang === 'fr' ? 'Ajouter selfie/photo' : 'Upload selfie/photo')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void processAndUploadMediaFile(file, { publicUpload: true }).then((url) => {
                            if (url) {
                              setFormData(prev => ({ ...prev, profilePhotoUrl: url }));
                              setProfilePhotoUploaded(true);
                            }
                          });
                        }}
                      />
                    </label>
                    <p className="text-[10px] text-[#8A767E] mt-1">
                      {existingRealPhoto
                        ? (lang === 'fr'
                          ? 'Votre photo d?inscription simple est conserv?e ? inutile de la t?l?verser ? nouveau.'
                          : 'Your simple-registration photo is kept ? no need to upload it again.')
                        : (lang === 'fr'
                          ? 'Vous pourrez ajouter d?autres photos ? votre profil apr?s l?inscription.'
                          : 'You can add more photos to your profile after registration.')}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#2D151E]">
                      {lang === 'fr' ? 'Pays dâ€™origine' : 'Country'}
                    </label>
                    <span className="text-[10px] text-[#FF4A70] font-semibold flex items-center gap-1">
                      <Globe size={11} />
                      <span>{currentCountry.currency}</span>
                    </span>
                  </div>
                  <select
                    value={formData.nationality}
                    onChange={(e) => handleCountryChange(e.target.value)}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70] cursor-pointer"
                  >
                    {COUNTRIES.map(c => (
                      <option key={c.code} value={c.name}>
                        {c.flag} {c.name} ({c.dialCode}) - {c.currency}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {lang === 'fr' ? 'Adresse Email' : 'Email Address'}
                    </label>
                    <div className="relative">
                      <Mail size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="e.g. user@gmail.com"
                        className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs text-[#2D151E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {lang === 'fr' ? 'TÃ©lÃ©phone Mobile' : 'Mobile Phone'}
                    </label>
                    <div className="relative">
                      <Phone size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                      <input
                        type="tel"
                        required
                        value={formData.phoneNumber}
                        onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                        placeholder={`e.g. ${currentCountry.dialCode} 671...`}
                        className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs text-[#2D151E]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {lang === 'fr' ? `Ville (${currentCountry.name})` : `Town (${currentCountry.name})`}
                    </label>
                    <select
                      value={formData.town}
                      onChange={(e) => setFormData({ ...formData, town: e.target.value as TownLocation })}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E] cursor-pointer"
                    >
                      {currentCountry.towns.map(t => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                      <option value="custom">{lang === 'fr' ? 'Autre ville...' : 'Other City...'}</option>
                    </select>
                    {formData.town === 'custom' && (
                      <input
                        type="text"
                        required
                        placeholder={lang === 'fr' ? 'Entrez votre ville' : 'Enter your town/city name'}
                        value={formData.customTown}
                        onChange={(e) => setFormData({ ...formData, customTown: e.target.value })}
                        className="mt-1.5 w-full bg-[#FAF4F0] border border-[#FF4A70] rounded-xl py-2 px-3 text-xs text-[#2D151E]"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {lang === 'fr' ? 'Date de Naissance' : 'Date of Birth'}
                    </label>
                    <div className="relative">
                      <Calendar size={14} className="absolute left-3 top-3 text-[#8A767E]" />
                      <input
                        type="date"
                        value={formData.dateOfBirth}
                        onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                        className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 pl-9 pr-3 text-xs text-[#2D151E]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {lang === 'fr' ? 'Genre' : 'Gender'}
                    </label>
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value as any })}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E] cursor-pointer"
                    >
                      <option value="female">{lang === 'fr' ? 'Femme' : 'Woman'}</option>
                      <option value="male">{lang === 'fr' ? 'Homme' : 'Man'}</option>
                      <option value="non-binary">{lang === 'fr' ? 'Non-binaire' : 'Non-binary'}</option>
                      <option value="other">{lang === 'fr' ? 'Autre' : 'Other'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                      {lang === 'fr' ? 'Je cherche' : 'Looking For'}
                    </label>
                    <select
                      value={formData.genderPreference}
                      onChange={(e) => setFormData({ ...formData, genderPreference: e.target.value as any })}
                      className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl py-2.5 px-3 text-xs text-[#2D151E] cursor-pointer"
                    >
                      <option value="everyone">{lang === 'fr' ? 'Tout le monde' : 'Everyone'}</option>
                      <option value="men">{lang === 'fr' ? 'Des Hommes' : 'Men'}</option>
                      <option value="women">{lang === 'fr' ? 'Des Femmes' : 'Women'}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#2D151E]">
                      {lang === 'fr' ? 'Intentions Relationnelles' : 'Relationship Intentions'}
                    </label>
                    <span className="text-[11px] font-bold text-[#FF4A70]">
                      {formData.relationshipIntentions.length}/2
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {RELATIONSHIP_INTENTIONS_LIST.map((item) => {
                      const isSelected = formData.relationshipIntentions.includes(item.value);
                      return (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => handleIntentionToggle(item.value)}
                          className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                            isSelected
                              ? 'bg-[#FAF4F0] border-[#FF4A70] text-[#2D151E] ring-1 ring-[#FF4A70]/40'
                              : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#5C454F]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="text-xl shrink-0">{item.icon}</span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">
                                {lang === 'fr' ? item.labelFr : item.labelEn}
                              </p>
                              <p className="text-[10px] text-[#8A767E] truncate">
                                {lang === 'fr' ? item.descFr : item.descEn}
                              </p>
                            </div>
                          </div>
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 text-[10px] ${
                            isSelected ? 'bg-[#FF4A70] border-[#FF4A70] text-white font-bold' : 'border-[#E5D7CE]'
                          }`}>
                            {isSelected && 'âœ“'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={formData.bio}
                    onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                    placeholder={lang === 'fr' ? 'Parlez un peu de vous...' : 'Share a little about your vibe & interests...'}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] resize-none"
                  />

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-[#2D151E]">
                        {lang === 'fr' ? 'Centres dâ€™intÃ©rÃªt' : 'Interests'}
                      </span>
                      <span className="text-[10px] text-[#8A767E]">{formData.interests.length}/6</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {INTEREST_OPTIONS.map(interest => {
                        const active = formData.interests.includes(interest);
                        return (
                          <button
                            key={interest}
                            type="button"
                            onClick={() => handleInterestToggle(interest)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                              active
                                ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                                : 'bg-[#FAF4F0] text-[#5C454F] border-[#E5D7CE]'
                            }`}
                          >
                            {interest}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {!existingUser && (
                  <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-[#FF4A70] text-xs font-bold">
                      <Crown size={14} />
                      <span>{lang === 'fr' ? 'Code de parrainage (Optionnel)' : 'Friend Referral Code (Optional)'}</span>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. BRANDON92"
                      value={formData.referralCode}
                      onChange={(e) => setFormData({ ...formData, referralCode: e.target.value.toUpperCase() })}
                      className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs font-mono font-bold text-[#2D151E] uppercase"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-xs shadow-md shadow-rose-500/20 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{lang === 'fr' ? 'Continuer vers lâ€™enregistrement vocal' : 'Continue to Voice Recording'}</span>
                  <ArrowRight size={14} />
                </button>
              </form>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[#FF4A70] font-bold text-xs">
                    <Mic size={16} />
                    <span>{lang === 'fr' ? 'Empreinte Vocale Obligatoire' : 'Permanent Voice Note Verification'}</span>
                  </div>
                  <p className="text-xs text-[#5C454F] leading-relaxed">
                    {lang === 'fr'
                      ? `Enregistrez une courte salutation vocale (5-15s) pour confirmer votre authenticitÃ©.`
                      : `Record a short 5-15 second voice greeting to verify your profile.`}
                  </p>
                </div>

                <AudioRecorder
                  isRegistration={true}
                  userName={formData.displayName}
                  onRecordingComplete={setRecordedVoice}
                />

                {recordedVoice && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-emerald-700 text-xs font-semibold">
                    <CheckCircle2 size={16} />
                    <span>
                      {lang === 'fr'
                        ? `Voix enregistrÃ©e (${recordedVoice.duration}s). PrÃªte Ã  Ãªtre envoyÃ©e.`
                        : `Voice recorded (${recordedVoice.duration}s). Ready to submit.`}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="py-2.5 px-4 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border border-[#E5D7CE]"
                  >
                    <ArrowLeft size={14} />
                    <span>{lang === 'fr' ? 'Retour' : 'Back'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleFinalSubmit}
                    disabled={!recordedVoice}
                    className={`flex-1 py-2.5 rounded-full font-extrabold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer ${
                      recordedVoice
                        ? 'bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white shadow-rose-500/20 hover:opacity-95'
                        : 'bg-[#FAF4F0] text-[#8A767E] border border-[#E5D7CE] cursor-not-allowed opacity-60'
                    }`}
                  >
                    <span>{lang === 'fr' ? 'Terminer lâ€™inscription' : 'Complete Registration'}</span>
                    <CheckCircle2 size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};



