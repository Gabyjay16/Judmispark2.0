import React, { useState } from 'react';
import { 
  UserProfile, 
  TownLocation, 
  RelationshipIntention,
  ProfileVideo
} from '../types';
import { storage } from '../utils/storage';
import { COUNTRIES, getCountryByName } from '../utils/countries';
import { formatMoney } from '../utils/currency';
import { useTranslation, SupportedLanguage } from '../utils/i18n';
import { AudioPlayer } from './AudioPlayer';
import { MediaGallery } from './MediaGallery';
import { PWAInstallButton } from './PWAInstallButton';
import { StarRatingDisplay } from './StarRatingDisplay';
import { 
  User, 
  MapPin, 
  ShieldCheck, 
  Lock, 
  Crown, 
  Share2, 
  Users, 
  Edit3, 
  Copy, 
  Check, 
  LogOut,
  Calendar,
  Heart,
  Wallet,
  ChevronRight,
  Smartphone,
  ArrowUpRight,
  ShieldAlert,
  Bell,
  Clock,
  ExternalLink,
  AlertCircle,
  Camera,
  Video as VideoIcon,
  Languages,
  Globe,
  Settings,
  Eye,
  X,
  Gift,
  MessageSquare,
  Wrench
} from 'lucide-react';
import { notificationService, NotificationSettings } from '../utils/notificationService';

interface ProfileViewProps {
  currentUser: UserProfile;
  onRefreshUser: () => void;
  onLogout: () => void;
  onNavigateToWallet: () => void;
  onNavigateToAllowances?: () => void;
  onOpenSupportChat?: () => void;
  onUpgradeFullRegistration?: () => void;
  onNavigateToAdmin?: () => void;
  onOpenReferralPromo?: () => void;
  onOpenKYC?: () => void;
}

const CAMEROON_TOWNS: TownLocation[] = [
  'Bamenda',
  'Douala',
  'Yaoundé',
  'Buea',
  'Limbe',
  'Bafoussam',
  'Garoua',
  'Kumba'
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  onRefreshUser,
  onLogout,
  onNavigateToWallet,
  onNavigateToAllowances,
  onOpenSupportChat,
  onUpgradeFullRegistration,
  onNavigateToAdmin,
  onOpenReferralPromo,
  onOpenKYC
}) => {
  const { t, lang: currentLang, setLanguage } = useTranslation();
  const [isEditing, setIsEditing] = useState(false);
  const [showMediaSection, setShowMediaSection] = useState(true);
  const [showViewsModal, setShowViewsModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [editForm, setEditForm] = useState({
    displayName: currentUser.displayName,
    nationality: currentUser.nationality || 'Cameroon',
    town: currentUser.town,
    customTown: '',
    neighborhood: currentUser.neighborhood || '',
    bio: currentUser.bio,
    relationshipIntention: currentUser.relationshipIntention,
    relationshipIntentions: (currentUser.relationshipIntentions && currentUser.relationshipIntentions.length > 0)
      ? currentUser.relationshipIntentions
      : (typeof currentUser.relationshipIntention === 'string' 
          ? (currentUser.relationshipIntention.includes(' & ') ? currentUser.relationshipIntention.split(' & ') : [currentUser.relationshipIntention])
          : [currentUser.relationshipIntention]) as RelationshipIntention[]
  });

  const handleIntentionToggle = (intent: RelationshipIntention) => {
    const current = editForm.relationshipIntentions;
    if (current.includes(intent)) {
      if (current.length > 1) {
        setEditForm({
          ...editForm,
          relationshipIntentions: current.filter(i => i !== intent)
        });
      }
    } else {
      if (current.length < 2) {
        setEditForm({
          ...editForm,
          relationshipIntentions: [...current, intent]
        });
      } else {
        setEditForm({
          ...editForm,
          relationshipIntentions: [current[0], intent]
        });
      }
    }
  };

  const selectedCountry = getCountryByName(currentUser.nationality || 'Cameroon');
  const editCountry = getCountryByName(editForm.nationality);

  const handleLanguageChange = (lang: SupportedLanguage) => {
    setLanguage(lang);
    const updated: UserProfile = {
      ...currentUser,
      preferredLanguage: lang
    };
    storage.updateUser(updated);
    onRefreshUser();
  };

  const isFr = currentLang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);
  const hasVip = storage.hasVipAccess(currentUser);

  const referrals = storage.getUserReferrals(currentUser.id);
  const balanceCfa = storage.calculateAvailableBalanceCfa(currentUser.id);
  const canApprove = storage.canUserApproveWallets(currentUser);
  const weeklyViews = storage.getWeeklyProfileViews(currentUser.id);
  const allUsers = storage.getUsers();
  const myServices = storage
    .getWorkerServices()
    .filter((s) => s.workerId === currentUser.id && s.status !== 'inactive');

  const handleCopyReferral = () => {
    navigator.clipboard.writeText(`https://judmi.app/join?ref=${currentUser.referralCode}`);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const finalTown = editForm.town === 'custom' ? (editForm.customTown.trim() || editCountry.towns[0] || 'Bamenda') : editForm.town;
    const finalIntentions = editForm.relationshipIntentions.length > 0 
      ? editForm.relationshipIntentions 
      : (['Relationship'] as RelationshipIntention[]);
    const updated = {
      ...currentUser,
      displayName: editForm.displayName.trim() || currentUser.displayName,
      nationality: editForm.nationality,
      countryCode: editCountry.code,
      currency: editCountry.currency,
      town: finalTown,
      neighborhood: editForm.neighborhood.trim() || undefined,
      bio: editForm.bio.trim() || currentUser.bio,
      relationshipIntention: finalIntentions.join(' & '),
      relationshipIntentions: finalIntentions
    };

    storage.updateUser(updated);
    setIsEditing(false);
    onRefreshUser();
  };

  const handleUpdateMedia = (newPhotos: string[], newVideos: ProfileVideo[], newProfilePic?: string) => {
    const latestUser = storage.getCurrentUser();
    const updated: UserProfile = {
      ...latestUser,
      photos: newPhotos,
      videos: newVideos,
      profilePicture: newProfilePic !== undefined ? newProfilePic : (latestUser.profilePicture || newPhotos[0] || '')
    };

    storage.updateUser(updated);
    onRefreshUser();
  };

  return (
    <div id="profile-page-view" className="max-w-md mx-auto w-full px-4 py-4 space-y-3.5 pb-28 text-[#2D151E]">
      
      {/* HERO — classy photo cover with elegant overlay */}
      <div className="relative overflow-hidden rounded-[28px] bg-[#2B1B22] text-white shadow-[0_18px_45px_-20px_rgba(45,21,30,0.55)] ring-1 ring-black/5">
        {/* Cover photo (falls back to the profile photo) */}
        <div className="absolute inset-0">
          <img
            src={currentUser.photos?.[1] || currentUser.profilePicture}
            alt=""
            className="w-full h-full object-cover opacity-45 scale-105 blur-[1px]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#2B1B22]/40 via-[#2B1B22]/70 to-[#2B1B22]" />
        </div>
        <div className="absolute -right-10 -top-12 w-40 h-40 rounded-full border border-white/10" />
        <div className="absolute -right-4 -top-6 w-24 h-24 rounded-full border border-white/10" />
        <div className="relative px-5 pt-4 pb-5">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-[10px] font-bold uppercase tracking-[0.18em] text-white/90">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E8B96B]" />
              {currentUser.registrationTier === 'full'
                ? txText('Verified Member', 'Membre Vérifié')
                : txText('Member', 'Membre')}
            </span>
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="py-1.5 px-3.5 rounded-full bg-white/12 hover:bg-white/22 backdrop-blur-md border border-white/15 text-[11px] font-semibold tracking-wide transition flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Edit3 size={12} />
              <span>{isEditing ? txText('Done', 'Terminé') : txText('Edit profile', 'Modifier')}</span>
            </button>
          </div>

          <div className="flex items-end gap-4 mt-7">
            <div className="relative shrink-0">
              <div className="p-[2px] rounded-full bg-gradient-to-br from-[#E8B96B] via-[#FFF1D6] to-[#B9833F] shadow-xl">
                <img
                  src={currentUser.profilePicture}
                  alt={currentUser.displayName}
                  className="w-[88px] h-[88px] rounded-full object-cover ring-4 ring-[#2B1B22]/60"
                />
              </div>
              {currentUser.kycStatus === 'approved' && (
                <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#2B1B22] border-2 border-[#E8B96B] flex items-center justify-center">
                  <ShieldCheck size={13} className="text-[#E8B96B]" />
                </span>
              )}
            </div>
            <div className="min-w-0 pb-1 flex-1">
              <h2 className="text-2xl font-serif font-bold leading-tight tracking-wide truncate flex items-center gap-2">
                <span className="truncate">
                  {currentUser.displayName}
                  {currentUser.age ? `, ${currentUser.age}` : ''}
                </span>
                {hasVip && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[#E8B96B] text-[#2B1B22] text-[9px] font-black uppercase tracking-wider shrink-0">
                    <Crown size={10} /> VIP
                  </span>
                )}
              </h2>
              <p className="text-[11px] font-medium tracking-[0.15em] text-[#E8B96B]/90 uppercase mt-1">@{currentUser.username || 'member'}</p>
              <p className="text-[11px] text-white/70 flex items-center gap-1 mt-1.5">
                <MapPin size={11} />
                <span className="truncate">{currentUser.neighborhood ? `${currentUser.neighborhood}, ` : ''}{currentUser.town} • {currentUser.nationality || 'Cameroon'}</span>
              </p>
            </div>
          </div>

          {currentUser.bio && (
            <p className="mt-4 text-[12px] leading-relaxed text-white/80 italic border-l-2 border-[#E8B96B]/70 pl-3">“{currentUser.bio}”</p>
          )}

          <div className="mt-5 grid grid-cols-4 gap-1 rounded-2xl bg-white/8 backdrop-blur-md border border-white/10 py-3 text-center">
            <div>
              <p className="text-base font-serif font-bold tabular-nums">{weeklyViews.length}</p>
              <p className="text-[9px] uppercase tracking-[0.14em] text-white/55 font-semibold mt-0.5">{txText('Views', 'Vues')}</p>
            </div>
            <div className="border-l border-white/10">
              <p className="text-base font-serif font-bold tabular-nums">{currentUser.photos.length}</p>
              <p className="text-[9px] uppercase tracking-[0.14em] text-white/55 font-semibold mt-0.5">{txText('Photos', 'Photos')}</p>
            </div>
            <div className="border-l border-white/10">
              <p className="text-base font-serif font-bold tabular-nums">{currentUser.videos?.length || 0}</p>
              <p className="text-[9px] uppercase tracking-[0.14em] text-white/55 font-semibold mt-0.5">{txText('Videos', 'Vidéos')}</p>
            </div>
            <div className="border-l border-white/10">
              <p className="text-base font-serif font-bold tabular-nums">{referrals.length}</p>
              <p className="text-[9px] uppercase tracking-[0.14em] text-white/55 font-semibold mt-0.5">{txText('Referrals', 'Parrainages')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 1. TOP PROFILE VIEWS / PROMO BANNER */}
      <div 
        onClick={() => {
          if (hasVip) {
            setShowViewsModal(true);
          } else {
            onOpenReferralPromo?.();
          }
        }}
        className="bg-white border border-[#EFE3DB] rounded-[22px] p-3.5 text-center cursor-pointer hover:border-[#FFB3C2] transition shadow-sm"
      >
        <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072] block mb-1">
          {txText('PROFILE VIEWS THIS WEEK', 'VUES DU PROFIL CETTE SEMAINE')}
        </span>
        {hasVip ? (
          <div className="text-xs sm:text-sm font-bold text-[#2D151E] flex items-center justify-center gap-1.5">
            <Eye size={15} className="text-[#FF4A70]" />
            <span className="tabular-nums">
              {txText(
                `${weeklyViews.length} unique member${weeklyViews.length === 1 ? '' : 's'} viewed your profile`,
                `${weeklyViews.length} membre${weeklyViews.length === 1 ? '' : 's'} unique${weeklyViews.length === 1 ? '' : 's'} ont vu votre profil`
              )}
            </span>
          </div>
        ) : (
          <div className="text-xs sm:text-sm font-bold text-[#2D151E] flex items-center justify-center gap-1.5">
            <span>✦</span>
            <span>
              {txText(
                `Premium perk — invite a friend to see this (${weeklyViews.length} hidden)`,
                `Avantage VIP — invitez un ami pour voir (${weeklyViews.length} masqué(s))`
              )}
            </span>
          </div>
        )}
      </div>

      {/* 2. USER DETAILS PILL ROWS */}
      <div className="space-y-2.5">
        {/* ROW 1: FULL NAME */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3.5 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            {txText('FULL NAME', 'NOM COMPLET')}
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#2D151E] flex items-center gap-1.5">
            <span>{currentUser.fullName || currentUser.displayName}</span>
            {hasVip && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-400 text-[#2D151E] text-[10px] font-black">
                <Crown size={10} /> VIP
              </span>
            )}
          </span>
        </div>

        {/* ROW 1B: @USERNAME */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3.5 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            {txText('USERNAME', 'PSEUDO')}
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#FF4A70] font-mono">
            @{currentUser.username || 'member'}
          </span>
        </div>

        {/* ROW 1C: KYC ID VERIFICATION STATUS */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            {txText('ID VERIFICATION (KYC)', 'VÉRIFICATION ID (KYC)')}
          </span>
          {currentUser.kycStatus === 'approved' ? (
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${
              currentUser.kycBadgeTier === 'gold' || hasVip
                ? 'bg-amber-400 text-[#2D151E]'
                : 'bg-sky-500 text-white'
            }`}>
              <ShieldCheck size={13} />
              <span>
                {currentUser.kycBadgeTier === 'gold' || hasVip
                  ? txText('Gold Verified', 'Vérifié Or')
                  : txText('Blue Verified', 'Vérifié Bleu')}
              </span>
            </span>
          ) : currentUser.kycStatus === 'pending' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
              <Clock size={12} /> {txText('Under Review', 'En cours d’examen')}
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenKYC}
              className="px-3 py-1 rounded-full bg-[#FF4A70] text-white text-xs font-bold cursor-pointer hover:opacity-95"
            >
              {txText('Verify ID Now', 'Vérifier ID')}
            </button>
          )}
        </div>

        {/* ROW 2: PHONE */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3.5 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            {txText('PHONE', 'TÉLÉPHONE')}
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#2D151E] font-mono">
            {currentUser.phoneNumber.replace('+237', '').trim() || currentUser.phoneNumber}
          </span>
        </div>

        {/* ROW 3: I WANT TO MEET */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3.5 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            {txText('I WANT TO MEET', 'JE CHERCHE')}
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#2D151E] capitalize">
            {currentUser.genderPreference === 'everyone'
              ? txText('Everyone', 'Tout le monde')
              : currentUser.genderPreference === 'women'
              ? txText('Women', 'Femmes')
              : currentUser.genderPreference === 'men'
              ? txText('Men', 'Hommes')
              : currentUser.genderPreference}
          </span>
        </div>

        {/* ROW 4: EMAIL */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3.5 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            EMAIL
          </span>
          <span className="text-xs sm:text-sm font-bold text-[#2D151E] font-mono truncate max-w-[200px]">
            {currentUser.email || txText('No email on file', 'Aucun e-mail renseigné')}
          </span>
        </div>

        {/* ROW 5: LANGUAGE / LANGUE PILL SWITCH */}
        <div className="bg-white/90 backdrop-blur-sm border border-[#EDE2D8] rounded-[20px] shadow-[0_6px_20px_-12px_rgba(45,21,30,0.28)] px-5 py-3 flex items-center justify-between">
          <span className="text-[10px] font-bold tracking-[0.16em] uppercase text-[#9A8072]">
            {txText('LANGUAGE / LANGUE', 'LANGUE / LANGUAGE')}
          </span>
          
          <div className="bg-white/80 border border-[#E5D7CE] rounded-full p-0.5 flex items-center gap-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                currentLang === 'en'
                  ? 'bg-[#FF5D55] text-white shadow-xs'
                  : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('fr')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                currentLang === 'fr'
                  ? 'bg-[#FF5D55] text-white shadow-xs'
                  : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              FR
            </button>
          </div>
        </div>
      </div>

      {/* MY SERVICES (if user added any service) */}
      {myServices.length > 0 && (
        <div className="bg-white border border-[#EFE3DB] rounded-[24px] p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider uppercase text-[#8A767E] flex items-center gap-1.5">
              <Wrench size={13} className="text-[#FF4A70]" />
              <span>{txText('My Services', 'Mes Services')} ({myServices.length})</span>
            </span>
          </div>
          <div className="space-y-2">
            {myServices.map((svc) => {
              const svcCfa = svc.priceCfa ?? (svc.priceSparks ? svc.priceSparks * 500 : undefined);
              const rating = storage.getServiceRatingSummary(svc.id);
              return (
                <div key={svc.id} className="flex gap-3 p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE]">
                  {svc.portfolioPhotos?.[0] && (
                    <img
                      src={svc.portfolioPhotos[0]}
                      alt={svc.jobTitle}
                      className="w-12 h-12 rounded-xl object-cover border border-[#E5D7CE] shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#2D151E] truncate">{svc.jobTitle}</span>
                      <span className="text-xs font-black text-[#FF4A70] shrink-0">
                        {svc.pricingMode === 'fixed' && svcCfa
                          ? formatMoney(svcCfa, currentUser)
                          : txText('Per-request quote', 'Sur devis')}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8A767E] truncate mt-0.5">
                      {svc.town}{svc.quarter ? ` • ${svc.quarter}` : ''}
                    </p>
                    <div className="mt-1">
                      <StarRatingDisplay rating={rating.average} count={rating.count} size={10} />
                    </div>
                    {svc.description?.trim() ? (
                      <p className="text-[11px] text-[#5C454F] leading-snug line-clamp-2 mt-1">{svc.description}</p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. ACTION BUTTONS */}
      <div className="space-y-2.5 pt-1">
        {currentUser.registrationTier === 'simple' && onUpgradeFullRegistration && (
          <button
            type="button"
            onClick={onUpgradeFullRegistration}
            className="w-full bg-gradient-to-r from-emerald-600 to-teal-500 hover:opacity-95 text-white rounded-[24px] px-5 py-4 font-bold flex items-center justify-between shadow-md shadow-emerald-500/20 transition cursor-pointer"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-left">
              <Crown size={18} />
              <div>
                <span className="block">{t.upgradeFullAccount}</span>
                <span className="block text-[10px] font-medium text-white/90">
                  {currentLang === 'fr'
                    ? 'Complétez votre profil pour publier des emplois et services'
                    : 'Complete your profile to post Jobs & Services'}
                </span>
              </div>
            </div>
            <span className="text-sm font-extrabold shrink-0">→</span>
          </button>
        )}

        {/* Talk with Platform Admin Button */}
        {onOpenSupportChat && (
          <button
            type="button"
            onClick={onOpenSupportChat}
            className="w-full bg-[#2D151E] hover:bg-black text-white rounded-[24px] px-5 py-4 font-bold flex items-center justify-between shadow-md transition cursor-pointer"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold">
              <MessageSquare size={17} className="text-[#FF874F]" />
              <span>{t.talkWithAdmin}</span>
            </div>
            <span className="text-sm font-extrabold">
              {currentLang === 'fr' ? 'Ouvrir →' : 'Open →'}
            </span>
          </button>
        )}

        {/* Premium & invites Button */}
        <button
          type="button"
          onClick={onOpenReferralPromo}
          className="w-full bg-gradient-to-r from-[#F39C24] via-[#F5AA30] to-[#E99020] hover:opacity-95 text-white rounded-[24px] px-5 py-4 font-bold flex items-center justify-between shadow-md shadow-amber-500/20 transition cursor-pointer"
        >
          <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold">
            <span>★</span>
            <span>{txText('Premium & invites', 'Premium & invitations')}</span>
            {hasVip && (
              <span className="text-[10px] bg-white/25 px-2 py-0.5 rounded-full font-black">
                VIP
              </span>
            )}
          </div>
          <span className="text-sm font-extrabold">
            {txText('Open →', 'Ouvrir →')}
          </span>
        </button>

        {/* Admin area Button */}
        {canApprove && (
          <button
            type="button"
            onClick={onNavigateToAdmin}
            className="w-full bg-gradient-to-r from-[#F07238] via-[#F17E3F] to-[#E56830] hover:opacity-95 text-white rounded-[24px] px-5 py-4 font-bold flex items-center justify-between shadow-md shadow-orange-500/20 transition cursor-pointer"
          >
            <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold">
              <span>⚙</span>
              <span>{txText('Admin area', 'Espace Admin')}</span>
              <span className="text-[10px] bg-white/25 px-2 py-0.5 rounded-full font-black">
                {txText('Approver', 'Validateur')}
              </span>
            </div>
            <span className="text-sm font-extrabold">
              {txText('Open →', 'Ouvrir →')}
            </span>
          </button>
        )}

        {/* PWA Mobile Install Card */}
        <PWAInstallButton variant="card" />

        {/* Log Out Button */}
        <button
          type="button"
          onClick={onLogout}
          className="w-full bg-[#EFE4DC] hover:bg-[#E8DCD3] text-[#4A353E] rounded-[24px] py-4 font-bold text-center transition cursor-pointer text-sm shadow-2xs"
        >
          {t.logOut}
        </button>
      </div>

      {/* 4. EXPANDABLE PROFILE & MEDIA CONTROLS */}
      <div className="pt-2">
        <div className="bg-white/80 border border-[#E8DDD4] rounded-[26px] p-4 space-y-3 shadow-sm">
          <h4 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
            <Camera size={14} className="text-[#FF4A70]" />
            <span>{txText('Voice & Media', 'Voix & Médias')}</span>
          </h4>

          {/* Registration Voice Playback — centered */}
          <div className="pt-2 border-t border-[#F0E2DA] flex flex-col items-center text-center">
            <span className="text-[10px] font-bold tracking-wider text-[#8A767E] uppercase block mb-1.5">
              {txText('YOUR PERMANENT VOICE INTRODUCTION:', 'VOTRE INTRODUCTION VOCALE PERMANENTE :')}
            </span>
            <div className="w-full max-w-md mx-auto">
              <AudioPlayer
                audioUrl={currentUser.registrationVoiceUrl}
                duration={currentUser.registrationVoiceDuration || 5}
                userName={currentUser.displayName}
                seed={currentUser.id}
              />
            </div>
          </div>

          {/* Photos & Videos toggle button */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowMediaSection(!showMediaSection)}
              className="w-full py-2.5 px-3.5 rounded-2xl bg-[#F2E7DF] hover:bg-[#EBDED6] text-[#2D151E] text-xs font-bold transition flex items-center justify-between border border-[#E5D7CE] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Camera size={14} className="text-[#FF4A70]" />
                <span>{txText(`My Photos & Videos (${currentUser.photos.length}/7 photos)`, `Mes Photos & Vidéos (${currentUser.photos.length}/7 photos)`)}</span>
              </span>
              <span className="text-[11px] text-[#8A767E] font-semibold">
                {showMediaSection ? txText('Hide ▲', 'Masquer ▲') : txText('Manage / Delete ▼', 'Gérer / Supprimer ▼')}
              </span>
            </button>
          </div>

          {showMediaSection && (
            <div className="pt-2 border-t border-[#F0E2DA]">
              <MediaGallery
                user={currentUser}
                isEditable={true}
                onUpdateMedia={handleUpdateMedia}
              />
            </div>
          )}
        </div>
      </div>

      {/* EDIT PROFILE FORM */}
      {isEditing && (
        <form onSubmit={handleSaveProfile} className="bg-white border border-[#EBDED6] rounded-[26px] p-5 space-y-3.5 shadow-md animate-fade-in">
          <div className="flex items-center justify-between border-b border-[#F0E2DA] pb-2">
            <h3 className="text-sm font-bold text-[#2D151E]">{txText('Edit Profile Details', 'Modifier le Profil')}</h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="text-[#8A767E] hover:text-[#2D151E] text-xs font-bold cursor-pointer"
            >
              {txText('Cancel', 'Annuler')}
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A767E] mb-1">
              {txText('Display Name', 'Nom affiché')}
            </label>
            <input
              type="text"
              value={editForm.displayName}
              onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A767E] mb-1">
                {txText('Town / City', 'Ville')}
              </label>
              <select
                value={editForm.town}
                onChange={(e) => setEditForm({ ...editForm, town: e.target.value as TownLocation })}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70] cursor-pointer"
              >
                {editCountry.towns.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A767E] mb-1">
                {txText('Neighborhood', 'Quartier')}
              </label>
              <input
                type="text"
                value={editForm.neighborhood}
                onChange={(e) => setEditForm({ ...editForm, neighborhood: e.target.value })}
                placeholder={txText('e.g. Commercial Ave', 'ex. Commercial Ave')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8A767E] mb-1">
              {txText('Bio', 'Biographie')}
            </label>
            <textarea
              rows={3}
              value={editForm.bio}
              onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70] resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-bold text-xs shadow-md shadow-rose-500/20 cursor-pointer hover:opacity-95 transition"
          >
            {txText('Save Profile Changes', 'Enregistrer les modifications')}
          </button>
        </form>
      )}

      {/* 7-DAY PROFILE VIEWS MODAL (PREMIUM) */}
      {showViewsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowViewsModal(false)}
        >
          <div
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Eye size={16} className="text-[#FF4A70]" />
                <span>{txText('Profile Views (Last 7 Days)', 'Vues du profil (7 derniers jours)')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowViewsModal(false)}
                className="text-xs font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {weeklyViews.length === 0 ? (
              <p className="text-xs text-[#8A767E] text-center py-6">
                {txText('No unique profile views recorded in the past 7 days yet.', 'Aucune vue unique enregistrée ces 7 derniers jours.')}
              </p>
            ) : (
              <div className="space-y-2">
                {weeklyViews.map(v => {
                  const viewer = allUsers.find(u => u.id === v.viewerId);
                  if (!viewer) return null;
                  return (
                    <div key={v.id} className="flex items-center justify-between bg-[#FAF4F0] p-2.5 rounded-2xl border border-[#EFE3DB]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img src={viewer.profilePicture} alt={viewer.displayName} className="w-10 h-10 rounded-full object-cover border border-[#FF4A70]/30" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#2D151E] truncate">{viewer.displayName}, {viewer.age}</p>
                          <p className="text-[10px] text-[#8A767E] truncate">{viewer.town}</p>
                        </div>
                      </div>
                      <span className="text-[10px] text-[#8A767E] shrink-0">
                        {new Date(v.viewedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
