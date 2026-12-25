import React, { useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  TravelRide,
  RideBooking,
  TripChatMessage,
  ChatReplyQuote,
  EscrowPlan,
  TravelEscrowChoice,
  TravelRequest,
  PassengerRating
} from '../types';
import { storage } from '../utils/storage';
import { useDeepLinkGlow } from '../utils/deepLinkGlow';
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { useTranslation } from '../utils/i18n';
import { PresenceBadge } from './PresenceBadge';
import { StarRatingDisplay } from './StarRatingDisplay';
import { EscrowConfirmModal } from './EscrowConfirmModal';
import { AudioPlayer } from './AudioPlayer';
import { AudioRecorder } from './AudioRecorder';
import { RecordedAudioData } from '../utils/audio';
import { CAMEROON_TOWN_NAMES, getTownCoordinates } from '../utils/cameroonTowns';
import {
  formatMoney,
  formatTimeAgo,
  cfaToLocalAmount,
  localToCfaAmount,
  getCurrencyMeta
} from '../utils/currency';
import {
  SwipeToReplyBubble,
  ReplyQuotePreview,
  ReplyComposerBanner
} from './SwipeToReplyBubble';
import { MessageTicks, markChatRead } from './MessageTicks';
import {
  Car,
  MapPin,
  Calendar,
  Clock,
  Users,
  ShieldCheck,
  Navigation,
  MessageCircle,
  Send,
  X,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Luggage,
  Upload,
  Flag,
  Trash2,
  Wallet,
  History,
  Award,
  Star,
  BellRing,
  Plus,
  Lock,
  Image as ImageIcon,
  Mic,
  EyeOff,
  Sparkles,
  ChevronUp,
  ChevronDown,
  RotateCcw
} from 'lucide-react';

interface TravelViewProps {
  currentUser: UserProfile;
  isGuest?: boolean;
  initialRideId?: string | null;
  onClearInitialRide?: () => void;
  onRequireRegistration?: (tier: 'simple' | 'full') => void;
  onRefreshUser?: () => void;
  onOpenKYC?: () => void;
}

export const TravelView: React.FC<TravelViewProps> = ({
  currentUser,
  isGuest = false,
  initialRideId,
  onClearInitialRide,
  onRequireRegistration,
  onRefreshUser,
  onOpenKYC
}) => {
  const { lang } = useTranslation();
  const { glowProps } = useDeepLinkGlow();
  const [subTab, setSubTab] = useState<'find' | 'requests' | 'offer' | 'trips'>('find');
  const [rides, setRides] = useState<TravelRide[]>(storage.getTravelRides());
  const [bookings, setBookings] = useState<RideBooking[]>(storage.getRideBookings());
  const [travelRequests, setTravelRequests] = useState<TravelRequest[]>(storage.getTravelRequests());
  const [hasRequestAccess, setHasRequestAccess] = useState(
    storage.hasTravelRequestAccess(currentUser.id)
  );
  const [requestForm, setRequestForm] = useState({
    toTown: 'Douala',
    travelDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    hasSmallLuggage: false,
    preferredAmountCfa: '6000',
    escrowPlan: 'any' as TravelEscrowChoice,
    note: ''
  });
  const [showTravelPostForm, setShowTravelPostForm] = useState(false);

  const currencyMeta = getCurrencyMeta(currentUser);

  const TRAVEL_ESCROW_OPTIONS: Record<
    EscrowPlan,
    { label: string; short: string; desc: string }
  > = {
    full_hold: {
      label: lang === 'fr' ? '100% Bloqué jusqu’à l’arrivée' : '100% Hold Until Arrival',
      short: lang === 'fr' ? 'Séquestre : 100% Bloqué' : 'Escrow: 100% Hold',
      desc:
        lang === 'fr'
          ? 'Le tarif complet reste protégé sous séquestre jusqu’à la fin du trajet.'
          : 'Full fare stays safely locked in escrow until the ride finishes.'
    },
    split_30_70: {
      label: lang === 'fr' ? '30% à l’embarquement / 70% à l’arrivée' : '30% On Boarding / 70% On Finish',
      short: lang === 'fr' ? 'Séquestre : 30% / 70%' : 'Escrow: 30% / 70% Split',
      desc:
        lang === 'fr'
          ? '30% libérés à la validation du code d’embarquement ; 70% à l’arrivée.'
          : '30% releases upon boarding code verification; 70% releases when completed.'
    },
    upfront_locked: {
      label: lang === 'fr' ? 'Déblocage par paliers vérifiés' : 'Upfront Milestone Lock',
      short: lang === 'fr' ? 'Séquestre : Paliers' : 'Escrow: Milestone Lock',
      desc:
        lang === 'fr'
          ? 'Envoyez le montant total au portefeuille du prestataire. Il peut le voir mais ne peut pas l’utiliser tant que vous ne l’approuvez pas.'
          : "Send the full amount to service provider's wallet. He can see it but can't use the money till you approve."
    }
  };

  const luggageLabel = (val: TravelRide['luggageAllowance'] | string) => {
    if (lang !== 'fr') return val;
    if (val === 'Small Bag') return 'Petit sac';
    if (val === 'Medium Suitcase') return 'Valise moyenne';
    if (val === 'Large Luggage') return 'Grand bagage';
    if (val === 'Extra Cargo') return 'Colis / Cargo';
    return val;
  };

  // Filters
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterSeats, setFilterSeats] = useState(1);
  const [filterMaxCfa, setFilterMaxCfa] = useState(50000);
  const [filterLuggage, setFilterLuggage] = useState('');

  // Paid Route Availability Alert (500 CFA)
  const [isAlertDrawerOpen, setIsAlertDrawerOpen] = useState(false);
  const [alertFrom, setAlertFrom] = useState('Bamenda');
  const [alertTo, setAlertTo] = useState('Douala');
  const [alertDateDraft, setAlertDateDraft] = useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [alertDates, setAlertDates] = useState<string[]>([]);

  // Offer Ride State (string-backed totalSeatsStr & pricePerSeatLocal)
  const [offerForm, setOfferForm] = useState({
    fromTown: currentUser.town || 'Bamenda',
    toTown: 'Douala',
    departureDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    departureTime: '07:00',
    totalSeatsStr: '4',
    pricePerSeatLocal: String(cfaToLocalAmount(6000, currentUser)),
    luggageAllowance: 'Medium Suitcase' as TravelRide['luggageAllowance'],
    escrowPlan: 'full_hold' as EscrowPlan,
    plateNumber: '',
    vehiclePhotos: [] as string[],
    passengerInstructions: ''
  });

  // Booking & Boarding + Escrow Confirmation Prompt
  const [seatCountByRide, setSeatCountByRide] = useState<Record<string, number>>({});
  const [pendingBookConfirm, setPendingBookConfirm] = useState<{
    ride: TravelRide;
    seats: number;
    totalCfa: number;
  } | null>(null);
  const [verifyCodeByRide, setVerifyCodeByRide] = useState<Record<string, string>>({});
  const [partialPayByBooking, setPartialPayByBooking] = useState<Record<string, string>>({});

  // Driver Reviews Modal
  const [reviewTargetRide, setReviewTargetRide] = useState<TravelRide | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Passenger Rating Modal (Driver -> Passenger) & Passenger Reviews Inspect
  const [ratingPassengerTarget, setRatingPassengerTarget] = useState<{
    booking: RideBooking;
    ride: TravelRide;
  } | null>(null);
  const [passengerStars, setPassengerStars] = useState(5);
  const [passengerReviewText, setPassengerReviewText] = useState('');
  const [inspectPassengerProfile, setInspectPassengerProfile] = useState<{
    passengerId: string;
    passengerName: string;
  } | null>(null);

  // Dispute modal
  const [disputingBooking, setDisputingBooking] = useState<RideBooking | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  // Inline Ride Card Dual Chat (Private pre-booking + Group Ride Forum post-booking)
  const [expandedChatRideId, setExpandedChatRideId] = useState<string | null>(null);
  const [chatTabByRide, setChatTabByRide] = useState<Record<string, 'private' | 'forum'>>({});
  const [driverPrivateRecipientByRide, setDriverPrivateRecipientByRide] = useState<
    Record<string, string>
  >({});
  const [tripMsgsByRide, setTripMsgsByRide] = useState<Record<string, TripChatMessage[]>>({});
  const [tripChatTextByRide, setTripChatTextByRide] = useState<Record<string, string>>({});
  const [tripPhotoByRide, setTripPhotoByRide] = useState<Record<string, string>>({});
  const [replyingToByRide, setReplyingToByRide] = useState<
    Record<string, ChatReplyQuote | null>
  >({});
  const [voiceOpenForRideId, setVoiceOpenForRideId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const rideTypingTimerRef = useRef<number | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isKYCApproved = currentUser.kycStatus === 'approved';
  const availableCfa = isGuest ? 0 : storage.calculateAvailableBalanceCfa(currentUser.id);

  useEffect(() => {
    if (initialRideId) {
      const target = rides.find((r) => r.id === initialRideId);
      if (target) {
        const myBk = bookings.find(
          (b) => b.rideId === target.id && b.passengerId === currentUser.id && b.status !== 'refunded'
        );
        setExpandedChatRideId(target.id);
        setTripMsgsByRide((prev) => ({
          ...prev,
          [target.id]: storage.getTripChatMessages(target.id)
        }));
        if (myBk || target.driverId === currentUser.id) {
          setChatTabByRide((prev) => ({ ...prev, [target.id]: prev[target.id] || 'forum' }));
        }
        if (target.driverId === currentUser.id || myBk) {
          setSubTab('trips');
        } else {
          setSubTab('find');
        }
      }
      onClearInitialRide?.();
    }
  }, [initialRideId, rides, bookings, currentUser.id, onClearInitialRide]);

  useEffect(() => {
  
  return () => {
      if (rideTypingTimerRef.current) window.clearTimeout(rideTypingTimerRef.current);
      if (expandedChatRideId) {
        realtime.sendTyping(
          `ride_${expandedChatRideId}`,
          currentUser.id,
          currentUser.displayName,
          false
        );
        realtime.sendTyping(
          `ride_forum_${expandedChatRideId}`,
          currentUser.id,
          currentUser.displayName,
          false
        );
      }
    };
  }, [expandedChatRideId, currentUser.id, currentUser.displayName]);

  const requireSimpleAccess = (): boolean => {
    if (isGuest) {
      onRequireRegistration?.('simple');
      return false;
    }
    return true;
  };

  // Posting a traveller request is free. Only browsing the postings (weekly
  // access) costs 500 CFA — that is where drivers find people to travel with.
  const handlePostTravelRequest = () => {
    if (!requireSimpleAccess()) return;
    const toTown = requestForm.toTown.trim();
    if (!toTown || !requestForm.travelDate) {
      setFeedback({
        type: 'error',
        message: lang === 'fr' ? 'Choisissez une destination et une date.' : 'Choose a destination and date.'
      });
      return;
    }
    const amount = Math.max(0, Math.round(Number(requestForm.preferredAmountCfa) || 0));
    const request: TravelRequest = {
      id: `travreq_${Date.now()}`,
      userId: currentUser.id,
      userName: currentUser.displayName,
      userPhoto: currentUser.profilePicture,
      fromTown: currentUser.town || '',
      toTown,
      travelDate: requestForm.travelDate,
      hasSmallLuggage: requestForm.hasSmallLuggage,
      preferredAmountCfa: amount,
      escrowPlan: requestForm.escrowPlan,
      note: requestForm.note.trim() || undefined,
      status: 'open',
      createdAt: new Date().toISOString()
    };
    storage.addTravelRequest(request);
    setTravelRequests(storage.getTravelRequests());
    onRefreshUser?.();
    setFeedback({
      type: 'success',
      message: lang === 'fr' ? 'Votre demande de voyage est publiée !' : 'Your travel request is posted!'
    });
  };

  const handleUnlockRequestAccess = async () => {
    if (!requireSimpleAccess()) return;
    const result = await storage.purchaseTravelRequestAccess(currentUser.id, currentUser.walletId);
    setHasRequestAccess(storage.hasTravelRequestAccess(currentUser.id));
    onRefreshUser?.();
    setFeedback({ type: result.ok ? 'success' : 'error', message: result.message });
  };

  const refreshAll = () => {
    setRides(storage.getTravelRides());
    setBookings(storage.getRideBookings());
    setTravelRequests(storage.getTravelRequests());
    setHasRequestAccess(storage.hasTravelRequestAccess(currentUser.id));
    if (expandedChatRideId) {
      setTripMsgsByRide((prev) => ({
        ...prev,
        [expandedChatRideId]: storage.getTripChatMessages(expandedChatRideId)
      }));
    }
    onRefreshUser?.();
  };

  // Server-sync the open ride chat (initial load + live polling).
  useEffect(() => {
    if (!expandedChatRideId) return;
    let cancelled = false;
    const load = () => {
      void storage.hydrateTripChat(expandedChatRideId).then((msgs) => {
        if (!cancelled) {
          setTripMsgsByRide((prev) => ({ ...prev, [expandedChatRideId]: msgs }));
          markChatRead('/api/community/messages', { kind: 'trip', roomId: expandedChatRideId });
        }
      });
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [expandedChatRideId]);

  const getDriverCompletedCount = (driverId: string) => {
    return rides.filter((r) => r.driverId === driverId && storage.isRideCompleted(r, bookings)).length;
  };

  const getRideSeatCfa = (ride: TravelRide) =>
    ride.priceCfaPerSeat ?? ride.priceSparksPerSeat * 500;

  const formatRideDate = (dateStr?: string, timeStr?: string) => {
    if (!dateStr) return 'N/A';
    const parsed = new Date(timeStr ? `${dateStr}T${timeStr}` : dateStr);
    if (Number.isNaN(parsed.getTime())) {
      return timeStr ? `${dateStr} • ${timeStr}` : dateStr;
    }
    const formattedDate = parsed.toLocaleDateString(lang === 'fr' ? 'fr-FR' : [], {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
    return timeStr ? `${formattedDate} • ${timeStr}` : formattedDate;
  };

  const formatDateTime = (iso?: string) => {
    if (!iso) return 'N/A';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(lang === 'fr' ? 'fr-FR' : [], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatTripDuration = (startIso?: string, endIso?: string) => {
    if (!startIso || !endIso) return null;
    const startMs = new Date(startIso).getTime();
    const endMs = new Date(endIso).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return null;
    const totalSeconds = Math.max(1, Math.round((endMs - startMs) / 1000));
    if (totalSeconds < 60) return `${totalSeconds}s`;
    const totalMinutes = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    if (totalMinutes < 60) {
      return secs > 0 && totalMinutes < 5
        ? `${totalMinutes}m ${secs}s`
        : `${totalMinutes} min${totalMinutes === 1 ? '' : 's'}`;
    }
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hours < 24) {
      return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
    }
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `${days}j ${remHours}h ${mins}m` : `${days}${lang === 'fr' ? 'j' : 'd'} ${mins}m`;
  };

  const handleVehiclePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    void processAndUploadMediaFile(file, { publicUpload: true }).then((url) => {
      if (url) {
        setOfferForm((prev) => ({
          ...prev,
          vehiclePhotos: [...prev.vehiclePhotos.slice(0, 3), url]
        }));
      }
    });
  };

  const handleOfferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSimpleAccess()) return;
    if (!isKYCApproved) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? "La vérification d'identité (KYC) est requise pour proposer un trajet."
            : 'Approved ID Verification (KYC) is required to offer rides.'
      });
      return;
    }
    if (offerForm.fromTown === offerForm.toTown) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Les villes de départ et d’arrivée doivent être différentes.'
            : 'Departure and arrival towns must be different.'
      });
      return;
    }
    if (!offerForm.plateNumber.trim()) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Veuillez saisir la plaque d’immatriculation du véhicule.'
            : 'Please enter the vehicle plate number.'
      });
      return;
    }

    const seatsNum = Math.max(1, Math.min(14, parseInt(offerForm.totalSeatsStr, 10) || 1));
    const seatCfa = Math.max(
      500,
      localToCfaAmount(parseFloat(offerForm.pricePerSeatLocal) || 0, currentUser)
    );

    const newRide: TravelRide = {
      id: `ride_${Date.now()}`,
      driverId: currentUser.id,
      driverName: currentUser.displayName,
      driverPhoto: currentUser.profilePicture,
      driverVerified: true,
      fromTown: offerForm.fromTown,
      toTown: offerForm.toTown,
      departureDate: offerForm.departureDate,
      departureTime: offerForm.departureTime,
      totalSeats: seatsNum,
      availableSeats: seatsNum,
      priceSparksPerSeat: Math.round(seatCfa / 500),
      priceCfaPerSeat: seatCfa,
      luggageAllowance: offerForm.luggageAllowance,
      escrowPlan: offerForm.escrowPlan,
      plateNumber: offerForm.plateNumber.trim().toUpperCase(),
      vehiclePhotos: offerForm.vehiclePhotos,
      passengerInstructions: offerForm.passengerInstructions.trim() || undefined,
      status: 'scheduled',
      createdAt: new Date().toISOString()
    };

    storage.setTravelRides([newRide, ...rides]);
    storage.triggerMatchingTravelAlerts(newRide);
    setFeedback({
      type: 'success',
      message:
        lang === 'fr'
          ? `Trajet publié : ${newRide.fromTown} → ${newRide.toTown} ! Abonnés notifiés.`
          : `Ride posted: ${newRide.fromTown} → ${newRide.toTown}! Route subscribers notified.`
    });
    refreshAll();
    setSubTab('trips');
  };

  // Item 7: Prompt before locking escrow when booking a ride
  const handleBookRide = (ride: TravelRide) => {
    if (!requireSimpleAccess()) return;
    const seats = seatCountByRide[ride.id] || 1;
    const totalCfa = seats * getRideSeatCfa(ride);
    setPendingBookConfirm({ ride, seats, totalCfa });
  };

  const handleConfirmBookRide = () => {
    if (!pendingBookConfirm) return;
    const { ride, seats } = pendingBookConfirm;
    setPendingBookConfirm(null);

    const res = storage.bookTravelRide(ride.id, currentUser, seats);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      refreshAll();
      setSubTab('trips');
    }
  };

  // Item 8: Automatic 24-Hour Trip Cancellation Refund
  const handlePassengerCancelBooking = (booking: RideBooking) => {
    const res = storage.cancelRideBookingByPassenger(booking.id, currentUser.id);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      refreshAll();
    }
  };

  const handleVerifyBoarding = (rideId: string) => {
    const code = verifyCodeByRide[rideId] || '';
    const res = storage.verifyBoardingCode(rideId, code);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setVerifyCodeByRide((prev) => ({ ...prev, [rideId]: '' }));
      refreshAll();
    }
  };

  const handlePayDriver = (bookingId: string, amountCfa?: number) => {
    const res = storage.payTravelRide(bookingId, currentUser.id, amountCfa);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setPartialPayByBooking((prev) => ({ ...prev, [bookingId]: '' }));
      refreshAll();
    }
  };

  const handleCancelRide = (rideId: string) => {
    const res = storage.cancelRideAndRefund(rideId);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    refreshAll();
  };

  const handleSubmitDispute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputingBooking || !disputeReason.trim()) return;
    storage.disputeRideBooking(disputingBooking.id, disputeReason.trim());
    setDisputingBooking(null);
    setDisputeReason('');
    setFeedback({
      type: 'success',
      message:
        lang === 'fr'
          ? 'Litige envoyé à la file d’arbitrage Admin.'
          : 'Dispute submitted to Admin Arbitration queue.'
    });
    refreshAll();
  };

  const handlePingConsentedGps = (ride: TravelRide) => {
    const fallbackCoords = getTownCoordinates(ride.fromTown) || { lat: 4.0511, lng: 9.7679 };
    const applyCoords = (lat: number, lng: number) => {
      const updated = rides.map((r) =>
        r.id === ride.id
          ? {
              ...r,
              liveGpsEnabled: true,
              liveGpsCoords: {
                lat: Number(lat.toFixed(4)),
                lng: Number(lng.toFixed(4)),
                updatedAt: new Date().toISOString()
              }
            }
          : r
      );
      storage.setTravelRides(updated);
      setRides(updated);
      setFeedback({
        type: 'success',
        message:
          lang === 'fr'
            ? 'Position GPS en direct partagée avec les passagers.'
            : 'Consented live GPS ping updated for trip passengers.'
      });
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => applyCoords(pos.coords.latitude, pos.coords.longitude),
        () => applyCoords(fallbackCoords.lat, fallbackCoords.lng),
        { timeout: 4000 }
      );
    } else {
      applyCoords(fallbackCoords.lat, fallbackCoords.lng);
    }
  };

  const handleToggleRideChat = (ride: TravelRide, defaultTab?: 'private' | 'forum') => {
    if (!requireSimpleAccess()) return;
    if (expandedChatRideId === ride.id && !defaultTab) {
      setExpandedChatRideId(null);
      return;
    }
    const msgs = storage.getTripChatMessages(ride.id);
    setTripMsgsByRide((prev) => ({ ...prev, [ride.id]: msgs }));
    const myActiveBooking = bookings.find(
      (b) => b.rideId === ride.id && b.passengerId === currentUser.id && b.status !== 'refunded'
    );
    const canSeeForum = ride.driverId === currentUser.id || Boolean(myActiveBooking);
    const nextTab = defaultTab
      ? defaultTab === 'forum' && !canSeeForum
        ? 'private'
        : defaultTab
      : canSeeForum
      ? chatTabByRide[ride.id] || 'private'
      : 'private';
    setChatTabByRide((prev) => ({ ...prev, [ride.id]: nextTab }));
    setExpandedChatRideId(ride.id);
  };

  const handleTripPhotoUpload = (rideId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    void processAndUploadMediaFile(file).then((url) => {
      if (url) {
        setTripPhotoByRide((prev) => ({ ...prev, [rideId]: url }));
      }
    });
    e.target.value = '';
  };

  const handleSendRideCardMessage = (
    ride: TravelRide,
    e?: React.FormEvent,
    voiceData?: RecordedAudioData
  ) => {
    if (e) e.preventDefault();
    if (!requireSimpleAccess()) return;
    const myActiveBooking = bookings.find(
      (b) => b.rideId === ride.id && b.passengerId === currentUser.id && b.status !== 'refunded'
    );
    const isDriver = ride.driverId === currentUser.id;
    const canSeeForum = isDriver || Boolean(myActiveBooking);
    const channel: 'private' | 'forum' =
      (chatTabByRide[ride.id] || 'private') === 'forum' && canSeeForum ? 'forum' : 'private';

    const text = (tripChatTextByRide[ride.id] || '').trim();
    const imageUrl = tripPhotoByRide[ride.id];
    if (!voiceData && !text && !imageUrl) return;

    let recipientId: string | undefined;
    if (channel === 'private') {
      if (isDriver) {
        const msgs = tripMsgsByRide[ride.id] || storage.getTripChatMessages(ride.id);
        const privateParticipantIds = Array.from(
          new Set([
            ...msgs
              .filter((m) => (m.channel || 'private') === 'private')
              .flatMap((m) => [m.senderId, m.recipientId].filter(Boolean) as string[])
              .filter((id) => id !== ride.driverId),
            ...bookings
              .filter((b) => b.rideId === ride.id && b.status !== 'refunded')
              .map((b) => b.passengerId)
          ])
        );
        recipientId = driverPrivateRecipientByRide[ride.id] || privateParticipantIds[0];
        if (!recipientId) {
          setFeedback({
            type: 'error',
            message:
              lang === 'fr'
                ? 'Sélectionnez un passager ou attendez son premier message privé.'
                : 'Select a passenger inquiry or wait for a passenger to message you privately first.'
          });
          return;
        }
      } else {
        recipientId = ride.driverId;
      }
    }

    const msg: TripChatMessage = {
      id: `tchat_${Date.now()}`,
      rideId: ride.id,
      channel,
      recipientId,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      text: text || (voiceData ? '' : imageUrl ? (lang === 'fr' ? 'A envoyé une photo' : 'Sent a photo') : ''),
      imageUrl: imageUrl || undefined,
      voiceUrl: voiceData?.blobUrl,
      voiceDuration: voiceData?.duration,
      isVoiceNote: Boolean(voiceData),
      replyTo: replyingToByRide[ride.id] || undefined,
      createdAt: new Date().toISOString()
    };
    storage.addTripChatMessage(msg);
    if (recipientId) {
      storage.addNotification({
        id: `notif_trip_${Date.now()}`,
        userId: recipientId,
        title: currentUser.displayName,
        message: msg.text || (voiceData ? '🎙️ Voice note' : '📷 Photo'),
        type: 'message',
        relatedId: `ride_${ride.id}_${channel}`,
        read: false,
        createdAt: new Date().toISOString()
      });
    }
    if (rideTypingTimerRef.current) window.clearTimeout(rideTypingTimerRef.current);
    realtime.sendTyping(
      channel === 'forum' ? `ride_forum_${ride.id}` : `ride_${ride.id}`,
      currentUser.id,
      currentUser.displayName,
      false
    );
    setTripMsgsByRide((prev) => ({
      ...prev,
      [ride.id]: storage.getTripChatMessages(ride.id)
    }));
    setTripChatTextByRide((prev) => ({ ...prev, [ride.id]: '' }));
    setTripPhotoByRide((prev) => {
      const next = { ...prev };
      delete next[ride.id];
      return next;
    });
    setReplyingToByRide((prev) => ({ ...prev, [ride.id]: null }));
    setVoiceOpenForRideId(null);
  };

  const handleToggleForumPrivacy = (booking: RideBooking, hideInForum: boolean) => {
    storage.setBookingForumPrivacy(booking.id, currentUser.id, hideInForum);
    refreshAll();
    setFeedback({
      type: 'success',
      message: hideInForum
        ? lang === 'fr'
          ? 'Votre nom est maintenant masqué dans ce forum.'
          : 'Your name is now hidden in this ride group forum.'
        : lang === 'fr'
        ? 'Vous êtes maintenant visible dans ce forum.'
        : 'You are now visible in this ride group forum.'
    });
  };

  const handleSubmitPassengerRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingPassengerTarget) return;
    const { booking, ride } = ratingPassengerTarget;
    if (booking.passengerId === currentUser.id) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Vous ne pouvez pas vous noter vous-même.'
            : 'You cannot rate yourself.'
      });
      return;
    }
    const rating: PassengerRating = {
      id: `prat_${Date.now()}`,
      rideId: ride.id,
      bookingId: booking.id,
      passengerId: booking.passengerId,
      passengerName: booking.passengerName,
      driverId: currentUser.id,
      driverName: currentUser.displayName,
      driverPhoto: currentUser.profilePicture,
      rating: passengerStars,
      comment:
        passengerReviewText.trim() ||
        (lang === 'fr' ? 'Passager ponctuel et respectueux.' : 'Punctual and respectful passenger.'),
      createdAt: new Date().toISOString()
    };
    storage.addPassengerRating(rating);
    setRatingPassengerTarget(null);
    setPassengerStars(5);
    setPassengerReviewText('');
    setFeedback({
      type: 'success',
      message:
        lang === 'fr'
          ? `Merci ! Vous avez noté ${booking.passengerName} (${passengerStars}★) pour aider les autres chauffeurs.`
          : `Thank you! Rated ${booking.passengerName} ${passengerStars}★ to help future drivers.`
    });
    refreshAll();
  };

  const renderRideChatBox = (ride: TravelRide) => {
    const isDriver = !isGuest && ride.driverId === currentUser.id;
    const myBooking = isGuest
      ? undefined
      : bookings.find(
          (b) => b.rideId === ride.id && b.passengerId === currentUser.id && b.status !== 'refunded'
        );
    const canAccessForum = isDriver || Boolean(myBooking);
    const activeTab: 'private' | 'forum' =
      (chatTabByRide[ride.id] || 'private') === 'forum' && canAccessForum ? 'forum' : 'private';

    const allRideMsgs = tripMsgsByRide[ride.id] || storage.getTripChatMessages(ride.id);
    const allUsers = storage.getUsers();
    const bookedForRide = bookings.filter(
      (b) => b.rideId === ride.id && b.status !== 'refunded'
    );

    const privateThreadUserIds = Array.from(
      new Set([
        ...allRideMsgs
          .filter((m) => (m.channel || 'private') === 'private')
          .flatMap((m) => [m.senderId, m.recipientId].filter(Boolean) as string[])
          .filter((id) => id !== ride.driverId),
        ...bookedForRide.map((b) => b.passengerId)
      ])
    );

    const selectedDriverRecipient =
      driverPrivateRecipientByRide[ride.id] || privateThreadUserIds[0] || '';

    const visibleMessages = allRideMsgs.filter((m) => {
      const ch = m.channel || 'private';
      if (activeTab === 'forum') return ch === 'forum';
      if (ch !== 'private') return false;
      if (isDriver) {
        if (!selectedDriverRecipient) return false;
        return (
          (m.senderId === currentUser.id && m.recipientId === selectedDriverRecipient) ||
          (m.senderId === selectedDriverRecipient && (!m.recipientId || m.recipientId === ride.driverId))
        );
      }
      return (
        m.senderId === currentUser.id ||
        m.recipientId === currentUser.id ||
        (m.senderId === ride.driverId && !m.recipientId)
      );
    });

    const visibleForumMembers = [
      { id: ride.driverId, name: `${ride.driverName} (${lang === 'fr' ? 'Chauffeur' : 'Driver'})` },
      ...bookedForRide
        .filter(
          (b) =>
            !b.hideInForum && !(ride.hiddenForumUserIds || []).includes(b.passengerId)
        )
        .map((b) => ({ id: b.passengerId, name: b.passengerName }))
    ];

    const peerIdForPresence = isDriver ? selectedDriverRecipient : ride.driverId;
    const peerUserForPresence = peerIdForPresence
      ? allUsers.find((u) => u.id === peerIdForPresence)
      : undefined;

    const draftText = tripChatTextByRide[ride.id] || '';
    const draftPhoto = tripPhotoByRide[ride.id] || '';
    const replyQuote = replyingToByRide[ride.id] || null;
    const roomId = activeTab === 'forum' ? `ride_forum_${ride.id}` : `ride_${ride.id}`;

    return (
      <div className="mt-2 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] overflow-hidden">
        {/* Chat Tabs & Live Status Header */}
        <div className="p-2.5 bg-white border-b border-[#EFE3DB] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#FAF4F0] p-1 rounded-xl border border-[#E5D7CE] flex-1">
              <button
                type="button"
                onClick={() =>
                  setChatTabByRide((prev) => ({ ...prev, [ride.id]: 'private' }))
                }
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                  activeTab === 'private'
                    ? 'bg-white text-[#FF4A70] shadow-2xs'
                    : 'text-[#8A767E]'
                }`}
              >
                {isDriver
                  ? lang === 'fr'
                    ? 'Demandes Privées'
                    : 'Private Inquiries'
                  : lang === 'fr'
                  ? 'Privé avec Chauffeur'
                  : 'Private with Driver'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!canAccessForum) {
                    setFeedback({
                      type: 'error',
                      message:
                        lang === 'fr'
                          ? 'Réservez une place pour débloquer le Forum du trajet.'
                          : 'Book a seat on this ride to unlock the Group Ride Forum.'
                    });
                    return;
                  }
                  setChatTabByRide((prev) => ({ ...prev, [ride.id]: 'forum' }));
                }}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition inline-flex items-center justify-center gap-1 ${
                  activeTab === 'forum'
                    ? 'bg-white text-[#FF4A70] shadow-2xs'
                    : canAccessForum
                    ? 'text-[#8A767E]'
                    : 'text-[#A8969E] opacity-70'
                }`}
              >
                {!canAccessForum && <Lock size={10} />}
                <span>
                  {lang === 'fr' ? 'Forum Groupe' : 'Group Forum'} ({bookedForRide.length + 1})
                </span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setExpandedChatRideId(null)}
              className="p-1 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              title={lang === 'fr' ? 'Fermer le chat' : 'Close ride chat'}
            >
              <X size={13} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap px-0.5">
            {activeTab === 'private' ? (
              <PresenceBadge
                userId={peerIdForPresence || undefined}
                roomId={roomId}
                fallbackLastSeen={peerUserForPresence?.lastSeenAt}
                currentUserId={currentUser.id}
              />
            ) : (
              <PresenceBadge roomId={roomId} currentUserId={currentUser.id} />
            )}

            {activeTab === 'forum' && myBooking && (
              <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#5C454F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(myBooking.hideInForum)}
                  onChange={(e) => handleToggleForumPrivacy(myBooking, e.target.checked)}
                  className="accent-[#FF4A70] w-3.5 h-3.5"
                />
                <EyeOff size={10} className="text-[#8A767E]" />
                <span>
                  {lang === 'fr' ? 'Masquer mon nom dans le forum' : "Don't appear in ride forum"}
                </span>
              </label>
            )}
          </div>

          {/* Driver Passenger Selector for Private Threads */}
          {activeTab === 'private' && isDriver && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {privateThreadUserIds.length === 0 ? (
                <span className="text-[10px] text-[#8A767E]">
                  {lang === 'fr'
                    ? 'Aucune demande privée de passager pour le moment.'
                    : 'No passenger private inquiries yet.'}
                </span>
              ) : (
                privateThreadUserIds.map((pid) => {
                  const pu = allUsers.find((u) => u.id === pid);
                  const bInfo = bookedForRide.find((b) => b.passengerId === pid);
                  const label = pu?.displayName || bInfo?.passengerName || (lang === 'fr' ? 'Passager' : 'Passenger');
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() =>
                        setDriverPrivateRecipientByRide((prev) => ({
                          ...prev,
                          [ride.id]: pid
                        }))
                      }
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer border ${
                        selectedDriverRecipient === pid
                          ? 'bg-[#2D151E] text-white border-[#2D151E]'
                          : 'bg-[#FAF4F0] text-[#5C454F] border-[#E5D7CE]'
                      }`}
                    >
                      {label}
                      {bInfo
                        ? lang === 'fr'
                          ? ' (Réservé)'
                          : ' (Booked)'
                        : lang === 'fr'
                        ? ' (Question)'
                        : ' (Inquiry)'}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Visible Forum Participants Bar */}
          {activeTab === 'forum' && (
            <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-[#8A767E]">
              <span className="font-bold text-[#2D151E]">
                {lang === 'fr' ? 'Membres :' : 'Members:'}
              </span>
              {visibleForumMembers.map((m) => (
                <span
                  key={m.id}
                  className="px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] font-semibold"
                >
                  {m.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Messages Area */}
        <div className="max-h-60 overflow-y-auto p-3 space-y-2">
          {visibleMessages.length === 0 ? (
            <p className="text-center text-[11px] text-[#8A767E] py-4">
              {activeTab === 'private'
                ? isDriver
                  ? lang === 'fr'
                    ? 'Vos messages privés 1-à-1 avec les passagers apparaissent ici.'
                    : 'Private 1-on-1 messages with prospective or booked passengers appear here.'
                  : lang === 'fr'
                  ? 'Posez vos questions au chauffeur sur le point de rendez-vous ou les bagages avant de réserver.'
                  : 'Ask the driver about pickup point, luggage, or departure time before booking.'
                : lang === 'fr'
                ? 'Forum débloqué ! Coordonnez le départ avec le chauffeur et les passagers par texte, photo ou note vocale.'
                : 'Group Ride Forum unlocked! Coordinate pickup with your driver & fellow passengers via text, photo, or voice note.'}
            </p>
          ) : (
            visibleMessages.map((m) => {
              const mine = m.senderId === currentUser.id;
              const senderBooking = bookedForRide.find((b) => b.passengerId === m.senderId);
              const isHiddenSender =
                activeTab === 'forum' &&
                !mine &&
                m.senderId !== ride.driverId &&
                (Boolean(senderBooking?.hideInForum) ||
                  (ride.hiddenForumUserIds || []).includes(m.senderId));
              const displaySender = isHiddenSender
                ? lang === 'fr'
                  ? 'Passager Anonyme'
                  : 'Anonymous Passenger'
                : m.senderName;
              const quote: ChatReplyQuote = {
                messageId: m.id,
                senderName: displaySender,
                textPreview:
                  m.text ||
                  (m.isVoiceNote
                    ? lang === 'fr'
                      ? 'Note vocale'
                      : 'Voice note'
                    : m.imageUrl
                    ? 'Photo'
                    : 'Message')
              };

              return (
                <SwipeToReplyBubble
                  key={m.id}
                  alignRight={mine}
                  onReply={() => setReplyingToByRide((prev) => ({ ...prev, [ride.id]: quote }))}
                >
                  <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] text-[#8A767E]">{displaySender}</span>
                      {mine && (
                        <button
                          type="button"
                          onClick={() => {
                            if (storage.deleteTripChatMessage(m.id, currentUser.id)) {
                              setTripMsgsByRide((prev) => ({
                                ...prev,
                                [ride.id]: storage.getTripChatMessages(ride.id)
                              }));
                            }
                          }}
                          title={lang === 'fr' ? 'Supprimer' : 'Delete message'}
                          className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer"
                        >
                          <Trash2 size={10} />
                        </button>
                      )}
                    </div>
                    <div
                      className={`px-3 py-2 rounded-2xl text-xs max-w-[85%] space-y-1.5 ${
                        mine
                          ? 'bg-[#FF4A70] text-white rounded-br-xs'
                          : 'bg-white border border-[#EFE3DB] text-[#2D151E] rounded-bl-xs'
                      }`}
                    >
                      {m.replyTo && (
                        <ReplyQuotePreview replyTo={m.replyTo} onDarkBubble={mine} />
                      )}
                      {m.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(m.imageUrl || null)}
                          className="block rounded-xl overflow-hidden cursor-pointer"
                        >
                          <img
                            src={m.imageUrl}
                            alt="Ride attachment"
                            className="max-h-40 rounded-xl object-cover"
                          />
                        </button>
                      )}
                      {(m.voiceUrl || m.isVoiceNote) && (
                        <div className="min-w-[175px]">
                          <AudioPlayer
                            audioUrl={m.voiceUrl}
                            duration={m.voiceDuration || 4}
                            userName={mine ? (lang === 'fr' ? 'Moi' : 'You') : displaySender}
                            seed={m.id}
                            compact={false}
                          />
                        </div>
                      )}
                      {m.text && <p>{m.text}</p>}
                      {mine && <MessageTicks read={m.read} onDark />}
                    </div>
                  </div>
                </SwipeToReplyBubble>
              );
            })
          )}
        </div>

        {replyQuote && (
          <ReplyComposerBanner
            replyingTo={replyQuote}
            onCancel={() => setReplyingToByRide((prev) => ({ ...prev, [ride.id]: null }))}
          />
        )}

        {draftPhoto && (
          <div className="px-3 py-1.5 bg-white border-t border-[#EFE3DB] flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-2">
              <img
                src={draftPhoto}
                alt="Preview"
                className="w-8 h-8 rounded-lg object-cover border border-[#FF4A70]"
              />
              <span className="font-bold text-[#2D151E]">
                {lang === 'fr' ? 'Photo prête' : 'Photo ready'}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setTripPhotoByRide((prev) => {
                  const next = { ...prev };
                  delete next[ride.id];
                  return next;
                })
              }
              className="text-rose-600 cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => handleSendRideCardMessage(ride, e)}
          className="p-2.5 bg-white border-t border-[#EFE3DB] flex items-center gap-1.5"
        >
          <label
            className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border border-[#E5D7CE] cursor-pointer shrink-0"
            title={lang === 'fr' ? 'Envoyer une photo' : 'Send photo'}
          >
            <ImageIcon size={14} />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleTripPhotoUpload(ride.id, e)}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => setVoiceOpenForRideId(ride.id)}
            className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#FF4A70] border border-[#E5D7CE] cursor-pointer shrink-0"
            title={lang === 'fr' ? 'Envoyer note vocale' : 'Send voice note'}
          >
            <Mic size={14} />
          </button>
          <input
            type="text"
            value={draftText}
            onChange={(e) => {
              const val = e.target.value;
              setTripChatTextByRide((prev) => ({ ...prev, [ride.id]: val }));
              if (rideTypingTimerRef.current) window.clearTimeout(rideTypingTimerRef.current);
              if (val.trim()) {
                realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, true);
                rideTypingTimerRef.current = window.setTimeout(() => {
                  realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                }, 2000);
              } else {
                realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
              }
            }}
            placeholder={
              activeTab === 'forum'
                ? lang === 'fr'
                  ? 'Message au forum du trajet...'
                  : 'Message group ride forum...'
                : isDriver
                ? lang === 'fr'
                  ? 'Répondre en privé au passager...'
                  : 'Reply privately to passenger...'
                : lang === 'fr'
                ? 'Contacter le chauffeur en privé...'
                : 'Message driver privately...'
            }
            className="flex-1 min-w-0 bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-3 py-1.5 text-xs text-[#2D151E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draftText.trim() && !draftPhoto}
            className="p-2 rounded-full bg-[#FF4A70] disabled:opacity-40 text-white cursor-pointer shrink-0"
          >
            <Send size={13} />
          </button>
        </form>
      </div>
    );
  };

  const handleSubscribeRouteAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSimpleAccess()) return;
    if (alertFrom === alertTo) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Les villes de départ et de destination doivent être différentes.'
            : 'Departure and destination towns must differ.'
      });
      return;
    }
    const targetDates = alertDates.length > 0 ? alertDates : alertDateDraft ? [alertDateDraft] : [];
    const res = storage.subscribeTravelRouteAlert(currentUser, alertFrom, alertTo, targetDates);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      setIsAlertDrawerOpen(false);
      setAlertDates([]);
      refreshAll();
    }
  };

  const hasBookedDriver = (driverId: string): boolean => {
    if (isGuest) return false;
    return bookings.some(
      (b) => b.passengerId === currentUser.id && b.driverId === driverId && b.status !== 'refunded'
    );
  };

  const handleSubmitDriverReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTargetRide) return;
    if (reviewTargetRide.driverId === currentUser.id) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Vous ne pouvez pas noter votre propre conduite.'
            : 'You cannot rate your own driving.'
      });
      return;
    }
    if (!requireSimpleAccess()) return;
    if (!hasBookedDriver(reviewTargetRide.driverId)) {
      setFeedback({
        type: 'error',
        message:
          lang === 'fr'
            ? 'Seuls les passagers ayant réservé avec ce chauffeur peuvent publier un avis.'
            : 'Only passengers who have booked a ride with this driver can submit a review.'
      });
      return;
    }
    if (!reviewComment.trim()) return;
    storage.addTravelReview({
      id: `trev_${Date.now()}`,
      rideId: reviewTargetRide.id,
      driverId: reviewTargetRide.driverId,
      reviewerId: currentUser.id,
      reviewerName: currentUser.displayName,
      reviewerPhoto: currentUser.profilePicture,
      rating: reviewRating,
      comment: reviewComment.trim(),
      createdAt: new Date().toISOString()
    });
    setReviewComment('');
    setFeedback({
      type: 'success',
      message: lang === 'fr' ? 'Avis sur le chauffeur publié !' : 'Driver review posted!'
    });
    refreshAll();
  };

  // Filter AND sort highest driver rating first (especially when destination searched)
  const filteredRides = rides
    .filter((r) => {
      if (r.status === 'cancelled' || storage.isRideCompleted(r, bookings)) return false;
      if (filterFrom && r.fromTown !== filterFrom) return false;
      if (filterTo && r.toTown !== filterTo) return false;
      if (filterDate && r.departureDate !== filterDate) return false;
      if (r.availableSeats < filterSeats) return false;
      if (getRideSeatCfa(r) > filterMaxCfa) return false;
      if (filterLuggage && r.luggageAllowance !== filterLuggage) return false;
      return true;
    })
    .sort((a, b) => {
      const rateA = storage.getDriverRatingSummary(a.driverId).average;
      const rateB = storage.getDriverRatingSummary(b.driverId).average;
      if (rateB !== rateA) return rateB - rateA;
      const compA = getDriverCompletedCount(a.driverId);
      const compB = getDriverCompletedCount(b.driverId);
      if (compB !== compA) return compB - compA;
      return a.departureDate.localeCompare(b.departureDate);
    });

  const myDriverRides = isGuest ? [] : rides.filter((r) => r.driverId === currentUser.id);
  const myPassengerBookings = isGuest
    ? []
    : bookings.filter((b) => b.passengerId === currentUser.id);

  const activePassengerBookings = myPassengerBookings.filter(
    (b) => b.status === 'escrow_held' || b.status === 'boarded' || b.status === 'disputed'
  );
  const historyPassengerBookings = myPassengerBookings.filter(
    (b) => b.status === 'completed' || b.status === 'refunded'
  );

  const activeDriverRides = myDriverRides.filter(
    (r) => r.status !== 'cancelled' && !storage.isRideCompleted(r, bookings)
  );
  const historyDriverRides = myDriverRides.filter(
    (r) => r.status === 'cancelled' || storage.isRideCompleted(r, bookings)
  );

  const myRouteAlerts = isGuest ? [] : storage.getTravelRouteAlerts(currentUser.id);

  return (
    <div className="max-w-md md:max-w-2xl mx-auto w-full px-4 py-3 space-y-4 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black text-[#2D151E] flex items-center gap-2">
            <Car size={18} className="text-[#FF4A70]" />
            <span>{lang === 'fr' ? 'Voyages & Covoiturage' : 'Travel & Ride-Sharing'}</span>
          </h2>
          <p className="text-[11px] text-[#8A767E]">
            {isGuest
              ? lang === 'fr'
                ? 'Trajets publics • Inscrivez-vous pour réserver, activer les alertes & discuter'
                : 'Public routes • Register to book seats, set alerts & message drivers'
              : lang === 'fr'
              ? '75+ villes • Séquestre protégé • Code embarquement 8 caractères'
              : '75+ towns • Escrow protection • 8-char boarding codes'}
          </p>
        </div>
        {!isGuest && (
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white border border-[#E5D7CE] text-[#2D151E] shrink-0">
            {formatMoney(availableCfa, currentUser)}
          </span>
        )}
      </div>

      {feedback && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl p-3 rounded-2xl text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-700'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
            <span>{feedback.message}</span>
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2E7DF] border border-[#E5D7CE] rounded-2xl text-[11px] font-bold">
        <button
          type="button"
          onClick={() => setSubTab('find')}
          className={`py-2 rounded-xl transition cursor-pointer ${
            subTab === 'find' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          {lang === 'fr' ? 'Trouver' : 'Find a Ride'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!requireSimpleAccess()) return;
            setSubTab('offer');
          }}
          className={`py-2 rounded-xl transition cursor-pointer ${
            subTab === 'offer' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          {lang === 'fr' ? 'Proposer' : 'Offer a Ride'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!requireSimpleAccess()) return;
            setSubTab('trips');
          }}
          className={`py-2 rounded-xl transition cursor-pointer ${
            subTab === 'trips' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          {lang === 'fr' ? 'Mes Trajets' : 'My Trips'} ({myDriverRides.length + myPassengerBookings.length})
        </button>
      </div>

      {/* TAB 1: FIND A RIDE */}
      {subTab === 'find' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-2xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={filterFrom}
                onChange={(e) => setFilterFrom(e.target.value)}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
              >
                <option value="">{lang === 'fr' ? 'Départ : Toute ville' : 'From: Any Town'}</option>
                {CAMEROON_TOWN_NAMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={filterTo}
                onChange={(e) => setFilterTo(e.target.value)}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
              >
                <option value="">{lang === 'fr' ? 'Destination : Toute ville' : 'To: Any Town'}</option>
                {CAMEROON_TOWN_NAMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="relative">
                {!filterDate && (
                  <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-[11px] text-[#8A767E]">
                    {lang === 'fr' ? 'Date : Toute date' : 'Date: Any date'}
                  </span>
                )}
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label={lang === 'fr' ? 'Date : Toute date' : 'Date: Any date'}
                  className={`bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-[11px] ${
                    filterDate ? 'text-[#2D151E]' : 'text-transparent'
                  }`}
                />
              </div>
              <select
                value={filterSeats}
                onChange={(e) => setFilterSeats(parseInt(e.target.value, 10))}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-[11px] text-[#2D151E]"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}+ {lang === 'fr' ? 'places' : 'Seats'}
                  </option>
                ))}
              </select>
              <select
                value={filterLuggage}
                onChange={(e) => setFilterLuggage(e.target.value)}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-[11px] text-[#2D151E]"
              >
                <option value="">{lang === 'fr' ? 'Tous bagages' : 'Any Luggage'}</option>
                <option value="Small Bag">{luggageLabel('Small Bag')}</option>
                <option value="Medium Suitcase">{luggageLabel('Medium Suitcase')}</option>
                <option value="Large Luggage">{luggageLabel('Large Luggage')}</option>
                <option value="Extra Cargo">{luggageLabel('Extra Cargo')}</option>
              </select>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#8A767E] pt-1">
              <span>
                {lang === 'fr' ? 'Prix max :' : 'Max Price:'} {formatMoney(filterMaxCfa, currentUser)}
              </span>
              <input
                type="range"
                min={1000}
                max={50000}
                step={500}
                value={filterMaxCfa}
                onChange={(e) => setFilterMaxCfa(parseInt(e.target.value, 10))}
                className="w-36 accent-[#FF4A70]"
              />
            </div>

            {/* Paid Route Alert CTA (500 CFA) */}
            <div className="pt-2 border-t border-[#F2E7DF] flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] text-[#8A767E]">
                {lang === 'fr'
                  ? 'Recevez une alerte dès qu’un trajet ouvre à vos dates :'
                  : 'Want instant alerts when a ride opens on your dates?'}
                {myRouteAlerts.length > 0 && (
                  <span className="ml-1 font-bold text-emerald-700">
                    ({myRouteAlerts.length} {lang === 'fr' ? 'actives' : 'active'})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!requireSimpleAccess()) return;
                    if (filterFrom) setAlertFrom(filterFrom);
                    if (filterTo) setAlertTo(filterTo);
                    setIsAlertDrawerOpen(true);
                  }}
                  className="py-1.5 px-3 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing size={12} className="text-[#FF4A70]" />
                  <span>
                    {lang === 'fr' ? 'Alerte Trajet' : 'Route Alert'} ({formatMoney(500, currentUser)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!requireSimpleAccess()) return;
                    setSubTab('requests');
                  }}
                  className="py-1.5 px-3 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Luggage size={12} className="text-[#FF4A70]" />
                  <span>
                    {lang === 'fr' ? 'Je voyage' : 'I Want to Travel'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {filterTo && (
            <p className="text-[11px] text-[#8A767E] px-1">
              {lang === 'fr' ? (
                <>
                  Classés par les chauffeurs les mieux notés vers{' '}
                  <strong className="text-[#2D151E]">{filterTo}</strong>.
                </>
              ) : (
                <>
                  Sorted by highest-rated drivers heading to{' '}
                  <strong className="text-[#2D151E]">{filterTo}</strong>.
                </>
              )}
            </p>
          )}

          {/* Ride Cards */}
          {filteredRides.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-2">
              <Car size={24} className="mx-auto text-[#FF4A70]" />
              <p className="text-sm font-bold text-[#2D151E]">
                {lang === 'fr' ? 'Aucun trajet correspondant' : 'No Matching Rides'}
              </p>
              <p className="text-xs text-[#8A767E]">
                {lang === 'fr'
                  ? `Modifiez vos filtres ou activez une Alerte Trajet (${formatMoney(500, currentUser)}) pour être prévenu automatiquement.`
                  : `Adjust your town/date filters or activate a ${formatMoney(500, currentUser)} Route Alert to get notified automatically.`}
              </p>
            </div>
          ) : (
            filteredRides.map((ride) => {
              const seatsToBook = seatCountByRide[ride.id] || 1;
              const isMyRide = !isGuest && ride.driverId === currentUser.id;
              const seatPriceCfa = getRideSeatCfa(ride);
              const completedCount = getDriverCompletedCount(ride.driverId);
              const driverRating = storage.getDriverRatingSummary(ride.driverId);

              return (
                <div
                  key={ride.id}
                  className={`bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-sm ${glowProps(ride.id).className}`}
                  onClickCapture={glowProps(ride.id).onClickCapture}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-black text-[#2D151E]">
                        <MapPin size={14} className="text-[#FF4A70]" />
                        <span>
                          {ride.fromTown} → {ride.toTown}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8A767E] mt-0.5 flex items-center gap-2">
                        <span className="flex items-center gap-1">
                          <Calendar size={11} /> {ride.departureDate}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={11} /> {ride.departureTime}
                        </span>
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-black text-[#FF4A70]">
                        {formatMoney(seatPriceCfa, currentUser)}
                      </span>
                      <span className="block text-[10px] text-[#8A767E]">
                        {lang === 'fr' ? 'par place' : 'per seat'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={ride.driverPhoto}
                        alt={ride.driverName}
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5 flex-wrap">
                          <span>{ride.driverName}</span>
                          {ride.driverVerified && (
                            <ShieldCheck size={12} className="text-blue-500 shrink-0" />
                          )}
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                            <Award size={10} />
                            <span>
                              {completedCount}{' '}
                              {lang === 'fr'
                                ? completedCount === 1
                                  ? 'trajet effectué'
                                  : 'trajets effectués'
                                : completedCount === 1
                                ? 'completed ride'
                                : 'completed rides'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewTargetRide(ride);
                              setReviewRating(5);
                              setReviewComment('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-extrabold cursor-pointer"
                          >
                            <StarRatingDisplay
                              rating={driverRating.average}
                              count={driverRating.count}
                              size={10}
                              showNumeric={false}
                            />
                          </button>
                        </div>
                        <p className="text-[10px] text-[#8A767E] truncate mt-0.5">
                          {lang === 'fr' ? 'Plaque :' : 'Plate:'}{' '}
                          <span className="font-mono font-bold">{ride.plateNumber}</span> •{' '}
                          {luggageLabel(ride.luggageAllowance)}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                      <Users size={11} /> {ride.availableSeats}{' '}
                      {lang === 'fr' ? 'dispo' : 'left'}
                    </span>
                  </div>

                  {ride.vehiclePhotos.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto">
                      {ride.vehiclePhotos.map((vp, idx) => (
                        <img
                          key={idx}
                          src={vp}
                          alt="Vehicle"
                          className="w-24 h-14 rounded-xl object-cover border border-[#E5D7CE]"
                        />
                      ))}
                    </div>
                  )}

                  {ride.passengerInstructions && (
                    <p className="text-[11px] text-[#8A767E] italic">
                      {lang === 'fr' ? 'Point de départ :' : 'Pickup note:'} {ride.passengerInstructions}
                    </p>
                  )}

                  {/* Escrow Option Chosen by Driver (Visible Before Booking) */}
                  {(() => {
                    const plan = TRAVEL_ESCROW_OPTIONS[ride.escrowPlan || 'full_hold'];
                    return (
                      <div className="p-2.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-2 text-[11px]">
                        <ShieldCheck size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-extrabold text-emerald-900">{plan.short}</p>
                          <p className="text-[10px] text-emerald-800">{plan.desc}</p>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex items-center gap-2 pt-2 border-t border-[#F2E7DF] flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setReviewTargetRide(ride);
                        setReviewRating(5);
                        setReviewComment('');
                      }}
                      className="py-2 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Star size={12} className="text-amber-500" />
                      <span>{lang === 'fr' ? 'Avis' : 'Reviews'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleRideChat(ride)}
                      className={`py-2 px-3 rounded-full border text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        expandedChatRideId === ride.id
                          ? 'bg-[#2D151E] text-white border-[#2D151E]'
                          : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#2D151E]'
                      }`}
                    >
                      <MessageCircle size={12} />
                      <span>{lang === 'fr' ? 'Chat Trajet' : 'Ride Chat'}</span>
                      {expandedChatRideId === ride.id ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>

                    {!isMyRide && ride.availableSeats > 0 && (
                      <>
                        <select
                          value={seatsToBook}
                          onChange={(e) =>
                            setSeatCountByRide({
                              ...seatCountByRide,
                              [ride.id]: parseInt(e.target.value, 10)
                            })
                          }
                          className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-3 py-2 text-xs font-bold text-[#2D151E]"
                        >
                          {Array.from({ length: ride.availableSeats }, (_, i) => i + 1).map((n) => (
                            <option key={n} value={n}>
                              {n}{' '}
                              {lang === 'fr'
                                ? n > 1
                                  ? 'places'
                                  : 'place'
                                : n > 1
                                ? 'Seats'
                                : 'Seat'}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleBookRide(ride)}
                          className="flex-1 min-w-[140px] py-2.5 px-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          {isGuest
                            ? `${lang === 'fr' ? 'S’inscrire pour réserver' : 'Register to Book'} (${formatMoney(
                                seatsToBook * seatPriceCfa,
                                currentUser
                              )})`
                            : `${lang === 'fr' ? 'Réserver & Séquestre' : 'Book & Escrow'} ${formatMoney(
                                seatsToBook * seatPriceCfa,
                                currentUser
                              )}`}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Inline Ride Card Chat Box */}
                  {expandedChatRideId === ride.id && renderRideChatBox(ride)}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: I WANT TO TRAVEL — travellers post where they are going */}
      {subTab === 'requests' && (
        <div className="space-y-4">
          {/* Browse (paid) */}
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Users size={16} className="text-[#FF4A70]" />
                {lang === 'fr' ? 'Voyageurs cherchant un trajet' : 'Travellers Looking for a Ride'}
              </h3>
              <span className="text-[10px] font-bold text-[#8A767E]">{travelRequests.filter(r => r.status === 'open').length}</span>
            </div>

            {!hasRequestAccess ? (
              <div className="text-center py-7 space-y-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] px-4">
                <Lock size={26} className="mx-auto text-[#FF4A70]" />
                <p className="text-sm font-black text-[#2D151E]">
                  {lang === 'fr' ? 'Accès hebdomadaire — 500 CFA' : 'Weekly access — 500 CFA'}
                </p>
                <p className="text-[11px] text-[#8A767E] leading-relaxed">
                  {lang === 'fr'
                    ? 'Conducteurs et propriétaires de véhicules : payez 500 CFA par semaine pour voir qui cherche un trajet et voyager avec vous. Accès valable 7 jours.'
                    : 'Drivers and car owners: pay 500 CFA per week to see who is looking for a ride to travel with you. Access lasts 7 days.'}
                </p>
                <button
                  type="button"
                  onClick={handleUnlockRequestAccess}
                  className="px-5 py-2.5 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5 mx-auto"
                >
                  <Wallet size={14} />
                  {lang === 'fr' ? 'Débloquer (500 CFA)' : 'Unlock (500 CFA)'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {travelRequests.filter(r => r.status === 'open' && r.userId !== currentUser.id).length === 0 ? (
                  <p className="text-center text-xs text-[#8A767E] py-6">
                    {lang === 'fr' ? 'Aucun voyageur pour le moment.' : 'No travellers posted yet.'}
                  </p>
                ) : (
                  travelRequests
                    .filter(r => r.status === 'open' && r.userId !== currentUser.id)
                    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                    .map((req) => (
                      <div key={req.id} className="rounded-2xl border border-[#E5D7CE] bg-[#FAF4F0] p-3.5 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <img src={req.userPhoto} alt={req.userName} className="w-9 h-9 rounded-full object-cover border border-[#FF4A70]/30" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-black text-[#2D151E] truncate">{req.userName}</p>
                            <p className="text-[10px] text-[#8A767E] truncate">{req.fromTown} → {req.toTown}</p>
                          </div>
                          <span className="text-[10px] font-bold text-[#FF4A70] shrink-0">{formatMoney(req.preferredAmountCfa, currentUser)}</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5D7CE] text-[10px] font-bold text-[#7A666F]">
                            {lang === 'fr' ? 'Date' : 'Date'}: {req.travelDate}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5D7CE] text-[10px] font-bold text-[#7A666F]">
                            {req.hasSmallLuggage
                              ? (lang === 'fr' ? 'Petit bagage' : 'Small luggage')
                              : (lang === 'fr' ? 'Gros bagage' : 'Large luggage')}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5D7CE] text-[10px] font-bold text-[#7A666F]">
                            {req.escrowPlan === 'any'
                              ? (lang === 'fr' ? 'Séquestre: au choix' : 'Escrow: driver decides')
                              : TRAVEL_ESCROW_OPTIONS[req.escrowPlan].short}
                          </span>
                        </div>
                        {req.note && <p className="text-[11px] text-[#5C454F] italic">“{req.note}”</p>}
                        <button
                          type="button"
                          onClick={() => {
                            if (!requireSimpleAccess()) return;
                            setRequestForm((f) => ({ ...f, toTown: req.toTown, travelDate: req.travelDate, note: req.note || '' }));
                            setSubTab('offer');
                            setFeedback({
                              type: 'success',
                              message: lang === 'fr' ? 'Formulaire pré-rempli pour ce voyage.' : 'Offer form filled for this traveller.'
                            });
                          }}
                          className="w-full py-2 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          {lang === 'fr' ? 'Proposer un trajet' : 'Offer a Ride to them'}
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}
          </div>

          {/* Post a travel date entry button */}
          <button
            type="button"
            onClick={() => {
              if (!requireSimpleAccess()) return;
              setShowTravelPostForm((v) => !v);
            }}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold shadow-md cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus size={16} />
            {lang === 'fr'
              ? showTravelPostForm
                ? 'Masquer le formulaire'
                : 'Je poste une date de voyage (gratuit)'
              : showTravelPostForm
              ? 'Hide post form'
              : 'Post a travel date (Free)'}
            {showTravelPostForm ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {/* Post form (revealed by the button above) */}
          {showTravelPostForm && (
          <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-3.5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                  <Luggage size={16} className="text-[#FF4A70]" />
                  {lang === 'fr' ? 'Je cherche un trajet' : 'I Want to Travel'}
                </h3>
                <p className="text-[10px] text-[#8A767E] mt-0.5">
                  {lang === 'fr'
                    ? 'Gratuit — les conducteurs pourront vous trouver.'
                    : 'Free — drivers looking for passengers can find you.'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black shrink-0">
                {lang === 'fr' ? 'Gratuit' : 'Free'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
                  {lang === 'fr' ? 'Départ' : 'From'}
                </span>
                <input
                  value={currentUser.town || ''}
                  readOnly
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E5D7CE] bg-[#FAF4F0] text-xs font-bold text-[#2D151E]"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
                  {lang === 'fr' ? 'Destination' : 'Destination'}
                </span>
                <select
                  value={requestForm.toTown}
                  onChange={(e) => setRequestForm({ ...requestForm, toTown: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E5D7CE] bg-white text-xs font-bold text-[#2D151E]"
                >
                  {CAMEROON_TOWN_NAMES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
                {lang === 'fr' ? 'Date de voyage' : 'Travel date'}
              </span>
              <input
                type="date"
                value={requestForm.travelDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setRequestForm({ ...requestForm, travelDate: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E5D7CE] bg-white text-xs font-bold text-[#2D151E]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2.5 cursor-pointer">
              <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                <Luggage size={14} className="text-[#FF4A70]" />
                {lang === 'fr' ? 'Petit bagage uniquement' : 'Small luggage only'}
              </span>
              <input
                type="checkbox"
                checked={requestForm.hasSmallLuggage}
                onChange={(e) => setRequestForm({ ...requestForm, hasSmallLuggage: e.target.checked })}
                className="w-[18px] h-[18px] accent-[#FF4A70] cursor-pointer"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
                {lang === 'fr' ? 'Montant que vous pouvez payer (CFA)' : 'Preferred amount you can pay (CFA)'}
              </span>
              <input
                type="number"
                min={500}
                step={100}
                value={requestForm.preferredAmountCfa}
                onChange={(e) => setRequestForm({ ...requestForm, preferredAmountCfa: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E5D7CE] bg-white text-xs font-bold text-[#2D151E]"
              />
            </label>

            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
                {lang === 'fr' ? 'Mode de séquestre souhaité' : 'Escrow service you prefer'}
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(['any', 'full_hold', 'split_30_70', 'upfront_locked'] as TravelEscrowChoice[]).map((plan) => {
                  const label = plan === 'any'
                    ? (lang === 'fr' ? 'Au choix du conducteur' : 'Any — driver decides')
                    : TRAVEL_ESCROW_OPTIONS[plan].label;
                  return (
                    <button
                      key={plan}
                      type="button"
                      onClick={() => setRequestForm({ ...requestForm, escrowPlan: plan })}
                      className={`text-left px-3 py-2 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
                        requestForm.escrowPlan === plan
                          ? 'border-[#FF4A70] bg-[#FF4A70]/10 text-[#FF4A70]'
                          : 'border-[#E5D7CE] bg-white text-[#7A666F] hover:border-[#FFB3C2]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#8A767E] mt-1.5">
                {lang === 'fr'
                  ? '« Au choix du conducteur » laisse le conducteur décider du séquestre à utiliser.'
                  : '"Any — driver decides" lets the driver pick the escrow service to use.'}
              </p>
            </div>

            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A767E]">
                {lang === 'fr' ? 'Note (facultatif)' : 'Note (optional)'}
              </span>
              <textarea
                value={requestForm.note}
                onChange={(e) => setRequestForm({ ...requestForm, note: e.target.value })}
                rows={2}
                placeholder={lang === 'fr' ? 'Ex. Je voyage avec un seul sac…' : 'e.g. Travelling with one bag…'}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#E5D7CE] bg-white text-xs text-[#2D151E] resize-none"
              />
            </label>

            <button
              type="button"
              onClick={handlePostTravelRequest}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold shadow-md cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus size={15} />
              {lang === 'fr' ? 'Publier ma demande (gratuit)' : 'Post my travel request (Free)'}
            </button>
          </div>
          )}
        </div>
      )}

      {/* TAB 2: OFFER A RIDE */}      {subTab === 'offer' && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          {!isKYCApproved ? (
            <div className="text-center py-6 space-y-3">
              <ShieldCheck size={32} className="mx-auto text-[#FF4A70]" />
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {lang === 'fr' ? "Vérification d'identité (KYC) requise" : 'ID Verification (KYC) Required'}
              </h3>
              <p className="text-xs text-[#8A767E] max-w-xs mx-auto">
                {lang === 'fr'
                  ? 'Pour garantir la sécurité des trajets interurbains, les chauffeurs doivent vérifier leur identité avant de proposer un trajet.'
                  : 'To keep inter-city rides safe, drivers must complete ID verification before offering a ride.'}
              </p>
              <button
                type="button"
                onClick={onOpenKYC}
                className="py-2.5 px-6 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-md"
              >
                {lang === 'fr' ? 'Vérifier mon identité' : 'Verify My ID Now'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleOfferSubmit} className="space-y-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-[#2D151E]">
                  {lang === 'fr' ? 'Proposer un Trajet' : 'Offer a Ride'}
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  {lang === 'fr'
                    ? 'Publiez votre itinéraire sur 75+ villes. Les abonnés aux alertes seront notifiés.'
                    : 'Post your route across 75+ towns. Route alert subscribers will be notified immediately.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Ville de départ' : 'From Town'}
                  </label>
                  <select
                    value={offerForm.fromTown}
                    onChange={(e) => setOfferForm({ ...offerForm, fromTown: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  >
                    {CAMEROON_TOWN_NAMES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? "Ville d'arrivée" : 'To Town'}
                  </label>
                  <select
                    value={offerForm.toTown}
                    onChange={(e) => setOfferForm({ ...offerForm, toTown: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  >
                    {CAMEROON_TOWN_NAMES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Date de départ' : 'Departure Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={offerForm.departureDate}
                    onChange={(e) => setOfferForm({ ...offerForm, departureDate: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Heure de départ' : 'Departure Time'}
                  </label>
                  <input
                    type="time"
                    required
                    value={offerForm.departureTime}
                    onChange={(e) => setOfferForm({ ...offerForm, departureTime: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Places disponibles' : 'Available Seats'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    required
                    value={offerForm.totalSeatsStr}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, totalSeatsStr: e.target.value })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? `Prix / place (${currencyMeta.label})` : `Price / Seat (${currencyMeta.label})`}
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    value={offerForm.pricePerSeatLocal}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, pricePerSeatLocal: e.target.value })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1 flex items-center gap-1">
                    <Luggage size={11} /> {lang === 'fr' ? 'Bagages' : 'Luggage'}
                  </label>
                  <select
                    value={offerForm.luggageAllowance}
                    onChange={(e) =>
                      setOfferForm({
                        ...offerForm,
                        luggageAllowance: e.target.value as TravelRide['luggageAllowance']
                      })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  >
                    <option value="Small Bag">{luggageLabel('Small Bag')}</option>
                    <option value="Medium Suitcase">{luggageLabel('Medium Suitcase')}</option>
                    <option value="Large Luggage">{luggageLabel('Large Luggage')}</option>
                    <option value="Extra Cargo">{luggageLabel('Extra Cargo')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    {lang === 'fr' ? 'Immatriculation *' : 'Plate Number *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={offerForm.plateNumber}
                    onChange={(e) => setOfferForm({ ...offerForm, plateNumber: e.target.value })}
                    placeholder="e.g. LT 842 BZ"
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs font-mono text-[#2D151E]"
                  />
                </div>
              </div>

              <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-xs font-bold text-[#2D151E] cursor-pointer">
                <Upload size={14} className="text-[#FF4A70]" />
                <span>
                  {lang === 'fr' ? 'Ajouter photo du véhicule' : 'Add Vehicle Photo'} ({offerForm.vehiclePhotos.length}/4)
                </span>
                <input type="file" accept="image/*" onChange={handleVehiclePhotoUpload} className="hidden" />
              </label>

              <textarea
                rows={2}
                value={offerForm.passengerInstructions}
                onChange={(e) => setOfferForm({ ...offerForm, passengerInstructions: e.target.value })}
                placeholder={
                  lang === 'fr'
                    ? 'Instructions de rencontre (ex: Station Total 15 min avant)...'
                    : 'Pickup instructions (e.g. Meet at Total Station 15m early)...'
                }
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />

              {/* Escrow Option Selection for Ride */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-[#8A767E]">
                  {lang === 'fr'
                    ? 'Option de protection Séquestre (visible avant réservation)'
                    : 'Escrow Payment Protection Option (Shown to Passengers Before Booking)'}
                </label>
                <div className="space-y-1.5">
                  {(['full_hold', 'split_30_70', 'upfront_locked'] as EscrowPlan[]).map((planKey) => {
                    const plan = TRAVEL_ESCROW_OPTIONS[planKey];
                    const selected = offerForm.escrowPlan === planKey;
                    return (
                      <button
                        key={planKey}
                        type="button"
                        onClick={() => setOfferForm({ ...offerForm, escrowPlan: planKey })}
                        className={`w-full text-left p-2.5 rounded-2xl border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                            : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#2D151E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold">{plan.label}</span>
                          {selected && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
                        </div>
                        <p className="text-[10px] text-[#8A767E] mt-0.5">{plan.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs shadow-md cursor-pointer"
              >
                {lang === 'fr' ? 'Publier le trajet' : 'Publish Ride Offer'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 3: MY TRIPS, ACTIVE RIDES & RIDE HISTORY */}
      {subTab === 'trips' && (
        <div className="space-y-5">
          {/* Active Passenger Bookings */}
          {activePassengerBookings.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold text-[#8A767E] uppercase tracking-wider">
                {lang === 'fr' ? 'Places Réservées (Passager)' : 'Active Booked Seats (Passenger)'}
              </h3>
              {activePassengerBookings.map((bk) => {
                const ride = rides.find((r) => r.id === bk.rideId);
                const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
                const paidSoFarCfa =
                  bk.paidCfa ?? (bk.paidSparks !== undefined ? bk.paidSparks * 500 : 0);
                const remainingCfa = Math.max(0, escrowTotalCfa - paidSoFarCfa);
                const progressPct =
                  escrowTotalCfa > 0
                    ? Math.min(100, Math.round((paidSoFarCfa / escrowTotalCfa) * 100))
                    : 0;
                const driverCompletedCount = ride ? getDriverCompletedCount(ride.driverId) : 0;
                const hoursUntilDeparture = ride ? storage.getHoursUntilRideDeparture(ride) : 0;
                const canAutoRefund24h = hoursUntilDeparture >= 24 && bk.status !== 'disputed';

                return (
                  <div
                    key={bk.id}
                    className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-[#2D151E]">
                          {ride ? `${ride.fromTown} → ${ride.toTown}` : lang === 'fr' ? 'Réservation' : 'Trip Booking'}
                        </p>
                        {ride && (
                          <p className="text-[11px] text-[#8A767E] flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="flex items-center gap-1">
                              <Calendar size={11} /> {formatRideDate(ride.departureDate, ride.departureTime)}
                            </span>
                            <span>• {lang === 'fr' ? 'Chauffeur :' : 'Driver:'} {ride.driverName}</span>
                            <span className="text-emerald-700 font-bold">
                              ({driverCompletedCount}{' '}
                              {lang === 'fr'
                                ? driverCompletedCount === 1
                                  ? 'trajet effectué'
                                  : 'trajets effectués'
                                : driverCompletedCount === 1
                                ? 'completed ride'
                                : 'completed rides'}
                              )
                            </span>
                          </p>
                        )}
                        <p className="text-[11px] text-[#8A767E] mt-0.5">
                          {bk.seatsBooked} {lang === 'fr' ? 'place(s)' : 'seat(s)'} •{' '}
                          {lang === 'fr' ? 'Réservé le' : 'Booked'} {formatDateTime(bk.createdAt)}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#FF4A70] uppercase shrink-0">
                        {bk.status.replace('_', ' ')}
                      </span>
                    </div>

                    {/* Escrow Payment Progress */}
                    <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#2D151E] flex items-center gap-1.5">
                          <Wallet size={13} className="text-[#FF4A70]" />
                          <span>{lang === 'fr' ? 'Paiement au Chauffeur' : 'Payment to Driver'}</span>
                        </span>
                        <span className="font-extrabold text-[#2D151E] tabular-nums">
                          {formatMoney(paidSoFarCfa, currentUser)} / {formatMoney(escrowTotalCfa, currentUser)}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white overflow-hidden border border-[#E5D7CE]">
                        <div
                          className="h-full bg-gradient-to-r from-[#F73B66] to-emerald-500 transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      {remainingCfa > 0 && bk.status !== 'disputed' && (
                        <div className="space-y-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handlePayDriver(bk.id)}
                            className="w-full py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
                          >
                            <CheckCircle2 size={14} />
                            <span>
                              {lang === 'fr'
                                ? `Payer le solde (${formatMoney(remainingCfa, currentUser)}) & Terminer`
                                : `Pay All Remaining (${formatMoney(remainingCfa, currentUser)}) & Complete Ride`}
                            </span>
                          </button>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              step="any"
                              value={partialPayByBooking[bk.id] || ''}
                              onChange={(e) =>
                                setPartialPayByBooking((prev) => ({
                                  ...prev,
                                  [bk.id]: e.target.value
                                }))
                              }
                              placeholder={`${lang === 'fr' ? 'Partiel' : 'Partial'} (${currencyMeta.label}, max ${cfaToLocalAmount(remainingCfa, currentUser)})`}
                              className="flex-1 bg-white border border-[#E5D7CE] rounded-xl px-3 py-1.5 text-xs text-[#2D151E]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const localAmt = parseFloat(partialPayByBooking[bk.id] || '0');
                                const cfaAmt = localToCfaAmount(localAmt, currentUser);
                                handlePayDriver(bk.id, cfaAmt);
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-[#2D151E] text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === 'fr' ? 'Payer partie' : 'Pay Part'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 8-char Boarding Code */}
                    <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-between">
                      <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                        <KeyRound size={14} className="text-[#FF4A70]" />
                        <span>{lang === 'fr' ? 'Code d’embarquement :' : 'Boarding Code:'}</span>
                      </span>
                      <span className="font-mono font-black text-sm tracking-widest text-[#FF4A70]">
                        {bk.boardingCode}
                      </span>
                    </div>

                    {/* 24h+ Auto-Refund Notice (Item 8) */}
                    {canAutoRefund24h ? (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                        <span className="text-emerald-800 font-semibold">
                          {lang === 'fr'
                            ? 'Départ dans 24h+ : annulation avec remboursement auto 100% disponible.'
                            : '24h+ before departure: 100% auto-refund to wallet if you cancel.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePassengerCancelBooking(bk)}
                          className="py-1 px-3 rounded-full bg-white border border-emerald-400 text-emerald-800 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-100 transition"
                        >
                          <RotateCcw size={11} />
                          <span>{lang === 'fr' ? 'Annuler & Rembourser' : 'Cancel & Auto-Refund'}</span>
                        </button>
                      </div>
                    ) : (
                      ride && bk.status !== 'disputed' && (
                        <p className="text-[10px] text-[#8A767E] px-1">
                          {lang === 'fr'
                            ? 'Départ dans moins de 24h : le remboursement automatique nécessite une annulation ≥ 24h avant le départ.'
                            : 'Less than 24h to departure: free automatic refund requires cancelling 24h+ in advance.'}
                        </p>
                      )
                    )}

                    {ride?.liveGpsCoords && (
                      <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                        <Navigation size={12} />
                        <span>
                          GPS {lang === 'fr' ? 'Chauffeur' : 'Driver'}: {ride.liveGpsCoords.lat},{' '}
                          {ride.liveGpsCoords.lng} ({lang === 'fr' ? 'Mis à jour' : 'Updated'}{' '}
                          {new Date(ride.liveGpsCoords.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                          )
                        </span>
                      </p>
                    )}

                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {ride && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleRideChat(ride, 'forum')}
                            className="flex-1 py-2 px-3 rounded-full bg-[#2D151E] text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <MessageCircle size={13} />
                            <span>
                              {expandedChatRideId === ride.id
                                ? lang === 'fr'
                                  ? 'Masquer le Chat'
                                  : 'Hide Chat & Forum'
                                : lang === 'fr'
                                ? 'Chat & Forum'
                                : 'Ride Chat & Forum'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewTargetRide(ride);
                              setReviewRating(5);
                              setReviewComment('');
                            }}
                            className="py-2 px-3 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Star size={12} className="fill-amber-400 text-amber-500" />
                            <span>{lang === 'fr' ? 'Noter Chauffeur' : 'Rate Driver'}</span>
                          </button>
                        </>
                      )}
                      {bk.status !== 'refunded' && bk.status !== 'disputed' && (
                        <button
                          type="button"
                          onClick={() => setDisputingBooking(bk)}
                          className="py-2 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Flag size={12} />
                          <span>{lang === 'fr' ? 'Litige' : 'Dispute'}</span>
                        </button>
                      )}
                    </div>

                    {ride && expandedChatRideId === ride.id && renderRideChatBox(ride)}
                  </div>
                );
              })}
            </div>
          )}

          {/* Active Driver Rides */}
          {activeDriverRides.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#8A767E] uppercase tracking-wider">
                  {lang === 'fr' ? 'Trajets que je propose (Chauffeur)' : 'Active Rides I Offer (Driver)'}
                </h3>
                <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Award size={11} />
                  <span>
                    {getDriverCompletedCount(currentUser.id)}{' '}
                    {lang === 'fr'
                      ? getDriverCompletedCount(currentUser.id) === 1
                        ? 'trajet effectué'
                        : 'trajets effectués'
                      : getDriverCompletedCount(currentUser.id) === 1
                      ? 'completed ride'
                      : 'completed rides'}
                  </span>
                </span>
              </div>
              {activeDriverRides.map((ride) => {
                const rideBookings = bookings.filter((b) => b.rideId === ride.id);
                return (
                  <div
                    key={ride.id}
                    className={`bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-sm ${glowProps(ride.id).className}`}
                    onClickCapture={glowProps(ride.id).onClickCapture}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-extrabold text-[#2D151E]">
                          {ride.fromTown} → {ride.toTown}
                        </p>
                        <p className="text-[11px] text-[#8A767E]">
                          {formatRideDate(ride.departureDate, ride.departureTime)} •{' '}
                          {ride.availableSeats}/{ride.totalSeats}{' '}
                          {lang === 'fr' ? 'places libres' : 'seats open'}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] uppercase">
                        {ride.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={8}
                        value={verifyCodeByRide[ride.id] || ''}
                        onChange={(e) =>
                          setVerifyCodeByRide({
                            ...verifyCodeByRide,
                            [ride.id]: e.target.value.toUpperCase()
                          })
                        }
                        placeholder={
                          lang === 'fr' ? 'Code passager (8 car.)' : 'Enter 8-char Passenger Code'
                        }
                        className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs font-mono uppercase text-[#2D151E]"
                      />
                      <button
                        type="button"
                        onClick={() => handleVerifyBoarding(ride.id)}
                        className="py-2 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        {lang === 'fr' ? 'Valider Embarquement' : 'Verify Pickup'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePingConsentedGps(ride)}
                        className="py-1.5 px-3 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Navigation size={12} />
                        <span>{lang === 'fr' ? 'Partager GPS en direct' : 'Share Live GPS Ping'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRideChat(ride, 'forum')}
                        className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle size={12} />
                        <span>
                          {expandedChatRideId === ride.id
                            ? lang === 'fr'
                              ? 'Masquer le Chat'
                              : 'Hide Ride Chat'
                            : lang === 'fr'
                            ? 'Chat & Forum'
                            : 'Ride Chat & Forum'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelRide(ride.id)}
                        className="py-1.5 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer ml-auto"
                      >
                        {lang === 'fr' ? 'Annuler & Rembourser tout' : 'Cancel & Refund All'}
                      </button>
                    </div>

                    {rideBookings.length > 0 && (
                      <div className="pt-2 border-t border-[#F2E7DF] space-y-2">
                        <p className="text-[10px] font-extrabold text-[#8A767E] uppercase">
                          {lang === 'fr'
                            ? 'Passagers Réservés & Historique de Confiance'
                            : 'Booked Passengers & Ride History Trust'}
                        </p>
                        {rideBookings.map((b) => {
                          const totalCfa = b.escrowCfa ?? b.escrowSparks * 500;
                          const paidCfa =
                            b.paidCfa ??
                            (b.paidSparks !== undefined
                              ? b.paidSparks * 500
                              : b.status === 'completed'
                              ? totalCfa
                              : 0);
                          const pCompletedCount = storage.getPassengerCompletedRideCount(b.passengerId);
                          const pRating = storage.getPassengerRatingSummary(b.passengerId);
                          const alreadyRated = storage
                            .getPassengerRatings(b.passengerId)
                            .some((r) => r.bookingId === b.id && r.driverId === currentUser.id);
                          return (
                            <div
                              key={b.id}
                              className="p-2.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-1.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-[#2D151E]">{b.passengerName}</span>
                                  <span className="text-[#8A767E]">
                                    ({b.seatsBooked}{' '}
                                    {lang === 'fr'
                                      ? b.seatsBooked > 1
                                        ? 'places'
                                        : 'place'
                                      : b.seatsBooked > 1
                                      ? 'seats'
                                      : 'seat'}
                                    )
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                    {pCompletedCount}{' '}
                                    {lang === 'fr'
                                      ? pCompletedCount === 1
                                        ? 'trajet effectué'
                                        : 'trajets effectués'
                                      : pCompletedCount === 1
                                      ? 'completed ride'
                                      : 'completed rides'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectPassengerProfile({
                                        passengerId: b.passengerId,
                                        passengerName: b.passengerName
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <StarRatingDisplay
                                      rating={pRating.average}
                                      count={pRating.count}
                                      size={10}
                                      showNumeric={false}
                                    />
                                  </button>
                                </div>
                                <span className="font-bold text-[#2D151E]">
                                  {formatMoney(paidCfa, currentUser)} / {formatMoney(totalCfa, currentUser)} •{' '}
                                  {b.status.replace('_', ' ')}
                                </span>
                              </div>

                              {b.status === 'completed' && !alreadyRated && (
                                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E5D7CE]">
                                  <span className="text-[10px] text-amber-900 font-semibold flex items-center gap-1">
                                    <Sparkles size={11} className="text-amber-500 shrink-0" />
                                    <span>
                                      {lang === 'fr'
                                        ? `Aidez les autres chauffeurs à faire confiance à ${b.passengerName} — notez ce passager !`
                                        : `Help other drivers trust ${b.passengerName} — rate this passenger!`}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRatingPassengerTarget({ booking: b, ride });
                                      setPassengerStars(5);
                                      setPassengerReviewText('');
                                    }}
                                    className="py-1 px-2.5 rounded-full bg-[#2D151E] text-white text-[10px] font-bold cursor-pointer shrink-0"
                                  >
                                    {lang === 'fr' ? 'Noter Passager ★' : 'Rate Passenger ★'}
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {expandedChatRideId === ride.id && renderRideChatBox(ride)}
                  </div>
                );
              })}
            </div>
          )}

          {/* RIDE HISTORY */}
          {(historyPassengerBookings.length > 0 || historyDriverRides.length > 0) && (
            <div className="space-y-2.5 pt-2 border-t border-[#EFE3DB]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-[#8A767E] uppercase tracking-wider flex items-center gap-1.5">
                  <History size={13} className="text-[#FF4A70]" />
                  <span>
                    {lang === 'fr' ? 'Historique des Trajets' : 'Ride History'} (
                    {historyPassengerBookings.length + historyDriverRides.length})
                  </span>
                </h3>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {getDriverCompletedCount(currentUser.id)}{' '}
                  {lang === 'fr' ? 'terminés (chauffeur)' : 'completed as driver'}
                </span>
              </div>

              {/* Passenger Ride History */}
              {historyPassengerBookings.map((bk) => {
                const ride = rides.find((r) => r.id === bk.rideId);
                const startIso = bk.boardedAt || ride?.startedAt || bk.createdAt;
                const endIso = bk.completedAt || ride?.completedAt;
                const durationText =
                  bk.status === 'completed' ? formatTripDuration(startIso, endIso) : null;
                const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
                const paidAmountCfa =
                  bk.paidCfa ??
                  (bk.paidSparks !== undefined
                    ? bk.paidSparks * 500
                    : bk.status === 'completed'
                    ? escrowTotalCfa
                    : 0);
                const isPaidInFull =
                  bk.status === 'completed' && paidAmountCfa >= escrowTotalCfa;

                return (
                  <div
                    key={`hist_p_${bk.id}`}
                    className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E]">
                            {lang === 'fr' ? 'Trajet Passager' : 'Passenger Trip'}
                          </span>
                          <p className="text-sm font-black text-[#2D151E]">
                            {ride
                              ? `${ride.fromTown} → ${ride.toTown}`
                              : lang === 'fr'
                              ? 'Trajet terminé'
                              : 'Completed Trip'}
                          </p>
                        </div>
                        {ride && (
                          <p className="text-[11px] text-[#8A767E] mt-1">
                            {lang === 'fr' ? 'Chauffeur :' : 'Driver:'}{' '}
                            <strong className="text-[#2D151E]">{ride.driverName}</strong> •{' '}
                            {bk.seatsBooked} {lang === 'fr' ? 'place(s)' : 'seat(s)'} •{' '}
                            {lang === 'fr' ? 'Plaque' : 'Plate'} {ride.plateNumber}
                          </p>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase shrink-0 ${
                          isPaidInFull
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                            : 'bg-amber-50 border border-amber-200 text-amber-700'
                        }`}
                      >
                        {isPaidInFull
                          ? lang === 'fr'
                            ? 'Terminé'
                            : 'Completed'
                          : bk.status}
                      </span>
                    </div>

                    <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#5C454F]">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-[#FF4A70] shrink-0" />
                        <span>
                          {lang === 'fr' ? 'Date :' : 'Ride Date:'}{' '}
                          <strong className="text-[#2D151E]">
                            {ride
                              ? formatRideDate(ride.departureDate, ride.departureTime)
                              : formatDateTime(bk.createdAt)}
                          </strong>
                        </span>
                      </div>
                      {endIso && (
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                          <span>
                            {bk.status === 'refunded'
                              ? lang === 'fr'
                                ? 'Remboursé :'
                                : 'Refunded:'
                              : lang === 'fr'
                              ? 'Terminé :'
                              : 'Completed:'}{' '}
                            <strong className="text-[#2D151E]">{formatDateTime(endIso)}</strong>
                          </span>
                        </div>
                      )}
                      {durationText && (
                        <div className="flex items-center gap-1.5">
                          <Clock size={12} className="text-[#FF4A70] shrink-0" />
                          <span>
                            {lang === 'fr' ? 'Durée :' : 'Trip Time:'}{' '}
                            <strong className="text-[#2D151E]">{durationText}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Wallet size={12} className="text-emerald-600 shrink-0" />
                        <span>
                          {lang === 'fr' ? 'Payé au chauffeur :' : 'Paid to Driver:'}{' '}
                          <strong className="text-[#2D151E]">
                            {formatMoney(paidAmountCfa, currentUser)} / {formatMoney(escrowTotalCfa, currentUser)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {ride && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewTargetRide(ride);
                            setReviewRating(5);
                            setReviewComment('');
                          }}
                          className="py-1.5 px-3 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Star size={11} className="fill-amber-400 text-amber-500" />
                          <span>{lang === 'fr' ? 'Laisser un avis' : 'Leave Driver Review'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Driver Ride History */}
              {historyDriverRides.map((ride) => {
                const rideBookings = bookings.filter((b) => b.rideId === ride.id);
                const activeBks = rideBookings.filter((b) => b.status !== 'refunded');
                const totalEarnedCfa = activeBks.reduce(
                  (sum, b) =>
                    sum +
                    (b.paidCfa ??
                      (b.paidSparks !== undefined
                        ? b.paidSparks * 500
                        : b.status === 'completed'
                        ? b.escrowCfa ?? b.escrowSparks * 500
                        : 0)),
                  0
                );
                const isCompleted = storage.isRideCompleted(ride, bookings);
                const earliestStart =
                  ride.startedAt ||
                  activeBks.map((b) => b.boardedAt || b.createdAt).sort()[0] ||
                  ride.createdAt;
                const latestEnd =
                  ride.completedAt ||
                  activeBks
                    .map((b) => b.completedAt)
                    .filter(Boolean)
                    .sort()
                    .slice(-1)[0];
                const durationText = isCompleted ? formatTripDuration(earliestStart, latestEnd) : null;

                return (
                  <div
                    key={`hist_d_${ride.id}`}
                    className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[#FF4A70]">
                            {lang === 'fr' ? 'Trajet Chauffeur' : 'Driver Trip'}
                          </span>
                          <p className="text-sm font-black text-[#2D151E]">
                            {ride.fromTown} → {ride.toTown}
                          </p>
                        </div>
                        <p className="text-[11px] text-[#8A767E] mt-1">
                          {activeBks.length}{' '}
                          {lang === 'fr' ? 'réservation(s)' : 'passenger booking(s)'} •{' '}
                          {lang === 'fr' ? 'Plaque' : 'Plate'} {ride.plateNumber}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                            : 'bg-rose-50 border border-rose-200 text-rose-700'
                        }`}
                      >
                        {isCompleted ? (lang === 'fr' ? 'Terminé' : 'Completed') : ride.status}
                      </span>
                    </div>

                    <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#5C454F]">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-[#FF4A70] shrink-0" />
                        <span>
                          {lang === 'fr' ? 'Date :' : 'Ride Date:'}{' '}
                          <strong className="text-[#2D151E]">
                            {formatRideDate(ride.departureDate, ride.departureTime)}
                          </strong>
                        </span>
                      </div>
                      {latestEnd && (
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                          <span>
                            {lang === 'fr' ? 'Terminé :' : 'Completed:'}{' '}
                            <strong className="text-[#2D151E]">{formatDateTime(latestEnd)}</strong>
                          </span>
                        </div>
                      )}
                      {durationText && (
                        <div className="flex items-center gap-1.5">
                          <Clock size={12} className="text-[#FF4A70] shrink-0" />
                          <span>
                            {lang === 'fr' ? 'Durée :' : 'Trip Time:'}{' '}
                            <strong className="text-[#2D151E]">{durationText}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Wallet size={12} className="text-emerald-600 shrink-0" />
                        <span>
                          {lang === 'fr' ? 'Total perçu :' : 'Total Paid:'}{' '}
                          <strong className="text-[#2D151E]">
                            {formatMoney(totalEarnedCfa, currentUser)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Driver Passenger Trust List + Encouraging Rating Prompt */}
                    {activeBks.length > 0 && (
                      <div className="pt-2 border-t border-[#EFE3DB] space-y-2">
                        {activeBks.map((b) => {
                          const pCompletedCount = storage.getPassengerCompletedRideCount(b.passengerId);
                          const pRating = storage.getPassengerRatingSummary(b.passengerId);
                          const alreadyRated = storage
                            .getPassengerRatings(b.passengerId)
                            .some((r) => r.bookingId === b.id && r.driverId === currentUser.id);
                          return (
                            <div
                              key={b.id}
                              className="p-2.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] flex flex-col gap-1.5 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-[#2D151E]">{b.passengerName}</span>
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                    {pCompletedCount}{' '}
                                    {lang === 'fr'
                                      ? pCompletedCount === 1
                                        ? 'trajet'
                                        : 'trajets'
                                      : pCompletedCount === 1
                                      ? 'completed ride'
                                      : 'completed rides'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectPassengerProfile({
                                        passengerId: b.passengerId,
                                        passengerName: b.passengerName
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <StarRatingDisplay
                                      rating={pRating.average}
                                      count={pRating.count}
                                      size={10}
                                      showNumeric={false}
                                    />
                                  </button>
                                </div>
                                {b.status === 'completed' && !alreadyRated ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRatingPassengerTarget({ booking: b, ride });
                                      setPassengerStars(5);
                                      setPassengerReviewText('');
                                    }}
                                    className="py-1 px-2.5 rounded-full bg-[#FF4A70] text-white text-[10px] font-extrabold cursor-pointer"
                                  >
                                    {lang === 'fr' ? 'Noter Passager ★' : 'Rate Passenger ★'}
                                  </button>
                                ) : alreadyRated ? (
                                  <span className="text-[10px] font-bold text-emerald-700">
                                    {lang === 'fr' ? 'Noté ✓' : 'Rated ✓'}
                                  </span>
                                ) : null}
                              </div>
                              {b.status === 'completed' && !alreadyRated && (
                                <p className="text-[10px] text-amber-900 flex items-center gap-1">
                                  <Sparkles size={11} className="text-amber-500 shrink-0" />
                                  <span>
                                    {lang === 'fr'
                                      ? `Votre avis renforce la confiance ! Notez ${b.passengerName} pour aider les autres chauffeurs.`
                                      : `Your feedback builds trust! Rate ${b.passengerName} so fellow drivers know how great they are.`}
                                  </span>
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {myDriverRides.length === 0 && myPassengerBookings.length === 0 && (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-2">
              <Car size={24} className="mx-auto text-[#FF4A70]" />
              <p className="text-sm font-bold text-[#2D151E]">
                {lang === 'fr' ? 'Aucun trajet pour le moment' : 'No Trips Yet'}
              </p>
              <p className="text-xs text-[#8A767E]">
                {lang === 'fr'
                  ? 'Trouvez un trajet ou proposez-en un pour gérer vos codes d’embarquement et paiements.'
                  : 'Find a ride or offer a trip to manage boarding codes, payments, and ride history.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ESCROW CONFIRMATION MODAL FOR BOOKING A RIDE (Item 7) */}
      <EscrowConfirmModal
        isOpen={Boolean(pendingBookConfirm)}
        title={
          pendingBookConfirm
            ? `${pendingBookConfirm.ride.fromTown} → ${pendingBookConfirm.ride.toTown} (${pendingBookConfirm.seats} ${
                lang === 'fr'
                  ? pendingBookConfirm.seats > 1
                    ? 'places'
                    : 'place'
                  : pendingBookConfirm.seats > 1
                  ? 'seats'
                  : 'seat'
              })`
            : undefined
        }
        amountLabel={
          pendingBookConfirm ? formatMoney(pendingBookConfirm.totalCfa, currentUser) : ''
        }
        recipientLabel={pendingBookConfirm?.ride.driverName}
        details={
          pendingBookConfirm
            ? TRAVEL_ESCROW_OPTIONS[pendingBookConfirm.ride.escrowPlan || 'full_hold'].short
            : undefined
        }
        onConfirm={handleConfirmBookRide}
        onCancel={() => setPendingBookConfirm(null)}
      />

      {/* MODAL: PAID ROUTE AVAILABILITY ALERT (500 CFA) */}
      {isAlertDrawerOpen && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubscribeRouteAlert}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <BellRing size={16} className="text-[#FF4A70]" />
                <span>{lang === 'fr' ? 'Alertes de Disponibilité' : 'Route Availability Alerts'}</span>
              </h3>
              <button type="button" onClick={() => setIsAlertDrawerOpen(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              {lang === 'fr'
                ? 'Recevez une alerte dès qu’un chauffeur publie un trajet sur votre itinéraire et vos dates.'
                : 'Get notified instantly when a driver posts a ride along your selected route and travel date(s).'}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-[#8A767E] mb-1">
                  {lang === 'fr' ? 'Départ' : 'From'}
                </label>
                <select
                  value={alertFrom}
                  onChange={(e) => setAlertFrom(e.target.value)}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                >
                  {CAMEROON_TOWN_NAMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-[#8A767E] mb-1">
                  {lang === 'fr' ? 'Destination' : 'To'}
                </label>
                <select
                  value={alertTo}
                  onChange={(e) => setAlertTo(e.target.value)}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                >
                  {CAMEROON_TOWN_NAMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-[#8A767E]">
                {lang === 'fr' ? 'Date(s) souhaitée(s)' : 'Preferred Travel Date(s)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={alertDateDraft}
                  onChange={(e) => setAlertDateDraft(e.target.value)}
                  className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (alertDateDraft && !alertDates.includes(alertDateDraft)) {
                      setAlertDates([...alertDates, alertDateDraft]);
                    }
                  }}
                  className="py-2 px-3 rounded-xl bg-[#2D151E] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={12} /> {lang === 'fr' ? 'Ajouter' : 'Add Date'}
                </button>
              </div>
              {alertDates.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {alertDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] font-bold text-[#2D151E]"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => setAlertDates(alertDates.filter((x) => x !== d))}
                        className="text-rose-600 cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-xs flex justify-between">
              <span className="text-[#8A767E]">{lang === 'fr' ? 'Frais d’alerte :' : 'Alert Service Fee:'}</span>
              <strong className="text-[#FF4A70]">{formatMoney(500, currentUser)}</strong>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {lang === 'fr'
                ? `Payer ${formatMoney(500, currentUser)} & Activer les alertes`
                : `Pay ${formatMoney(500, currentUser)} & Activate Alerts`}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: DRIVER RATING & REVIEWS */}
      {reviewTargetRide && (() => {
        const driverSummary = storage.getDriverRatingSummary(reviewTargetRide.driverId);
        return (
          <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
                <div className="flex items-center gap-2.5">
                  <img
                    src={reviewTargetRide.driverPhoto}
                    alt={reviewTargetRide.driverName}
                    className="w-9 h-9 rounded-full object-cover border border-[#E5D7CE]"
                  />
                  <div>
                    <h3 className="text-sm font-black text-[#2D151E]">
                      {reviewTargetRide.driverName} — {lang === 'fr' ? 'Avis' : 'Reviews'}
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#8A767E]">
                      <span>
                        {getDriverCompletedCount(reviewTargetRide.driverId)}{' '}
                        {lang === 'fr' ? 'trajets effectués' : 'completed rides'}
                      </span>
                      <span>•</span>
                      <StarRatingDisplay
                        rating={driverSummary.average}
                        count={driverSummary.count}
                        size={11}
                      />
                    </div>
                  </div>
                </div>
                <button type="button" onClick={() => setReviewTargetRide(null)} className="cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              {hasBookedDriver(reviewTargetRide.driverId) ? (
                <form
                  onSubmit={handleSubmitDriverReview}
                  className="p-3.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#2D151E]">
                      {lang === 'fr' ? 'Noter ce chauffeur' : 'Rate this driver'}
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setReviewRating(num)}
                          className="cursor-pointer"
                        >
                          <Star
                            size={18}
                            className={
                              num <= reviewRating
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-[#D7C4B8]'
                            }
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={
                      lang === 'fr'
                        ? 'Comment était le trajet, le confort et la ponctualité ?'
                        : 'How was the ride, vehicle comfort, and punctuality?'
                    }
                    className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {lang === 'fr' ? "Publier l'avis" : 'Submit Driver Review'}
                  </button>
                </form>
              ) : (
                <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] text-xs text-[#8A767E]">
                  {lang === 'fr' ? (
                    <>
                      Seuls les passagers ayant réservé avec{' '}
                      <strong>{reviewTargetRide.driverName}</strong> peuvent laisser un avis.
                    </>
                  ) : (
                    <>
                      Only passengers who have booked a ride with{' '}
                      <strong>{reviewTargetRide.driverName}</strong> can leave a rating and review.
                    </>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                {storage.getTravelReviews(reviewTargetRide.driverId).length === 0 ? (
                  <p className="text-center text-xs text-[#8A767E] py-4">
                    {lang === 'fr' ? 'Aucun avis chauffeur pour le moment.' : 'No driver reviews yet.'}
                  </p>
                ) : (
                  storage.getTravelReviews(reviewTargetRide.driverId).map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3 rounded-2xl bg-white border border-[#EFE3DB] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <img
                            src={rev.reviewerPhoto}
                            alt={rev.reviewerName}
                            className="w-6 h-6 rounded-full object-cover"
                          />
                          <span className="text-xs font-bold text-[#2D151E]">{rev.reviewerName}</span>
                        </div>
                        <StarRatingDisplay rating={rev.rating} showCount={false} size={11} />
                      </div>
                      <p className="text-xs text-[#2D151E]/90">{rev.comment}</p>
                      <p className="text-[10px] text-[#8A767E]">{formatTimeAgo(rev.createdAt, lang)}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: DISPUTE RIDE BOOKING */}
      {disputingBooking && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitDispute}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {lang === 'fr' ? 'Contester la Réservation' : 'Dispute Ride Booking'}
              </h3>
              <button type="button" onClick={() => setDisputingBooking(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              {lang === 'fr'
                ? `Expliquez le problème. L’Admin arbitrera le séquestre de ${formatMoney(
                    disputingBooking.escrowCfa ?? disputingBooking.escrowSparks * 500,
                    currentUser
                  )}.`
                : `Describe what went wrong. Admin will review and arbitrate the ${formatMoney(
                    disputingBooking.escrowCfa ?? disputingBooking.escrowSparks * 500,
                    currentUser
                  )} escrow split.`}
            </p>
            <textarea
              rows={3}
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder={
                lang === 'fr'
                  ? 'Ex : Le chauffeur ne s’est pas présenté au point de rencontre...'
                  : 'e.g. Driver did not arrive at pickup point...'
              }
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-rose-600 text-white font-extrabold text-xs cursor-pointer"
            >
              {lang === 'fr' ? 'Envoyer le litige' : 'Submit Travel Dispute'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: DRIVER RATES A PASSENGER */}
      {ratingPassengerTarget && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitPassengerRating}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Sparkles size={15} className="text-[#FF4A70]" />
                <span>
                  {lang === 'fr' ? 'Noter le passager :' : 'Rate Passenger:'}{' '}
                  {ratingPassengerTarget.booking.passengerName}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setRatingPassengerTarget(null)}
                className="cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              {lang === 'fr' ? (
                <>
                  Votre note aide les autres chauffeurs à voyager avec des passagers fiables sur{' '}
                  <strong>
                    {ratingPassengerTarget.ride.fromTown} → {ratingPassengerTarget.ride.toTown}
                  </strong>
                  .
                </>
              ) : (
                <>
                  Your honest rating helps other drivers carry trustworthy passengers on{' '}
                  <strong>
                    {ratingPassengerTarget.ride.fromTown} → {ratingPassengerTarget.ride.toTown}
                  </strong>{' '}
                  and future trips.
                </>
              )}
            </p>
            <div className="flex items-center justify-center gap-2 py-2 bg-[#FAF4F0] rounded-2xl border border-[#E5D7CE]">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPassengerStars(num)}
                  className="cursor-pointer p-1"
                >
                  <Star
                    size={24}
                    className={
                      num <= passengerStars
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-[#D7C4B8]'
                    }
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={passengerReviewText}
              onChange={(e) => setPassengerReviewText(e.target.value)}
              placeholder={
                lang === 'fr'
                  ? 'Le passager était-il ponctuel, respectueux et agréable ?'
                  : 'Was the passenger punctual, respectful, and smooth to coordinate with?'
              }
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {lang === 'fr' ? 'Envoyer la note' : 'Submit Passenger Rating'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: VIEW PASSENGER RATING HISTORY */}
      {inspectPassengerProfile && (() => {
        const pSum = storage.getPassengerRatingSummary(inspectPassengerProfile.passengerId);
        return (
          <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl max-h-[82vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
                <div>
                  <h3 className="text-sm font-black text-[#2D151E]">
                    {inspectPassengerProfile.passengerName} —{' '}
                    {lang === 'fr' ? 'Fiabilité Passager' : 'Passenger Trust'}
                  </h3>
                  <div className="flex items-center gap-2 flex-wrap text-[11px] text-[#8A767E] mt-0.5">
                    <span>
                      {storage.getPassengerCompletedRideCount(inspectPassengerProfile.passengerId)}{' '}
                      {lang === 'fr' ? 'trajets effectués' : 'completed rides'}
                    </span>
                    <span>•</span>
                    <StarRatingDisplay rating={pSum.average} count={pSum.count} size={11} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectPassengerProfile(null)}
                  className="cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-2">
                {storage.getPassengerRatings(inspectPassengerProfile.passengerId).length === 0 ? (
                  <p className="text-xs text-[#8A767E] text-center py-4">
                    {lang === 'fr'
                      ? 'Aucune note de chauffeur pour ce passager pour le moment.'
                      : 'No driver ratings for this passenger yet.'}
                  </p>
                ) : (
                  storage
                    .getPassengerRatings(inspectPassengerProfile.passengerId)
                    .map((pr) => (
                      <div key={pr.id} className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#2D151E]">
                            {lang === 'fr' ? 'Chauffeur :' : 'Driver:'} {pr.driverName}
                          </span>
                          <StarRatingDisplay rating={pr.rating} showCount={false} size={11} />
                        </div>
                        <p className="text-xs text-[#2D151E]/90">{pr.comment}</p>
                        <p className="text-[10px] text-[#8A767E]">{formatTimeAgo(pr.createdAt, lang)}</p>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: RIDE CHAT VOICE RECORDER */}
      {voiceOpenForRideId && (() => {
        const targetRide = rides.find((r) => r.id === voiceOpenForRideId);
        if (!targetRide) return null;
        return (
          <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-60 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <AudioRecorder
              isRegistration={false}
              userName={currentUser.displayName}
              onRecordingComplete={(voiceData) =>
                handleSendRideCardMessage(targetRide, undefined, voiceData)
              }
              onCancel={() => setVoiceOpenForRideId(null)}
              title={lang === 'fr' ? 'Enregistrer une note vocale' : 'Record Ride Voice Note'}
              description={
                lang === 'fr'
                  ? `Envoyez un message audio pour ${targetRide.fromTown} → ${targetRide.toTown}.`
                  : `Send an audio update for ${targetRide.fromTown} → ${targetRide.toTown}.`
              }
            />
          </div>
        );
      })()}

      {/* LIGHTBOX FOR RIDE CHAT PHOTOS */}
      {lightboxImage && (
        <div
          className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-70 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setLightboxImage(null)}
        >
          <img
            src={lightboxImage}
            alt="Ride photo"
            className="max-h-[82vh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
