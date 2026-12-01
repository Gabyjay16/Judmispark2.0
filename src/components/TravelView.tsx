import React, { useState, useEffect, useRef } from 'react';
import {
  UserProfile,
  TravelRide,
  RideBooking,
  TripChatMessage,
  ChatReplyQuote,
  EscrowPlan,
  PassengerRating
} from '../types';
import { storage } from '../utils/storage';
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { PresenceBadge } from './PresenceBadge';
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
  ChevronDown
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

const TRAVEL_ESCROW_OPTIONS: Record<
  EscrowPlan,
  { label: string; short: string; desc: string }
> = {
  full_hold: {
    label: '100% Hold Until Arrival',
    short: 'Escrow: 100% Hold',
    desc: 'Full fare stays safely locked in escrow until the ride finishes.'
  },
  split_30_70: {
    label: '30% On Boarding / 70% On Finish',
    short: 'Escrow: 30% / 70% Split',
    desc: '30% releases upon boarding code verification; 70% releases when completed.'
  },
  upfront_locked: {
    label: 'Upfront Milestone Lock',
    short: 'Escrow: Milestone Lock',
    desc: 'Fare reserved in escrow and released per verified trip milestones.'
  }
};

export const TravelView: React.FC<TravelViewProps> = ({
  currentUser,
  isGuest = false,
  initialRideId,
  onClearInitialRide,
  onRequireRegistration,
  onRefreshUser,
  onOpenKYC
}) => {
  const [subTab, setSubTab] = useState<'find' | 'offer' | 'trips'>('find');
  const [rides, setRides] = useState<TravelRide[]>(storage.getTravelRides());
  const [bookings, setBookings] = useState<RideBooking[]>(storage.getRideBookings());

  const currencyMeta = getCurrencyMeta(currentUser);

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

  // Offer Ride State
  const [offerForm, setOfferForm] = useState({
    fromTown: currentUser.town || 'Bamenda',
    toTown: 'Douala',
    departureDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    departureTime: '07:00',
    totalSeats: 4,
    pricePerSeatLocal: String(cfaToLocalAmount(6000, currentUser)),
    luggageAllowance: 'Medium Suitcase' as TravelRide['luggageAllowance'],
    escrowPlan: 'full_hold' as EscrowPlan,
    plateNumber: '',
    vehiclePhotos: [] as string[],
    passengerInstructions: ''
  });

  // Booking & Boarding
  const [seatCountByRide, setSeatCountByRide] = useState<Record<string, number>>({});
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

  const refreshAll = () => {
    setRides(storage.getTravelRides());
    setBookings(storage.getRideBookings());
    if (expandedChatRideId) {
      setTripMsgsByRide((prev) => ({
        ...prev,
        [expandedChatRideId]: storage.getTripChatMessages(expandedChatRideId)
      }));
    }
    onRefreshUser?.();
  };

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
    const formattedDate = parsed.toLocaleDateString([], {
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
    return d.toLocaleString([], {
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
    return remHours > 0 ? `${days}d ${remHours}h ${mins}m` : `${days}d ${mins}m`;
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
      setFeedback({ type: 'error', message: 'Approved ID Verification (KYC) is required to offer rides.' });
      return;
    }
    if (offerForm.fromTown === offerForm.toTown) {
      setFeedback({ type: 'error', message: 'Departure and arrival towns must be different.' });
      return;
    }
    if (!offerForm.plateNumber.trim()) {
      setFeedback({ type: 'error', message: 'Please enter the vehicle plate number.' });
      return;
    }

    const seatCfa = Math.max(
      500,
      localToCfaAmount(Number(offerForm.pricePerSeatLocal) || 0, currentUser)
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
      totalSeats: offerForm.totalSeats,
      availableSeats: offerForm.totalSeats,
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
      message: `Ride posted: ${newRide.fromTown} → ${newRide.toTown}! Route subscribers notified.`
    });
    refreshAll();
    setSubTab('trips');
  };

  const handleBookRide = (ride: TravelRide) => {
    if (!requireSimpleAccess()) return;
    const seats = seatCountByRide[ride.id] || 1;
    const res = storage.bookTravelRide(ride.id, currentUser, seats);
    setFeedback({ type: res.success ? 'success' : 'error', message: res.message });
    if (res.success) {
      refreshAll();
      setSubTab('trips');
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
      message: 'Dispute submitted to Admin Arbitration queue.'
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
      setFeedback({ type: 'success', message: 'Consented live GPS ping updated for trip passengers.' });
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
            message: 'Select a passenger inquiry or wait for a passenger to message you privately first.'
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
      text: text || (voiceData ? '' : imageUrl ? 'Sent a photo' : ''),
      imageUrl: imageUrl || undefined,
      voiceUrl: voiceData?.blobUrl,
      voiceDuration: voiceData?.duration,
      isVoiceNote: Boolean(voiceData),
      replyTo: replyingToByRide[ride.id] || undefined,
      createdAt: new Date().toISOString()
    };
    storage.addTripChatMessage(msg);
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
        ? 'Your name is now hidden in this ride group forum.'
        : 'You are now visible in this ride group forum.'
    });
  };

  const handleSubmitPassengerRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingPassengerTarget) return;
    const { booking, ride } = ratingPassengerTarget;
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
      comment: passengerReviewText.trim() || 'Punctual and respectful passenger.',
      createdAt: new Date().toISOString()
    };
    storage.addPassengerRating(rating);
    setRatingPassengerTarget(null);
    setPassengerStars(5);
    setPassengerReviewText('');
    setFeedback({
      type: 'success',
      message: `Thank you! Rated ${booking.passengerName} ${passengerStars}★ to help future drivers.`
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
      { id: ride.driverId, name: `${ride.driverName} (Driver)` },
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
                {isDriver ? 'Private Inquiries' : 'Private with Driver'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!canAccessForum) {
                    setFeedback({
                      type: 'error',
                      message: 'Book a seat on this ride to unlock the Group Ride Forum.'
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
                <span>Group Forum ({bookedForRide.length + 1})</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setExpandedChatRideId(null)}
              className="p-1 rounded-full bg-[#FAF4F0] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
              title="Close ride chat"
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
                <span>Don&apos;t appear in ride forum</span>
              </label>
            )}
          </div>

          {/* Driver Passenger Selector for Private Threads */}
          {activeTab === 'private' && isDriver && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {privateThreadUserIds.length === 0 ? (
                <span className="text-[10px] text-[#8A767E]">
                  No passenger private inquiries yet.
                </span>
              ) : (
                privateThreadUserIds.map((pid) => {
                  const pu = allUsers.find((u) => u.id === pid);
                  const bInfo = bookedForRide.find((b) => b.passengerId === pid);
                  const label = pu?.displayName || bInfo?.passengerName || 'Passenger';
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
                      {bInfo ? ' (Booked)' : ' (Inquiry)'}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Visible Forum Participants Bar */}
          {activeTab === 'forum' && (
            <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-[#8A767E]">
              <span className="font-bold text-[#2D151E]">Members:</span>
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
                  ? 'Private 1-on-1 messages with prospective or booked passengers appear here.'
                  : 'Ask the driver about pickup point, luggage, or departure time before booking.'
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
              const displaySender = isHiddenSender ? 'Anonymous Passenger' : m.senderName;
              const quote: ChatReplyQuote = {
                messageId: m.id,
                senderName: displaySender,
                textPreview: m.text || (m.isVoiceNote ? 'Voice note' : m.imageUrl ? 'Photo' : 'Message')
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
                          title="Delete message"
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
                            userName={mine ? 'You' : displaySender}
                            seed={m.id}
                            compact={false}
                          />
                        </div>
                      )}
                      {m.text && <p>{m.text}</p>}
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
              <span className="font-bold text-[#2D151E]">Photo ready</span>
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
            title="Send photo"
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
            title="Send voice note"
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
                ? 'Message group ride forum...'
                : isDriver
                ? 'Reply privately to passenger...'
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
      setFeedback({ type: 'error', message: 'Departure and destination towns must differ.' });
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
    if (!requireSimpleAccess()) return;
    if (!hasBookedDriver(reviewTargetRide.driverId)) {
      setFeedback({
        type: 'error',
        message: 'Only passengers who have booked a ride with this driver can submit a review.'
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
    setFeedback({ type: 'success', message: 'Driver review posted!' });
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
            <span>Travel & Ride-Sharing</span>
          </h2>
          <p className="text-[11px] text-[#8A767E]">
            {isGuest
              ? 'Public routes • Register to book seats, set alerts & message drivers'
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
          className={`p-3 rounded-2xl text-xs flex items-center justify-between gap-2 ${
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
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F2E7DF] border border-[#E5D7CE] rounded-2xl text-xs font-bold">
        <button
          type="button"
          onClick={() => setSubTab('find')}
          className={`py-2 rounded-xl transition cursor-pointer ${
            subTab === 'find' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          Find a Ride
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
          Offer a Ride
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
          My Trips ({myDriverRides.length + myPassengerBookings.length})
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
                <option value="">From: Any Town</option>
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
                <option value="">To: Any Town</option>
                {CAMEROON_TOWN_NAMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-[11px] text-[#2D151E]"
              />
              <select
                value={filterSeats}
                onChange={(e) => setFilterSeats(parseInt(e.target.value, 10))}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-[11px] text-[#2D151E]"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}+ Seats
                  </option>
                ))}
              </select>
              <select
                value={filterLuggage}
                onChange={(e) => setFilterLuggage(e.target.value)}
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2 text-[11px] text-[#2D151E]"
              >
                <option value="">Any Luggage</option>
                <option value="Small Bag">Small Bag</option>
                <option value="Medium Suitcase">Medium Suitcase</option>
                <option value="Large Luggage">Large Luggage</option>
                <option value="Extra Cargo">Extra Cargo</option>
              </select>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#8A767E] pt-1">
              <span>Max Price: {formatMoney(filterMaxCfa, currentUser)}</span>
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
                Want instant alerts when a ride opens on your dates?
                {myRouteAlerts.length > 0 && (
                  <span className="ml-1 font-bold text-emerald-700">
                    ({myRouteAlerts.length} active)
                  </span>
                )}
              </div>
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
                <span>Route Alert ({formatMoney(500, currentUser)})</span>
              </button>
            </div>
          </div>

          {filterTo && (
            <p className="text-[11px] text-[#8A767E] px-1">
              Sorted by highest-rated drivers heading to <strong className="text-[#2D151E]">{filterTo}</strong>.
            </p>
          )}

          {/* Ride Cards */}
          {filteredRides.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-2">
              <Car size={24} className="mx-auto text-[#FF4A70]" />
              <p className="text-sm font-bold text-[#2D151E]">No Matching Rides</p>
              <p className="text-xs text-[#8A767E]">
                Adjust your town/date filters or activate a {formatMoney(500, currentUser)} Route Alert to get notified automatically.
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
                  className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-sm"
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
                      <span className="block text-[10px] text-[#8A767E]">per seat</span>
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
                              {completedCount} completed {completedCount === 1 ? 'ride' : 'rides'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewTargetRide(ride);
                              setReviewRating(5);
                              setReviewComment('');
                            }}
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-extrabold cursor-pointer"
                          >
                            <Star size={10} className="fill-amber-400 text-amber-500" />
                            <span>
                              {driverRating.count > 0
                                ? `${driverRating.average} (${driverRating.count})`
                                : 'Reviews (0)'}
                            </span>
                          </button>
                        </div>
                        <p className="text-[10px] text-[#8A767E] truncate mt-0.5">
                          Plate: <span className="font-mono font-bold">{ride.plateNumber}</span> •{' '}
                          {ride.luggageAllowance}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                      <Users size={11} /> {ride.availableSeats} left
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
                      Pickup note: {ride.passengerInstructions}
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
                      <span>Reviews</span>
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
                      <span>Ride Chat</span>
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
                              {n} Seat{n > 1 ? 's' : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleBookRide(ride)}
                          className="flex-1 min-w-[140px] py-2.5 px-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          {isGuest
                            ? `Register to Book (${formatMoney(seatsToBook * seatPriceCfa, currentUser)})`
                            : `Book & Escrow ${formatMoney(seatsToBook * seatPriceCfa, currentUser)}`}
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

      {/* TAB 2: OFFER A RIDE */}
      {subTab === 'offer' && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-5 space-y-4 shadow-sm">
          {!isKYCApproved ? (
            <div className="text-center py-6 space-y-3">
              <ShieldCheck size={32} className="mx-auto text-[#FF4A70]" />
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                ID Verification (KYC) Required
              </h3>
              <p className="text-xs text-[#8A767E] max-w-xs mx-auto">
                To keep inter-city rides safe, drivers must complete ID verification before offering a ride.
              </p>
              <button
                type="button"
                onClick={onOpenKYC}
                className="py-2.5 px-6 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold cursor-pointer shadow-md"
              >
                Verify My ID Now
              </button>
            </div>
          ) : (
            <form onSubmit={handleOfferSubmit} className="space-y-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-[#2D151E]">Offer a Ride</h3>
                <p className="text-[11px] text-[#8A767E]">
                  Post your route across 75+ towns. Route alert subscribers will be notified immediately.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">From Town</label>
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
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">To Town</label>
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
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Departure Date</label>
                  <input
                    type="date"
                    required
                    value={offerForm.departureDate}
                    onChange={(e) => setOfferForm({ ...offerForm, departureDate: e.target.value })}
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Departure Time</label>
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
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Available Seats</label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={offerForm.totalSeats}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, totalSeats: parseInt(e.target.value, 10) || 1 })
                    }
                    className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                    Price / Seat ({currencyMeta.label})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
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
                    <Luggage size={11} /> Luggage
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
                    <option value="Small Bag">Small Bag</option>
                    <option value="Medium Suitcase">Medium Suitcase</option>
                    <option value="Large Luggage">Large Luggage</option>
                    <option value="Extra Cargo">Extra Cargo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Plate Number *</label>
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
                <span>Add Vehicle Photo ({offerForm.vehiclePhotos.length}/4)</span>
                <input type="file" accept="image/*" onChange={handleVehiclePhotoUpload} className="hidden" />
              </label>

              <textarea
                rows={2}
                value={offerForm.passengerInstructions}
                onChange={(e) => setOfferForm({ ...offerForm, passengerInstructions: e.target.value })}
                placeholder="Pickup instructions (e.g. Meet at Total Station 15m early)..."
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />

              {/* Escrow Option Selection for Ride */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-[#8A767E]">
                  Escrow Payment Protection Option (Shown to Passengers Before Booking)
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
                Publish Ride Offer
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
                Active Booked Seats (Passenger)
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

                return (
                  <div
                    key={bk.id}
                    className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-[#2D151E]">
                          {ride ? `${ride.fromTown} → ${ride.toTown}` : 'Trip Booking'}
                        </p>
                        {ride && (
                          <p className="text-[11px] text-[#8A767E] flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span className="flex items-center gap-1">
                              <Calendar size={11} /> {formatRideDate(ride.departureDate, ride.departureTime)}
                            </span>
                            <span>• Driver: {ride.driverName}</span>
                            <span className="text-emerald-700 font-bold">
                              ({driverCompletedCount} completed {driverCompletedCount === 1 ? 'ride' : 'rides'})
                            </span>
                          </p>
                        )}
                        <p className="text-[11px] text-[#8A767E] mt-0.5">
                          {bk.seatsBooked} seat(s) • Booked {formatDateTime(bk.createdAt)}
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
                          <span>Payment to Driver</span>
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
                              Pay All Remaining ({formatMoney(remainingCfa, currentUser)}) & Complete Ride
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
                              placeholder={`Partial (${currencyMeta.label}, max ${cfaToLocalAmount(remainingCfa, currentUser)})`}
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
                              Pay Part
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 8-char Boarding Code */}
                    <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] flex items-center justify-between">
                      <span className="text-xs font-bold text-[#2D151E] flex items-center gap-1.5">
                        <KeyRound size={14} className="text-[#FF4A70]" />
                        <span>Boarding Code:</span>
                      </span>
                      <span className="font-mono font-black text-sm tracking-widest text-[#FF4A70]">
                        {bk.boardingCode}
                      </span>
                    </div>

                    {ride?.liveGpsCoords && (
                      <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                        <Navigation size={12} />
                        <span>
                          Live Driver GPS: {ride.liveGpsCoords.lat}, {ride.liveGpsCoords.lng} (Updated{' '}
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
                            <span>{expandedChatRideId === ride.id ? 'Hide Chat & Forum' : 'Ride Chat & Forum'}</span>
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
                            <span>Rate Driver</span>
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
                          <span>Dispute</span>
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
                  Active Rides I Offer (Driver)
                </h3>
                <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Award size={11} />
                  <span>
                    {getDriverCompletedCount(currentUser.id)} completed{' '}
                    {getDriverCompletedCount(currentUser.id) === 1 ? 'ride' : 'rides'}
                  </span>
                </span>
              </div>
              {activeDriverRides.map((ride) => {
                const rideBookings = bookings.filter((b) => b.rideId === ride.id);
                return (
                  <div
                    key={ride.id}
                    className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-extrabold text-[#2D151E]">
                          {ride.fromTown} → {ride.toTown}
                        </p>
                        <p className="text-[11px] text-[#8A767E]">
                          {formatRideDate(ride.departureDate, ride.departureTime)} •{' '}
                          {ride.availableSeats}/{ride.totalSeats} seats open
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
                        placeholder="Enter 8-char Passenger Code"
                        className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs font-mono uppercase text-[#2D151E]"
                      />
                      <button
                        type="button"
                        onClick={() => handleVerifyBoarding(ride.id)}
                        className="py-2 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Verify Pickup
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePingConsentedGps(ride)}
                        className="py-1.5 px-3 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Navigation size={12} />
                        <span>Share Live GPS Ping</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRideChat(ride, 'forum')}
                        className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle size={12} />
                        <span>{expandedChatRideId === ride.id ? 'Hide Ride Chat' : 'Ride Chat & Forum'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancelRide(ride.id)}
                        className="py-1.5 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer ml-auto"
                      >
                        Cancel & Refund All
                      </button>
                    </div>

                    {rideBookings.length > 0 && (
                      <div className="pt-2 border-t border-[#F2E7DF] space-y-2">
                        <p className="text-[10px] font-extrabold text-[#8A767E] uppercase">
                          Booked Passengers & Ride History Trust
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
                                    ({b.seatsBooked} seat{b.seatsBooked > 1 ? 's' : ''})
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                    {pCompletedCount} completed {pCompletedCount === 1 ? 'ride' : 'rides'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectPassengerProfile({
                                        passengerId: b.passengerId,
                                        passengerName: b.passengerName
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Star size={10} className="fill-amber-400 text-amber-500" />
                                    <span>
                                      {pRating.count > 0 ? `${pRating.average} (${pRating.count})` : 'No ratings'}
                                    </span>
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
                                    <span>Help other drivers trust {b.passengerName} — rate this passenger!</span>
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
                                    Rate Passenger ★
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
                    Ride History ({historyPassengerBookings.length + historyDriverRides.length})
                  </span>
                </h3>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {getDriverCompletedCount(currentUser.id)} completed as driver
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
                            Passenger Trip
                          </span>
                          <p className="text-sm font-black text-[#2D151E]">
                            {ride ? `${ride.fromTown} → ${ride.toTown}` : 'Completed Trip'}
                          </p>
                        </div>
                        {ride && (
                          <p className="text-[11px] text-[#8A767E] mt-1">
                            Driver: <strong className="text-[#2D151E]">{ride.driverName}</strong> •{' '}
                            {bk.seatsBooked} seat(s) • Plate {ride.plateNumber}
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
                        {isPaidInFull ? 'Completed' : bk.status}
                      </span>
                    </div>

                    <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#5C454F]">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-[#FF4A70] shrink-0" />
                        <span>
                          Ride Date:{' '}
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
                            {bk.status === 'refunded' ? 'Refunded:' : 'Completed:'}{' '}
                            <strong className="text-[#2D151E]">{formatDateTime(endIso)}</strong>
                          </span>
                        </div>
                      )}
                      {durationText && (
                        <div className="flex items-center gap-1.5">
                          <Clock size={12} className="text-[#FF4A70] shrink-0" />
                          <span>
                            Trip Time: <strong className="text-[#2D151E]">{durationText}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Wallet size={12} className="text-emerald-600 shrink-0" />
                        <span>
                          Paid to Driver:{' '}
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
                          <span>Leave Driver Review</span>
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
                            Driver Trip
                          </span>
                          <p className="text-sm font-black text-[#2D151E]">
                            {ride.fromTown} → {ride.toTown}
                          </p>
                        </div>
                        <p className="text-[11px] text-[#8A767E] mt-1">
                          {activeBks.length} passenger booking(s) • Plate {ride.plateNumber}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                            : 'bg-rose-50 border border-rose-200 text-rose-700'
                        }`}
                      >
                        {isCompleted ? 'Completed' : ride.status}
                      </span>
                    </div>

                    <div className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#5C454F]">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={12} className="text-[#FF4A70] shrink-0" />
                        <span>
                          Ride Date:{' '}
                          <strong className="text-[#2D151E]">
                            {formatRideDate(ride.departureDate, ride.departureTime)}
                          </strong>
                        </span>
                      </div>
                      {latestEnd && (
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                          <span>
                            Completed: <strong className="text-[#2D151E]">{formatDateTime(latestEnd)}</strong>
                          </span>
                        </div>
                      )}
                      {durationText && (
                        <div className="flex items-center gap-1.5">
                          <Clock size={12} className="text-[#FF4A70] shrink-0" />
                          <span>
                            Trip Time: <strong className="text-[#2D151E]">{durationText}</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Wallet size={12} className="text-emerald-600 shrink-0" />
                        <span>
                          Total Paid:{' '}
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
                                    {pCompletedCount} completed {pCompletedCount === 1 ? 'ride' : 'rides'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectPassengerProfile({
                                        passengerId: b.passengerId,
                                        passengerName: b.passengerName
                                      })
                                    }
                                    className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                  >
                                    <Star size={10} className="fill-amber-400 text-amber-500" />
                                    <span>
                                      {pRating.count > 0 ? `${pRating.average} (${pRating.count})` : 'No ratings'}
                                    </span>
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
                                    Rate Passenger ★
                                  </button>
                                ) : alreadyRated ? (
                                  <span className="text-[10px] font-bold text-emerald-700">Rated ✓</span>
                                ) : null}
                              </div>
                              {b.status === 'completed' && !alreadyRated && (
                                <p className="text-[10px] text-amber-900 flex items-center gap-1">
                                  <Sparkles size={11} className="text-amber-500 shrink-0" />
                                  <span>
                                    Your feedback builds trust! Rate {b.passengerName} so fellow drivers know how great they are.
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
              <p className="text-sm font-bold text-[#2D151E]">No Trips Yet</p>
              <p className="text-xs text-[#8A767E]">
                Find a ride or offer a trip to manage boarding codes, payments, and ride history.
              </p>
            </div>
          )}
        </div>
      )}

      {/* MODAL: PAID ROUTE AVAILABILITY ALERT (500 CFA) */}
      {isAlertDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubscribeRouteAlert}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <BellRing size={16} className="text-[#FF4A70]" />
                <span>Route Availability Alerts</span>
              </h3>
              <button type="button" onClick={() => setIsAlertDrawerOpen(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              Get notified instantly when a driver posts a ride along your selected route and travel date(s).
            </p>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-[#8A767E] mb-1">From</label>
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
                <label className="block text-[10px] font-bold text-[#8A767E] mb-1">To</label>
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
                Preferred Travel Date(s)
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
                  <Plus size={12} /> Add Date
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
              <span className="text-[#8A767E]">Alert Service Fee:</span>
              <strong className="text-[#FF4A70]">{formatMoney(500, currentUser)}</strong>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              Pay {formatMoney(500, currentUser)} & Activate Alerts
            </button>
          </form>
        </div>
      )}

      {/* MODAL: DRIVER RATING & REVIEWS */}
      {reviewTargetRide && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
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
                    {reviewTargetRide.driverName} — Reviews
                  </h3>
                  <p className="text-[11px] text-[#8A767E]">
                    {getDriverCompletedCount(reviewTargetRide.driverId)} completed rides •{' '}
                    {storage.getDriverRatingSummary(reviewTargetRide.driverId).average || 'No'} ★
                  </p>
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
                  <span className="text-xs font-bold text-[#2D151E]">Rate this driver</span>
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
                  placeholder="How was the ride, vehicle comfort, and punctuality?"
                  className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer"
                >
                  Submit Driver Review
                </button>
              </form>
            ) : (
              <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] text-xs text-[#8A767E]">
                Only passengers who have booked a ride with <strong>{reviewTargetRide.driverName}</strong> can leave a rating and review.
              </div>
            )}

            <div className="space-y-2.5">
              {storage.getTravelReviews(reviewTargetRide.driverId).length === 0 ? (
                <p className="text-center text-xs text-[#8A767E] py-4">
                  No driver reviews yet.
                </p>
              ) : (
                storage.getTravelReviews(reviewTargetRide.driverId).map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-2xl bg-white border border-[#EFE3DB] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <img
                          src={rev.reviewerPhoto}
                          alt={rev.reviewerName}
                          className="w-6 h-6 rounded-full object-cover"
                        />
                        <span className="text-xs font-bold text-[#2D151E]">{rev.reviewerName}</span>
                      </div>
                      <span className="text-xs font-bold text-amber-500 flex items-center gap-0.5">
                        <Star size={12} className="fill-amber-400" /> {rev.rating}
                      </span>
                    </div>
                    <p className="text-xs text-[#2D151E]/90">{rev.comment}</p>
                    <p className="text-[10px] text-[#8A767E]">{formatTimeAgo(rev.createdAt)}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DISPUTE RIDE BOOKING */}
      {disputingBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDispute}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">Dispute Ride Booking</h3>
              <button type="button" onClick={() => setDisputingBooking(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              Describe what went wrong. Admin will review and arbitrate the{' '}
              {formatMoney(
                disputingBooking.escrowCfa ?? disputingBooking.escrowSparks * 500,
                currentUser
              )}{' '}
              escrow split.
            </p>
            <textarea
              rows={3}
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="e.g. Driver did not arrive at pickup point..."
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-rose-600 text-white font-extrabold text-xs cursor-pointer"
            >
              Submit Travel Dispute
            </button>
          </form>
        </div>
      )}

      {/* MODAL: DRIVER RATES A PASSENGER */}
      {ratingPassengerTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPassengerRating}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Sparkles size={15} className="text-[#FF4A70]" />
                <span>Rate Passenger: {ratingPassengerTarget.booking.passengerName}</span>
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
              Your honest rating helps other drivers carry trustworthy passengers on{' '}
              <strong>
                {ratingPassengerTarget.ride.fromTown} → {ratingPassengerTarget.ride.toTown}
              </strong>{' '}
              and future trips.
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
              placeholder="Was the passenger punctual, respectful, and smooth to coordinate with?"
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              Submit Passenger Rating
            </button>
          </form>
        </div>
      )}

      {/* MODAL: VIEW PASSENGER RATING HISTORY */}
      {inspectPassengerProfile && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <div>
                <h3 className="text-sm font-black text-[#2D151E]">
                  {inspectPassengerProfile.passengerName} — Passenger Trust
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  {storage.getPassengerCompletedRideCount(inspectPassengerProfile.passengerId)} completed rides •{' '}
                  {storage.getPassengerRatingSummary(inspectPassengerProfile.passengerId).average || 'No'} ★
                </p>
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
                  No driver ratings for this passenger yet.
                </p>
              ) : (
                storage
                  .getPassengerRatings(inspectPassengerProfile.passengerId)
                  .map((pr) => (
                    <div key={pr.id} className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#2D151E]">Driver: {pr.driverName}</span>
                        <span className="text-xs font-bold text-amber-600 flex items-center gap-0.5">
                          <Star size={11} className="fill-amber-400" /> {pr.rating}
                        </span>
                      </div>
                      <p className="text-xs text-[#2D151E]/90">{pr.comment}</p>
                      <p className="text-[10px] text-[#8A767E]">{formatTimeAgo(pr.createdAt)}</p>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RIDE CHAT VOICE RECORDER */}
      {voiceOpenForRideId && (() => {
        const targetRide = rides.find((r) => r.id === voiceOpenForRideId);
        if (!targetRide) return null;
        return (
          <div className="fixed inset-0 z-60 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
            <AudioRecorder
              isRegistration={false}
              userName={currentUser.displayName}
              onRecordingComplete={(voiceData) =>
                handleSendRideCardMessage(targetRide, undefined, voiceData)
              }
              onCancel={() => setVoiceOpenForRideId(null)}
              title="Record Ride Voice Note"
              description={`Send an audio update for ${targetRide.fromTown} → ${targetRide.toTown}.`}
            />
          </div>
        );
      })()}

      {/* LIGHTBOX FOR RIDE CHAT PHOTOS */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-70 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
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
