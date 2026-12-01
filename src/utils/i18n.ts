import { useState, useEffect } from 'react';

export type SupportedLanguage = 'en' | 'fr';

const STORAGE_LANG_KEY = 'judmispark_lang_preference';

export const translations = {
  en: {
    // Header & Brand
    tagline: 'Voice-Verified Social & Dating Platform',
    signIn: 'Sign In',
    createAccount: 'Create Account',
    simpleRegisterBtn: 'Quick Join',
    fullRegisterBtn: 'Full Registration',
    join: 'Join',
    features: 'Features',
    howItWorks: 'How It Works',
    safety: 'Safety & Verification',
    cities: 'Cities',
    browseTravel: 'Browse Travel Rides',
    browseJobs: 'Jobs & Services',

    // Hero
    heroBadge: 'Cameroon & Global Voice-Verified Social & Dating',
    heroTitle1: 'Real People. Real Voices.',
    heroTitle2: 'Zero Catfish.',
    heroTitleLine1: 'Real People.',
    heroTitleLine2: 'Real Voices.',
    heroTitleAccent: 'Zero Catfish.',
    heroSubtitle:
      'Connect authentically across Cameroon and worldwide. Hear their real voice before matching, post 24-hour spontaneous LinkUps, book verified rides, hire local pros, and transact safely in your local currency.',
    exploreWithoutSignup: 'Explore Before Registering',
    exploreSubtitle: 'Browse open travel rides, jobs & services freely. Simple registration unlocks chatting, saving & booking.',
    simpleRegisterTitle: 'Simple Registration',
    simpleRegisterDesc: 'Chat, save jobs & services, review providers & book rides',
    fullRegisterTitle: 'Full Registration (All VIP Unlocked)',
    fullRegisterDesc: 'Unlocks all VIP perks + lets you create Jobs & Services (no ID required)',
    createAccountBtn: 'Create Full Account (Unlock VIP)',
    simpleSignupBtn: 'Simple Sign Up (Chat, Save & Book)',
    alreadyMember: 'Already a member? Sign In',
    mandatoryVoice: 'Mandatory Voice Verification',
    spontaneous24h: 'Spontaneous 24h LinkUps',
    antiCatfish: '100% Anti-Catfish Safety',
    momoReady: 'MTN & Orange Money Ready',

    // Core Features
    builtForRealLife: 'Built for Real Life',
    featuresTitle: 'Everything You Need to Connect Confidently',
    featuresDesc: 'Judmi combines genuine identity verification with Cameroon & international social commerce.',
    voiceFirstTitle: 'Voice-First Matching',
    voiceFirstDesc:
      'Photos can deceive, but voices are authentic. Members verify their real voice so you know who you are talking to before meeting.',
    linkupsTitle: 'Spontaneous 24h LinkUps',
    linkupsDesc:
      'No more weeks of endless small talk. Post a prompt to grab coffee, drinks, or meet up today. Posts expire automatically after 24h.',
    talkTitle: 'Safe Community Talk',
    talkDesc:
      'A judgment-free space to seek advice, share feelings, and receive thoughtful replies with full anonymous posting support.',
    eventsTitle: 'VIP Gatherings & Events',
    eventsDesc:
      'Discover rooftop parties, mixers, networking, and concerts in your city. RSVP and chat with attendees in advance.',
    walletTitle: 'Wallet & Instant Cashout',
    walletDesc:
      'Top up and withdraw directly in your local currency (CFA via Mobile Money in Cameroon, or assisted international transfers).',
    protectedChatTitle: 'Protected Communication',
    protectedChatDesc:
      'Matches exchange voice notes to unlock unlimited chat, keeping scammers and fake accounts off the platform.',

    // How it works
    howItWorksBadge: 'Simple & Transparent',
    howItWorksTitle: 'How Judmi Works',
    howItWorksDesc: 'Start with a quick profile in 30 seconds or complete Full Registration to unlock VIP & posting.',
    step1Title: 'Quick or Full Sign Up',
    step1Desc: 'Start fast with Simple Sign Up to chat, save & book rides—or complete Full Registration to unlock VIP & create jobs/services.',
    step2Title: 'Discover, Travel & Hire',
    step2Desc: 'Browse verified profiles, search top-rated rides, attend local events, or hire skilled workers with escrow.',
    step3Title: 'Transact & Connect Safely',
    step3Desc: 'Use protected escrow, joint savings, scheduled allowance gifts, and in-app chat with swipe-to-reply.',

    // Safety
    safetyBadge: 'Safety & Trust Pledge',
    safetyTitle: 'Zero Tolerance for Catfishing, Scams & Harassment',
    safetyDesc:
      'Every full member undergoes permanent voice verification, and optional KYC ID verification protects social pages and high-value withdrawals.',
    voiceReports: 'Voice & Page Reports',
    voiceReportsDesc: 'Report suspicious voice profiles or pages with photo evidence directly to Admin.',
    oneTapBlock: 'One-Tap Block',
    oneTapBlockDesc: 'Block any contact instantly. Blocked users will never see your profile or posts again.',
    anonymousPosting: 'Anonymous Posting',
    anonymousPostingDesc: 'Share sensitive questions or mental health thoughts safely without exposing your identity.',

    // Cities
    citiesBadge: 'Local & Global Hubs',
    citiesTitle: 'Serving Cameroon & Worldwide Hubs',
    citiesDesc: 'Connecting singles, travelers, and professionals across Cameroon, Africa, and the diaspora.',

    // Bottom CTA
    ctaTitle: 'Ready to Connect Authentically?',
    ctaDesc: 'Join thousands of members today. Browse rides & jobs freely or sign up in seconds.',

    // Sign In Modal
    signInTitle: 'Sign In',
    signInSubtitle: 'Access your Judmi account',
    phoneLabel: 'Phone Number or Email',
    pinLabel: 'Security PIN / Password',
    noAccount: "Don't have an account? Create one",
    accountNotFound: 'No account found with this phone number or email.',

    // Navigation & Sections
    navDiscover: 'Discover',
    navMatch: 'Match',
    navLifestyle: 'Lifestyle',
    navJobs: 'Jobs',
    navEvents: 'Events',
    navTravel: 'Travel',
    navTalk: 'Talk',
    navLinkUp: 'Link Up',
    navWallet: 'Wallet',
    navProfile: 'Profile',
    navAdmin: 'Admin',

    // Profile & Settings
    language: 'Language',
    nationality: 'Country',
    townCity: 'Town / City',
    country: 'Country',
    editProfile: 'Edit Profile',
    logOut: 'Log out',
    walletBalanceLabel: 'Wallet Balance',
    instantTopup: 'Instant Topup',
    withdrawMoMo: 'Withdraw',
    premiumVip: 'Premium VIP',
    referralProgram: 'Premium & invites',
    switchLanguage: 'Language / Langue',
    saveChanges: 'Save Profile Changes',
    cancel: 'Cancel',
    talkWithAdmin: 'Talk with Platform Admin',
    scheduledAllowances: 'Scheduled Gifting & Allowances',
    upgradeFullAccount: 'Complete Full Registration (Unlock All VIP)',
    simpleTierNotice: 'Simple Account • Upgrade to create Jobs/Services & unlock VIP',
    fullTierBadge: 'Full Member • All VIP Unlocked',

    // Registration
    simpleRegTitle: 'Simple Registration',
    simpleRegDesc: 'Chat, save jobs & services, review providers & book rides',
    fullRegTitle: 'Full Registration',
    fullRegDesc: 'Unlocks all VIP features + lets you post Jobs & Services',
    fullNameLabel: 'Full Name',
    emailOrPhoneLabel: 'Email or Phone Number',
    passwordLabel: 'Password / Security PIN',
    selectCountryFirst: 'Country',
    selectTownLabel: 'Town / City',
    preferredLangLabel: 'Language',

    // Guest gates
    guestSignUpPromptTitle: 'Sign Up to Interact',
    guestSignUpPromptDesc: 'Create a quick Simple account to chat, save, rate/review, or book rides.',
    fullRegPromptTitle: 'Full Registration Required',
    fullRegPromptDesc: 'Complete Full Registration (no ID needed) to post Jobs or Services and unlock all VIP features.'
  },
  fr: {
    // Header & Brand
    tagline: 'Réseau Social, Rencontres & Services Vérifiés par la Voix',
    signIn: 'Connexion',
    createAccount: 'Créer un compte',
    simpleRegisterBtn: 'Inscription Rapide',
    fullRegisterBtn: 'Inscription Complète',
    join: 'Rejoindre',
    features: 'Fonctionnalités',
    howItWorks: 'Comment ça marche',
    safety: 'Sécurité & Vérification',
    cities: 'Villes',
    browseTravel: 'Voir les Trajets',
    browseJobs: 'Emplois & Services',

    // Hero
    heroBadge: 'Cameroun & Monde : Social & Rencontres Vérifiés par la Voix',
    heroTitle1: 'De Vraies Personnes. De Vraies Voix.',
    heroTitle2: 'Zéro Faux Profil.',
    heroTitleLine1: 'De Vraies Personnes.',
    heroTitleLine2: 'De Vraies Voix.',
    heroTitleAccent: 'Zéro Faux Profil.',
    heroSubtitle:
      'Connectez-vous authentiquement au Cameroun et dans le monde. Écoutez leur vraie voix avant de matcher, publiez des LinkUps 24h, réservez des trajets notés, trouvez des prestataires et gérez votre argent dans votre devise locale.',
    exploreWithoutSignup: 'Explorer sans inscription',
    exploreSubtitle: 'Consultez librement les trajets, emplois et services. L’inscription simple permet de discuter, sauvegarder et réserver.',
    simpleRegisterTitle: 'Inscription Simple',
    simpleRegisterDesc: 'Discuter, sauvegarder, noter les prestataires & réserver des trajets',
    fullRegisterTitle: 'Inscription Complète (VIP Débloqué)',
    fullRegisterDesc: 'Débloque tout le VIP + permet de publier des Emplois & Services (sans pièce d’identité)',
    createAccountBtn: 'Inscription Complète (Débloque VIP)',
    simpleSignupBtn: 'Inscription Simple (Chat, Favoris & Trajets)',
    alreadyMember: 'Déjà membre ? Se connecter',
    mandatoryVoice: 'Vérification Vocale Obligatoire',
    spontaneous24h: 'LinkUps Spontanés 24h',
    antiCatfish: "100% Anti-Usurpation d'Identité",
    momoReady: 'Compatible MTN MoMo & Orange Money',

    // Core Features
    builtForRealLife: 'Pensé pour la Vraie Vie',
    featuresTitle: 'Tout ce qu’il vous faut pour échanger en confiance',
    featuresDesc: 'Judmi réunit vérification d’identité, rencontres, trajets et services locaux.',
    voiceFirstTitle: 'Rencontres par la Voix',
    voiceFirstDesc:
      'Les photos peuvent tromper, mais la voix est authentique. Écoutez la vraie voix des membres avant de vous rencontrer.',
    linkupsTitle: 'LinkUps Spontanés 24h',
    linkupsDesc:
      'Fini les longs bavardages. Proposez une sortie café, verre ou repas aujourd’hui. Annonce expirée après 24h.',
    talkTitle: 'Espace d’Écoute & Conseils',
    talkDesc:
      'Un espace bienveillant pour demander conseil ou parler en tout anonymat avec la communauté.',
    eventsTitle: 'Soirées & Événements VIP',
    eventsDesc:
      'Découvrez les soirées, rencontres et concerts dans votre ville. Réservez et discutez avec les participants.',
    walletTitle: 'Portefeuille & Retraits Instantanés',
    walletDesc:
      'Rechargez et retirez dans votre devise locale (CFA via Mobile Money au Cameroun, ou assistance internationale).',
    protectedChatTitle: 'Communication Sécurisée',
    protectedChatDesc:
      'Les nouveaux matchs échangent des notes vocales pour débloquer la messagerie illimitée.',

    // How it works
    howItWorksBadge: 'Simple & Transparent',
    howItWorksTitle: 'Comment Fonctionne Judmi',
    howItWorksDesc: 'Démarrez en 30 secondes avec l’inscription simple ou passez à l’inscription complète pour le VIP.',
    step1Title: 'Inscription Simple ou Complète',
    step1Desc: 'L’inscription simple permet de discuter, sauvegarder, noter et réserver un trajet. La complète débloque le VIP et la création d’annonces.',
    step2Title: 'Découvrez, Voyagez & Recrutez',
    step2Desc: 'Parcourez les profils vérifiés, triez les trajets par note, participez aux événements ou utilisez le séquestre.',
    step3Title: 'Échangez en Toute Sécurité',
    step3Desc: 'Profitez du séquestre, de l’épargne conjointe, des dons programmés et des réponses par glissement.',

    // Safety
    safetyBadge: 'Garantie de Sécurité & Confiance',
    safetyTitle: 'Tolérance Zéro pour les Arnaques et le Harcèlement',
    safetyDesc:
      'La vérification vocale protège les rencontres, tandis que la vérification d’identité KYC sécurise la création de pages et les retraits au-delà de 15 000 CFA/jour.',
    voiceReports: 'Signalements Vocaux & Pages',
    voiceReportsDesc: 'Signalez facilement les faux profils ou pages frauduleuses avec captures d’écran.',
    oneTapBlock: 'Blocage en Un Clic',
    oneTapBlockDesc: 'Bloquez un contact instantanément pour couper tout contact.',
    anonymousPosting: 'Publication Anonyme',
    anonymousPostingDesc: 'Partagez vos préoccupations personnelles sans exposer votre identité.',

    // Cities
    citiesBadge: 'Pôles Locaux & Mondiaux',
    citiesTitle: 'Disponible au Cameroun et à l’International',
    citiesDesc: 'Connectez célibataires, voyageurs et professionnels au Cameroun et dans la diaspora.',

    // Bottom CTA
    ctaTitle: 'Prêt(e) à vous connecter authentiquement ?',
    ctaDesc: 'Explorez les trajets et offres librement ou inscrivez-vous en quelques secondes.',

    // Sign In Modal
    signInTitle: 'Connexion',
    signInSubtitle: 'Accédez à votre compte Judmi',
    phoneLabel: 'Téléphone ou E-mail',
    pinLabel: 'Code PIN / Mot de Passe',
    noAccount: 'Pas encore de compte ? En créer un',
    accountNotFound: 'Aucun compte trouvé avec ce téléphone ou cet e-mail.',

    // Navigation & Sections
    navDiscover: 'Découvrir',
    navMatch: 'Matchs',
    navLifestyle: 'Lifestyle',
    navJobs: 'Emplois',
    navEvents: 'Événements',
    navTravel: 'Voyage',
    navTalk: 'Parler',
    navLinkUp: 'Link Up',
    navWallet: 'Portefeuille',
    navProfile: 'Profil',
    navAdmin: 'Admin',

    // Profile & Settings
    language: 'Langue',
    nationality: 'Pays',
    townCity: 'Ville / Localité',
    country: 'Pays',
    editProfile: 'Modifier le profil',
    logOut: 'Se déconnecter',
    walletBalanceLabel: 'Solde Portefeuille',
    instantTopup: 'Recharge Instantanée',
    withdrawMoMo: 'Retirer',
    premiumVip: 'VIP Premium',
    referralProgram: 'Premium & invitations',
    switchLanguage: 'Langue / Language',
    saveChanges: 'Enregistrer les modifications',
    cancel: 'Annuler',
    talkWithAdmin: "Discuter avec l'Admin Plateforme",
    scheduledAllowances: 'Dons & Allocations Programmés',
    upgradeFullAccount: 'Passer en Inscription Complète (VIP Gratuit)',
    simpleTierNotice: 'Compte Simple • Complétez votre profil pour créer des offres et débloquer le VIP',
    fullTierBadge: 'Membre Complet • VIP Débloqué',

    // Registration
    simpleRegTitle: 'Inscription Simple',
    simpleRegDesc: 'Discuter, sauvegarder, noter les prestataires & réserver des trajets',
    fullRegTitle: 'Inscription Complète',
    fullRegDesc: 'Débloque tout le VIP + permet de publier des Emplois & Services',
    fullNameLabel: 'Nom Complet',
    emailOrPhoneLabel: 'E-mail ou Numéro de Téléphone',
    passwordLabel: 'Mot de Passe / Code PIN',
    selectCountryFirst: 'Pays',
    selectTownLabel: 'Ville / Localité',
    preferredLangLabel: 'Langue',

    // Guest gates
    guestSignUpPromptTitle: 'Inscrivez-vous pour interagir',
    guestSignUpPromptDesc: 'Faites une inscription simple pour discuter, sauvegarder, noter ou réserver un trajet.',
    fullRegPromptTitle: 'Inscription Complète Requise',
    fullRegPromptDesc: 'Terminez l’inscription complète (sans pièce d’identité) pour publier un emploi/service et débloquer le VIP.'
  }
};

export function getStoredLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {
    // Ignore storage read error
  }
  return 'en';
}

export function setStoredLanguage(lang: SupportedLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_LANG_KEY, lang);
  } catch {
    // Ignore storage quota error
  }
  window.dispatchEvent(new CustomEvent('judmispark_language_changed', { detail: lang }));
}

export function useTranslation(explicitLang?: SupportedLanguage) {
  const [lang, setLangState] = useState<SupportedLanguage>(
    () => explicitLang || getStoredLanguage()
  );

  useEffect(() => {
    if (explicitLang && explicitLang !== lang) {
      setLangState(explicitLang);
    }
  }, [explicitLang]);

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<SupportedLanguage>;
      const next = custom.detail === 'fr' || custom.detail === 'en' ? custom.detail : getStoredLanguage();
      setLangState(next);
    };
    window.addEventListener('judmispark_language_changed', handler);
    return () => window.removeEventListener('judmispark_language_changed', handler);
  }, []);

  const updateLang = (next: SupportedLanguage) => {
    setStoredLanguage(next);
    setLangState(next);
  };

  return {
    lang,
    t: translations[lang],
    setLanguage: updateLang,
    setLang: updateLang
  };
}
