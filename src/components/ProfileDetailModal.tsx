import React, { useEffect, useRef, useState } from 'react';
import { UserProfile } from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { AudioPlayer } from './AudioPlayer';
import { MediaGallery } from './MediaGallery';
import { PresenceBadge } from './PresenceBadge';
import { StarRatingDisplay } from './StarRatingDisplay';
import { MapPin, ShieldCheck, X, Gift, Flag, Lock, ArrowLeft, Crown, Play, UserPlus, UserCheck, Wrench } from 'lucide-react';
import { formatMoney } from '../utils/currency';

interface ProfileDetailModalProps {
  user: UserProfile;
  onClose: () => void;
  onLike?: () => void;
  onGift?: () => void;
  onReport?: () => void;
}

export const ProfileDetailModal: React.FC<ProfileDetailModalProps> = ({
  user: initialUser,
  onClose,
  onGift,
  onReport
}) => {
  // Re-read the freshest copy on every hydration tick so a picture/name change
  // by the profile owner shows up in the visitor view immediately.
  const [, setHydrateTick] = useState(0);
  const storedUser = storage.getUsers().find((u) => u.id === initialUser.id);
  const user = storedUser ? { ...initialUser, ...storedUser } : initialUser;
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);
  const [viewingMomentMedia, setViewingMomentMedia] = useState<{
    url: string;
    type: 'image' | 'video';
    caption?: string;
  } | null>(null);

  useEffect(() => {
    const me = storage.getCurrentUser();
    if (me?.id && user?.id && me.id !== user.id) {
      storage.recordProfileView(me.id, user.id);
    }
  }, [user.id]);

  // Escape always gets you out: a stuck modal covers the photo card AND the
  // bottom dock (both sit under the modal's z-50), which felt like "the whole
  // app stopped responding". Escape closes the moment viewer first, then the
  // profile.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (viewingMomentMedia) setViewingMomentMedia(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, viewingMomentMedia]);

  const isKycVerified = user.kycStatus === 'approved' || user.isVerified;
  const isVip = storage.hasVipAccess(user);
  const isGoldBadge = user.kycBadgeTier === 'gold' || isVip;
  const me = storage.getCurrentUser();
  const [isFollowing, setIsFollowing] = useState<boolean>(() =>
    me ? storage.getFollowedUserIds(me.id).includes(user.id) : false
  );
  const mediaRef = useRef<HTMLDivElement | null>(null);
  const momentsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const current = storage.getCurrentUser();
    setIsFollowing(current ? storage.getFollowedUserIds(current.id).includes(user.id) : false);
    setViewingMomentMedia(null);
    void storage.hydrateMarketplace();
    const onHydrated = () => {
      const latest = storage.getCurrentUser();
      setIsFollowing(latest ? storage.getFollowedUserIds(latest.id).includes(user.id) : false);
      setHydrateTick((t) => t + 1);
    };
    window.addEventListener('judmispark_storage_hydrated', onHydrated);
    return () => window.removeEventListener('judmispark_storage_hydrated', onHydrated);
  }, [user.id]);

  const handleToggleFollow = async () => {
    const current = storage.getCurrentUser();
    if (!current || current.id === user.id) return;
    const next = !isFollowing;
    setIsFollowing(next);
    // The server stores the follow and notifies the member (in-app + push),
    // so no local notification mirror is needed here.
    const result = await storage.setFollowUser(current.id, user.id, next);
    setIsFollowing(result);
  };
  const isSimpleProfile = user.registrationTier !== 'full';
  const userMoments = storage
    .getMoments()
    .filter((m) => m.userId === user.id && new Date(m.expiresAt).getTime() > Date.now())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  // This user's services, visible to anyone visiting their profile.
  const userServices = storage
    .getWorkerServices()
    .filter((s) => s.workerId === user.id && s.status !== 'inactive');
  const heroMedia = user.photos?.[0] || user.profilePicture;

  return (
    // Tapping the dark backdrop (or Escape) closes the profile — the card
    // fills the screen on phones, so the small edge strips plus Back/✕ are
    // the guaranteed escape hatches.
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-md h-[var(--app-vh,100dvh)] sm:h-[var(--app-vh,100dvh)] rounded-[28px] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* TikTok-style hero media */}
        <div className="relative h-[44vh] shrink-0 bg-black">
          <img src={heroMedia} alt={user.displayName} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/35" />

          <button
            type="button"
            id="profile-back-btn"
            onClick={onClose}
            className="absolute top-4 left-4 z-20 px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white flex items-center gap-1.5 border border-white/20 text-xs font-bold shadow-lg transition active:scale-95 group cursor-pointer"
          >
            <ArrowLeft size={15} className="group-hover:-translate-x-0.5 transition-transform text-[#FF4A70]" />
            <span>{txText('Back', 'Retour')}</span>
          </button>

          <button
            type="button"
            id="profile-close-btn"
            onClick={onClose}
            className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white flex items-center justify-center border border-white/20 transition active:scale-95 cursor-pointer"
            title={txText('Close', 'Fermer')}
          >
            <X size={16} />
          </button>

          {/* Identity overlay */}
          <div className="absolute bottom-4 left-4 right-20">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-2xl font-black text-white drop-shadow">
                {user.displayName}
                {user.age ? `, ${user.age}` : ''}
              </h2>
              {isKycVerified && (
                <span
                  title={isGoldBadge ? txText('Gold Verified KYC', 'KYC Vérifié Or') : txText('Blue Verified KYC', 'KYC Vérifié Bleu')}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isGoldBadge ? 'bg-amber-400/95 text-[#2D151E]' : 'bg-sky-500/95 text-white'
                  }`}
                >
                  <ShieldCheck size={12} />
                  <span>{isGoldBadge ? txText('Verified', 'Vérifié') : txText('ID Verified', 'ID Vérifié')}</span>
                </span>
              )}
              {isVip && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-[#2D151E] text-[10px] font-black shadow-sm">
                  <Crown size={11} />
                  <span>VIP</span>
                </span>
              )}
            </div>
            {user.username && (
              <div className="text-[11px] font-bold text-white/85 mt-0.5">@{user.username}</div>
            )}
            <div className="flex items-center gap-1 text-xs text-white/90 mt-1">
              <MapPin size={12} className="text-[#FF4A70]" />
              <span>{user.town}</span>
              {user.neighborhood && <span>· {user.neighborhood}</span>}
            </div>
            <div className="mt-1 [&_span]:!text-white/85">
              <PresenceBadge
                userId={user.id}
                fallbackLastSeen={user.lastSeenAt}
                currentUserId={me?.id}
              />
            </div>
            {isSimpleProfile && (
              <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-1 rounded-full bg-amber-400/95 text-[#2D151E] text-[10px] font-extrabold">
                <Lock size={10} />
                <span>{txText('Not fully registered yet', 'Pas encore inscrit complètement')}</span>
              </span>
            )}
          </div>

          {/* TikTok-style right action rail — capped so it can never grow up
              over the Back/Close row (that overlap silently swallowed taps). */}
          <div className="absolute right-3 bottom-5 z-10 flex flex-col items-center gap-4 max-h-[calc(100%-5.5rem)] overflow-y-auto overscroll-contain">
            {me && me.id !== user.id && (
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  title={isFollowing ? txText('Following', 'Suivi') : txText('Follow', 'Suivre')}
                  className={`w-12 h-12 rounded-full backdrop-blur-md border flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer ${
                    isFollowing
                      ? 'bg-white text-[#FF4A70] border-white'
                      : 'bg-[#FF4A70] text-white border-[#FF4A70]'
                  }`}
                >
                  {isFollowing ? <UserCheck size={20} /> : <UserPlus size={20} />}
                </button>
                <span className="text-[9px] font-bold text-white drop-shadow">
                  {isFollowing ? txText('Following', 'Suivi') : txText('Follow', 'Suivre')}
                </span>
              </div>
            )}
            {onGift && (
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={onGift}
                  title={txText('Send Gift', 'Offrir un Cadeau')}
                  className="w-12 h-12 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  <Gift size={20} />
                </button>
                <span className="text-[9px] font-bold text-white drop-shadow">{txText('Gift', 'Cadeau')}</span>
              </div>
            )}
            {onReport && (
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={onReport}
                  title={txText('Report User', 'Signaler')}
                  className="w-12 h-12 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  <Flag size={18} />
                </button>
                <span className="text-[9px] font-bold text-white drop-shadow">{txText('Report', 'Signaler')}</span>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-[#FAF4F0] border border-[#EFE3DB] p-3 text-center">
            <button
              type="button"
              onClick={() => mediaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              title={txText('View photos', 'Voir les photos')}
              className="cursor-pointer hover:opacity-70 transition"
            >
              <p className="text-sm font-black text-[#2D151E] tabular-nums">{user.photos?.length || 0}</p>
              <p className="text-[9px] uppercase tracking-wider text-[#8A767E] font-bold">{txText('Photos', 'Photos')}</p>
            </button>
            <button
              type="button"
              onClick={() => mediaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              title={txText('View videos', 'Voir les vidéos')}
              className="cursor-pointer hover:opacity-70 transition"
            >
              <p className="text-sm font-black text-[#2D151E] tabular-nums">{user.videos?.length || 0}</p>
              <p className="text-[9px] uppercase tracking-wider font-bold text-[#8A767E]">{txText('Videos', 'Vidéos')}</p>
            </button>
            <button
              type="button"
              onClick={() => (momentsRef.current || mediaRef.current)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              title={txText('View 24h Moments', 'Voir les Moments 24h')}
              className="cursor-pointer hover:opacity-70 transition"
            >
              <p className="text-sm font-black text-[#2D151E] tabular-nums">{userMoments.length}</p>
              <p className="text-[9px] uppercase tracking-wider text-[#8A767E] font-bold">{txText('Moments', 'Moments')}</p>
            </button>
            <div>
              <p className="text-sm font-black text-[#2D151E]">{isSimpleProfile ? txText('Simple', 'Simple') : txText('Full', 'Complet')}</p>
              <p className="text-[9px] uppercase tracking-wider text-[#8A767E] font-bold">{txText('Profile', 'Profil')}</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 bg-[#FAF4F0] border border-[#FF4A70]/20 text-[#FF4A70] text-xs font-semibold px-3 py-1 rounded-full">
            <span>{txText('Looking for:', 'Recherche :')} {user.relationshipIntention}</span>
          </div>

          <div>
            <span className="text-xs font-bold text-[#8A767E] block mb-1">{txText('About', 'À propos')}</span>
            <p className="text-xs text-[#5C454F] leading-relaxed bg-[#FAF4F0] p-3 rounded-2xl border border-[#E5D7CE]">
              {user.bio ||
                (isSimpleProfile
                  ? txText(
                      'This person has not completed full registration yet, so more details are not available.',
                      'Cette personne n’a pas encore terminé son inscription complète, donc plus de détails ne sont pas disponibles.'
                    )
                  : txText('No bio yet.', 'Pas encore de biographie.'))}
            </p>
          </div>

          {/* This user's services (visible to profile visitors) */}
          {userServices.length > 0 && (
            <div>
              <span className="text-xs font-bold text-[#8A767E] flex items-center gap-1.5 mb-1.5">
                <Wrench size={12} className="text-[#FF4A70]" />
                <span>{txText('Services', 'Services')} ({userServices.length})</span>
              </span>
              <div className="space-y-2.5">
                {userServices.map((svc) => {
                  const svcCfa = svc.priceCfa ?? (svc.priceSparks ? svc.priceSparks * 500 : undefined);
                  const rating = storage.getServiceRatingSummary(svc.id);
                  return (
                    <div key={svc.id} className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                      <div className="flex gap-3 items-start">
                        {svc.portfolioPhotos?.[0] && (
                          <button
                            type="button"
                            onClick={() =>
                              setViewingMomentMedia({
                                url: svc.portfolioPhotos[0],
                                type: 'image',
                                caption: svc.jobTitle
                              })
                            }
                            className="w-14 h-14 rounded-xl overflow-hidden border border-[#E5D7CE] shrink-0 cursor-pointer"
                          >
                            <img
                              src={svc.portfolioPhotos[0]}
                              alt={svc.jobTitle}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-extrabold text-[#2D151E] truncate">{svc.jobTitle}</span>
                              {svc.status === 'taken' && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0">
                                  {txText('Booked', 'Réservé')}
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-black text-[#FF4A70] shrink-0">
                              {svc.pricingMode === 'fixed' && svcCfa
                                ? formatMoney(svcCfa, me || user)
                                : txText('Per-request quote', 'Sur devis')}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#8A767E] truncate mt-0.5">
                            {svc.town}{svc.quarter ? ` • ${svc.quarter}` : ''}
                          </p>
                          <div className="flex items-center gap-2 flex-wrap mt-1">
                            <StarRatingDisplay rating={rating.average} count={rating.count} size={10} />
                            {svc.preferredEscrowPlan && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <ShieldCheck size={9} />
                                {txText('Escrow', 'Séquestre')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {svc.description?.trim() ? (
                        <p className="text-[11px] text-[#5C454F] leading-snug whitespace-pre-line">
                          {svc.description}
                        </p>
                      ) : null}
                      {(svc.portfolioPhotos.length > 1 || svc.portfolioVideos.length > 0) && (
                        <div className="flex gap-1.5 overflow-x-auto pt-0.5">
                          {svc.portfolioPhotos.slice(1, 5).map((photo, idx) => (
                            <button
                              key={`svc_p_${idx}`}
                              type="button"
                              onClick={() =>
                                setViewingMomentMedia({
                                  url: photo,
                                  type: 'image',
                                  caption: svc.jobTitle
                                })
                              }
                              className="w-12 h-12 rounded-lg overflow-hidden border border-[#E5D7CE] shrink-0 cursor-pointer"
                            >
                              <img src={photo} alt="" className="w-full h-full object-cover" />
                            </button>
                          ))}
                          {svc.portfolioVideos.slice(0, 2).map((video, idx) => (
                            <button
                              key={`svc_v_${idx}`}
                              type="button"
                              onClick={() =>
                                setViewingMomentMedia({
                                  url: video,
                                  type: 'video',
                                  caption: svc.jobTitle
                                })
                              }
                              className="relative w-12 h-12 rounded-lg overflow-hidden border border-[#E5D7CE] bg-black shrink-0 cursor-pointer"
                            >
                              <video src={video} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                                <Play size={12} className="fill-white" />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 24h Moments from Lifestyle */}
          {userMoments.length > 0 && (
            <div ref={momentsRef} className="scroll-mt-4">
              <span className="text-xs font-bold text-[#8A767E] block mb-1.5">
                {txText('24h Moments', 'Moments 24h')} ({userMoments.length})
              </span>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {userMoments.map((moment) => (
                  <button
                    key={moment.id}
                    type="button"
                    onClick={() =>
                      setViewingMomentMedia({
                        url: moment.mediaUrl,
                        type: moment.mediaType === 'video' || moment.mediaUrl.startsWith('data:video/') ? 'video' : 'image',
                        caption: moment.caption
                      })
                    }
                    className="relative shrink-0 w-20 h-28 rounded-2xl overflow-hidden border border-[#E5D7CE] cursor-pointer group"
                  >
                    {moment.mediaType === 'video' || moment.mediaUrl.startsWith('data:video/') ? (
                      <>
                        <video src={moment.mediaUrl} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center">
                            <Play size={14} className="fill-white" />
                          </span>
                        </span>
                      </>
                    ) : (
                      <img src={moment.mediaUrl} alt="24h Moment" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    )}
                    {moment.caption && (
                      <span className="absolute bottom-0 inset-x-0 px-1.5 py-1 text-[8px] font-semibold text-white bg-gradient-to-t from-black/75 to-transparent text-left line-clamp-2">
                        {moment.caption}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Permanent Registration Voice Note — centered */}
          <div className="space-y-1.5 flex flex-col items-center text-center">
            <div className="flex items-center justify-center flex-wrap gap-x-2 gap-y-1 text-xs">
              <span className="font-bold text-[#2D151E] flex items-center gap-1.5">
                <span>{txText('Permanent Voice Introduction', 'Introduction Vocale Permanente')}</span>
                <span className="text-emerald-600 text-[10px]">{txText('Verified ✓', 'Vérifiée ✓')}</span>
              </span>
              <span className="text-[10px] text-[#8A767E] flex items-center gap-1">
                <Lock size={10} /> {txText('Tamper-Proof', 'Inaltérable')}
              </span>
            </div>
            <div className="w-full max-w-md mx-auto">
              <AudioPlayer
                audioUrl={user.registrationVoiceUrl}
                duration={user.registrationVoiceDuration || 4}
                userName={user.displayName}
                isRegistrationVoice={true}
                seed={user.id}
              />
            </div>
          </div>

          {/* Interests */}
          {user.interests && user.interests.length > 0 && (
            <div>
              <span className="text-xs font-bold text-[#8A767E] block mb-1.5">{txText('Interests', 'Centres d’intérêt')}</span>
              <div className="flex flex-wrap gap-1.5">
                {user.interests.map(i => (
                  <span key={i} className="text-[11px] font-medium bg-[#FAF4F0] text-[#8A767E] px-3 py-1 rounded-full border border-[#E5D7CE]">
                    {i}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Media Gallery (Photos & Videos) */}
          <div ref={mediaRef} className="scroll-mt-4">
            <MediaGallery
              user={user}
              isEditable={false}
              onUpdateMedia={() => {}}
            />
          </div>
        </div>
      </div>

      {/* Full-screen 24h Moment viewer */}
      {viewingMomentMedia && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setViewingMomentMedia(null)}
        >
          <button
            type="button"
            onClick={() => setViewingMomentMedia(null)}
            aria-label={txText('Close', 'Fermer')}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer z-10"
          >
            <X size={18} />
          </button>
          {viewingMomentMedia.type === 'video' ? (
            <video
              src={viewingMomentMedia.url}
              controls
              autoPlay
              playsInline
              className="max-w-full max-h-[82vh] rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <img
              src={viewingMomentMedia.url}
              alt="24h Moment"
              className="max-w-full max-h-[82vh] object-contain rounded-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          )}
          {viewingMomentMedia.caption && (
            <p className="mt-3 text-xs text-white/90 text-center max-w-sm">{viewingMomentMedia.caption}</p>
          )}
        </div>
      )}
    </div>
  );
};
