export type TownLocation = 
  | 'Bamenda' 
  | 'Douala' 
  | 'Yaoundé' 
  | 'Buea' 
  | 'Limbe' 
  | 'Bafoussam' 
  | 'Garoua' 
  | 'Kumba'
  | string;

export type RelationshipIntention = 
  | 'Relationship' 
  | 'Marriage' 
  | 'Friendship' 
  | 'Casual social connection' 
  | 'Networking' 
  | 'Just meeting people';

export type UserRole = 'user' | 'admin';

export type KYCStatus = 'unverified' | 'pending' | 'approved' | 'rejected';

export interface KYCSubmission {
  id: string;
  userId: string;
  userName: string;
  documentType: 'national_id' | 'passport' | 'drivers_license';
  frontPhotoUrl: string;
  backPhotoUrl: string;
  selfieWithDocUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export interface ProfileVideo {
  id: string;
  url: string;
  duration: number; // in seconds, max 60s
  title?: string;
  thumbnail?: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  username?: string; // Unique @username handle
  fullName: string;
  displayName: string;
  email?: string;
  phoneNumber: string;
  pin?: string;
  password?: string;
  role: UserRole;
  dateOfBirth: string;
  age: number;
  gender: 'male' | 'female' | 'non-binary' | 'other';
  genderPreference: 'everyone' | 'women' | 'men';
  nationality?: string;
  countryCode?: string;
  currency?: string;
  preferredLanguage?: 'en' | 'fr';
  town: TownLocation;
  neighborhood?: string;
  profilePicture: string;
  photos: string[]; // Up to 7 photos
  videos?: ProfileVideo[]; // Up to 2 videos of max 1 minute (60s) long
  bio: string;
  interests: string[];
  relationshipIntention: RelationshipIntention | string;
  relationshipIntentions?: RelationshipIntention[];
  isVerified: boolean;
  kycStatus?: KYCStatus;
  kycBadgeTier?: 'blue' | 'gold';
  status: 'active' | 'suspended' | 'banned';
  suspensionReason?: string;
  // Mandatory permanent registration voice recording
  registrationVoiceUrl: string;
  registrationVoiceDuration: number;
  registrationVoiceDate: string;
  // Wallet and Premium
  isPremium: boolean;
  referralCode: string;
  walletId: string; // e.g. SPK-827491
  canApproveWallets?: boolean; // Granted by Admin to view and approve wallet top-ups and withdrawals
  canSendBroadcasts?: boolean; // Delegated by Admin to send announcements
  canReviewKyc?: boolean; // Assigned by Admin to review KYC identity submissions
  discreteTalkNotifications?: boolean;
  profileCompleted?: boolean;
  googleSub?: string;
  registrationTier?: 'simple' | 'full';
  hasSeenDiscoverHints?: boolean;
  lastSeenAt?: string;
  createdAt: string;
}

export interface ProfileViewRecord {
  id: string;
  viewerId: string;
  viewedUserId: string;
  viewedAt: string;
}

export interface PassedProfileRecord {
  userId: string;
  passedAt: string;
}

export interface PaymentInfoConfig {
  mtnMomoNumber: string;
  mtnMomoName: string;
  mtnMomoAccountName?: string;
  orangeMoneyNumber: string;
  orangeMoneyName: string;
  orangeMoneyAccountName?: string;
  instructionsEn: string;
  instructionsFr?: string;
  instructions?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface GatewayConfig {
  fapshiFloatCfa: number;
  fapshiEnabled: boolean;
  updatedAt: string;
}

export interface Advertisement {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  ctaButtonText: string;
  destinationUrl: string;
  advertiserName: string;
  targetTowns: TownLocation[];
  minAge: number;
  maxAge: number;
  gender: 'all' | 'male' | 'female';
  active: boolean;
  frequency: number; // e.g. 3 or 4
  impressions: number;
  clicks: number;
  startDate: string;
  endDate: string;
  createdAt: string;
}

export interface MatchConversation {
  id: string;
  participants: [string, string]; // User IDs
  matchedAt: string;
  lastMessageAt: string;
  lastMessageText: string;
  lastMessageSenderId: string;
  userMessageCounts: Record<string, number>;
  userHasSentVoiceNote: Record<string, boolean>;
  isVoiceVerified: boolean;
  isIdentityRevealed: Record<string, boolean>;
  identityRevealRequestedBy?: string;
  unreadCountByUser: Record<string, number>;
  status: 'active' | 'blocked';
  blockedBy?: string;
  isLikedMatch?: boolean;
  matchSource?: 'double_tap_greeting' | 'like' | 'match';
}

export interface LikeRecord {
  id: string;
  fromUserId: string;
  toUserId: string;
  createdAt: string;
  type: 'single_tap_like' | 'greeting' | 'super_like';
}

export interface ChatReplyQuote {
  messageId: string;
  senderName: string;
  textPreview: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  receiverId: string;
  text?: string;
  voiceUrl?: string;
  voiceDuration?: number;
  imageUrl?: string;
  isVoiceNote: boolean;
  replyTo?: ChatReplyQuote;
  createdAt: string;
  read: boolean;
  isSystemMessage?: boolean;
  // Call-log entries merged into the chat timeline (from /api/calls/history).
  isCallLog?: boolean;
  callType?: 'audio' | 'video';
  callStatus?: 'ringing' | 'answered' | 'completed' | 'missed' | 'declined' | 'cancelled' | 'failed';
  callDirection?: 'incoming' | 'outgoing';
  callDurationSeconds?: number;
}

export interface LinkUpPost {
  id: string;
  userId: string;
  userDisplayName: string;
  userPhoto: string;
  userAge?: number;
  userGender?: 'male' | 'female' | 'non-binary' | 'other';
  isAnonymous: boolean;
  town: TownLocation;
  area?: string;
  venue?: string;
  availability: 'Today' | 'Tonight' | 'Right Now' | 'This Afternoon';
  time: string;
  message: string;
  spotlightUntil?: string;
  createdAt: string;
  expiresAt: string;
  replyCount: number;
  status: 'active' | 'expired';
}

export type TalkCategory = 'Depressed' | 'Lonely' | 'Need Advice' | 'Depressed / Lonely';

export interface TalkPost {
  id: string;
  userId: string;
  userDisplayName: string;
  userPhoto: string;
  isAnonymous: boolean;
  category: TalkCategory;
  title: string;
  content: string;
  voiceUrl?: string;
  voiceDuration?: number;
  imageUrl?: string;
  repliesCount: number;
  createdAt: string;
  likesCount: number;
  status: 'active' | 'removed';
}

export interface TalkReply {
  id: string;
  talkPostId: string;
  userId: string;
  userDisplayName: string;
  userPhoto: string;
  isAnonymous: boolean;
  content: string;
  voiceUrl?: string;
  voiceDuration?: number;
  imageUrl?: string;
  createdAt: string;
}

export interface EventItem {
  id: string;
  shareCode?: string; // e.g. EVT-8492A
  creatorId: string;
  creatorName: string;
  creatorPhoto: string;
  authorType?: 'user' | 'page';
  pageId?: string;
  pageName?: string;
  pageAvatar?: string;
  title: string;
  description: string;
  date: string;
  startDate?: string;
  endDate?: string;
  time: string;
  town: TownLocation;
  neighborhood: string;
  venue?: string;
  photos: string[]; // Up to 3 photos
  ticketPriceSparks?: number; // Legacy field
  ticketPriceCfa?: number; // 0 = Free
  spotlightUntil?: string;
  chatMode: 'Open Chat' | 'Creator Only' | 'Disabled';
  joinedUserIds: string[];
  createdAt: string;
  eventDateTime: string; // ISO
  expiresAt: string;
  status: 'upcoming' | 'expired';
}

export interface EventTicket {
  id: string;
  eventId: string;
  eventTitle: string;
  eventShareCode: string;
  holderId: string;
  holderName: string;
  ticketCode: string; // Unique alphanumeric e.g. TCK-7F92K8
  priceSparks: number;
  priceCfa?: number;
  status: 'valid' | 'checked_in' | 'cancelled';
  purchasedAt: string;
  checkedInAt?: string;
}

export interface EventChatMessage {
  id: string;
  eventId: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  text?: string;
  voiceUrl?: string;
  voiceDuration?: number;
  imageUrl?: string;
  replyTo?: ChatReplyQuote;
  createdAt: string;
  read?: boolean;
}

// LIFESTYLE & SOCIAL PAGES
export interface LifestyleCommentReply {
  id: string;
  commentId: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhoto: string;
  replyToName?: string;
  text: string;
  imageUrl?: string;
  createdAt: string;
}

export interface LifestylePostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhoto: string;
  text: string;
  imageUrl?: string;
  replies?: LifestyleCommentReply[];
  createdAt: string;
}

export interface LifestylePost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhoto: string;
  authorType?: 'user' | 'page';
  pageId?: string;
  pageName?: string;
  pageAvatar?: string;
  caption: string;
  mediaUrl: string;
  mediaType?: 'image' | 'video';
  visibility?: 'followers' | 'public';
  signedToken: string; // Private signed URL token for followers-only feed
  town: TownLocation;
  likedBy: string[];
  comments?: LifestylePostComment[];
  shareCount?: number;
  createdAt: string;
}

export interface MomentComment {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  text: string;
  createdAt: string;
}

export interface MomentStory {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  mediaUrl: string;
  mediaType?: 'image' | 'video';
  visibility?: 'followers' | 'public';
  caption?: string;
  viewedBy: string[];
  likedBy?: string[];
  comments?: MomentComment[];
  createdAt: string;
  expiresAt: string; // 24 hours
}

export interface SocialPage {
  id: string;
  ownerId: string;
  ownerName: string;
  hideOwnerIdentity: boolean;
  name: string;
  handle: string; // e.g. spice_lounge_dla
  category: string;
  bio: string;
  town: TownLocation;
  avatarUrl: string;
  coverUrl?: string;
  isVerified: boolean;
  followerIds: string[];
  status?: 'active' | 'suspended' | 'banned';
  suspensionReason?: string;
  suspendedAt?: string;
  createdAt: string;
}

export interface PageChatThread {
  id: string;
  pageId: string;
  pageName: string;
  pageAvatar: string;
  visitorId: string;
  visitorName: string;
  ownerId: string;
  lastMessageText: string;
  lastMessageAt: string;
}

export interface PageChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  text: string;
  replyTo?: ChatReplyQuote;
  createdAt: string;
  read?: boolean;
}

// JOBS & WORKER SERVICES
export interface JobDocumentAttachment {
  name: string;
  url: string;
  mimeType?: string;
}

export interface JobListing {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhoto: string;
  authorType?: 'user' | 'page';
  pageId?: string;
  pageName?: string;
  pageAvatar?: string;
  hideDetailsUntilFollow?: boolean;
  jobAlertFeeCfa?: number;
  title: string;
  description: string;
  salaryBudgetText: string;
  salaryCfa?: number;
  employmentType?: 'Full-time' | 'Part-time' | 'One-time gig';
  // Escrow plan chosen by the job creator. If unset, applicants choose their own.
  escrowPlan?: EscrowPlan | null;
  // Applicant-selected plans when the creator left escrow open (applicantId -> plan).
  applicantEscrowPlans?: Record<string, EscrowPlan>;
  town: TownLocation;
  category: string;
  photos?: string[]; // Up to 8 photos
  documents?: JobDocumentAttachment[];
  status: 'active' | 'inactive' | 'taken';
  favoritedBy: string[];
  applicantIds: string[];
  createdAt: string;
}

export interface JobNotificationSubscription {
  id: string;
  pageId?: string;
  pageName?: string;
  userId: string;
  expertise: string;
  feePaidCfa: number;
  scope?: 'page' | 'general';
  active?: boolean;
  createdAt: string;
}

export interface ServiceReview {
  id: string;
  serviceId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerPhoto: string;
  rating: number; // 1 to 5
  comment: string;
  createdAt: string;
}

export interface WorkerServiceProfile {
  id: string;
  workerId: string;
  workerName: string;
  workerPhoto: string;
  jobTitle: string; // Mandatory
  description: string;
  skills: string[];
  pricingMode: 'fixed' | 'per_request';
  priceSparks?: number;
  priceCfa?: number;
  preferredEscrowPlan?: EscrowPlan;
  town: TownLocation;
  quarter?: string; // Free-text neighbourhood / quarter within the town
  portfolioPhotos: string[]; // Up to 12 photos
  portfolioVideos: string[]; // Up to 6 videos
  status: 'active' | 'inactive' | 'taken';
  favoritedBy: string[];
  createdAt: string;
}

export interface JobInquiryThread {
  id: string;
  listingType: 'job' | 'service';
  listingId: string;
  listingTitle: string;
  ownerId: string;
  applicantId: string;
  applicantName: string;
  ownerName: string;
  escrowPlan?: EscrowPlan | null;
  lastMessageText: string;
  lastMessageAt: string;
}

export interface JobInquiryMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentSignedUrl?: string; // Short-lived private bucket signed link
  voiceUrl?: string;
  voiceDuration?: number;
  isVoiceNote?: boolean;
  replyTo?: ChatReplyQuote;
  createdAt: string;
  read?: boolean;
}

// TRAVEL RIDE-SHARING
export interface TravelRide {
  id: string;
  driverId: string;
  driverName: string;
  driverPhoto: string;
  driverVerified: boolean;
  fromTown: string;
  toTown: string;
  departureDate: string;
  departureTime: string;
  totalSeats: number;
  availableSeats: number;
  priceSparksPerSeat: number;
  priceCfaPerSeat?: number;
  luggageAllowance: 'Small Bag' | 'Medium Suitcase' | 'Large Luggage' | 'Extra Cargo';
  plateNumber: string;
  vehiclePhotos: string[];
  passengerInstructions?: string;
  escrowPlan?: EscrowPlan;
  hiddenForumUserIds?: string[];
  liveGpsEnabled?: boolean;
  liveGpsCoords?: { lat: number; lng: number; updatedAt: string };
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'disputed';
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

export interface TravelReview {
  id: string;
  rideId: string;
  driverId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerPhoto: string;
  rating: number; // 1 to 5
  comment: string;
  createdAt: string;
}

export interface PassengerRating {
  id: string;
  rideId: string;
  bookingId?: string;
  driverId: string;
  driverName: string;
  driverPhoto: string;
  passengerId: string;
  passengerName: string;
  rating: number; // 1 to 5
  comment: string;
  createdAt: string;
}

export interface TravelRouteAlertSubscription {
  id: string;
  userId: string;
  fromTown: string;
  toTown: string;
  dates: string[];
  feePaidCfa: number;
  active: boolean;
  createdAt: string;
}

export interface RideBooking {
  id: string;
  rideId: string;
  passengerId: string;
  passengerName: string;
  driverId: string;
  seatsBooked: number;
  escrowSparks: number;
  paidSparks?: number;
  escrowCfa?: number;
  paidCfa?: number;
  boardingCode: string; // 8-character alphanumeric code
  boardingVerified: boolean;
  hideInForum?: boolean; // OFF by default
  status: 'escrow_held' | 'boarded' | 'completed' | 'refunded' | 'disputed';
  disputeReason?: string;
  boardedAt?: string;
  completedAt?: string;
  createdAt: string;
}

export interface TripChatMessage {
  id: string;
  rideId: string;
  channel?: 'private' | 'forum';
  recipientId?: string;
  senderId: string;
  senderName: string;
  text?: string;
  imageUrl?: string;
  voiceUrl?: string;
  voiceDuration?: number;
  isVoiceNote?: boolean;
  replyTo?: ChatReplyQuote;
  createdAt: string;
  read?: boolean;
}

// WALLET, ESCROW & SAVINGS
export type TransactionType = 
  | 'DEPOSIT' 
  | 'WITHDRAWAL' 
  | 'TRANSFER' 
  | 'GIFT' 
  | 'PAYMENT'
  | 'REFUND' 
  | 'ESCROW_HOLD'
  | 'ESCROW_RELEASE'
  | 'SAVINGS_DEPOSIT'
  | 'SAVINGS_WITHDRAWAL'
  | 'RIDE_ESCROW'
  | 'TICKET_PURCHASE'
  | 'ADMIN_ADJUSTMENT';

export interface WalletTransaction {
  id: string;
  walletId: string;
  userId: string;
  transactionType: TransactionType;
  sparks: number; // Legacy internal units (converted via cfaAmount)
  cfaAmount: number;
  feeCfa?: number;
  netCfaAmount?: number;
  senderId?: string;
  receiverId?: string;
  senderWalletId?: string;
  receiverWalletId?: string;
  reference: string;
  provider?: 'MTN_MOMO' | 'ORANGE_MONEY' | 'FAPSHI' | 'FLUTTERWAVE' | 'INTERNAL' | 'INTL_MANUAL' | 'BITCOIN';
  providerReference?: string;
  screenshotUrl?: string;
  momoNumber?: string;
  momoAccountName?: string;
  adminRejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED' | 'REJECTED' | 'QUEUED_LOW_FLOAT';
  note?: string;
  createdAt: string;
}

export type EscrowPlan = 'full_hold' | 'split_30_70' | 'upfront_locked';
// A traveller may let the driver choose the escrow plan on their behalf.
export type TravelEscrowChoice = EscrowPlan | 'any';

// A posting by someone looking for a ride (as opposed to a driver offering one).
export interface TravelRequest {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  fromTown: string;
  toTown: string;
  travelDate: string;
  hasSmallLuggage: boolean;
  preferredAmountCfa: number;
  escrowPlan: TravelEscrowChoice;
  note?: string;
  status: 'open' | 'matched' | 'cancelled';
  createdAt: string;
}

// Weekly pass that unlocks browsing traveller postings.
export interface TravelRequestAccess {
  id: string;
  userId: string;
  weekStart: string;
  expiresAt: string;
  createdAt: string;
}

// Weekly pass (25 CFA) that lets a member switch on "notify me when this
// contact comes online" bells on every chat. `watchedUserIds` are the contacts
// whose bells are on; `expiryWarnedAt` prevents duplicate expiry notices.
export interface OnlineAlertAccess {
  id: string;
  userId: string;
  weekStart: string;
  expiresAt: string;
  createdAt: string;
  feePaidCfa: number;
  watchedUserIds: string[];
  expiryWarnedAt?: string;
}

// A room owner posting for a roommate in the Lifestyle > Roommate section.
export interface RoommateListing {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhoto: string;
  seekingGender: 'male' | 'female' | 'any';
  photos: string[];
  waterSupply: 'constant' | 'inconsistent';
  motorable: boolean;
  fenced: boolean;
  hasLight: boolean;
  yearlyRentCfa: number;
  roommateYearlyCfa: number;
  town: string;
  quarter: string;
  description?: string;
  roomsAvailable?: number;
  status: 'open' | 'filled';
  createdAt: string;
}

export interface EscrowContract {
  id: string;
  clientId: string;
  clientName: string;
  workerId: string;
  workerName: string;
  workerWalletId: string;
  title: string;
  totalSparks: number;
  releasedSparks: number;
  lockedSparks: number; // Used for upfront_locked or held amount
  totalCfa?: number;
  releasedCfa?: number;
  lockedCfa?: number;
  plan: EscrowPlan;
  status: 'active' | 'partially_released' | 'completed' | 'disputed' | 'cancelled';
  disputeReason?: string;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavingsVault {
  id: string;
  userId: string;
  title: string;
  targetSparks: number;
  currentSparks: number;
  targetCfa?: number;
  currentCfa?: number;
  targetDate: string;
  status: 'active' | 'matured' | 'withdrawn';
  createdAt: string;
}

// ---- DJANGI (Personal contracts + group savings) ----
export type DjangiFrequency = 'daily' | 'weekly' | 'monthly';
export type DjangiGroupType = 'rotational' | 'target';
export type DjangiGroupStatus =
  | 'draft' | 'recruiting' | 'awaiting_approval' | 'ready' | 'active'
  | 'payment_pending' | 'payout_pending' | 'completed' | 'suspended' | 'terminated';
export type DjangiMemberStatus =
  | 'invited' | 'pending_approval' | 'active' | 'declined' | 'removed' | 'defaulted';

export interface PersonalDjangiContract {
  id: string;
  userId: string;
  title: string;
  contributionCfa: number;
  frequency: DjangiFrequency;
  totalIntervals: number;
  completedIntervals: number;
  startDate: string;
  maturityDate: string;
  status: 'active' | 'completed' | 'terminated' | 'withdrawn';
  savedCfa: number;
  penaltyCfa: number;
  reimbursedCfa: number;
  missedIntervals: number;
  nextDueDate?: string;
  createdAt: string;
}

export interface DjangiMember {
  userId: string;
  userName: string;
  userPhoto?: string;
  status: DjangiMemberStatus;
  payoutPosition: number;
  contractAccepted: boolean;
  contractVersion?: number;
  acceptedAt?: string;
  totalContributedCfa: number;
  joinedAt: string;
}

export interface DjangiInvitation {
  id: string;
  groupId: string;
  token: string;
  inviterId: string;
  inviteeUsername?: string;
  inviteePhone?: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

export interface DjangiContribution {
  id: string;
  groupId: string;
  userId: string;
  userName: string;
  amountCfa: number;
  interval: number;
  status: 'verified' | 'pending';
  createdAt: string;
}

export interface DjangiLedgerEntry {
  id: string;
  groupId: string;
  userId: string;
  direction: 'debit' | 'credit';
  amountCfa: number;
  reason: string;
  reference: string;
  createdAt: string;
}

export interface DjangiPayout {
  id: string;
  groupId: string;
  userId: string;
  userName: string;
  amountCfa: number;
  round: number;
  status: 'pending' | 'processing' | 'sent' | 'failed';
  payoutReference?: string;
  createdAt: string;
}

export interface DjangiGroup {
  id: string;
  shareCode: string;
  type: DjangiGroupType;
  name: string;
  description: string;
  imageUrl?: string;
  adminId: string;
  adminName: string;
  contributionCfa: number;
  frequency: DjangiFrequency;
  maxMembers: number;
  startDate: string;
  maturityDate: string;
  status: DjangiGroupStatus;
  targetCfa?: number;
  rounds?: number;
  payoutArrangement?: 'random' | 'manual' | 'agreed';
  distribution?: 'equal' | 'pro_rata' | 'predetermined';
  contributionArrangement?: 'equal' | 'different';
  rules: string;
  penaltyConditions: string;
  members: DjangiMember[];
  payoutOrder: string[];
  currentRound: number;
  totalCollectedCfa: number;
  contractVersion: number;
  createdAt: string;
}

export interface DjangiAuditLog {
  id: string;
  groupId: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: string;
}

export type JointSavingsContractMode = 'all_agree' | 'controlled_percentage';

export interface JointSavingsTransaction {
  id: string;
  vaultId: string;
  userId: string;
  userName: string;
  type: 'deposit' | 'withdrawal';
  cfaAmount: number;
  reason?: string;
  createdAt: string;
}

export interface JointSavingsVault {
  id: string;
  creatorId: string;
  creatorName: string;
  partnerId: string;
  partnerName: string;
  memberIds?: string[];
  contractMode?: JointSavingsContractMode;
  memberDailyPercentLimits?: Record<string, number>;
  title: string;
  targetSparks: number;
  targetCfa?: number;
  creatorContributedSparks: number;
  partnerContributedSparks: number;
  contributionsByUserCfa?: Record<string, number>;
  targetDate: string;
  inviteStatus: 'pending' | 'accepted' | 'declined';
  withdrawalApprovals: Record<string, boolean>; // Unanimous agreement safety
  transactions?: JointSavingsTransaction[];
  status: 'active' | 'withdrawn';
  createdAt: string;
}

export type AllowanceScheduleType = 'hourly' | 'daily' | 'target_date';

export interface AllowanceOverLimitRequest {
  id: string;
  requestedCfa: number;
  reason?: string;
  status: 'pending' | 'approved_full' | 'approved_partial' | 'rejected';
  approvedCfa?: number;
  createdAt: string;
  resolvedAt?: string;
}

export interface ScheduledAllowanceGift {
  id: string;
  gifterId: string;
  gifterName: string;
  recipientId: string;
  recipientName: string;
  recipientWalletId: string;
  totalCfa: number;
  withdrawnCfa: number;
  reclaimedCfa: number;
  scheduleType: AllowanceScheduleType;
  allowancePerPeriodCfa: number;
  releaseDate?: string;
  status: 'active' | 'paused' | 'completed' | 'reclaimed';
  notificationsMutedByRecipient: boolean;
  lastDueNotifiedPeriod?: number;
  overLimitRequests: AllowanceOverLimitRequest[];
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntlPaymentConfig {
  bitcoinAddressOrLink: string;
  bitcoinLabel?: string;
  instructionsEn: string;
  instructionsFr: string;
  processingEtaText: string;
  updatedAt: string;
  updatedBy: string;
}

export interface WelcomeMessageConfig {
  enabled: boolean;
  titleEn: string;
  messageEn: string;
  titleFr: string;
  messageFr: string;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminSupportMessage {
  id: string;
  threadUserId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  isAdminSender?: boolean;
  text?: string;
  imageUrl?: string;
  voiceUrl?: string;
  voiceDuration?: number;
  isVoiceNote?: boolean;
  replyTo?: ChatReplyQuote;
  readByAdmin?: boolean;
  readByUser?: boolean;
  createdAt: string;
  read?: boolean;
}

// ADMIN BROADCASTS & LIVE ANALYTICS
export interface BroadcastAnnouncement {
  id: string;
  senderId: string;
  senderName: string;
  title: string;
  message: string;
  targetTown: TownLocation | 'All';
  expiresAt: string;
  readByUserIds: string[];
  createdAt: string;
}

export interface ActivityHeartbeat {
  userId: string;
  currentPage: string;
  lastBeatAt: string;
  sessionStartAt: string;
}

export interface PageTrafficStat {
  page: string;
  visits: number;
  totalDurationSeconds: number;
}

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referredUserId: string;
  referredUserName: string;
  referralCode: string;
  status: 'pending' | 'activated';
  createdAt: string;
  activatedAt?: string;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'user' | 'voice_identity' | 'talk_post' | 'event' | 'link_up' | 'social_page';
  targetId: string;
  targetUserId: string;
  targetUserName: string;
  category: 
    | 'Spam' 
    | 'Fake identity' 
    | 'Harassment' 
    | 'Scam' 
    | 'Inappropriate content' 
    | 'Impersonation' 
    | 'Suspicious voice' 
    | 'Offensive content' 
    | 'Other';
  reason: string;
  details?: string;
  additionalComments?: string;
  evidencePhotos?: string[];
  conversationId?: string;
  registrationVoiceUrl?: string;
  registrationVoiceDuration?: number;
  conversationVoiceUrl?: string;
  status: 'pending' | 'reviewed' | 'resolved';
  outcome?: 'No violation' | 'Warning' | 'Temporary restriction' | 'Voice verification required' | 'Account suspension' | 'Account ban';
  adminNotes?: string;
  reviewedBy?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface InAppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 
    | 'match' 
    | 'message' 
    | 'call'
    | 'voice_requirement' 
    | 'talk_reply' 
    | 'linkup_reply' 
    | 'event_join' 
    | 'spark_received' 
    | 'spark_gift' 
    | 'withdrawal_status' 
    | 'wallet_topup'
    | 'wallet_update'
    | 'admin_alert'
    | 'premium_unlocked'
    | 'kyc_status'
    | 'escrow_update'
    | 'travel_update'
    | 'travel_alert'
    | 'travel_route_alert'
    | 'online_alert'
    | 'online_alert_expiry'
    | 'roommate_access'
    | 'job_inquiry'
    | 'job_alert'
    | 'saved_listing_alert'
    | 'savings_invite'
    | 'djangi'
    | 'djangi_contribution'
    | 'djangi_payout'
    | 'djangi_penalty'
    | 'allowance_due'
    | 'allowance_request'
    | 'admin_support'
    | 'admin_welcome'
    | 'welcome'
    | 'broadcast'
    | 'follow'
    | 'page_message'
    | 'system';
  relatedId?: string;
  url?: string;
  // Stable peer identity of the person this notification belongs to,
  // so all notification types from one peer fold under one WhatsApp-style row.
  groupKey?: string;
  senderId?: string;
  senderPhoto?: string;
  // Extra folded messages hidden behind the preview (server-folded chats).
  extraCount?: number;
  read: boolean;
  createdAt: string;
}
