import React, { useState } from 'react';
import { UserProfile } from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { 
  Crown, 
  Sparkles, 
  Copy, 
  Check, 
  Share2, 
  Zap, 
  Eye, 
  Infinity as InfinityIcon, 
  Mic, 
  Calendar, 
  X
} from 'lucide-react';

interface ReferralPromoModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  onClose: () => void;
  onNavigateToProfile?: () => void;
}

export const ReferralPromoModal: React.FC<ReferralPromoModalProps> = ({
  isOpen,
  currentUser,
  onClose
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const isVip = storage.hasVipAccess(currentUser);
  const referralCode = currentUser.referralCode || `JUDMI${currentUser.id.slice(-4).toUpperCase()}`;
  const inviteLink = `https://judmi.app/join?ref=${referralCode}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShare = async () => {
    const shareText = isFr
      ? `Salut ! Rejoins-moi sur Judmi — rencontres vocales, trajets & communauté. Utilise mon code "${referralCode}" : ${inviteLink}`
      : `Hey! Join me on Judmi — the verified voice dating, travel & community app. Use my code "${referralCode}" to connect with local singles and friends: ${inviteLink}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: txText('Join Judmi', 'Rejoindre Judmi'),
          text: shareText,
          url: inviteLink
        });
      } catch {
        handleCopyLink();
      }
    } else {
      handleCopyLink();
    }
  };

  const premiumServices = [
    {
      icon: <Crown className="text-amber-400" size={18} />,
      title: txText('Golden VIP Badge & Profile Crown', 'Badge VIP Doré & Couronne'),
      desc: txText(
        'Exclusive verified golden badge on your profile so everyone knows you are a VIP member.',
        'Badge doré exclusif sur votre profil indiquant votre statut VIP.'
      )
    },
    {
      icon: <InfinityIcon className="text-amber-400" size={18} />,
      title: txText('Unlimited Discover Swipes', 'Découverte Illimitée'),
      desc: txText(
        'Browse, match, and like as many profiles as you want with zero daily limits.',
        'Parcourez et aimez autant de profils que vous le souhaitez sans limite quotidienne.'
      )
    },
    {
      icon: <Eye className="text-amber-400" size={18} />,
      title: txText('See Who Liked You', 'Voir Qui Vous A Aimé'),
      desc: txText(
        'View all people who tapped like on your profile and match with them instantly.',
        'Consultez les personnes qui ont aimé votre profil et matchez instantanément.'
      )
    },
    {
      icon: <Zap className="text-amber-400" size={18} />,
      title: txText('Top Priority Feed Visibility', 'Visibilité Prioritaire'),
      desc: txText(
        'Your profile and Link Up posts get boosted to the top of Discover and city feeds.',
        'Votre profil et vos annonces Link Up apparaissent en tête de file.'
      )
    },
    {
      icon: <Mic className="text-amber-400" size={18} />,
      title: txText('Unlimited Voice Messaging', 'Messages Vocaux Illimités'),
      desc: txText(
        'Send high-definition voice notes and audio replies without message throttling.',
        'Envoyez des notes vocales haute qualité et des réponses audio sans restriction.'
      )
    },
    {
      icon: <Calendar className="text-amber-400" size={18} />,
      title: txText('VIP Event Gatherings & Hangouts', 'Événements & Sorties VIP'),
      desc: txText(
        'Access exclusive local gatherings, event group chats, and real-world meetups.',
        'Accédez aux rassemblements locaux, discussions d’événements et rencontres.'
      )
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl max-h-[92vh] flex flex-col relative overflow-hidden">
        {/* Glow ambient decoration */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-[#FF874F]/15 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-44 h-44 bg-[#FF4A70]/10 rounded-full blur-3xl -ml-10 -mb-10 pointer-events-none" />

        {/* Header with Close */}
        <div className="flex items-start justify-between relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white flex items-center justify-center font-black shadow-lg shadow-rose-500/25 shrink-0">
              <Crown size={22} className="fill-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black tracking-wider uppercase bg-[#FAF4F0] text-[#FF4A70] border border-[#FF4A70]/30 px-2 py-0.5 rounded-full">
                  {isVip ? txText('VIP Active', 'VIP Actif') : txText('Special Offer', 'Offre Spéciale')}
                </span>
              </div>
              <h3 className="text-lg font-black text-[#2D151E] mt-0.5">
                {isVip ? txText('Your Premium VIP Is Active! 👑', 'Votre VIP Premium est Actif ! 👑') : txText('Get Free Premium VIP! 👑', 'Obtenez le VIP Gratuit ! 👑')}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title={txText('Close', 'Fermer')}
            className="p-2 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE] transition shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="space-y-4 overflow-y-auto pr-1 flex-1 relative z-10">
          {/* Promo Explainer Card */}
          <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-3.5 space-y-2">
            <p className="text-xs text-[#5C454F] leading-relaxed font-medium">
              {isFr ? (
                <>
                  Invitez vos amis sur <strong className="text-[#2D151E]">Judmi</strong> ou terminez votre inscription complète pour{' '}
                  <strong className="text-[#FF4A70]">débloquer 100% du service VIP Premium gratuitement</strong> (valeur 5 000 CFA / mois) !
                </>
              ) : (
                <>
                  Invite your friends to <strong className="text-[#2D151E]">Judmi</strong> or complete Full Registration so your account{' '}
                  <strong className="text-[#FF4A70]">instantly unlocks 100% Free Premium VIP Service</strong> (Worth 5,000 CFA / month)!
                </>
              )}
            </p>

            {/* Referral Code Box */}
            <div className="bg-white border border-[#E5D7CE] rounded-xl p-2.5 flex items-center justify-between gap-2 mt-2 shadow-2xs">
              <div className="min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#8A767E] block">
                  {txText('Your Personal Invite Code', 'Votre Code de Parrainage')}
                </span>
                <span className="text-sm font-mono font-extrabold text-[#FF4A70] tracking-wider">
                  {referralCode}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="py-1.5 px-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-bold text-xs flex items-center gap-1 transition active:scale-95 shadow cursor-pointer"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? txText('Copied', 'Copié') : txText('Copy', 'Copier')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="py-1.5 px-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] font-semibold text-xs border border-[#E5D7CE] flex items-center gap-1 transition active:scale-95 cursor-pointer"
                  title={txText('Share Invite', 'Partager l’invitation')}
                >
                  <Share2 size={12} />
                </button>
              </div>
            </div>
          </div>

          {/* Premium Services List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#2D151E] flex items-center gap-1.5">
                <Sparkles size={13} className="text-[#FF4A70]" />
                <span>{txText('Premium Services You Will Receive:', 'Avantages Premium Inclus :')}</span>
              </h4>
              <span className="text-[10px] font-bold text-[#FF4A70]">{txText('All Included', 'Tout Inclus')}</span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {premiumServices.map((service, idx) => (
                <div 
                  key={idx}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 flex items-start gap-3 hover:border-[#FF4A70]/40 transition"
                >
                  <div className="w-8 h-8 rounded-xl bg-white border border-[#E5D7CE] flex items-center justify-center shrink-0 mt-0.5 text-[#FF4A70]">
                    {service.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h5 className="text-xs font-bold text-[#2D151E] flex items-center justify-between gap-2">
                      <span>{service.title}</span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200 shrink-0">
                        {txText('FREE', 'GRATUIT')}
                      </span>
                    </h5>
                    <p className="text-[11px] text-[#8A767E] leading-normal mt-0.5">
                      {service.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-2 border-t border-[#EFE3DB] flex items-center gap-2 relative z-10">
          <button
            type="button"
            onClick={() => {
              handleShare();
              onClose();
            }}
            className="flex-1 py-3 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md shadow-rose-500/25 transition active:scale-95 cursor-pointer"
          >
            <Share2 size={15} />
            <span>{txText('Share Invite & Unlock VIP', 'Partager & Débloquer VIP')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="py-3 px-4 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#8A767E] hover:text-[#2D151E] font-bold text-xs border border-[#E5D7CE] transition active:scale-95 cursor-pointer"
          >
            <span>{txText('Explore App', 'Explorer')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
