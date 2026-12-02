import React, { useEffect } from 'react';
import { UserProfile } from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { AudioPlayer } from './AudioPlayer';
import { MediaGallery } from './MediaGallery';
import { MapPin, ShieldCheck, X, Heart, Gift, Flag, Lock, ArrowLeft, Crown } from 'lucide-react';

interface ProfileDetailModalProps {
  user: UserProfile;
  onClose: () => void;
  onLike?: () => void;
  onGift?: () => void;
  onReport?: () => void;
}

export const ProfileDetailModal: React.FC<ProfileDetailModalProps> = ({
  user,
  onClose,
  onLike,
  onGift,
  onReport
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  useEffect(() => {
    const me = storage.getCurrentUser();
    if (me?.id && user?.id && me.id !== user.id) {
      storage.recordProfileView(me.id, user.id);
    }
  }, [user.id]);

  const isKycVerified = user.kycStatus === 'approved' || user.isVerified;
  const isVip = storage.hasVipAccess(user);
  const isGoldBadge = user.kycBadgeTier === 'gold' || isVip;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl w-full max-w-md my-6 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Photo header */}
        <div className="relative h-72 w-full bg-[#FAF4F0]">
          <img src={user.profilePicture} alt={user.displayName} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40" />

          {/* Prominent Back Button */}
          <button
            type="button"
            id="profile-back-btn"
            onClick={onClose}
            className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-white flex items-center gap-1.5 border border-white/20 text-xs font-bold shadow-lg transition active:scale-95 group cursor-pointer"
          >
            <ArrowLeft size={15} className="group-hover:-translate-x-0.5 transition-transform text-[#FF4A70]" />
            <span>{txText('Back', 'Retour')}</span>
          </button>

          {/* Close Icon Button */}
          <button
            type="button"
            id="profile-close-btn"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md text-white flex items-center justify-center border border-white/20 transition active:scale-95 cursor-pointer"
            title={txText('Close', 'Fermer')}
          >
            <X size={16} />
          </button>

          <div className="absolute bottom-4 left-4 right-4">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-2xl font-black text-white">{user.displayName}, {user.age}</h2>
              {isKycVerified && (
                <span
                  title={isGoldBadge ? txText('Gold Verified KYC', 'KYC Vérifié Or') : txText('Blue Verified KYC', 'KYC Vérifié Bleu')}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isGoldBadge
                      ? 'bg-amber-400/95 text-[#2D151E]'
                      : 'bg-sky-500/95 text-white'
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
              <div className="text-[11px] font-bold text-white/80 mt-0.5">@{user.username}</div>
            )}
            <div className="flex items-center gap-1 text-xs text-white/90 mt-1">
              <MapPin size={12} className="text-[#FF4A70]" />
              <span>{user.town}</span>
              {user.neighborhood && <span>· {user.neighborhood}</span>}
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4">
          <div className="inline-flex items-center gap-1 bg-[#FAF4F0] border border-[#FF4A70]/20 text-[#FF4A70] text-xs font-semibold px-3 py-1 rounded-full">
            <span>{txText('Looking for:', 'Recherche :')} {user.relationshipIntention}</span>
          </div>

          <div>
            <span className="text-xs font-bold text-[#8A767E] block mb-1">{txText('About', 'À propos')}</span>
            <p className="text-xs text-[#5C454F] leading-relaxed bg-[#FAF4F0] p-3 rounded-2xl border border-[#E5D7CE]">
              {user.bio}
            </p>
          </div>

          {/* Permanent Registration Voice Note */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#2D151E] flex items-center gap-1.5">
                <span>{txText('Permanent Voice Introduction', 'Introduction Vocale Permanente')}</span>
                <span className="text-emerald-600 text-[10px]">{txText('Verified ✓', 'Vérifiée ✓')}</span>
              </span>
              <span className="text-[10px] text-[#8A767E] flex items-center gap-1">
                <Lock size={10} /> {txText('Tamper-Proof', 'Inaltérable')}
              </span>
            </div>
            <AudioPlayer
              audioUrl={user.registrationVoiceUrl}
              duration={user.registrationVoiceDuration || 4}
              userName={user.displayName}
              isRegistrationVoice={true}
              seed={user.id}
            />
          </div>

          {/* Interests */}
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

          {/* Media Gallery (Photos & Videos) */}
          <MediaGallery 
            user={user} 
            isEditable={false} 
            onUpdateMedia={() => {}} 
          />

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2 border-t border-[#EFE3DB]">
            {onGift && (
              <button
                type="button"
                onClick={onGift}
                className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#FF4A70] font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Gift size={14} />
                <span>{txText('Send Gift', 'Offrir un Cadeau')}</span>
              </button>
            )}

            {onReport && (
              <button
                type="button"
                onClick={onReport}
                className="p-2.5 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE] transition cursor-pointer"
                title={txText('Report User', 'Signaler')}
              >
                <Flag size={15} />
              </button>
            )}

            {onLike && (
              <button
                type="button"
                onClick={onLike}
                className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-rose-500/20 transition cursor-pointer"
              >
                <Heart size={14} className="fill-current" />
                <span>{txText('Like Profile', 'Aimer le Profil')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
