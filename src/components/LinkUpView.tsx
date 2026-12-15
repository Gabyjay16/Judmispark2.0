import React, { useState } from 'react';
import { 
  UserProfile, 
  LinkUpPost, 
  TownLocation 
} from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { 
  Zap, 
  MapPin, 
  Clock, 
  Plus, 
  Filter, 
  User, 
  EyeOff, 
  MessageSquare, 
  SlidersHorizontal,
  X,
  RotateCcw,
  Check,
  Sparkles,
  Trash2,
  AlertTriangle
} from 'lucide-react';

interface LinkUpViewProps {
  currentUser: UserProfile;
  onOpenChatWithUser: (targetUserId: string, initialMessage?: string) => void;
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

type GenderFilter = 'all' | 'female' | 'male' | 'non-binary';

export const LinkUpView: React.FC<LinkUpViewProps> = ({
  currentUser,
  onOpenChatWithUser
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const hasVip = storage.hasVipAccess(currentUser);

  const [activeSubTab, setActiveSubTab] = useState<'all' | 'mine'>('all');
  const [selectedTown, setSelectedTown] = useState<TownLocation | 'All'>('All');
  const [selectedGender, setSelectedGender] = useState<GenderFilter>('all');
  const [minAge, setMinAge] = useState<number>(18);
  const [maxAge, setMaxAge] = useState<number>(99);
  
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [postToDelete, setPostToDelete] = useState<LinkUpPost | null>(null);
  const [postedToast, setPostedToast] = useState<string | null>(null);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [limitError, setLimitError] = useState<string | null>(null);
  
  const [newPost, setNewPost] = useState({
    town: currentUser.town,
    area: '',
    venue: '',
    availability: 'Tonight' as const,
    time: '7:30 PM',
    message: '',
    isAnonymous: false,
    useSpotlight: hasVip
  });

  const allPosts = storage.getLinkUps();
  const myPosts = allPosts.filter(p => p.userId === currentUser.id);
  const myPostsCount = myPosts.length;
  const dailyCreatedCount = storage.getDailyCreatedCount(currentUser.id, 'linkup');
  const dailyLimit = hasVip ? 10 : 5;

  // Active filters count
  const activeFiltersCount = 
    (selectedTown !== 'All' ? 1 : 0) + 
    (selectedGender !== 'all' ? 1 : 0) + 
    (minAge > 18 || maxAge < 99 ? 1 : 0);

  const handleResetFilters = () => {
    setSelectedTown('All');
    setSelectedGender('all');
    setMinAge(18);
    setMaxAge(99);
  };

  const handleDeletePost = (postId: string) => {
    storage.deleteLinkUp(postId);
    setPostToDelete(null);
    setPostedToast(txText('Link Up deleted successfully', 'Sortie supprimée avec succès'));
    setTimeout(() => {
      setPostedToast(null);
    }, 2000);
  };

  // Filter & sort posts (active 3h Spotlight posts pinned first)
  const filteredPosts = allPosts
    .filter(p => {
      if (p.status === 'expired') return false;
      if (selectedTown !== 'All' && p.town !== selectedTown) return false;
      if (selectedGender !== 'all') {
        const gender = p.userGender || (p.userId === currentUser.id ? currentUser.gender : undefined);
        if (gender && gender !== selectedGender) return false;
      }
      const age = p.userAge || (p.userId === currentUser.id ? currentUser.age : 24);
      if (age < minAge || age > maxAge) return false;
      return true;
    })
    .sort((a, b) => {
      const aSpot = a.spotlightUntil && new Date(a.spotlightUntil).getTime() > Date.now() ? 1 : 0;
      const bSpot = b.spotlightUntil && new Date(b.spotlightUntil).getTime() > Date.now() ? 1 : 0;
      if (aSpot !== bSpot) return bSpot - aSpot;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const handleCreateLinkUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPost.message.trim()) return;

    if (dailyCreatedCount >= dailyLimit) {
      setLimitError(
        txText(
          `Daily limit reached (${dailyLimit}/day). ${hasVip ? 'Try again tomorrow.' : 'Upgrade to VIP for 10/day + 3h Spotlight!'}`,
          `Limite quotidienne atteinte (${dailyLimit}/jour). ${hasVip ? 'Réessayez demain.' : 'Passez au VIP pour 10/jour + projecteur 3h !'}`
        )
      );
      return;
    }
    setLimitError(null);

    const created = new Date();
    const expires = new Date(created.getTime() + 24 * 3600 * 1000); // 24 hours exact
    const spotlightUntil = hasVip && newPost.useSpotlight
      ? new Date(created.getTime() + 3 * 3600 * 1000).toISOString()
      : undefined;
    const newPostId = `link_${Date.now()}`;

    const post: LinkUpPost = {
      id: newPostId,
      userId: currentUser.id,
      userDisplayName: newPost.isAnonymous ? txText('Anonymous Member', 'Membre Anonyme') : currentUser.displayName,
      userPhoto: newPost.isAnonymous ? '' : currentUser.profilePicture,
      userAge: currentUser.age,
      userGender: currentUser.gender,
      isAnonymous: newPost.isAnonymous,
      town: newPost.town,
      area: newPost.area.trim() || undefined,
      venue: newPost.venue.trim() || undefined,
      availability: newPost.availability,
      time: newPost.time || 'Tonight',
      message: newPost.message.trim(),
      spotlightUntil,
      createdAt: created.toISOString(),
      expiresAt: expires.toISOString(),
      replyCount: 0,
      status: 'active'
    };

    storage.setLinkUps([post, ...allPosts]);
    setIsCreateModalOpen(false);
    setNewPost({
      town: currentUser.town,
      area: '',
      venue: '',
      availability: 'Tonight',
      time: '7:30 PM',
      message: '',
      isAnonymous: false,
      useSpotlight: hasVip
    });

    if (selectedTown !== 'All' && selectedTown !== post.town) {
      setSelectedTown('All');
    }

    setPostedToast(
      spotlightUntil
        ? txText('Link Up Posted + 3h Spotlight Active!', 'Sortie publiée + Mise en avant 3h !')
        : txText('Link Up Posted!', 'Sortie publiée !')
    );
    setHighlightedPostId(newPostId);

    setTimeout(() => {
      const el = document.getElementById(`post-${newPostId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);

    setTimeout(() => setHighlightedPostId(null), 1600);
    setTimeout(() => setPostedToast(null), 2200);
  };

  const calculateHoursRemaining = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - Date.now();
    if (diff <= 0) return txText('Expired', 'Expiré');
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return txText(`${hours}h ${mins}m left`, `${hours}h ${mins}m restantes`);
  };

  const formatGenderDisplay = (gender?: string) => {
    if (!gender) return txText('Member', 'Membre');
    if (gender === 'female') return txText('♀ Female', '♀ Femme');
    if (gender === 'male') return txText('♂ Male', '♂ Homme');
    return gender === 'non-binary' ? txText('Non-binary', 'Non-binaire') : gender.charAt(0).toUpperCase() + gender.slice(1);
  };

  const formatAvailability = (avail: string) => {
    if (avail === 'Tonight') return txText('Tonight', 'Ce soir');
    if (avail === 'Today') return txText('Today', 'Aujourd’hui');
    if (avail === 'Right Now') return txText('Right Now', 'Tout de suite');
    if (avail === 'This Afternoon') return txText('This Afternoon', 'Cet après-midi');
    return avail;
  };

  return (
    <div id="linkup-page-view" className="max-w-md mx-auto w-full px-4 pb-24 relative">
      {/* Posted Toast Confirmation Banner */}
      {postedToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] bg-neutral-900/95 border border-amber-500/60 text-white text-xs font-bold px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 backdrop-blur-md animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="w-5 h-5 rounded-full bg-emerald-500 text-neutral-950 flex items-center justify-center font-black shrink-0">
            <Check size={13} />
          </div>
          <span className="text-amber-300">{postedToast}</span>
        </div>
      )}

      {/* STICKY HEADER & FILTERS BAR (Fixed when scrolling) */}
      <div className="sticky top-14 z-30 bg-[#FAF4F0]/95 backdrop-blur-md pt-2.5 pb-2.5 -mx-4 px-4 border-b border-[#EFE3DB] shadow-xs space-y-2.5">
        {/* Header Title & Actions */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-[#2D151E] flex items-center gap-2">
              <span className="text-[#FF4A70]">⚡</span>
              <span>Link Up</span>
            </h2>
            <p className="text-xs text-[#8A767E] mt-0.5">
              {txText('Real-time daily meetups • Auto-expires in 24 hours', 'Rencontres du jour en temps réel • Expire après 24 h')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Filter Button */}
            {activeSubTab === 'all' && (
              <button
                type="button"
                id="linkup-filter-button"
                onClick={() => setIsFilterModalOpen(true)}
                className={`py-2 px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                  activeFiltersCount > 0
                    ? 'bg-[#FF4A70]/15 border-[#FF4A70]/30 text-[#FF4A70]'
                    : 'bg-white border-[#E5D7CE] text-[#2D151E] hover:border-[#FF4A70]'
                }`}
              >
                <SlidersHorizontal size={14} />
                <span>{txText('Filters', 'Filtres')}</span>
                {activeFiltersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-[#FF4A70] text-white text-[10px] font-black flex items-center justify-center">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
            )}

            {/* Post Button */}
            <button
              id="create-linkup-btn"
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="py-2 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs flex items-center gap-1.5 shadow-md shadow-rose-500/20 transition hover:opacity-95 active:scale-95 cursor-pointer"
            >
              <Plus size={15} />
              <span>{txText('Post Link Up', 'Publier Link Up')}</span>
            </button>
          </div>
        </div>

        {/* SUB-NAVIGATION: All Link Ups vs My Link Ups */}
        <div className="flex items-center gap-2 bg-white border border-[#EFE3DB] p-1 rounded-full shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveSubTab('all')}
            className={`flex-1 py-2 px-3 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeSubTab === 'all'
                ? 'bg-[#2D151E] text-white shadow-xs'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <Zap size={14} className={activeSubTab === 'all' ? 'fill-white' : ''} />
            <span>{txText('All Link Ups', 'Tous les Link Ups')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('mine')}
            className={`flex-1 py-2 px-3 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer relative ${
              activeSubTab === 'mine'
                ? 'bg-[#2D151E] text-white shadow-xs'
                : 'text-[#8A767E] hover:text-[#2D151E]'
            }`}
          >
            <User size={14} />
            <span>{txText('My Link Ups', 'Mes Link Ups')}</span>
            {myPostsCount > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                activeSubTab === 'mine'
                  ? 'bg-[#FF4A70] text-white'
                  : 'bg-[#FF4A70]/15 text-[#FF4A70]'
              }`}>
                {myPostsCount}
              </span>
            )}
          </button>
        </div>

        {/* Active Filter Indicators if Town, Gender or Age is set */}
        {activeSubTab === 'all' && activeFiltersCount > 0 && (
          <div className="flex items-center justify-between bg-white border border-[#EFE3DB] px-3.5 py-1.5 rounded-full text-xs shadow-2xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[#8A767E] text-[10px]">{txText('Filtered:', 'Filtré :')}</span>
              {selectedTown !== 'All' && (
                <span className="px-2 py-0.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[10px] font-bold flex items-center gap-0.5">
                  <MapPin size={10} />
                  <span>{selectedTown}</span>
                </span>
              )}
              {selectedGender !== 'all' && (
                <span className="px-2 py-0.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[10px] font-bold">
                  {selectedGender === 'female' ? txText('♀ Women', '♀ Femmes') : selectedGender === 'male' ? txText('♂ Men', '♂ Hommes') : txText('Non-binary', 'Non-binaire')}
                </span>
              )}
              {(minAge > 18 || maxAge < 99) && (
                <span className="px-2 py-0.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[10px] font-bold">
                  {txText('Age:', 'Âge :')} {minAge} - {maxAge === 99 ? '99+' : maxAge}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-[10px] text-[#8A767E] hover:text-[#FF4A70] flex items-center gap-1 font-semibold transition cursor-pointer"
            >
              <RotateCcw size={10} />
              <span>{txText('Reset', 'Réinitialiser')}</span>
            </button>
          </div>
        )}
      </div>

      {/* ALL LINK UPS VIEW */}
      {activeSubTab === 'all' && (
        <div className="pt-2.5">
          {/* Posts List */}
          <div className="space-y-3">
            {filteredPosts.length === 0 ? (
              <div className="p-8 rounded-3xl bg-white border border-[#EFE3DB] text-center space-y-3 shadow-2xs">
                <div className="w-12 h-12 rounded-2xl bg-[#FAF4F0] text-[#FF4A70] flex items-center justify-center mx-auto border border-[#E5D7CE]">
                  <Zap size={24} />
                </div>
                <h3 className="text-sm font-bold text-[#2D151E]">
                  {txText('No Link Ups matching your filters', 'Aucun Link Up ne correspond à vos filtres')}
                </h3>
                <p className="text-xs text-[#8A767E] max-w-xs mx-auto">
                  {txText(
                    'Try adjusting your town, age, or gender filters, or be the first to post a Link Up!',
                    'Essayez d’ajuster la ville, l’âge ou le genre, ou soyez le premier à publier un Link Up !'
                  )}
                </p>
                <div className="flex items-center justify-center gap-2 pt-2">
                  {activeFiltersCount > 0 && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="py-2 px-4 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-xs font-semibold text-[#2D151E] border border-[#E5D7CE] transition cursor-pointer"
                    >
                      {txText('Clear Filters', 'Effacer les filtres')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(true)}
                    className="py-2 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-bold shadow-md shadow-rose-500/20 transition cursor-pointer"
                  >
                    {txText('Create a Link Up', 'Créer un Link Up')}
                  </button>
                </div>
              </div>
            ) : (
              filteredPosts.map(post => {
                const isHighlighted = highlightedPostId === post.id;
                const isMyPost = post.userId === currentUser.id;

                return (
                  <div
                    id={`post-${post.id}`}
                    key={post.id}
                    className={`bg-white border rounded-3xl p-4 space-y-3 shadow-sm transition-all duration-300 relative ${
                      isHighlighted 
                        ? 'ring-2 ring-[#FF4A70] border-[#FF4A70] bg-[#FFF9F5]' 
                        : 'border-[#EFE3DB] hover:border-[#E5D7CE]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {post.isAnonymous ? (
                          <div className="w-10 h-10 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-center text-[#FF4A70] shrink-0">
                            <EyeOff size={18} />
                          </div>
                        ) : (
                          <img 
                            src={post.userPhoto || currentUser.profilePicture} 
                            alt={post.userDisplayName} 
                            className="w-10 h-10 rounded-2xl object-cover border border-[#FF4A70]/30 shrink-0 shadow-xs"
                          />
                        )}

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-[#2D151E] truncate">
                              {post.userDisplayName}
                            </h4>
                            {isMyPost && (
                              <span className="text-[9px] font-bold text-[#FF4A70] bg-[#FF4A70]/10 border border-[#FF4A70]/25 px-1.5 py-0.2 rounded-full">
                                {txText('You', 'Vous')}
                              </span>
                            )}
                            {isHighlighted && (
                              <span className="text-[9px] font-black text-white bg-gradient-to-r from-[#F73B66] to-[#FF874F] px-2 py-0.5 rounded-full shadow-xs flex items-center gap-1 animate-pulse">
                                <Sparkles size={10} />
                                <span>{txText('Just Posted!', 'Nouveau !')}</span>
                              </span>
                            )}
                          </div>

                          {/* Metadata tags: Gender, Age & Location */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[10px] font-semibold text-[#8A767E] bg-[#FAF4F0] px-2 py-0.5 rounded-full border border-[#E5D7CE] flex items-center gap-1">
                              <span>{formatGenderDisplay(post.userGender)}</span>
                            </span>

                            <span className="text-[10px] font-semibold text-[#8A767E] bg-[#FAF4F0] px-2 py-0.5 rounded-full border border-[#E5D7CE]">
                              {post.userAge ? `${post.userAge} ${txText('yrs', 'ans')}` : txText('24 yrs', '24 ans')}
                            </span>

                            <span className="text-[10px] font-bold text-[#FF4A70] bg-[#FF4A70]/10 px-2 py-0.5 rounded-full border border-[#FF4A70]/20 flex items-center gap-0.5">
                              <MapPin size={10} className="text-[#FF4A70]" />
                              <span>{post.town}{post.area ? ` · ${post.area}` : ''}</span>
                            </span>
                            {post.spotlightUntil && new Date(post.spotlightUntil).getTime() > Date.now() && (
                              <span className="text-[10px] font-black text-amber-700 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                <Sparkles size={9} />
                                <span>{txText('Spotlight', 'En vedette')}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Expiration badge */}
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-[#8A767E] bg-[#FAF4F0] px-2.5 py-1 rounded-full border border-[#E5D7CE] shrink-0">
                        <Clock size={11} className="text-[#FF4A70]" />
                        <span>{calculateHoursRemaining(post.expiresAt)}</span>
                      </div>
                    </div>

                    {/* Message & Venue */}
                    <div className="bg-[#FAF4F0] p-3.5 rounded-2xl border border-[#EFE3DB] space-y-1.5">
                      <p className="text-xs text-[#2D151E] leading-relaxed font-medium">
                        "{post.message}"
                      </p>
                      {post.venue && (
                        <p className="text-[11px] font-semibold text-[#8A767E]">
                          {txText('Venue:', 'Lieu :')} <span className="text-[#2D151E]">{post.venue}</span>
                        </p>
                      )}
                    </div>

                    {/* Footer details & Action */}
                    <div className="flex items-center justify-between pt-0.5 text-xs text-[#8A767E]">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-[#8A767E]">
                          {txText('Available:', 'Disponible :')} <strong className="text-[#2D151E] font-semibold">{formatAvailability(post.availability)}</strong> ({post.time})
                        </span>
                      </div>

                      {isMyPost ? (
                        <button
                          type="button"
                          onClick={() => setPostToDelete(post)}
                          className="py-1.5 px-3 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                          title={txText('Delete My Link Up', 'Supprimer mon Link Up')}
                        >
                          <Trash2 size={13} />
                          <span>{txText('Delete', 'Supprimer')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenChatWithUser(
                              post.userId,
                              txText(
                                `Hey! I'm in for your Link Up in ${post.town}${post.venue ? ` at ${post.venue}` : ''}: "${post.message}"`,
                                `Salut ! Je suis partant(e) pour ton Link Up à ${post.town}${post.venue ? ` (${post.venue})` : ''} : « ${post.message} »`
                              )
                            )
                          }
                          className="py-1.5 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs flex items-center gap-1.5 transition active:scale-95 shadow-md shadow-rose-500/20 cursor-pointer"
                        >
                          <MessageSquare size={13} />
                          <span>{txText("I'm In", 'Je participe')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MY LINK UPS VIEW */}
      {activeSubTab === 'mine' && (
        <div className="space-y-3">
          {myPosts.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white border border-[#EFE3DB] text-center space-y-3 shadow-2xs">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF4F0] text-[#FF4A70] flex items-center justify-center mx-auto border border-[#E5D7CE]">
                <User size={24} />
              </div>
              <h3 className="text-sm font-bold text-[#2D151E]">
                {txText("You Haven't Posted Any Link Ups", 'Vous n’avez publié aucun Link Up')}
              </h3>
              <p className="text-xs text-[#8A767E] max-w-xs mx-auto">
                {txText(
                  'Need someone to grab coffee, hang out tonight, or share drinks nearby? Post a Link Up now!',
                  'Envie d’un café, d’une sortie ce soir ou d’un verre à proximité ? Publiez un Link Up maintenant !'
                )}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(true)}
                  className="py-2.5 px-4 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-bold shadow-md shadow-rose-500/20 transition cursor-pointer"
                >
                  {txText('Post Your First Link Up', 'Publier votre premier Link Up')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-[#8A767E]">
                  {txText(`Your Posts (${myPosts.length})`, `Vos publications (${myPosts.length})`)}
                </span>
                <span className="text-[11px] text-[#FF4A70] font-semibold">
                  {txText('Auto-expires after 24h', 'Expire automatiquement après 24 h')}
                </span>
              </div>

              {myPosts.map(post => {
                const isExpired = post.status === 'expired' || new Date(post.expiresAt).getTime() <= Date.now();

                return (
                  <div
                    key={post.id}
                    className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-sm"
                  >
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {post.isAnonymous ? (
                          <div className="w-8 h-8 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-center text-[#FF4A70]">
                            <EyeOff size={15} />
                          </div>
                        ) : (
                          <img 
                            src={currentUser.profilePicture} 
                            alt={currentUser.displayName} 
                            className="w-8 h-8 rounded-xl object-cover border border-[#FF4A70]/30 shadow-xs"
                          />
                        )}

                        <div>
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-bold text-[#2D151E]">
                              {post.isAnonymous ? txText('Anonymous Post', 'Publication anonyme') : currentUser.displayName}
                            </h4>
                            <span className="text-[9px] font-bold text-[#FF4A70] bg-[#FF4A70]/10 px-1.5 py-0.2 rounded border border-[#FF4A70]/20">
                              {txText('You', 'Vous')}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-[#8A767E] mt-0.5">
                            <span className="text-[#FF4A70] font-semibold">📍 {post.town}</span>
                            <span>•</span>
                            <span>{formatAvailability(post.availability)} ({post.time})</span>
                          </div>
                        </div>
                      </div>

                      {/* Status badge */}
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        isExpired 
                          ? 'bg-[#FAF4F0] text-[#8A767E] border-[#E5D7CE]' 
                          : 'bg-emerald-50 text-emerald-600 border-emerald-200'
                      }`}>
                        {isExpired ? txText('Expired', 'Expiré') : calculateHoursRemaining(post.expiresAt)}
                      </span>
                    </div>

                    {/* Content */}
                    <div className="bg-[#FAF4F0] p-3.5 rounded-2xl border border-[#EFE3DB]">
                      <p className="text-xs text-[#2D151E] leading-relaxed font-medium">
                        "{post.message}"
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-between pt-1 border-t border-[#EFE3DB]">
                      <span className="text-[11px] text-[#8A767E]">
                        {txText('Posted', 'Publié')} {new Date(post.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>

                      <button
                        type="button"
                        onClick={() => setPostToDelete(post)}
                        className="py-1.5 px-3 rounded-full bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>{txText('Delete Link Up', 'Supprimer')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {postToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 text-rose-500 flex items-center justify-center shrink-0">
                <Trash2 size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#2D151E]">{txText('Delete Link Up?', 'Supprimer ce Link Up ?')}</h3>
                <p className="text-[11px] text-[#8A767E]">{txText('This post will be permanently removed.', 'Cette publication sera définitivement supprimée.')}</p>
              </div>
            </div>

            <div className="bg-[#FAF4F0] p-3 rounded-2xl border border-[#EFE3DB] text-xs text-[#2D151E] italic">
              "{postToDelete.message}"
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPostToDelete(null)}
                className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] text-xs font-bold transition cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={() => handleDeletePost(postToDelete.id)}
                className="flex-1 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-rose-600/25 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>{txText('Delete', 'Supprimer')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAILED FILTER MODAL (Town, Age, Gender) */}
      {isFilterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-[#FF4A70]/10 text-[#FF4A70] flex items-center justify-center">
                  <SlidersHorizontal size={15} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#2D151E]">{txText('Filter Link Ups', 'Filtrer les Link Ups')}</h3>
                  <p className="text-[10px] text-[#8A767E]">{txText('Find companions by location, gender & age', 'Trouvez des compagnons par ville, genre et âge')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="w-7 h-7 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] flex items-center justify-center transition cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {/* 1. Town Filter */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#2D151E] flex items-center gap-1">
                <MapPin size={13} className="text-[#FF4A70]" />
                <span>{txText('Town / City', 'Ville')}</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5 max-h-32 overflow-y-auto no-scrollbar p-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedTown('All')}
                  className={`py-1.5 px-2 rounded-xl text-xs font-semibold transition text-center cursor-pointer ${
                    selectedTown === 'All'
                      ? 'bg-[#FF4A70] text-white font-bold shadow-2xs'
                      : 'bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE]'
                  }`}
                >
                  {txText('All Towns', 'Toutes')}
                </button>
                {CAMEROON_TOWNS.map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedTown(t)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold transition text-center truncate cursor-pointer ${
                      selectedTown === t
                        ? 'bg-[#FF4A70] text-white font-bold shadow-2xs'
                        : 'bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Gender Filter */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#2D151E] flex items-center gap-1">
                <User size={13} className="text-[#FF4A70]" />
                <span>{txText('Poster Gender', 'Genre')}</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { value: 'all', label: txText('All', 'Tous') },
                  { value: 'female', label: txText('♀ Women', '♀ Femmes') },
                  { value: 'male', label: txText('♂ Men', '♂ Hommes') },
                  { value: 'non-binary', label: txText('Non-binary', 'Non-binaire') }
                ].map(g => (
                  <button
                    key={g.value}
                    type="button"
                    onClick={() => setSelectedGender(g.value as GenderFilter)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold text-center transition cursor-pointer ${
                      selectedGender === g.value
                        ? 'bg-[#FF4A70] text-white shadow-2xs'
                        : 'bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE]'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Age Range Filter */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#2D151E]">
                  {txText('Age Range:', 'Tranche d’âge :')} <span className="text-[#FF4A70] font-extrabold">{minAge} - {maxAge === 99 ? '99+' : maxAge} {txText('yrs', 'ans')}</span>
                </label>
                {(minAge > 18 || maxAge < 99) && (
                  <button
                    type="button"
                    onClick={() => { setMinAge(18); setMaxAge(99); }}
                    className="text-[10px] text-[#8A767E] hover:text-[#FF4A70] cursor-pointer"
                  >
                    {txText('Reset Age', 'Réinitialiser l’âge')}
                  </button>
                )}
              </div>

              {/* Age Presets */}
              <div className="grid grid-cols-4 gap-1.5 pb-1">
                {[
                  { label: txText('All', 'Tous'), min: 18, max: 99 },
                  { label: '18 - 25', min: 18, max: 25 },
                  { label: '26 - 35', min: 26, max: 35 },
                  { label: '36+', min: 36, max: 99 }
                ].map(preset => {
                  const isSelected = minAge === preset.min && maxAge === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setMinAge(preset.min);
                        setMaxAge(preset.max);
                      }}
                      className={`py-1.5 px-1 rounded-xl text-[10px] font-bold text-center transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#FF4A70]/15 border border-[#FF4A70]/40 text-[#FF4A70]'
                          : 'bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] border border-[#E5D7CE]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Min & Max Range Inputs */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-[10px] text-[#8A767E] block mb-1">{txText('Min Age', 'Âge min')} ({minAge})</span>
                  <input
                    type="range"
                    min={18}
                    max={maxAge}
                    value={minAge}
                    onChange={(e) => setMinAge(Number(e.target.value))}
                    className="w-full accent-[#FF4A70] cursor-pointer"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-[#8A767E] block mb-1">{txText('Max Age', 'Âge max')} ({maxAge === 99 ? '99+' : maxAge})</span>
                  <input
                    type="range"
                    min={minAge}
                    max={99}
                    value={maxAge}
                    onChange={(e) => setMaxAge(Number(e.target.value))}
                    className="w-full accent-[#FF4A70] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center gap-2 pt-2 border-t border-[#EFE3DB]">
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] font-bold text-xs transition cursor-pointer"
              >
                {txText('Reset All', 'Tout réinitialiser')}
              </button>
              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-bold text-xs shadow-md shadow-rose-500/20 transition hover:scale-[1.02] cursor-pointer"
              >
                {txText(`Apply (${filteredPosts.length} matches)`, `Appliquer (${filteredPosts.length})`)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE LINK UP MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-bold text-[#2D151E] flex items-center gap-1.5">
                <Zap size={16} className="text-[#FF4A70]" />
                <span>{txText('Post a Daily Link Up', 'Publier un Link Up du jour')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-[#8A767E] hover:text-[#2D151E] text-xs cursor-pointer font-bold"
              >
                {txText('Close', 'Fermer')}
              </button>
            </div>

            <form onSubmit={handleCreateLinkUp} className="space-y-3">
              <div className="flex items-center justify-between text-[11px] bg-[#FAF4F0] px-3 py-1.5 rounded-xl border border-[#EFE3DB]">
                <span className="text-[#8A767E]">{txText('Daily posts used today:', 'Publications utilisées aujourd’hui :')}</span>
                <span className="font-bold text-[#2D151E] tabular-nums">{dailyCreatedCount} / {dailyLimit}</span>
              </div>

              {limitError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {limitError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Town / City (Always displayed)', 'Ville (toujours affichée)')}
                </label>
                <select
                  value={newPost.town}
                  onChange={(e) => setNewPost({ ...newPost, town: e.target.value as TownLocation })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                >
                  {CAMEROON_TOWNS.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Area / Neighborhood', 'Quartier')}
                  </label>
                  <input
                    type="text"
                    value={newPost.area}
                    onChange={(e) => setNewPost({ ...newPost, area: e.target.value })}
                    placeholder={txText('e.g. Bonapriso', 'ex. Bonapriso')}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Venue (Optional)', 'Lieu (optionnel)')}
                  </label>
                  <input
                    type="text"
                    value={newPost.venue}
                    onChange={(e) => setNewPost({ ...newPost, venue: e.target.value })}
                    placeholder={txText('e.g. Cafe Royale', 'ex. Café Royale')}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Availability', 'Disponibilité')}
                  </label>
                  <select
                    value={newPost.availability}
                    onChange={(e) => setNewPost({ ...newPost, availability: e.target.value as any })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  >
                    <option value="Tonight">{txText('Tonight', 'Ce soir')}</option>
                    <option value="Today">{txText('Today', 'Aujourd’hui')}</option>
                    <option value="Right Now">{txText('Right Now', 'Tout de suite')}</option>
                    <option value="This Afternoon">{txText('This Afternoon', 'Cet après-midi')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                    {txText('Time', 'Heure')}
                  </label>
                  <input
                    type="text"
                    value={newPost.time}
                    onChange={(e) => setNewPost({ ...newPost, time: e.target.value })}
                    placeholder={txText('e.g. 7:00 PM', 'ex. 19h00')}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2D151E] mb-1">
                  {txText('Message', 'Message')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={newPost.message}
                  onChange={(e) => setNewPost({ ...newPost, message: e.target.value })}
                  placeholder={txText("I'm free tonight. Anyone wants to hang out for food or drinks?", 'Je suis libre ce soir. Quelqu’un pour sortir manger ou boire un verre ?')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70] resize-none"
                />
              </div>

              {/* Public or Anonymous toggle */}
              <div className="p-3 bg-[#FAF4F0] border border-[#EFE3DB] rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#2D151E] flex items-center gap-1.5">
                    {newPost.isAnonymous ? <EyeOff size={13} className="text-[#FF4A70]" /> : <User size={13} className="text-[#8A767E]" />}
                    <span>{newPost.isAnonymous ? txText('Post as Anonymous', 'Publier anonymement') : txText('Post with My Profile', 'Publier avec mon profil')}</span>
                  </div>
                  <p className="text-[10px] text-[#8A767E] mt-0.5">
                    {newPost.isAnonymous 
                      ? txText(
                          `Your name & photo are hidden. Your age (${currentUser.age}) & gender (${formatGenderDisplay(currentUser.gender)}) will be shown.`,
                          `Votre nom et photo sont masqués. Votre âge (${currentUser.age}) et genre (${formatGenderDisplay(currentUser.gender)}) seront affichés.`
                        )
                      : txText('Your name and photo will appear.', 'Votre nom et votre photo apparaîtront.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewPost({ ...newPost, isAnonymous: !newPost.isAnonymous })}
                  className={`w-10 h-6 rounded-full transition-colors relative cursor-pointer ${
                    newPost.isAnonymous ? 'bg-[#FF4A70]' : 'bg-[#E5D7CE]'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    newPost.isAnonymous ? 'right-1' : 'left-1'
                  }`} />
                </button>
              </div>

              {/* Premium 3h Spotlight Boost Toggle */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                    <Sparkles size={13} className="text-amber-500" />
                    <span>{txText('3-Hour Spotlight Boost', 'Boost Spotlight 3 heures')}</span>
                  </div>
                  <p className="text-[10px] text-[#8A767E] mt-0.5">
                    {hasVip
                      ? txText('Pin at top of local Link Up feed for 3 hours.', 'Épingle en haut du fil Link Up local pendant 3 heures.')
                      : txText('VIP perk: pins your post to the top for 3h.', 'Avantage VIP : épingle votre annonce en haut pendant 3 h.')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!hasVip}
                  onClick={() => setNewPost({ ...newPost, useSpotlight: !newPost.useSpotlight })}
                  className={`w-10 h-6 rounded-full transition-colors relative ${
                    !hasVip ? 'bg-[#E5D7CE] opacity-60 cursor-not-allowed' : newPost.useSpotlight ? 'bg-amber-500 cursor-pointer' : 'bg-[#E5D7CE] cursor-pointer'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    hasVip && newPost.useSpotlight ? 'right-1' : 'left-1'
                  }`} />
                </button>
              </div>

              <div className="flex items-center gap-2 text-[10px] text-[#8A767E] pt-1">
                <Clock size={12} />
                <span>{txText('Post automatically expires after 24 hours.', 'La publication expire automatiquement après 24 heures.')}</span>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md shadow-rose-500/25 transition hover:scale-[1.01] cursor-pointer"
              >
                {txText('Publish Link Up', 'Publier le Link Up')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
