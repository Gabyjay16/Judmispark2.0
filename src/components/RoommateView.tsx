import React, { useEffect, useMemo, useState } from 'react';
import {
  Home, Droplets, Zap, Fence, Car, MapPin, Camera, X, MessageCircle,
  Plus, Check, ChevronLeft, ChevronRight, Flag, Pencil, Trash2, Lock,
  Sparkles, CalendarClock, Search, Send
} from 'lucide-react';
import { RoommateListing, UserProfile, ModerationReport } from '../types';
import { storage } from '../utils/storage';
import { useTranslation } from '../utils/i18n';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';

interface RoommateViewProps {
  currentUser: UserProfile;
  balanceCfa: number;
  onPurchaseAccess: () => Promise<{ ok: boolean; message: string }>;
  onOpenChatWithUser: (ownerId: string, initialMessage?: string) => void;
  onOpenProfile?: (user: UserProfile) => void;
  onRefreshBalance?: () => void;
}

const emptyForm = {
  id: '',
  seekingGender: 'any' as RoommateListing['seekingGender'],
  photos: [] as string[],
  waterSupply: 'constant' as RoommateListing['waterSupply'],
  motorable: true,
  fenced: false,
  hasLight: true,
  yearlyRentCfa: '',
  roommateYearlyCfa: '',
  town: 'Bamenda',
  quarter: '',
  description: '',
  roomsAvailable: '1'
};

const fmt = (n: number) => `${Math.round(n || 0).toLocaleString()} CFA`;

export const RoommateView: React.FC<RoommateViewProps> = ({
  currentUser,
  balanceCfa,
  onPurchaseAccess,
  onOpenChatWithUser,
  onOpenProfile,
  onRefreshBalance
}) => {
  const { lang } = useTranslation();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [expiry, setExpiry] = useState<string | null>(() => storage.getRoommateAccessExpiresAt());
  const [listings, setListings] = useState<RoommateListing[]>(() => storage.getRoommateListings());
  const [view, setView] = useState<'browse' | 'post' | 'mine'>('browse');
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoIndexes, setPhotoIndexes] = useState<Record<string, number>>({});
  const [filters, setFilters] = useState({ town: 'All', seeking: 'any', maxMonthly: '' });

  const refreshListings = () => setListings(storage.getRoommateListings());

  useEffect(() => {
    let active = true;
    const loadRoommateListings = async () => {
      try {
        const res = await fetch('/api/collections/roommate_listings', {
          credentials: 'same-origin', cache: 'no-store'
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (!active || !Array.isArray(data.items)) return;
        const local = storage.getRoommateListings();
        const serverIds = new Set(data.items.map((item: RoommateListing) => item.id));
        const merged: RoommateListing[] = [
          ...data.items,
          ...local.filter((item) => !serverIds.has(item.id))
        ];
        storage.setRoommateListings(merged);
        setListings(merged);
      } catch {
        // Keep cached listings when offline.
      }
    };
    void loadRoommateListings();
    const onHydrated = () => {
      setListings(storage.getRoommateListings());
      setExpiry(storage.getRoommateAccessExpiresAt());
    };
    window.addEventListener('judmispark_storage_hydrated', onHydrated);
    return () => {
      active = false;
      window.removeEventListener('judmispark_storage_hydrated', onHydrated);
    };
  }, []);

  const handleBuyAccess = async () => {
    if (buying) return;
    setBuying(true);
    setFormError(null);
    const result = await onPurchaseAccess();
    setBuying(false);
    onRefreshBalance?.();
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    setFeedback(txText('Roommate access unlocked for 30 days.', 'Accès Colocataire débloqué pour 30 jours.'));
  };

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setFormError(null);
    const urls = [...form.photos];
    for (const file of Array.from(files).slice(0, 6 - urls.length)) {
      const url = await processAndUploadMediaFile(file, { publicUpload: true });
      if (url) urls.push(url);
    }
    setForm((prev) => ({ ...prev, photos: urls }));
    setUploading(false);
  };

  const handleSaveListing = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const yearlyRent = Math.round(Number(form.yearlyRentCfa));
    const yearlyShare = Math.round(Number(form.roommateYearlyCfa));
    if (form.photos.length === 0) {
      setFormError(txText('Upload at least one photo of the house.', 'Ajoutez au moins une photo du logement.'));
      return;
    }
    if (!Number.isFinite(yearlyRent) || yearlyRent <= 0) {
      setFormError(txText('Enter the yearly rent.', 'Indiquez le loyer annuel.'));
      return;
    }
    if (!Number.isFinite(yearlyShare) || yearlyShare <= 0 || yearlyShare > yearlyRent) {
      setFormError(txText('The roommate share must be greater than 0 and no more than the yearly rent.', 'La part du colocataire doit être supérieure à 0 et ne pas dépasser le loyer annuel.'));
      return;
    }
    if (!form.quarter.trim()) {
      setFormError(txText('Enter the quarter / neighbourhood.', 'Indiquez le quartier.'));
      return;
    }
    const now = new Date().toISOString();
    const listing: RoommateListing = {
      id: form.id || `room_${currentUser.id}_${Date.now()}`,
      ownerId: currentUser.id,
      ownerName: currentUser.displayName,
      ownerPhoto: currentUser.profilePicture || '',
      seekingGender: form.seekingGender,
      photos: form.photos,
      waterSupply: form.waterSupply,
      motorable: form.motorable,
      fenced: form.fenced,
      hasLight: form.hasLight,
      yearlyRentCfa: yearlyRent,
      roommateYearlyCfa: yearlyShare,
      town: form.town,
      quarter: form.quarter.trim(),
      description: form.description.trim(),
      roomsAvailable: Math.max(1, Math.round(Number(form.roomsAvailable) || 1)),
      status: 'open',
      createdAt: now
    };
    const existing = storage.getRoommateListings();
    const next = existing.some((l) => l.id === listing.id)
      ? existing.map((l) => (l.id === listing.id ? { ...listing, createdAt: l.createdAt, status: l.status } : l))
      : [listing, ...existing];
    storage.setRoommateListings(next);
    refreshListings();
    setForm(emptyForm);
    setView('browse');
    setFeedback(txText('Roommate listing published.', 'Annonce de colocataire publiée.'));
  };

  const startEdit = (listing: RoommateListing) => {
    setForm({
      id: listing.id,
      seekingGender: listing.seekingGender,
      photos: listing.photos,
      waterSupply: listing.waterSupply,
      motorable: listing.motorable,
      fenced: listing.fenced,
      hasLight: listing.hasLight,
      yearlyRentCfa: String(listing.yearlyRentCfa),
      roommateYearlyCfa: String(listing.roommateYearlyCfa),
      town: listing.town,
      quarter: listing.quarter,
      description: listing.description || '',
      roomsAvailable: String(listing.roomsAvailable || 1)
    });
    setView('post');
  };

  const deleteListing = (id: string) => {
    storage.setRoommateListings(storage.getRoommateListings().filter((l) => l.id !== id));
    refreshListings();
    setFeedback(txText('Listing removed.', 'Annonce supprimée.'));
  };

  const toggleFilled = (listing: RoommateListing) => {
    const updated = storage.getRoommateListings().map((l) =>
      l.id === listing.id ? { ...l, status: l.status === 'filled' ? 'open' as const : 'filled' as const } : l
    );
    storage.setRoommateListings(updated);
    refreshListings();
  };

  const reportListing = (listing: RoommateListing) => {
    const report: ModerationReport = {
      id: `rep_room_${Date.now()}`,
      reporterId: currentUser.id,
      reporterName: currentUser.displayName,
      targetType: 'social_page',
      targetId: listing.id,
      targetUserId: listing.ownerId,
      targetUserName: `${listing.ownerName} — ${listing.quarter}, ${listing.town}`,
      category: 'Scam',
      reason: 'Suspicious roommate listing',
      evidencePhotos: listing.photos.slice(0, 1),
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    storage.addReport(report);
    setFeedback(txText('Report sent to moderation.', 'Signalement envoyé à la modération.'));
  };

  const openCardChat = (listing: RoommateListing) => {
    const msg = txText(
      `Hi ${listing.ownerName}, I saw your roommate listing in ${listing.quarter}, ${listing.town}. Is the room still available?`,
      `Bonjour ${listing.ownerName}, j'ai vu votre annonce de colocataire à ${listing.quarter}, ${listing.town}. Le logement est-il toujours disponible ?`
    );
    onOpenChatWithUser(listing.ownerId, msg);
  };

  const myListings = listings.filter((l) => l.ownerId === currentUser.id);
  const browseListings = useMemo(() => listings.filter((l) => {
    if (l.status === 'filled') return false;
    if (filters.town !== 'All' && l.town !== filters.town) return false;
    if (filters.seeking !== 'any' && l.seekingGender !== 'any' && l.seekingGender !== filters.seeking) return false;
    if (filters.maxMonthly && (l.roommateYearlyCfa / 12) > Number(filters.maxMonthly)) return false;
    return true;
  }), [listings, filters]);

  // ---------------- PAYWALL ----------------
  if (!expiry) {
    return (
      <div className="max-w-md mx-auto w-full px-3 py-4">
        <div className="rounded-3xl bg-gradient-to-b from-[#FFF8F5] to-white border border-[#EFE3DB] shadow-[0_6px_24px_rgba(45,21,30,0.06)] overflow-hidden">
          <div className="relative h-36 bg-gradient-to-br from-[#2D151E] via-[#5E2C3E] to-[#FF4A70] flex items-center justify-center">
            <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-lg">
              <Home size={30} />
            </div>
            <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-extrabold text-white tracking-wider uppercase flex items-center gap-1">
              <Lock size={10} /> 500 CFA / MONTH
            </span>
          </div>
          <div className="p-5 space-y-4 text-center">
            <div>
              <h2 className="text-xl font-black text-[#2D151E]">{txText('Roommate', 'Colocataire')}</h2>
              <p className="text-xs text-[#7A666F] mt-1 leading-relaxed">
                {txText(
                  'Post the room you have, or browse verified roommate listings and chat directly with room owners.',
                  'Publiez le logement que vous proposez, ou parcourez les annonces et discutez directement avec les propriétaires.'
                )}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-left">
              {[
                [txText('House photos & amenities', 'Photos et équipements'), Sparkles],
                [txText('Yearly & monthly share', 'Part annuelle et mensuelle'), CalendarClock],
                [txText('Town & quarter filters', 'Filtres ville et quartier'), MapPin],
                [txText('Direct chat + alerts', 'Chat direct + notifications'), MessageCircle]
              ].map(([label, Icon]: any, idx) => (
                <div key={idx} className="rounded-2xl bg-[#FAF4F0] border border-[#EFE3DB] p-2.5 flex items-center gap-2">
                  <Icon size={14} className="text-[#FF4A70] shrink-0" />
                  <span className="text-[10px] font-bold text-[#5C454F] leading-tight">{label}</span>
                </div>
              ))}
            </div>
            {(formError || feedback) && (
              <p className={`text-xs font-semibold ${formError ? 'text-rose-600' : 'text-emerald-700'}`}>
                {formError || feedback}
              </p>
            )}
            <div className="rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-[#8A767E] font-medium">{txText('Your balance', 'Votre solde')}</span>
              <span className="font-extrabold text-[#2D151E]">{fmt(balanceCfa)}</span>
            </div>
            <button
              type="button"
              disabled={buying}
              onClick={() => void handleBuyAccess()}
              className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-lg shadow-rose-500/20 hover:opacity-95 transition cursor-pointer disabled:opacity-60"
            >
              {buying
                ? txText('Unlocking…', 'Déblocage…')
                : txText('Unlock for 500 CFA / 30 days', 'Débloquer pour 500 CFA / 30 jours')}
            </button>
            <p className="text-[10px] text-[#8A767E]">
              {txText('Manual pass — renew only when you need it. Stored on the server, so phone and PC agree.', 'Accès manuel — renouvelez seulement si besoin. Enregistré sur le serveur, téléphone et PC restent synchronisés.')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- ACTIVE ACCESS ----------------
  return (
    <div className="max-w-md mx-auto w-full px-3 py-3 space-y-3">
      {(formError || feedback) && (
        <div className={`rounded-2xl px-3 py-2 text-xs font-semibold ${
          formError ? 'bg-rose-50 border border-rose-200 text-rose-700' : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
        }`}>
          {formError || feedback}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#FFF8F5] border border-[#EFE3DB] px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] flex items-center justify-center shrink-0">
            <Home size={14} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-[#2D151E] leading-tight">{txText('Roommate Access', 'Accès Colocataire')}</p>
            <p className="text-[10px] text-[#8A767E] leading-tight">
              {txText('Active until', 'Actif jusqu\'au')} {new Date(expiry).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB')}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={buying}
          onClick={() => void handleBuyAccess()}
          className="px-2.5 py-1.5 rounded-full bg-white border border-[#FF4A70]/40 text-[#FF4A70] text-[10px] font-extrabold hover:bg-[#FFF1F4] transition cursor-pointer shrink-0"
        >
          {txText('Renew 500', 'Renouveler 500')}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F2E7DF] border border-[#E5D7CE] rounded-2xl text-xs font-bold">
        {([
          ['browse', txText('Browse', 'Parcourir'), Search],
          ['post', txText('Post a room', 'Publier'), Plus],
          ['mine', txText(`My ads (${myListings.length})`, `Mes annonces (${myListings.length})`), Home]
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => { setFormError(null); setView(key); }}
            className={`py-2 rounded-xl flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
              view === key ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
            }`}
          >
            <Icon size={13} />
            <span className="text-[11px]">{label}</span>
          </button>
        ))}
      </div>

      {/* ---------------- POST FORM ---------------- */}
      {view === 'post' && (
        <form onSubmit={handleSaveListing} className="rounded-3xl bg-white border border-[#EFE3DB] p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-[#2D151E]">
              {form.id ? txText('Edit listing', 'Modifier l’annonce') : txText('Post a room for a roommate', 'Publier un logement')}
            </h3>
            {form.id && (
              <button type="button" onClick={() => setForm(emptyForm)} className="text-[11px] font-bold text-[#8A767E] cursor-pointer">
                {txText('Cancel', 'Annuler')}
              </button>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C454F] mb-1.5">{txText('Looking for a roommate', 'Je cherche un colocataire')}</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['male', 'female', 'any'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setForm({ ...form, seekingGender: g })}
                  className={`py-2 rounded-full border text-[11px] font-bold cursor-pointer transition ${
                    form.seekingGender === g
                      ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                      : 'bg-[#FAF4F0] text-[#7A666F] border-[#E5D7CE]'
                  }`}
                >
                  {g === 'male' ? txText('Male', 'Homme') : g === 'female' ? txText('Female', 'Femme') : txText('Any', 'Tous')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C454F] mb-1.5">
              {txText('House photos (1–6, required)', 'Photos du logement (1–6, obligatoires)')}
            </label>
            <div className="flex flex-wrap gap-2">
              {form.photos.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#E5D7CE]">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, photos: form.photos.filter((_, i) => i !== idx) })}
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </div>
              ))}
              {form.photos.length < 6 && (
                <label className="w-16 h-16 rounded-xl border border-dashed border-[#E5D7CE] bg-[#FAF4F0] flex flex-col items-center justify-center text-[#FF4A70] cursor-pointer hover:border-[#FF4A70]">
                  <Camera size={16} />
                  <span className="text-[9px] font-bold text-[#8A767E] mt-0.5">{uploading ? '…' : txText('Add', 'Ajouter')}</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void handleUploadPhotos(e.target.files)} />
                </label>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C454F] mb-1.5">{txText('Water supply', 'Approvisionnement en eau')}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['constant', 'inconsistent'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setForm({ ...form, waterSupply: w })}
                  className={`py-2 rounded-full border text-[11px] font-bold cursor-pointer transition flex items-center justify-center gap-1 ${
                    form.waterSupply === w
                      ? 'bg-[#2D151E] text-white border-[#2D151E]'
                      : 'bg-[#FAF4F0] text-[#7A666F] border-[#E5D7CE]'
                  }`}
                >
                  <Droplets size={12} />
                  {w === 'constant' ? txText('Constant water', 'Eau constante') : txText('Inconsistent water', 'Eau irrégulière')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#5C454F] mb-1.5">{txText('House features', 'Caractéristiques')}</label>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['motorable', txText('Motorable road', 'Route praticable'), Car],
                ['fenced', txText('Fenced', 'Clôturé'), Fence],
                ['hasLight', txText('Electricity / light', 'Lumière / courant'), Zap]
              ] as const).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setForm({ ...form, [key]: !form[key] })}
                  className={`px-2.5 py-1.5 rounded-full border text-[10px] font-bold cursor-pointer transition flex items-center gap-1 ${
                    form[key]
                      ? 'bg-[#FF4A70]/10 border-[#FF4A70]/40 text-[#C93355]'
                      : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E]'
                  }`}
                >
                  {form[key] ? <Check size={11} /> : <Icon size={11} />}
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-[#5C454F] mb-1">{txText('Yearly rent (total)', 'Loyer annuel (total)')}</label>
              <input
                type="number" min="0" required value={form.yearlyRentCfa}
                onChange={(e) => setForm({ ...form, yearlyRentCfa: e.target.value })}
                placeholder="120000"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C454F] mb-1">{txText('Roommate yearly share', 'Part annuelle colocataire')}</label>
              <input
                type="number" min="0" required value={form.roommateYearlyCfa}
                onChange={(e) => setForm({ ...form, roommateYearlyCfa: e.target.value })}
                placeholder="60000"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>
          </div>
          <div className="rounded-2xl bg-[#FFF8F5] border border-[#EFE3DB] px-3 py-2 text-[10px] font-bold text-[#6F5B64] flex justify-between gap-2">
            <span>{txText('Monthly (total)', 'Mensuel (total)')}: {fmt(Number(form.yearlyRentCfa || 0) / 12)}</span>
            <span className="text-[#FF4A70]">{txText('Roommate / month', 'Colocataire / mois')}: {fmt(Number(form.roommateYearlyCfa || 0) / 12)}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-[#5C454F] mb-1">{txText('Town', 'Ville')}</label>
              <select
                value={form.town}
                onChange={(e) => setForm({ ...form, town: e.target.value })}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              >
                {CAMEROON_TOWN_NAMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C454F] mb-1">{txText('Quarter', 'Quartier')}</label>
              <input
                type="text" required value={form.quarter}
                onChange={(e) => setForm({ ...form, quarter: e.target.value })}
                placeholder="e.g. Up Station"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-[#5C454F] mb-1">{txText('Rooms available', 'Chambres disponibles')}</label>
              <input
                type="number" min="1" max="10" value={form.roomsAvailable}
                onChange={(e) => setForm({ ...form, roomsAvailable: e.target.value })}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#5C454F] mb-1">{txText('Description (optional)', 'Description (optionnel)')}</label>
              <input
                type="text" value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={txText('Quiet compound…', 'Cour calme…')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white font-extrabold text-xs shadow-md hover:opacity-95 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
          >
            <Send size={13} /> {form.id ? txText('Save changes', 'Enregistrer') : txText('Publish listing', 'Publier l’annonce')}
          </button>
        </form>
      )}

      {/* ---------------- BROWSE ---------------- */}
      {view === 'browse' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white border border-[#EFE3DB] p-2.5 space-y-2 shadow-xs">
            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={filters.town}
                onChange={(e) => setFilters({ ...filters, town: e.target.value })}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2 py-1.5 text-[10px] font-bold text-[#5C454F]"
              >
                <option value="All">{txText('All towns', 'Toutes villes')}</option>
                {CAMEROON_TOWN_NAMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select
                value={filters.seeking}
                onChange={(e) => setFilters({ ...filters, seeking: e.target.value })}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2 py-1.5 text-[10px] font-bold text-[#5C454F]"
              >
                <option value="any">{txText('Seeking any', 'Tous')}</option>
                <option value="male">{txText('Seeking male', 'Cherche homme')}</option>
                <option value="female">{txText('Seeking female', 'Cherche femme')}</option>
              </select>
              <input
                type="number" min="0" placeholder={txText('Max /month', 'Max /mois')}
                value={filters.maxMonthly}
                onChange={(e) => setFilters({ ...filters, maxMonthly: e.target.value })}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-2 py-1.5 text-[10px] font-bold text-[#5C454F]"
              />
            </div>
          </div>

          {browseListings.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EFE3DB] p-8 text-center shadow-xs space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-[#FAF4F0] text-[#FF4A70] flex items-center justify-center mx-auto">
                <Home size={26} />
              </div>
              <h3 className="text-sm font-black text-[#2D151E]">{txText('No roommate listings yet', 'Aucune annonce de colocataire')}</h3>
              <p className="text-[11px] text-[#8A767E]">
                {txText('Be the first to post the room you have available.', 'Soyez le premier à publier le logement que vous proposez.')}
              </p>
              <button
                type="button"
                onClick={() => setView('post')}
                className="mt-2 px-5 py-2.5 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer"
              >
                {txText('Post a room', 'Publier un logement')}
              </button>
            </div>
          ) : browseListings.map((listing) => {
            const idx = photoIndexes[listing.id] || 0;
            const photo = listing.photos[idx] || listing.photos[0];
            const isOwner = listing.ownerId === currentUser.id;
            return (
              <div key={listing.id} className="rounded-3xl bg-white border border-[#EFE3DB] overflow-hidden shadow-[0_4px_16px_rgba(45,21,30,0.05)]">
                <div className="relative h-44 bg-neutral-900">
                  {photo && <img src={photo} alt={listing.quarter} className="w-full h-full object-cover" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30 pointer-events-none" />
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#FF4A70] text-white text-[10px] font-extrabold shadow-sm">
                    {listing.seekingGender === 'male'
                      ? txText('Seeking male', 'Cherche homme')
                      : listing.seekingGender === 'female'
                      ? txText('Seeking female', 'Cherche femme')
                      : txText('Seeking any', 'Cherche tous')}
                  </span>
                  {listing.photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPhotoIndexes({ ...photoIndexes, [listing.id]: (idx - 1 + listing.photos.length) % listing.photos.length })}
                        className="absolute left-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoIndexes({ ...photoIndexes, [listing.id]: (idx + 1) % listing.photos.length })}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight size={15} />
                      </button>
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold">
                        {idx + 1}/{listing.photos.length}
                      </span>
                    </>
                  )}
                  <div className="absolute bottom-2.5 left-3 text-white">
                    <p className="text-sm font-black flex items-center gap-1">
                      <MapPin size={12} className="text-[#FF7B60]" /> {listing.quarter}, {listing.town}
                    </p>
                  </div>
                </div>

                <div className="p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const owner = storage.getUsers().find((u) => u.id === listing.ownerId);
                        if (owner && onOpenProfile) onOpenProfile(owner);
                      }}
                      className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                    >
                      {listing.ownerPhoto
                        ? <img src={listing.ownerPhoto} alt={listing.ownerName} className="w-7 h-7 rounded-full object-cover border border-[#E5D7CE]" />
                        : <span className="w-7 h-7 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] flex items-center justify-center font-bold text-xs">{listing.ownerName.charAt(0)}</span>}
                      <span className="text-[11px] font-bold text-[#2D151E] truncate">{listing.ownerName}</span>
                    </button>
                    <span className="text-[10px] font-bold text-[#8A767E]">{listing.roomsAvailable || 1} {txText('room', 'chambre')}</span>
                  </div>

                  <div className="rounded-2xl bg-[#FFF8F5] border border-[#EFE3DB] px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold text-[#8A767E]">{txText('Your share / month', 'Votre part / mois')}</p>
                      <p className="text-base font-black text-[#FF4A70] leading-tight">{fmt(listing.roommateYearlyCfa / 12)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold text-[#8A767E]">{txText('Yearly share', 'Part annuelle')}</p>
                      <p className="text-xs font-extrabold text-[#2D151E]">{fmt(listing.roommateYearlyCfa)}</p>
                    </div>
                  </div>
                  <p className="text-[10px] text-[#8A767E] font-medium">
                    {txText('Total yearly rent', 'Loyer annuel total')}: <span className="font-bold text-[#2D151E]">{fmt(listing.yearlyRentCfa)}</span>
                    {' · '}{txText('Total / month', 'Total / mois')}: <span className="font-bold text-[#2D151E]">{fmt(listing.yearlyRentCfa / 12)}</span>
                  </p>

                  <div className="flex flex-wrap gap-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${listing.waterSupply === 'constant' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                      <Droplets size={10} className="inline mr-0.5" />
                      {listing.waterSupply === 'constant' ? txText('Constant water', 'Eau constante') : txText('Inconsistent water', 'Eau irrégulière')}
                    </span>
                    {listing.hasLight && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"><Zap size={10} className="inline mr-0.5" />{txText('Light', 'Courant')}</span>}
                    {listing.motorable && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"><Car size={10} className="inline mr-0.5" />{txText('Motorable', 'Praticable')}</span>}
                    {listing.fenced && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF4F0] text-[#5C454F] border border-[#E5D7CE]"><Fence size={10} className="inline mr-0.5" />{txText('Fenced', 'Clôturé')}</span>}
                  </div>
                  {listing.description && <p className="text-[11px] text-[#7A666F] leading-relaxed">{listing.description}</p>}

                  <div className="flex items-center gap-2 pt-1 border-t border-[#F2E7DF]">
                    {!isOwner ? (
                      <button
                        type="button"
                        onClick={() => openCardChat(listing)}
                        className="flex-1 py-2.5 rounded-full bg-[#2D151E] hover:bg-black text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <MessageCircle size={14} className="text-[#FF7B60]" />
                        {txText('Chat with owner', 'Discuter avec le propriétaire')}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(listing)}
                          className="flex-1 py-2.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#5C454F] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Pencil size={12} /> {txText('Edit', 'Modifier')}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFilled(listing)}
                          className="px-3 py-2.5 rounded-full bg-[#FF4A70]/10 border border-[#FF4A70]/30 text-[#C93355] text-xs font-bold cursor-pointer"
                        >
                          {txText('Mark filled', 'Marquer occupé')}
                        </button>
                      </>
                    )}
                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => reportListing(listing)}
                        className="w-9 h-9 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] flex items-center justify-center cursor-pointer"
                        title={txText('Report listing', 'Signaler')}
                      >
                        <Flag size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------------- MY LISTINGS ---------------- */}
      {view === 'mine' && (
        <div className="space-y-3">
          {myListings.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#EFE3DB] p-8 text-center space-y-2">
              <Home size={26} className="text-[#FF4A70] mx-auto" />
              <p className="text-xs font-bold text-[#2D151E]">{txText('You have not posted a room yet.', 'Vous n’avez pas encore publié de logement.')}</p>
              <button type="button" onClick={() => setView('post')} className="px-5 py-2.5 rounded-full bg-[#FF4A70] text-white text-xs font-extrabold cursor-pointer">
                {txText('Post a room', 'Publier un logement')}
              </button>
            </div>
          ) : myListings.map((listing) => (
            <div key={listing.id} className="rounded-2xl bg-white border border-[#EFE3DB] p-3 flex items-center gap-3 shadow-xs">
              <img src={listing.photos[0]} alt="" className="w-14 h-14 rounded-xl object-cover border border-[#E5D7CE] shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-[#2D151E] truncate">{listing.quarter}, {listing.town}</p>
                <p className="text-[10px] text-[#8A767E]">{fmt(listing.roommateYearlyCfa / 12)} / month · {listing.status}</p>
                <div className="flex items-center gap-2 mt-1">
                  <button type="button" onClick={() => startEdit(listing)} className="text-[10px] font-bold text-[#FF4A70] cursor-pointer">{txText('Edit', 'Modifier')}</button>
                  <button type="button" onClick={() => toggleFilled(listing)} className="text-[10px] font-bold text-[#5C454F] cursor-pointer">{listing.status === 'filled' ? txText('Reopen', 'Rouvrir') : txText('Filled', 'Occupé')}</button>
                  <button type="button" onClick={() => deleteListing(listing.id)} className="text-[10px] font-bold text-rose-600 flex items-center gap-0.5 cursor-pointer"><Trash2 size={10} /> {txText('Delete', 'Supprimer')}</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
