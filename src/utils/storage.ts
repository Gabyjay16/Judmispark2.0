import { 
  UserProfile, 
  Advertisement, 
  MatchConversation, 
  ChatMessage, 
  LinkUpPost, 
  TalkPost, 
  TalkReply, 
  EventItem, 
  EventChatMessage,
  EventTicket,
  WalletTransaction, 
  ReferralRecord, 
  ModerationReport, 
  AdminAuditLog, 
  InAppNotification,
  TownLocation,
  LikeRecord,
  PaymentInfoConfig,
  GatewayConfig,
  KYCSubmission,
  ProfileViewRecord,
  PassedProfileRecord,
  LifestylePost,
  LifestylePostComment,
  LifestyleCommentReply,
  MomentStory,
  SocialPage,
  PageChatThread,
  PageChatMessage,
  JobListing,
  WorkerServiceProfile,
  JobInquiryThread,
  JobInquiryMessage,
  TravelRide,
  RideBooking,
  TripChatMessage,
  EscrowContract,
  EscrowPlan,
  SavingsVault,
  JointSavingsVault,
  JointSavingsTransaction,
  BroadcastAnnouncement,
  ActivityHeartbeat,
  PageTrafficStat,
  ServiceReview,
  TravelReview,
  PassengerRating,
  TravelRouteAlertSubscription,
  JobNotificationSubscription,
  ScheduledAllowanceGift,
  AllowanceScheduleType,
  AllowanceOverLimitRequest,
  IntlPaymentConfig,
  WelcomeMessageConfig,
  AdminSupportMessage
} from '../types';

const STORAGE_KEYS = {
  CURRENT_USER: 'judmispark_current_user',
  USERS: 'judmispark_users',
  ADS: 'judmispark_ads',
  MATCHES: 'judmispark_matches',
  MESSAGES: 'judmispark_messages',
  LINKUPS: 'judmispark_linkups',
  TALK_POSTS: 'judmispark_talk_posts',
  TALK_REPLIES: 'judmispark_talk_replies',
  EVENTS: 'judmispark_events',
  EVENT_MESSAGES: 'judmispark_event_messages',
  EVENT_TICKETS: 'judmispark_event_tickets',
  TRANSACTIONS: 'judmispark_transactions',
  REFERRALS: 'judmispark_referrals',
  REPORTS: 'judmispark_reports',
  AUDIT_LOGS: 'judmispark_audit_logs',
  NOTIFICATIONS: 'judmispark_notifications',
  SWIPED_PROFILES: 'judmispark_swiped_profiles',
  PASSED_HISTORY: 'judmispark_passed_history',
  BLOCKED_USERS: 'judmispark_blocked_users',
  LIKES: 'judmispark_likes',
  EVENT_REMINDERS: 'judmispark_event_reminders',
  SEEN_REFERRAL_POPUP: 'judmispark_seen_referral_promo',
  AUTH_LOGGED_IN: 'judmispark_auth_logged_in',
  PAYMENT_INFO: 'judmispark_payment_info',
  GATEWAY_CONFIG: 'judmispark_gateway_config',
  KYC_SUBMISSIONS: 'judmispark_kyc_submissions',
  PROFILE_VIEWS: 'judmispark_profile_views',
  LIFESTYLE_POSTS: 'judmispark_lifestyle_posts',
  LIFESTYLE_VISIBILITY_PREFS: 'judmispark_lifestyle_visibility_prefs',
  MOMENTS: 'judmispark_moments',
  SOCIAL_PAGES: 'judmispark_social_pages',
  PAGE_CHATS: 'judmispark_page_chats',
  PAGE_CHAT_MESSAGES: 'judmispark_page_chat_messages',
  USER_FOLLOWS: 'judmispark_user_follows',
  JOBS: 'judmispark_jobs',
  JOB_ALERT_SUBS: 'judmispark_job_alert_subs',
  WORKER_SERVICES: 'judmispark_worker_services',
  SERVICE_REVIEWS: 'judmispark_service_reviews',
  JOB_INQUIRIES: 'judmispark_job_inquiries',
  JOB_INQUIRY_MESSAGES: 'judmispark_job_inquiry_messages',
  TRAVEL_RIDES: 'judmispark_travel_rides',
  TRAVEL_REVIEWS: 'judmispark_travel_reviews',
  PASSENGER_RATINGS: 'judmispark_passenger_ratings',
  TRAVEL_ROUTE_ALERTS: 'judmispark_travel_route_alerts',
  RIDE_BOOKINGS: 'judmispark_ride_bookings',
  TRIP_CHAT_MESSAGES: 'judmispark_trip_chat_messages',
  ESCROWS: 'judmispark_escrows',
  SAVINGS: 'judmispark_savings',
  JOINT_SAVINGS: 'judmispark_joint_savings',
  SCHEDULED_ALLOWANCES: 'judmispark_scheduled_allowances',
  INTL_PAYMENT_CONFIG: 'judmispark_intl_payment_config',
  WELCOME_MESSAGE_CONFIG: 'judmispark_welcome_message_config',
  ADMIN_SUPPORT_MESSAGES: 'judmispark_admin_support_messages',
  BROADCASTS: 'judmispark_broadcasts',
  HEARTBEATS: 'judmispark_heartbeats',
  PAGE_TRAFFIC: 'judmispark_page_traffic',
};

// Default Official Payment Info configured by Admin
export const DEFAULT_PAYMENT_INFO: PaymentInfoConfig = {
  mtnMomoNumber: '+237 671 234 567',
  mtnMomoName: 'Judmi Escrow / Gabsa Brandon',
  orangeMoneyNumber: '+237 691 234 567',
  orangeMoneyName: 'Judmi Escrow / Gabsa Brandon',
  instructionsEn: 'Use Instant Topup via MTN Mobile Money or Orange Money in Cameroon. Funds credit your wallet immediately in CFA.',
  instructionsFr: 'Utilisez la recharge instantanée via MTN Mobile Money ou Orange Money au Cameroun. Les fonds sont crédités immédiatement en CFA.',
  updatedAt: new Date().toISOString(),
  updatedBy: 'Admin (Gabsa Brandon)'
};

export const DEFAULT_INTL_PAYMENT_CONFIG: IntlPaymentConfig = {
  bitcoinAddressOrLink: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
  bitcoinLabel: 'Official Bitcoin (BTC) Deposit Address',
  instructionsEn: 'Send your deposit via Bitcoin (BTC) to the address above or message Admin to arrange an international transfer. Upload your payment screenshot below — Admin reviews manual deposits and withdrawals within 2 hours.',
  instructionsFr: 'Envoyez votre dépôt via Bitcoin (BTC) à l’adresse ci-dessus ou contactez l’Admin pour un transfert international. Téléversez votre capture d’écran ci-dessous — l’Admin traite les demandes sous 2 heures.',
  processingEtaText: 'Processed manually by Admin within 2 hours',
  updatedAt: new Date().toISOString(),
  updatedBy: 'Admin (Gabsa Brandon)'
};

export const DEFAULT_WELCOME_CONFIG: WelcomeMessageConfig = {
  enabled: true,
  titleEn: 'Welcome to Judmi! 👋',
  messageEn: 'Hi there! Thanks for joining our community. Complete Full Registration anytime to unlock all VIP features for free, or message Admin anytime from your Profile if you need help.',
  titleFr: 'Bienvenue sur Judmi ! 👋',
  messageFr: 'Bonjour ! Merci d’avoir rejoint notre communauté. Complétez l’inscription complète à tout moment pour débloquer le VIP gratuitement, ou contactez l’Admin depuis votre Profil.',
  updatedAt: new Date().toISOString(),
  updatedBy: 'Admin (Gabsa Brandon)'
};

// Initial Registered Current User
const DEFAULT_USER: UserProfile = {
  id: 'usr_me_brandon',
  username: 'gabsabrandon',
  fullName: 'Gabsa Brandon',
  displayName: 'Gabsa Brandon',
  email: 'gabyjay16@gmail.com',
  phoneNumber: '+237 671 234 567',
  pin: '123456',
  password: '123456',
  role: 'admin',
  dateOfBirth: '1998-05-14',
  age: 26,
  gender: 'male',
  genderPreference: 'women',
  nationality: 'Cameroon',
  countryCode: 'CM',
  currency: 'XAF',
  preferredLanguage: 'en',
  town: 'Bamenda',
  neighborhood: 'Commercial Avenue',
  profilePicture: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
  photos: [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80'
  ],
  videos: [
    {
      id: 'vid_brandon_1',
      url: 'https://assets.mixkit.co/videos/preview/mixkit-young-man-sitting-in-a-park-listening-to-music-40546-small.mp4',
      duration: 24,
      title: 'Acoustic evening in Bamenda',
      createdAt: '2026-09-12T15:00:00Z'
    }
  ],
  bio: 'Product designer & music lover. Always down for live jazz, tech meetups, and local street food.',
  interests: ['Music', 'Technology', 'Travel', 'Art', 'Coffee', 'Basketball'],
  relationshipIntention: 'Relationship',
  isVerified: true,
  kycStatus: 'approved',
  kycBadgeTier: 'gold',
  status: 'active',
  registrationVoiceUrl: '',
  registrationVoiceDuration: 4,
  registrationVoiceDate: '2026-09-10T14:30:00Z',
  isPremium: true,
  referralCode: 'BRANDON92',
  walletId: 'SPK-827491',
  canSendBroadcasts: true,
  discreteTalkNotifications: true,
  lastSeenAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  createdAt: '2026-09-10T14:30:00Z'
};

const INITIAL_USERS: UserProfile[] = [
  DEFAULT_USER,
  {
    id: 'usr_sarah_bamenda',
    fullName: 'Sarah Nfor',
    displayName: 'Sarah',
    email: 'sarah.bda@gmail.com',
    phoneNumber: '+237 677 889 900',
    pin: '123456',
    password: '123456',
    role: 'user',
    nationality: 'Cameroon',
    countryCode: 'CM',
    currency: 'XAF',
    dateOfBirth: '2000-03-22',
    age: 24,
    gender: 'female',
    genderPreference: 'men',
    town: 'Bamenda',
    neighborhood: 'Up Station',
    profilePicture: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=800&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop&q=80'
    ],
    videos: [
      {
        id: 'vid_sarah_1',
        url: 'https://assets.mixkit.co/videos/preview/mixkit-young-man-sitting-in-a-park-listening-to-music-40546-small.mp4',
        duration: 24,
        title: 'Acoustic evening in Bamenda',
        createdAt: '2026-09-11T10:00:00Z'
      }
    ],
    bio: 'Afro-soul vocalist & bookworm. Looking for someone with kind energy who loves weekend drives and deep conversations.',
    interests: ['Music', 'Literature', 'Foodie', 'Travel', 'Acoustic'],
    relationshipIntention: 'Relationship',
    isVerified: true,
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 4,
    registrationVoiceDate: '2026-09-11T10:00:00Z',
    isPremium: true,
    referralCode: 'SARAH_BAM',
    walletId: 'SPK-114920',
    lastSeenAt: new Date(Date.now() - 14 * 60 * 1000).toISOString(),
    createdAt: '2026-09-11T10:00:00Z'
  },
  {
    id: 'usr_junior_douala',
    fullName: 'Junior Ebongue',
    displayName: 'Junior',
    email: 'junior.douala@gmail.com',
    phoneNumber: '+237 699 112 233',
    pin: '123456',
    password: '123456',
    role: 'user',
    nationality: 'Cameroon',
    countryCode: 'CM',
    currency: 'XAF',
    dateOfBirth: '1997-08-11',
    age: 27,
    gender: 'male',
    genderPreference: 'women',
    town: 'Douala',
    neighborhood: 'Bonapriso',
    profilePicture: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=800&auto=format&fit=crop&q=80'
    ],
    videos: [
      {
        id: 'vid_junior_1',
        url: 'https://assets.mixkit.co/videos/preview/mixkit-hands-of-a-man-playing-an-acoustic-guitar-41132-small.mp4',
        duration: 18,
        title: 'Tech community in Douala',
        createdAt: '2026-09-12T12:00:00Z'
      }
    ],
    bio: 'Software engineer & tech community host in Douala. Always down for good roasted fish at Youpwe.',
    interests: ['Technology', 'Networking', 'Startups', 'Fitness', 'Gaming'],
    relationshipIntention: 'Friendship',
    isVerified: true,
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 5,
    registrationVoiceDate: '2026-09-12T12:00:00Z',
    isPremium: true,
    referralCode: 'JUNIOR_DLA',
    walletId: 'SPK-992014',
    lastSeenAt: new Date(Date.now() - 65 * 60 * 1000).toISOString(),
    createdAt: '2026-09-12T12:00:00Z'
  },
  {
    id: 'usr_chloe_yaounde',
    fullName: 'Chloe Bella',
    displayName: 'Chloe',
    email: 'chloe.yaounde@gmail.com',
    phoneNumber: '+237 655 443 322',
    pin: '123456',
    password: '123456',
    role: 'user',
    nationality: 'Cameroon',
    countryCode: 'CM',
    currency: 'XAF',
    dateOfBirth: '2001-11-04',
    age: 23,
    gender: 'female',
    genderPreference: 'men',
    town: 'Yaoundé',
    neighborhood: 'Bastos',
    profilePicture: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=800&auto=format&fit=crop&q=80'
    ],
    videos: [
      {
        id: 'vid_chloe_1',
        url: 'https://assets.mixkit.co/videos/preview/mixkit-young-man-sitting-in-a-park-listening-to-music-40546-small.mp4',
        duration: 24,
        title: 'Art gallery & coffee tour',
        createdAt: '2026-09-13T09:00:00Z'
      }
    ],
    bio: 'Law student & amateur photographer. Looking to meet cheerful people for art galleries and weekend tea.',
    interests: ['Photography', 'Law', 'Art', 'Fashion', 'Cafes'],
    relationshipIntention: 'Casual social connection',
    isVerified: true,
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 3,
    registrationVoiceDate: '2026-09-13T09:00:00Z',
    isPremium: true,
    referralCode: 'CHLOE_YDE',
    walletId: 'SPK-381920',
    lastSeenAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    createdAt: '2026-09-13T09:00:00Z'
  },
  {
    id: 'usr_kevin_buea',
    fullName: 'Kevin Moki',
    displayName: 'Kevin',
    phoneNumber: '+237 670 998 877',
    role: 'user',
    dateOfBirth: '1998-01-19',
    age: 26,
    gender: 'male',
    genderPreference: 'everyone',
    town: 'Buea',
    neighborhood: 'Molyko',
    profilePicture: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&auto=format&fit=crop&q=80'
    ],
    videos: [],
    bio: 'Silicon Mountain Buea developer. Hiking Mount Cameroon, chilled vibes and startup conversations.',
    interests: ['Hiking', 'Startups', 'Nature', 'Podcasts', 'Coding'],
    relationshipIntention: 'Networking',
    isVerified: true,
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 4,
    registrationVoiceDate: '2026-09-14T15:00:00Z',
    isPremium: true,
    referralCode: 'KEVIN_BUEA',
    walletId: 'SPK-554109',
    lastSeenAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
    createdAt: '2026-09-14T15:00:00Z'
  },
  {
    id: 'usr_brenda_limbe',
    fullName: 'Brenda Eyong',
    displayName: 'Brenda',
    phoneNumber: '+237 674 332 211',
    role: 'user',
    dateOfBirth: '1999-07-30',
    age: 25,
    gender: 'female',
    genderPreference: 'men',
    town: 'Limbe',
    neighborhood: 'Down Beach',
    profilePicture: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=800&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&auto=format&fit=crop&q=80'
    ],
    videos: [],
    bio: 'Seaside lover, botanical garden explorer, and fashion entrepreneur. Looking for my soulmate.',
    interests: ['Beach', 'Fashion', 'Cooking', 'Travel', 'Entrepreneurship'],
    relationshipIntention: 'Marriage',
    isVerified: true,
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 4,
    registrationVoiceDate: '2026-09-15T11:00:00Z',
    isPremium: true,
    referralCode: 'BRENDA_LMB',
    walletId: 'SPK-771234',
    lastSeenAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    createdAt: '2026-09-15T11:00:00Z'
  }
];

export function hasVipAccess(user?: Partial<UserProfile> | null): boolean {
  if (!user) return false;
  return Boolean(
    user.role === 'admin' ||
      user.email === 'gabyjay16@gmail.com' ||
      user.registrationTier === 'full' ||
      user.isPremium
  );
}

const INITIAL_ADS: Advertisement[] = [
  {
    id: 'ad_spice_douala',
    title: 'Spice Lounge Bonapriso',
    description: 'The premier hangout for singles & friend groups. Enjoy 20% off all grills & cocktails this weekend with code SPARK20!',
    imageUrl: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
    ctaButtonText: 'View Special Offer',
    destinationUrl: 'https://spicelounge.cm',
    advertiserName: 'Spice Lounge & Grill Douala',
    targetTowns: ['Douala', 'Buea', 'Limbe'],
    minAge: 20,
    maxAge: 45,
    gender: 'all',
    active: true,
    frequency: 3,
    impressions: 12450,
    clicks: 823,
    startDate: '2026-09-01',
    endDate: '2026-10-15',
    createdAt: '2026-09-01T08:00:00Z'
  },
  {
    id: 'ad_silicon_summit',
    title: 'Silicon Mountain Summit 2026',
    description: 'Connect with 500+ tech founders, designers & creators in Buea. Networking, fireside chats, and after-party.',
    imageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=600&auto=format&fit=crop&q=80',
    ctaButtonText: 'Reserve Free Seat',
    destinationUrl: 'https://siliconmountain.cm',
    advertiserName: 'Silicon Mountain Tech Community',
    targetTowns: ['Buea', 'Bamenda', 'Douala', 'Yaoundé'],
    minAge: 18,
    maxAge: 40,
    gender: 'all',
    active: true,
    frequency: 4,
    impressions: 8930,
    clicks: 654,
    startDate: '2026-09-10',
    endDate: '2026-09-30',
    createdAt: '2026-09-10T09:00:00Z'
  }
];

const INITIAL_MATCHES: MatchConversation[] = [
  {
    id: 'match_sarah_brandon',
    participants: ['usr_me_brandon', 'usr_sarah_bamenda'],
    matchedAt: '2026-09-19T16:00:00Z',
    lastMessageAt: '2026-09-20T19:40:00Z',
    lastMessageText: 'Hey Brandon! Loved your voice note introduction.',
    lastMessageSenderId: 'usr_sarah_bamenda',
    userMessageCounts: {
      'usr_me_brandon': 2,
      'usr_sarah_bamenda': 3
    },
    userHasSentVoiceNote: {
      'usr_me_brandon': false, // Notice Brandon hasn't sent a voice note yet in this chat!
      'usr_sarah_bamenda': true
    },
    isVoiceVerified: false,
    isIdentityRevealed: {
      'usr_me_brandon': false,
      'usr_sarah_bamenda': false
    },
    unreadCountByUser: {
      'usr_me_brandon': 0,
      'usr_sarah_bamenda': 0
    },
    status: 'active'
  },
  {
    id: 'match_chloe_brandon',
    participants: ['usr_me_brandon', 'usr_chloe_yaounde'],
    matchedAt: '2026-09-21T08:00:00Z',
    lastMessageAt: '2026-09-21T08:15:00Z',
    lastMessageText: 'Hello 👋 Saw your profile and loved your passion for jazz!',
    lastMessageSenderId: 'usr_chloe_yaounde',
    userMessageCounts: {
      'usr_me_brandon': 0, // Awaiting reply!
      'usr_chloe_yaounde': 1
    },
    userHasSentVoiceNote: {
      'usr_me_brandon': false,
      'usr_chloe_yaounde': false
    },
    isVoiceVerified: false,
    isIdentityRevealed: {
      'usr_me_brandon': false,
      'usr_chloe_yaounde': false
    },
    unreadCountByUser: {
      'usr_me_brandon': 1,
      'usr_chloe_yaounde': 0
    },
    status: 'active'
  }
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg_1',
    conversationId: 'match_sarah_brandon',
    senderId: 'usr_sarah_bamenda',
    receiverId: 'usr_me_brandon',
    text: 'Hey Brandon! Loved your voice note introduction. The energy was so genuine!',
    isVoiceNote: false,
    createdAt: '2026-09-19T16:05:00Z',
    read: true
  },
  {
    id: 'msg_2',
    conversationId: 'match_sarah_brandon',
    senderId: 'usr_me_brandon',
    receiverId: 'usr_sarah_bamenda',
    text: 'Thank you Sarah! Your acoustic covers must be amazing. What are you listening to today?',
    isVoiceNote: false,
    createdAt: '2026-09-19T16:20:00Z',
    read: true
  },
  {
    id: 'msg_3',
    conversationId: 'match_sarah_brandon',
    senderId: 'usr_sarah_bamenda',
    receiverId: 'usr_me_brandon',
    text: 'I recorded a quick hello snippet so you hear my acoustic setup!',
    isVoiceNote: false,
    createdAt: '2026-09-20T19:35:00Z',
    read: true
  },
  {
    id: 'msg_4',
    conversationId: 'match_sarah_brandon',
    senderId: 'usr_sarah_bamenda',
    receiverId: 'usr_me_brandon',
    voiceUrl: '', // playable
    voiceDuration: 5,
    isVoiceNote: true,
    createdAt: '2026-09-20T19:36:00Z',
    read: true
  },
  {
    id: 'msg_5',
    conversationId: 'match_sarah_brandon',
    senderId: 'usr_me_brandon',
    receiverId: 'usr_sarah_bamenda',
    text: 'That sounds delightful! Do you ever play at Up Station lounges?',
    isVoiceNote: false,
    createdAt: '2026-09-20T19:40:00Z',
    read: true
  },
  {
    id: 'msg_chloe_1',
    conversationId: 'match_chloe_brandon',
    senderId: 'usr_chloe_yaounde',
    receiverId: 'usr_me_brandon',
    text: 'Hello 👋 Saw your profile and loved your passion for jazz!',
    isVoiceNote: false,
    createdAt: '2026-09-21T08:15:00Z',
    read: false
  }
];

const INITIAL_LINKUPS: LinkUpPost[] = [
  {
    id: 'link_1',
    userId: 'usr_sarah_bamenda',
    userDisplayName: 'Anonymous Judmi User',
    userPhoto: '',
    userAge: 24,
    userGender: 'female',
    isAnonymous: true,
    town: 'Bamenda',
    availability: 'Tonight',
    time: '7:30 PM',
    message: "I'm free tonight. Anyone wants to hang out for hot tea and live acoustic music near Up Station?",
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 21 * 3600 * 1000).toISOString(),
    replyCount: 3,
    status: 'active'
  },
  {
    id: 'link_2',
    userId: 'usr_junior_douala',
    userDisplayName: 'Junior',
    userPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&auto=format&fit=crop&q=80',
    userAge: 28,
    userGender: 'male',
    isAnonymous: false,
    town: 'Douala',
    availability: 'This Afternoon',
    time: '4:00 PM',
    message: "Working remotely from a cafe in Bonapriso. Come co-work or grab fresh fruit juice!",
    createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 19 * 3600 * 1000).toISOString(),
    replyCount: 5,
    status: 'active'
  },
  {
    id: 'link_3',
    userId: 'usr_kevin_buea',
    userDisplayName: 'Anonymous Judmi User',
    userPhoto: '',
    userAge: 25,
    userGender: 'male',
    isAnonymous: true,
    town: 'Buea',
    availability: 'Right Now',
    time: 'Right Now',
    message: "Brisk walk around Molyko track. Who's up for some light jogging and casual chat?",
    createdAt: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 23 * 3600 * 1000).toISOString(),
    replyCount: 1,
    status: 'active'
  },
  {
    id: 'link_4',
    userId: 'usr_brenda_limbe',
    userDisplayName: 'Brenda',
    userPhoto: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=500&auto=format&fit=crop&q=80',
    userAge: 23,
    userGender: 'female',
    isAnonymous: false,
    town: 'Limbe',
    availability: 'Tonight',
    time: '6:30 PM',
    message: "Sunset sea breeze by Down Beach! Who wants roasted fish and plantains?",
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 22 * 3600 * 1000).toISOString(),
    replyCount: 4,
    status: 'active'
  }
];

const INITIAL_TALK_POSTS: TalkPost[] = [
  {
    id: 'talk_1',
    userId: 'usr_anon_1',
    userDisplayName: 'Anonymous Judmi User',
    userPhoto: '',
    isAnonymous: true,
    category: 'Lonely',
    title: 'Feeling isolated in a new city after moving for work',
    content: "I recently relocated to Douala for a new job. During working hours everything is okay, but by 7 PM when I get to my apartment, the silence feels overwhelming. I haven't made any real friends yet and don't know where to start.",
    repliesCount: 4,
    createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
    likesCount: 18,
    status: 'active'
  },
  {
    id: 'talk_depressed_1',
    userId: 'usr_anon_depressed',
    userDisplayName: 'Anonymous Judmi User',
    userPhoto: '',
    isAnonymous: true,
    category: 'Depressed',
    title: 'Waking up with heavy emotional exhaustion and no motivation',
    content: "Lately it feels like carrying a heavy backpack all day. Even simple tasks like replying to family messages or cooking feel huge. Just putting this here because holding it in makes it harder.",
    repliesCount: 7,
    createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
    likesCount: 29,
    status: 'active'
  },
  {
    id: 'talk_2',
    userId: 'usr_me_brandon',
    userDisplayName: 'Brandon',
    userPhoto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
    isAnonymous: false,
    category: 'Need Advice',
    title: 'How do you keep genuine friendships alive in your late twenties?',
    content: "Between careers, family expectations, and financial pressures, it feels like people disappear into their own bubbles. What practical habits help you stay connected with people you genuinely care about?",
    repliesCount: 6,
    createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    likesCount: 24,
    status: 'active'
  },
  {
    id: 'talk_3',
    userId: 'usr_anon_3',
    userDisplayName: 'Anonymous Judmi User',
    userPhoto: '',
    isAnonymous: true,
    category: 'Need Advice',
    title: 'Navigating relationship intentions when you are not ready for marriage yet',
    content: "In our community, once you cross 25, every family member asks when you're tying the knot. How do you communicate healthy dating boundaries without feeling guilty or rushed?",
    repliesCount: 9,
    createdAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
    likesCount: 31,
    status: 'active'
  }
];

const INITIAL_TALK_REPLIES: TalkReply[] = [
  {
    id: 'reply_1',
    talkPostId: 'talk_1',
    userId: 'usr_junior_douala',
    userDisplayName: 'Junior',
    userPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&auto=format&fit=crop&q=80',
    isAnonymous: false,
    content: "Bro, Douala can definitely feel fast and cold initially! Check out weekend morning runs at Bonamoussadi or open community events on Judmi. You're never truly alone, reach out whenever.",
    createdAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString()
  },
  {
    id: 'reply_2',
    talkPostId: 'talk_1',
    userId: 'usr_chloe_yaounde',
    userDisplayName: 'Anonymous Judmi User',
    userPhoto: '',
    isAnonymous: true,
    content: "Sending you warmth! Moving is one of the top emotional stressors. Be kind to yourself this month. One connection at a time.",
    createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString()
  }
];

const INITIAL_EVENTS: EventItem[] = [
  {
    id: 'evt_friday_hangout',
    creatorId: 'usr_junior_douala',
    creatorName: 'Junior Ebongue',
    creatorPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&auto=format&fit=crop&q=80',
    title: 'Friday Night Hangout',
    description: 'Come chill, enjoy board games, soft afrobeat tunes, and meet friendly locals in a relaxed vibe. Everyone is welcome!',
    date: '25 September 2026',
    time: '8:00 PM',
    town: 'Douala',
    neighborhood: 'Bonapriso',
    venue: 'Green Terrace Lounge',
    photos: [
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=600&auto=format&fit=crop&q=80'
    ],
    chatMode: 'Open Chat',
    joinedUserIds: ['usr_junior_douala', 'usr_me_brandon', 'usr_sarah_bamenda', 'usr_brenda_limbe'],
    createdAt: '2026-09-18T10:00:00Z',
    eventDateTime: '2026-09-25T20:00:00Z',
    expiresAt: '2026-09-25T23:00:00Z', // +3 hours
    status: 'upcoming'
  },
  {
    id: 'evt_acoustic_night',
    creatorId: 'usr_sarah_bamenda',
    creatorName: 'Sarah Nfor',
    creatorPhoto: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=500&auto=format&fit=crop&q=80',
    title: 'Up Station Sunset Walk & Picnic',
    description: 'Fresh mountain breeze, acoustic guitar jam, and sunset watching from the hill. Bring snacks and positive vibes!',
    date: '26 September 2026',
    time: '5:00 PM',
    town: 'Bamenda',
    neighborhood: 'Up Station',
    venue: 'Scenic Hillside Overlook',
    photos: [
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=600&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1510312305653-8ed496efae75?w=600&auto=format&fit=crop&q=80'
    ],
    chatMode: 'Open Chat',
    joinedUserIds: ['usr_sarah_bamenda', 'usr_me_brandon'],
    createdAt: '2026-09-19T14:00:00Z',
    eventDateTime: '2026-09-26T17:00:00Z',
    expiresAt: '2026-09-26T20:00:00Z',
    status: 'upcoming'
  },
  {
    id: 'evt_tech_buea',
    creatorId: 'usr_kevin_buea',
    creatorName: 'Kevin Moki',
    creatorPhoto: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=500&auto=format&fit=crop&q=80',
    title: 'Silicon Mountain Saturday Code & Coffee',
    description: 'Casual morning coworking and project feedback session for makers, designers, and students.',
    date: '27 September 2026',
    time: '10:00 AM',
    town: 'Buea',
    neighborhood: 'Molyko',
    venue: 'Tech Hub Cafe Molyko',
    photos: [
      'https://images.unsplash.com/photo-1517048676732-d65bc937f952?w=600&auto=format&fit=crop&q=80'
    ],
    chatMode: 'Creator Only',
    joinedUserIds: ['usr_kevin_buea'],
    createdAt: '2026-09-20T08:00:00Z',
    eventDateTime: '2026-09-27T10:00:00Z',
    expiresAt: '2026-09-27T13:00:00Z',
    status: 'upcoming'
  }
];

const INITIAL_TRANSACTIONS: WalletTransaction[] = [
  {
    id: 'tx_init_1',
    walletId: 'SPK-827491',
    userId: 'usr_me_brandon',
    transactionType: 'DEPOSIT',
    sparks: 10,
    cfaAmount: 5000,
    reference: 'TX-DEP-99120',
    provider: 'MTN_MOMO',
    providerReference: 'MTN-CAM-882910',
    status: 'COMPLETED',
    note: 'Mobile Money Top Up (MTN MoMo)',
    createdAt: '2026-09-18T11:00:00Z'
  },
  {
    id: 'tx_init_2',
    walletId: 'SPK-827491',
    userId: 'usr_me_brandon',
    transactionType: 'GIFT',
    sparks: 2,
    cfaAmount: 1000,
    senderId: 'usr_sarah_bamenda',
    senderWalletId: 'SPK-114920',
    reference: 'TX-GIFT-44102',
    provider: 'INTERNAL',
    status: 'COMPLETED',
    note: 'Gift from Sarah (1,000 CFA)',
    createdAt: '2026-09-19T18:30:00Z'
  }
];

const INITIAL_NOTIFICATIONS: InAppNotification[] = [
  {
    id: 'notif_1',
    userId: 'usr_me_brandon',
    title: 'New Match!',
    message: 'You and Sarah Nfor liked each other. Say hello with a voice note!',
    type: 'match',
    relatedId: 'match_sarah_brandon',
    read: false,
    createdAt: '2026-09-21T16:00:00Z'
  },
  {
    id: 'notif_2',
    userId: 'usr_me_brandon',
    title: 'Voice Verification Required 🎙️',
    message: 'Sarah sent a voice note! Send a voice note back to unlock unlimited chatting.',
    type: 'voice_requirement',
    relatedId: 'match_sarah_brandon',
    read: false,
    createdAt: '2026-09-22T04:36:00Z'
  },
  {
    id: 'notif_3',
    userId: 'usr_me_brandon',
    title: 'Wallet Gift Received 🎁',
    message: 'You received 1,000 CFA from Sarah Nfor!',
    type: 'spark_received',
    relatedId: 'tx_init_2',
    read: false,
    createdAt: '2026-09-22T03:30:00Z'
  },
  {
    id: 'notif_4',
    userId: 'usr_me_brandon',
    title: 'New Reply on Talk Forum 💬',
    message: 'Junior and Chloe replied to "Feeling isolated in a new city after moving for work". Tap to join the conversation.',
    type: 'talk_reply',
    relatedId: 'talk_1',
    read: false,
    createdAt: '2026-09-22T02:15:00Z'
  },
  {
    id: 'notif_5',
    userId: 'usr_me_brandon',
    title: 'Upcoming Event: Friday Night Hangout 🎉',
    message: 'Junior Ebongue and 3 others are meeting at Bonapriso. Tap to view details and live event chat.',
    type: 'event_join',
    relatedId: 'evt_friday_hangout',
    read: false,
    createdAt: '2026-09-22T01:00:00Z'
  },
  {
    id: 'notif_6',
    userId: 'usr_me_brandon',
    title: 'New Link Up in Bamenda ⚡',
    message: 'Someone is free tonight for hot tea & acoustic music near Up Station. Tap to connect!',
    type: 'linkup_reply',
    relatedId: 'link_1',
    read: true,
    createdAt: '2026-09-21T18:30:00Z'
  }
];

const INITIAL_REPORTS: ModerationReport[] = [
  {
    id: 'rep_voice_1',
    reporterId: 'usr_junior_douala',
    reporterName: 'Junior Ebongue',
    targetType: 'voice_identity',
    targetId: 'usr_brenda_limbe',
    targetUserId: 'usr_brenda_limbe',
    targetUserName: 'Brenda Eyong',
    category: 'Suspicious voice',
    reason: 'Voice tone in chat note sounds like a completely different person than the permanent registration voice note.',
    conversationId: 'conv_sample_voice_rep',
    status: 'pending',
    createdAt: '2026-09-20T14:15:00Z'
  },
  {
    id: 'rep_spam_2',
    reporterId: 'usr_chloe_yaounde',
    reporterName: 'Chloe Bella',
    targetType: 'talk_post',
    targetId: 'talk_spam_sample',
    targetUserId: 'usr_anon_scam',
    targetUserName: 'Suspicious Account',
    category: 'Spam',
    reason: 'Posting unsolicited third-party financial scheme links.',
    status: 'reviewed',
    outcome: 'Warning',
    adminNotes: 'Post removed and user issued warning.',
    reviewedBy: 'Admin_Master',
    createdAt: '2026-09-19T09:10:00Z',
    resolvedAt: '2026-09-19T10:00:00Z'
  }
];

const INITIAL_AUDIT_LOGS: AdminAuditLog[] = [
  {
    id: 'log_1',
    adminId: 'adm_root',
    adminName: 'Super Admin',
    action: 'PLATFORM_BOOTSTRAP',
    targetType: 'system',
    targetId: 'sys_judmispark',
    reason: 'Initial production system verification and security parameters applied.',
    createdAt: '2026-09-01T00:00:00Z'
  },
  {
    id: 'log_2',
    adminId: 'adm_root',
    adminName: 'Super Admin',
    action: 'APPROVE_ADVERT',
    targetType: 'advertisement',
    targetId: 'ad_spice_douala',
    reason: 'Verified business credentials and approved sponsored placement.',
    createdAt: '2026-09-01T08:15:00Z'
  }
];

const IDB_NAME = 'judmispark_idb_kv';
const IDB_STORE = 'kv';

class StorageManager {
  private notifListeners: ((notif: InAppNotification) => void)[] = [];
  private memoryStore: Map<string, string> = new Map();
  private dirtyKeys: Set<string> = new Set();
  private offloadingKeys: Set<string> = new Set();
  private idbPromise: Promise<IDBDatabase | null> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      void this.hydrateFromIndexedDb();
      setTimeout(() => this.sweepExistingLargeMediaKeys(), 300);
    }
  }

  hasVipAccess(user?: Partial<UserProfile> | null): boolean {
    return hasVipAccess(user);
  }

  private openIdb(): Promise<IDBDatabase | null> {
    if (this.idbPromise) return this.idbPromise;
    if (typeof indexedDB === 'undefined') {
      this.idbPromise = Promise.resolve(null);
      return this.idbPromise;
    }
    this.idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.idbPromise;
  }

  private async writeToIdb(key: string, serialized: string): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(serialized, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      // Ignore IDB write failure
    }
  }

  private async hydrateFromIndexedDb(): Promise<void> {
    const db = await this.openIdb();
    if (!db) return;
    try {
      const entries = await new Promise<[string, string][]>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        tx.oncomplete = () => {
          const keys = (keysReq.result || []) as string[];
          const vals = (valsReq.result || []) as string[];
          const paired: [string, string][] = [];
          for (let i = 0; i < keys.length; i++) {
            if (typeof keys[i] === 'string' && typeof vals[i] === 'string') {
              paired.push([keys[i], vals[i]]);
            }
          }
          resolve(paired);
        };
        tx.onerror = () => resolve([]);
      });

      let hydratedAny = false;
      for (const [key, val] of entries) {
        if (this.dirtyKeys.has(key)) continue;
        const currentLs = this.safeLocalStorageGet(key);
        // Prefer IDB if localStorage was empty or compacted smaller than full IDB record
        if (currentLs === null || val.length > currentLs.length) {
          this.memoryStore.set(key, val);
          hydratedAny = true;
        }
      }
      if (hydratedAny && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('judmispark_storage_hydrated'));
      }
    } catch {
      // Ignore IDB hydration failure
    }
  }

  private safeLocalStorageGet(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private compactValueForLocalStorage(
    value: unknown,
    maxDataLen: number,
    stripVideoAudio: boolean
  ): unknown {
    if (typeof value === 'string') {
      if (value.startsWith('data:')) {
        if (
          stripVideoAudio &&
          (value.startsWith('data:video/') || value.startsWith('data:audio/')) &&
          value.length > 8192
        ) {
          return '';
        }
        if (value.length > maxDataLen) {
          return '';
        }
      }
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) =>
        this.compactValueForLocalStorage(item, maxDataLen, stripVideoAudio)
      );
    }
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        out[k] = this.compactValueForLocalStorage(v, maxDataLen, stripVideoAudio);
      }
      return out;
    }
    return value;
  }

  private pruneLocalStorage(excludeKey: string): void {
    try {
      const trimArrayKey = (k: string, maxItems: number) => {
        if (k === excludeKey) return;
        const raw = this.safeLocalStorageGet(k);
        if (!raw) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > maxItems) {
            localStorage.setItem(k, JSON.stringify(parsed.slice(0, maxItems)));
          }
        } catch {
          // Ignore malformed entry
        }
      };

      trimArrayKey(STORAGE_KEYS.AUDIT_LOGS, 20);
      trimArrayKey(STORAGE_KEYS.NOTIFICATIONS, 25);
      trimArrayKey(STORAGE_KEYS.HEARTBEATS, 10);
      trimArrayKey(STORAGE_KEYS.PAGE_TRAFFIC, 15);

      // Compact any large inline base64 data URLs on other keys in localStorage
      // (Full unclipped copies stay intact in memoryStore and IndexedDB.)
      const allKeys = Object.values(STORAGE_KEYS);
      for (const k of allKeys) {
        if (k === excludeKey || k === STORAGE_KEYS.AUTH_LOGGED_IN) continue;
        const raw = this.safeLocalStorageGet(k);
        if (!raw || raw.length < 40_000 || !raw.includes('"data:')) continue;
        try {
          const parsed = JSON.parse(raw);
          const compacted = this.compactValueForLocalStorage(parsed, 32_000, true);
          const compactRaw = JSON.stringify(compacted);
          if (compactRaw.length < raw.length) {
            localStorage.setItem(k, compactRaw);
          }
        } catch {
          // Ignore individual key failure
        }
      }
    } catch {
      // Ignore pruning errors
    }
  }

  private persistToLocalStorageSafe<T>(key: string, value: T, serialized: string): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, serialized);
      return;
    } catch {
      // QuotaExceededError or security restriction — recover silently
    }

    this.pruneLocalStorage(key);
    try {
      localStorage.setItem(key, serialized);
      return;
    } catch {
      // Key itself is oversized for 5MB localStorage — store a compacted mirror in localStorage
      // while full unclipped state lives safely in memoryStore + IndexedDB.
    }

    const passes: [number, boolean][] = [
      [64_000, true],
      [16_000, true],
      [2_048, true]
    ];
    for (const [maxLen, stripAv] of passes) {
      try {
        const compacted = this.compactValueForLocalStorage(value, maxLen, stripAv);
        localStorage.setItem(key, JSON.stringify(compacted));
        return;
      } catch {
        // Try tighter compaction
      }
    }
  }

  private async offloadOversizedDataUrls(value: unknown): Promise<{ changed: boolean; next: unknown }> {
    // Do not upload unknown nested data URLs: KYC, payment, chat, and report evidence
    // shares this store. Public assets opt in through mediaUpload.ts at their call site.
    return { changed: false, next: value };
  }

  private scheduleKeyMediaOffload(key: string): void {
    if (typeof window === 'undefined' || this.offloadingKeys.has(key)) return;
    this.offloadingKeys.add(key);
    setTimeout(async () => {
      try {
        const raw = this.memoryStore.get(key) ?? this.safeLocalStorageGet(key);
        if (!raw || raw.length < 48_000 || !raw.includes('"data:')) return;
        const parsed = JSON.parse(raw);
        const { changed, next } = await this.offloadOversizedDataUrls(parsed);
        if (changed) {
          const nextSerialized = JSON.stringify(next);
          this.memoryStore.set(key, nextSerialized);
          void this.writeToIdb(key, nextSerialized);
          this.persistToLocalStorageSafe(key, next, nextSerialized);
        }
      } catch {
        // Ignore background offload failures
      } finally {
        this.offloadingKeys.delete(key);
      }
    }, 60);
  }

  private sweepExistingLargeMediaKeys(): void {
    try {
      for (const key of Object.values(STORAGE_KEYS)) {
        const raw = this.safeLocalStorageGet(key);
        if (raw && raw.length > 48_000 && raw.includes('"data:')) {
          this.scheduleKeyMediaOffload(key);
        }
      }
    } catch {
      // Ignore sweep failure
    }
  }

  public onNotificationAdded(callback: (notif: InAppNotification) => void): () => void {
    this.notifListeners.push(callback);
    return () => {
      this.notifListeners = this.notifListeners.filter(cb => cb !== callback);
    };
  }

  private getItem<T>(key: string, defaultValue: T): T {
    try {
      const memData = this.memoryStore.get(key);
      const data = memData !== undefined ? memData : this.safeLocalStorageGet(key);
      return data ? JSON.parse(data) : defaultValue;
    } catch {
      return defaultValue;
    }
  }

  private setItem<T>(key: string, value: T): void {
    const serialized = JSON.stringify(value);
    this.dirtyKeys.add(key);
    this.memoryStore.set(key, serialized);
    if (typeof window !== 'undefined') {
      void this.writeToIdb(key, serialized);
    }
    this.persistToLocalStorageSafe(key, value, serialized);
    if (serialized.length > 60_000 && serialized.includes('"data:')) {
      this.scheduleKeyMediaOffload(key);
    }
  }

  isUserLoggedIn(): boolean {
    const mem = this.memoryStore.get(STORAGE_KEYS.AUTH_LOGGED_IN);
    const raw = mem !== undefined ? mem : this.safeLocalStorageGet(STORAGE_KEYS.AUTH_LOGGED_IN);
    if (raw === null) return true; // Default to true for existing active session
    return raw === 'true';
  }

  setUserLoggedIn(loggedIn: boolean): void {
    const val = loggedIn ? 'true' : 'false';
    this.dirtyKeys.add(STORAGE_KEYS.AUTH_LOGGED_IN);
    this.memoryStore.set(STORAGE_KEYS.AUTH_LOGGED_IN, val);
    try {
      localStorage.setItem(STORAGE_KEYS.AUTH_LOGGED_IN, val);
    } catch {
      // Ignore quota error for tiny auth flag
    }
  }

  logoutUser(): void {
    this.setUserLoggedIn(false);
  }

  loginUserWithId(userId: string): UserProfile | null {
    const users = this.getUsers();
    const target = users.find(u => u.id === userId);
    if (target) {
      this.setCurrentUser(target);
      this.setUserLoggedIn(true);
      return target;
    }
    return null;
  }

  loginUserWithEmail(email: string, password?: string): { success: boolean; user?: UserProfile; message?: string } {
    const cleanEmail = email.trim().toLowerCase();
    const users = this.getUsers();
    const match = users.find(u => (u.email || '').trim().toLowerCase() === cleanEmail);

    if (!match) {
      return { success: false, message: 'Account not found with this email. Please check your email or register.' };
    }

    if (match.status === 'banned') {
      return { success: false, message: 'This account has been banned due to platform guidelines violations.' };
    }

    const targetPassword = match.password || match.pin;
    if (targetPassword && password && password.trim() !== targetPassword.trim()) {
      return { success: false, message: 'Incorrect password. Please verify your 6-character password.' };
    }

    this.setCurrentUser(match);
    this.setUserLoggedIn(true);
    return { success: true, user: match };
  }

  loginUserWithPhone(phoneNumber: string, pin?: string): { success: boolean; user?: UserProfile; message?: string } {
    const cleanPhone = phoneNumber.replace(/[\s\-\(\)]/g, '');
    const users = this.getUsers();
    const match = users.find(u => {
      const uPhone = (u.phoneNumber || '').replace(/[\s\-\(\)]/g, '');
      return uPhone.includes(cleanPhone) || cleanPhone.includes(uPhone);
    });

    if (match) {
      this.setCurrentUser(match);
      this.setUserLoggedIn(true);
      return { success: true, user: match };
    }
    return { success: false, message: 'Account not found. Please register or check phone number.' };
  }

  getCurrentUser(): UserProfile {
    const user = this.getItem<UserProfile>(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
    if (user.id === DEFAULT_USER.id || user.email === 'gabyjay16@gmail.com' || !user.email) {
      user.email = 'gabyjay16@gmail.com';
      user.role = 'admin';
      user.canSendBroadcasts = true;
      if (!user.kycStatus) user.kycStatus = 'approved';
      if (!user.kycBadgeTier) user.kycBadgeTier = 'gold';
      if (!user.username) user.username = 'gabsabrandon';
      if (user.fullName === 'Brandon Tabi' || !user.fullName) {
        user.fullName = 'Gabsa Brandon';
      }
      if (user.displayName === 'Brandon' || user.displayName === 'Brandon Tabi') {
        user.displayName = 'Gabsa Brandon';
      }
    }
    if (!user.username) {
      user.username = (user.displayName || user.fullName || user.id).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
    }
    if (!user.registrationTier) {
      user.registrationTier = 'full';
    }
    if (hasVipAccess(user)) {
      user.isPremium = true;
    }
    if (!user.lastSeenAt) {
      user.lastSeenAt = user.createdAt || new Date(Date.now() - 5 * 60 * 1000).toISOString();
    }
    if (!Array.isArray(user.photos) || user.photos.length === 0) {
      user.photos = user.profilePicture ? [user.profilePicture] : DEFAULT_USER.photos;
    }
    if (!Array.isArray(user.videos)) {
      user.videos = DEFAULT_USER.videos || [];
    }
    return user;
  }

  setCurrentUser(user: UserProfile): void {
    const normalized: UserProfile = {
      ...user,
      isPremium: hasVipAccess(user) ? true : Boolean(user.isPremium)
    };
    this.setItem(STORAGE_KEYS.CURRENT_USER, normalized);
    const users = this.getUsers();
    const idx = users.findIndex(u => u.id === normalized.id);
    if (idx >= 0) {
      users[idx] = normalized;
    } else {
      users.push(normalized);
    }
    this.setItem(STORAGE_KEYS.USERS, users);
  }

  getUsers(): UserProfile[] {
    const users = this.getItem<UserProfile[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
    return users.map((u, idx) => {
      if (u.email === 'gabyjay16@gmail.com' || u.id === DEFAULT_USER.id) {
        if (u.fullName === 'Brandon Tabi' || !u.fullName) u.fullName = 'Gabsa Brandon';
        if (u.displayName === 'Brandon' || u.displayName === 'Brandon Tabi') u.displayName = 'Gabsa Brandon';
        if (!u.kycStatus) u.kycStatus = 'approved';
        if (!u.kycBadgeTier) u.kycBadgeTier = 'gold';
        u.role = 'admin';
      }
      const fallbackUsername = (u.displayName || u.fullName || u.id).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
      const photos = Array.isArray(u.photos) && u.photos.length > 0 
        ? u.photos 
        : (u.profilePicture ? [u.profilePicture] : []);
      const videos = Array.isArray(u.videos) ? u.videos : [];
      const registrationTier = u.registrationTier || 'full';
      const vip = hasVipAccess({ ...u, registrationTier });
      const fallbackLastSeen =
        u.lastSeenAt ||
        new Date(Date.now() - ((idx + 1) * 17 + 3) * 60 * 1000).toISOString();
      return {
        ...u,
        username: u.username || fallbackUsername,
        kycStatus: u.kycStatus || 'unverified',
        registrationTier,
        isPremium: vip,
        lastSeenAt: fallbackLastSeen,
        photos,
        videos
      };
    });
  }

  getAds(): Advertisement[] {
    return this.getItem(STORAGE_KEYS.ADS, INITIAL_ADS);
  }

  setAds(ads: Advertisement[]): void {
    this.setItem(STORAGE_KEYS.ADS, ads);
  }

  recordAdImpression(adId: string): void {
    const ads = this.getAds();
    const ad = ads.find(a => a.id === adId);
    if (ad) {
      ad.impressions = (ad.impressions || 0) + 1;
      this.setAds(ads);
    }
  }

  recordAdClick(adId: string): void {
    const ads = this.getAds();
    const ad = ads.find(a => a.id === adId);
    if (ad) {
      ad.clicks = (ad.clicks || 0) + 1;
      this.setAds(ads);
    }
  }

  getMatches(): MatchConversation[] {
    return this.getItem(STORAGE_KEYS.MATCHES, INITIAL_MATCHES);
  }

  setMatches(matches: MatchConversation[]): void {
    this.setItem(STORAGE_KEYS.MATCHES, matches);
  }

  getMessages(): ChatMessage[] {
    return this.getItem(STORAGE_KEYS.MESSAGES, INITIAL_MESSAGES);
  }

  setMessages(messages: ChatMessage[]): void {
    this.setItem(STORAGE_KEYS.MESSAGES, messages);
  }

  deleteChatMessage(messageId: string, senderId: string): boolean {
    const all = this.getMessages();
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    const remaining = all.filter(m => m.id !== messageId);
    this.setMessages(remaining);

    const convMsgs = remaining.filter(m => m.conversationId === target.conversationId);
    const latest = convMsgs[convMsgs.length - 1];
    const matches = this.getMatches().map(m => {
      if (m.id !== target.conversationId) return m;
      const counts = { ...m.userMessageCounts };
      counts[senderId] = Math.max(0, (counts[senderId] || 0) - 1);
      const hasVoice = convMsgs.some(cm => cm.senderId === senderId && cm.isVoiceNote);
      const voiceNotes = { ...m.userHasSentVoiceNote, [senderId]: hasVoice };
      const otherId = m.participants.find(id => id !== senderId) || '';
      return {
        ...m,
        userMessageCounts: counts,
        userHasSentVoiceNote: voiceNotes,
        isVoiceVerified: Boolean(voiceNotes[senderId] && voiceNotes[otherId]),
        lastMessageAt: latest ? latest.createdAt : m.matchedAt,
        lastMessageSenderId: latest ? latest.senderId : m.lastMessageSenderId,
        lastMessageText: latest
          ? latest.isVoiceNote
            ? '🎙️ Voice note'
            : latest.imageUrl
            ? latest.text
              ? `📷 ${latest.text}`
              : '📷 Photo'
            : latest.text || ''
          : 'Message deleted'
      };
    });
    this.setMatches(matches);
    return true;
  }

  getLinkUps(): LinkUpPost[] {
    // Filter out posts that expired (> 24 hours)
    const all = this.getItem<LinkUpPost[]>(STORAGE_KEYS.LINKUPS, INITIAL_LINKUPS);
    const now = Date.now();
    return all.map(post => {
      const exp = new Date(post.expiresAt).getTime();
      if (now > exp && post.status === 'active') {
        return { ...post, status: 'expired' };
      }
      return post;
    });
  }

  setLinkUps(linkups: LinkUpPost[]): void {
    this.setItem(STORAGE_KEYS.LINKUPS, linkups);
  }

  deleteLinkUp(postId: string): void {
    const all = this.getLinkUps();
    const filtered = all.filter(p => p.id !== postId);
    this.setLinkUps(filtered);
  }

  getTalkPosts(): TalkPost[] {
    return this.getItem(STORAGE_KEYS.TALK_POSTS, INITIAL_TALK_POSTS);
  }

  setTalkPosts(posts: TalkPost[]): void {
    this.setItem(STORAGE_KEYS.TALK_POSTS, posts);
  }

  getTalkReplies(): TalkReply[] {
    return this.getItem(STORAGE_KEYS.TALK_REPLIES, INITIAL_TALK_REPLIES);
  }

  setTalkReplies(replies: TalkReply[]): void {
    this.setItem(STORAGE_KEYS.TALK_REPLIES, replies);
  }

  deleteTalkReply(replyId: string, userId: string): boolean {
    const all = this.getTalkReplies();
    const target = all.find(r => r.id === replyId);
    if (!target || target.userId !== userId) return false;
    this.setTalkReplies(all.filter(r => r.id !== replyId));
    const posts = this.getTalkPosts().map(p =>
      p.id === target.talkPostId ? { ...p, repliesCount: Math.max(0, p.repliesCount - 1) } : p
    );
    this.setTalkPosts(posts);
    return true;
  }

  getEvents(): EventItem[] {
    const all = this.getItem<EventItem[]>(STORAGE_KEYS.EVENTS, INITIAL_EVENTS);
    const now = Date.now();
    return all.map(event => {
      const exp = new Date(event.expiresAt).getTime();
      if (now > exp && event.status === 'upcoming') {
        return { ...event, status: 'expired' };
      }
      return event;
    });
  }

  setEvents(events: EventItem[]): void {
    this.setItem(STORAGE_KEYS.EVENTS, events);
  }

  getEventMessages(eventId: string): EventChatMessage[] {
    const all = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, []);
    return all.filter(m => m.eventId === eventId);
  }

  addEventMessage(msg: EventChatMessage): void {
    const all = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, []);
    all.push(msg);
    this.setItem(STORAGE_KEYS.EVENT_MESSAGES, all);
  }

  deleteEventMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<EventChatMessage[]>(STORAGE_KEYS.EVENT_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    this.setItem(STORAGE_KEYS.EVENT_MESSAGES, all.filter(m => m.id !== messageId));
    return true;
  }

  getTransactions(): WalletTransaction[] {
    return this.getItem(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS);
  }

  addTransaction(tx: WalletTransaction): void {
    const all = this.getTransactions();
    all.unshift(tx);
    this.setItem(STORAGE_KEYS.TRANSACTIONS, all);
  }

  getReferrals(): ReferralRecord[] {
    return this.getItem(STORAGE_KEYS.REFERRALS, [
      {
        id: 'ref_sample_1',
        referrerId: 'usr_me_brandon',
        referredUserId: 'usr_sample_prospect',
        referredUserName: 'Emmanuel K.',
        referralCode: 'BRANDON92',
        status: 'pending',
        createdAt: '2026-09-20T12:00:00Z'
      }
    ]);
  }

  setReferrals(refs: ReferralRecord[]): void {
    this.setItem(STORAGE_KEYS.REFERRALS, refs);
  }

  getReports(): ModerationReport[] {
    return this.getItem(STORAGE_KEYS.REPORTS, INITIAL_REPORTS);
  }

  setReports(reports: ModerationReport[]): void {
    this.setItem(STORAGE_KEYS.REPORTS, reports);
  }

  getAuditLogs(): AdminAuditLog[] {
    return this.getItem(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
  }

  addAuditLog(log: AdminAuditLog): void {
    const logs = this.getAuditLogs();
    logs.unshift(log);
    this.setItem(STORAGE_KEYS.AUDIT_LOGS, logs);
  }

  getNotifications(): InAppNotification[] {
    return this.getItem(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
  }

  setNotifications(notifs: InAppNotification[]): void {
    this.setItem(STORAGE_KEYS.NOTIFICATIONS, notifs);
  }

  addNotification(notif: InAppNotification): void {
    const list = this.getNotifications();
    list.unshift(notif);
    this.setNotifications(list);
    this.notifListeners.forEach(cb => {
      try {
        cb(notif);
      } catch (e) {
        console.warn('Error in notification listener', e);
      }
    });
  }

  getSwipedIds(): string[] {
    return this.getItem(STORAGE_KEYS.SWIPED_PROFILES, []);
  }

  addSwipedId(id: string): void {
    const set = new Set(this.getSwipedIds());
    set.add(id);
    this.setItem(STORAGE_KEYS.SWIPED_PROFILES, Array.from(set));
  }

  getBlockedIds(): string[] {
    return this.getItem(STORAGE_KEYS.BLOCKED_USERS, []);
  }

  addBlockedId(id: string): void {
    const set = new Set(this.getBlockedIds());
    set.add(id);
    this.setItem(STORAGE_KEYS.BLOCKED_USERS, Array.from(set));
  }

  blockMatchUser(currentUserId: string, targetUserId: string, conversationId?: string): void {
    this.addBlockedId(targetUserId);
    const updatedMatches = this.getMatches().map((m) => {
      const isMatchConv = conversationId
        ? m.id === conversationId
        : m.participants.includes(currentUserId) && m.participants.includes(targetUserId);
      if (!isMatchConv) return m;
      return {
        ...m,
        status: 'blocked' as const,
        blockedBy: currentUserId
      };
    });
    this.setMatches(updatedMatches);
  }

  private resolveTxCfa(tx: WalletTransaction): number {
    const rawCfa = tx.cfaAmount && tx.cfaAmount !== 0 ? Math.abs(tx.cfaAmount) : Math.abs(tx.sparks || 0) * 500;
    if (tx.transactionType === 'ADMIN_ADJUSTMENT') {
      return tx.cfaAmount < 0 || tx.sparks < 0 ? -rawCfa : rawCfa;
    }
    if (tx.transactionType === 'WITHDRAWAL' && tx.feeCfa !== undefined && tx.sparks) {
      // Withdrawal deducts gross amount from user ledger (cfaAmount stores net payout in some legacy txs)
      return Math.max(rawCfa + (tx.feeCfa || 0), Math.abs(tx.sparks || 0) * 500);
    }
    return rawCfa;
  }

  // Calculate current wallet balance in canonical CFA strictly from the ledger
  calculateCfaBalance(userId: string): number {
    const txs = this.getTransactions();
    let cfa = 0;
    for (const tx of txs) {
      if (tx.status !== 'COMPLETED') continue;
      const amt = this.resolveTxCfa(tx);
      if ((tx.transactionType === 'DEPOSIT' || tx.transactionType === 'REFUND' || tx.transactionType === 'ESCROW_RELEASE' || tx.transactionType === 'SAVINGS_WITHDRAWAL') && tx.userId === userId) {
        cfa += amt;
      } else if ((tx.transactionType === 'WITHDRAWAL' || tx.transactionType === 'PAYMENT' || tx.transactionType === 'ESCROW_HOLD' || tx.transactionType === 'SAVINGS_DEPOSIT' || tx.transactionType === 'RIDE_ESCROW' || tx.transactionType === 'TICKET_PURCHASE') && tx.userId === userId) {
        cfa -= amt;
      } else if (tx.transactionType === 'TRANSFER' || tx.transactionType === 'GIFT') {
        if (tx.receiverId === userId) cfa += amt;
        if (tx.senderId === userId) cfa -= amt;
      } else if (tx.transactionType === 'ADMIN_ADJUSTMENT' && tx.userId === userId) {
        cfa += amt;
      }
    }
    return Math.max(0, cfa);
  }

  // Legacy wrapper for any callers still expecting Spark units (1 SPK = 500 CFA)
  calculateSparkBalance(userId: string): number {
    return Math.floor(this.calculateCfaBalance(userId) / 500);
  }

  calculateUserBalance(userId: string): number {
    return this.calculateCfaBalance(userId);
  }

  updateUser(user: UserProfile): void {
    this.setCurrentUser(user);
  }

  setTransactions(txs: WalletTransaction[]): void {
    this.setItem(STORAGE_KEYS.TRANSACTIONS, txs);
  }

  getUserTransactions(userId: string): WalletTransaction[] {
    return this.getTransactions().filter(t => 
      t.userId === userId || t.senderId === userId || t.receiverId === userId
    );
  }

  getUserNotifications(userId: string): InAppNotification[] {
    return this.getNotifications().filter(n => n.userId === userId);
  }

  markNotificationAsRead(notifId: string): void {
    const all = this.getNotifications();
    const updated = all.map(n => n.id === notifId ? { ...n, read: true } : n);
    this.setNotifications(updated);
  }

  clearNotifications(userId: string): void {
    const all = this.getNotifications();
    const remaining = all.filter(n => n.userId !== userId);
    this.setNotifications(remaining);
  }

  getUserReferrals(userId: string): ReferralRecord[] {
    return this.getReferrals().filter(r => r.referrerId === userId);
  }

  // Activate referral and automatically unlock Premium features for the referrer!
  processReferralRegistration(newUserId: string, newUserName: string, referralCodeUsed: string): { referrerFound: boolean; referrerName?: string } {
    if (!referralCodeUsed || !referralCodeUsed.trim()) return { referrerFound: false };
    const cleanCode = referralCodeUsed.trim().toUpperCase();

    // Find user who owns this referral code
    const allUsers = this.getUsers();
    const referrer = allUsers.find(u => u.referralCode && u.referralCode.toUpperCase() === cleanCode && u.id !== newUserId);

    if (!referrer) {
      return { referrerFound: false };
    }

    // 1. Record the referral entry
    const allReferrals = this.getReferrals();
    const newRefRecord: ReferralRecord = {
      id: `ref_${Date.now()}`,
      referrerId: referrer.id,
      referredUserId: newUserId,
      referredUserName: newUserName,
      referralCode: cleanCode,
      status: 'activated',
      createdAt: new Date().toISOString(),
      activatedAt: new Date().toISOString()
    };
    allReferrals.unshift(newRefRecord);
    this.setReferrals(allReferrals);

    // 2. Automatically grant Premium to the referrer!
    referrer.isPremium = true;
    const userIdx = allUsers.findIndex(u => u.id === referrer.id);
    if (userIdx >= 0) {
      allUsers[userIdx] = referrer;
      this.setItem(STORAGE_KEYS.USERS, allUsers);
    }

    // Also update if currentUser is this referrer
    const curr = this.getCurrentUser();
    if (curr.id === referrer.id) {
      curr.isPremium = true;
      this.setItem(STORAGE_KEYS.CURRENT_USER, curr);
    }

    // 3. Send congratulatory In-App notification to the referrer about their new Premium VIP status
    this.addNotification({
      id: `notif_premium_ref_${Date.now()}`,
      userId: referrer.id,
      title: '👑 Judmi VIP Unlocked!',
      message: `${newUserName} just registered with your referral link! You have automatically been granted Judmi VIP with unlimited swipes and priority matches!`,
      type: 'premium_unlocked',
      read: false,
      createdAt: new Date().toISOString()
    });

    return { referrerFound: true, referrerName: referrer.displayName };
  }

  addReport(report: ModerationReport): { autoSuspended?: boolean; targetType?: 'user' | 'social_page' } {
    const all = this.getReports();
    all.unshift(report);
    this.setReports(all);

    const now = new Date().toISOString();

    if (report.targetType === 'social_page' && report.targetId) {
      const matching = all.filter(
        (r) => r.targetType === 'social_page' && r.targetId === report.targetId && r.status !== 'resolved'
      );
      const uniqueReporters = new Set(matching.map((r) => r.reporterId).filter(Boolean));
      if (uniqueReporters.size > 8) {
        const pages = this.getSocialPages();
        const targetPage = pages.find((p) => p.id === report.targetId);
        if (targetPage && targetPage.status !== 'suspended' && targetPage.status !== 'banned') {
          const reason = `Auto-suspended after ${uniqueReporters.size} distinct user reports — awaiting admin action`;
          this.setSocialPages(
            pages.map((p) =>
              p.id === targetPage.id
                ? { ...p, status: 'suspended' as const, suspensionReason: reason, suspendedAt: now }
                : p
            )
          );
          this.addAuditLog({
            id: `log_autosusp_pg_${Date.now()}`,
            adminId: 'system',
            adminName: 'Auto-Moderation',
            action: 'AUTO_SUSPEND_PAGE',
            targetType: 'social_page',
            targetId: targetPage.id,
            reason,
            createdAt: now
          });
          this.addNotification({
            id: `notif_autosusp_pg_${Date.now()}`,
            userId: targetPage.ownerId,
            title: '⚠️ Social Page Auto-Suspended',
            message: `Your page "${targetPage.name}" was automatically suspended after receiving reports from ${uniqueReporters.size} users and is awaiting admin review.`,
            type: 'admin_alert',
            relatedId: targetPage.id,
            read: false,
            createdAt: now
          });
          this.notifyAdminsAndApprovers(
            '🚨 Social Page Auto-Suspended',
            `Page "${targetPage.name}" reached ${uniqueReporters.size} unique reports and is suspended awaiting admin action.`,
            targetPage.id
          );
          return { autoSuspended: true, targetType: 'social_page' };
        }
      }
    } else if (report.targetUserId) {
      const matching = all.filter(
        (r) => r.targetType !== 'social_page' && r.targetUserId === report.targetUserId && r.status !== 'resolved'
      );
      const uniqueReporters = new Set(matching.map((r) => r.reporterId).filter(Boolean));
      if (uniqueReporters.size > 8) {
        const users = this.getUsers();
        const targetUser = users.find((u) => u.id === report.targetUserId);
        if (targetUser && targetUser.status !== 'suspended' && targetUser.status !== 'banned') {
          const reason = `Auto-suspended after ${uniqueReporters.size} distinct user reports — awaiting admin action`;
          this.setItem(
            STORAGE_KEYS.USERS,
            users.map((u) =>
              u.id === targetUser.id ? { ...u, status: 'suspended' as const, suspensionReason: reason } : u
            )
          );
          const curr = this.getCurrentUser();
          if (curr.id === targetUser.id) {
            this.setItem(STORAGE_KEYS.CURRENT_USER, { ...curr, status: 'suspended', suspensionReason: reason });
          }
          this.addAuditLog({
            id: `log_autosusp_usr_${Date.now()}`,
            adminId: 'system',
            adminName: 'Auto-Moderation',
            action: 'AUTO_SUSPEND_USER',
            targetType: 'user',
            targetId: targetUser.id,
            reason,
            createdAt: now
          });
          this.addNotification({
            id: `notif_autosusp_usr_${Date.now()}`,
            userId: targetUser.id,
            title: '⚠️ Account Auto-Suspended',
            message: `Your account was automatically suspended after receiving ${uniqueReporters.size} user reports and is awaiting admin action.`,
            type: 'admin_alert',
            relatedId: targetUser.id,
            read: false,
            createdAt: now
          });
          this.notifyAdminsAndApprovers(
            '🚨 User Auto-Suspended',
            `${targetUser.displayName} reached ${uniqueReporters.size} unique reports and is suspended awaiting admin action.`,
            targetUser.id
          );
          return { autoSuspended: true, targetType: 'user' };
        }
      }
    }

    return { autoSuspended: false };
  }

  // LIKES MANAGEMENT
  getLikes(): LikeRecord[] {
    return this.getItem<LikeRecord[]>(STORAGE_KEYS.LIKES, [
      // Pre-seed some likes so user can see how incoming likes appear
      {
        id: 'like_chloe_me',
        fromUserId: 'usr_chloe_yaounde',
        toUserId: 'usr_me_brandon',
        createdAt: '2026-09-21T08:00:00Z',
        type: 'single_tap_like'
      },
      {
        id: 'like_sarah_me',
        fromUserId: 'usr_sarah_bamenda',
        toUserId: 'usr_me_brandon',
        createdAt: '2026-09-20T12:30:00Z',
        type: 'single_tap_like'
      }
    ]);
  }

  setLikes(likes: LikeRecord[]): void {
    this.setItem(STORAGE_KEYS.LIKES, likes);
  }

  addLike(fromUserId: string, toUserId: string, type: 'single_tap_like' | 'greeting' | 'super_like' = 'single_tap_like'): LikeRecord {
    const likes = this.getLikes();
    const existing = likes.find(l => l.fromUserId === fromUserId && l.toUserId === toUserId);
    if (existing) {
      existing.createdAt = new Date().toISOString();
      existing.type = type;
      this.setLikes(likes);
      return existing;
    }

    const newLike: LikeRecord = {
      id: `like_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      fromUserId,
      toUserId,
      createdAt: new Date().toISOString(),
      type
    };

    likes.unshift(newLike);
    this.setLikes(likes);
    return newLike;
  }

  getLikesSentBy(userId: string): LikeRecord[] {
    return this.getLikes().filter(l => l.fromUserId === userId);
  }

  getLikesReceivedBy(userId: string): LikeRecord[] {
    return this.getLikes().filter(l => l.toUserId === userId);
  }

  hasUserLiked(fromUserId: string, toUserId: string): boolean {
    return this.getLikes().some(l => l.fromUserId === fromUserId && l.toUserId === toUserId);
  }

  // EVENT NOTIFICATION REMINDERS
  getEventReminders(userId: string): string[] {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.EVENT_REMINDERS, {});
    return map[userId] || [];
  }

  setEventReminders(userId: string, eventIds: string[]): void {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.EVENT_REMINDERS, {});
    map[userId] = eventIds;
    this.setItem(STORAGE_KEYS.EVENT_REMINDERS, map);
  }

  isEventReminderSet(userId: string, eventId: string): boolean {
    const reminders = this.getEventReminders(userId);
    return reminders.includes(eventId);
  }

  toggleEventReminder(userId: string, eventId: string): boolean {
    const reminders = this.getEventReminders(userId);
    const index = reminders.indexOf(eventId);
    let isNowReminded = false;
    if (index >= 0) {
      reminders.splice(index, 1);
      isNowReminded = false;
    } else {
      reminders.push(eventId);
      isNowReminded = true;
    }
    this.setEventReminders(userId, reminders);
    return isNowReminded;
  }

  // FIRST-TIME LOGIN REFERRAL PROMO POPUP
  hasUserSeenReferralPromo(userId: string): boolean {
    const map = this.getItem<Record<string, boolean>>(STORAGE_KEYS.SEEN_REFERRAL_POPUP, {});
    return !!map[userId];
  }

  markUserSeenReferralPromo(userId: string): void {
    const map = this.getItem<Record<string, boolean>>(STORAGE_KEYS.SEEN_REFERRAL_POPUP, {});
    map[userId] = true;
    this.setItem(STORAGE_KEYS.SEEN_REFERRAL_POPUP, map);
  }

  // PAYMENT INFO CONFIGURATION (Admin-managed MoMo / Orange Money instructions)
  getPaymentInfo(): PaymentInfoConfig {
    return this.getItem<PaymentInfoConfig>(STORAGE_KEYS.PAYMENT_INFO, DEFAULT_PAYMENT_INFO);
  }

  setPaymentInfo(info: PaymentInfoConfig): void {
    this.setItem(STORAGE_KEYS.PAYMENT_INFO, info);
  }

  calculateLockedEscrowCfa(userId: string): number {
    const escrows = this.getEscrows();
    return escrows
      .filter(e => e.workerId === userId && e.plan === 'upfront_locked' && (e.status === 'active' || e.status === 'disputed'))
      .reduce((acc, e) => acc + Math.max(0, e.lockedCfa ?? (e.lockedSparks || 0) * 500), 0);
  }

  calculateLockedEscrowBalance(userId: string): number {
    return Math.floor(this.calculateLockedEscrowCfa(userId) / 500);
  }

  calculateAvailableBalanceCfa(userId: string): number {
    const totalCfa = this.calculateCfaBalance(userId);
    const txs = this.getTransactions();
    let pendingWithdrawalCfa = 0;
    for (const tx of txs) {
      if (tx.userId === userId && tx.transactionType === 'WITHDRAWAL' && (tx.status === 'PENDING' || tx.status === 'QUEUED_LOW_FLOAT')) {
        pendingWithdrawalCfa += this.resolveTxCfa(tx);
      }
    }
    const lockedEscrowCfa = this.calculateLockedEscrowCfa(userId);
    return Math.max(0, totalCfa - pendingWithdrawalCfa - lockedEscrowCfa);
  }

  calculateAvailableBalance(userId: string): number {
    return Math.floor(this.calculateAvailableBalanceCfa(userId) / 500);
  }

  getDailyWithdrawnCfa(userId: string): number {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const cutoff = startOfDay.getTime();
    return this.getTransactions()
      .filter(
        t =>
          t.userId === userId &&
          t.transactionType === 'WITHDRAWAL' &&
          (t.status === 'COMPLETED' || t.status === 'PENDING' || t.status === 'QUEUED_LOW_FLOAT') &&
          new Date(t.createdAt).getTime() >= cutoff
      )
      .reduce((sum, t) => sum + this.resolveTxCfa(t), 0);
  }

  // Check if user has admin or wallet approver access
  canUserApproveWallets(user: UserProfile): boolean {
    if (!user) return false;
    return user.role === 'admin' || user.email === 'gabyjay16@gmail.com' || Boolean(user.canApproveWallets);
  }

  // Grant or revoke wallet top-up and withdrawal approval rights
  toggleWalletApprover(userId: string, adminUser: UserProfile): boolean {
    const users = this.getUsers();
    const target = users.find(u => u.id === userId);
    if (!target) return false;

    const nextVal = !target.canApproveWallets;
    target.canApproveWallets = nextVal;

    const updatedList = users.map(u => u.id === userId ? { ...u, canApproveWallets: nextVal } : u);
    this.setItem(STORAGE_KEYS.USERS, updatedList);

    const currentUser = this.getCurrentUser();
    if (currentUser.id === userId) {
      this.setCurrentUser({ ...currentUser, canApproveWallets: nextVal });
    }

    this.addAuditLog({
      id: `log_perm_${Date.now()}`,
      action: nextVal ? 'GRANT_WALLET_APPROVER' : 'REVOKE_WALLET_APPROVER',
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      targetType: 'user',
      targetId: userId,
      reason: `${nextVal ? 'Granted' : 'Revoked'} wallet top-up & withdrawal approval rights for ${target.displayName}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_${Date.now()}`,
      userId: target.id,
      title: nextVal ? '💰 Wallet Approver Access Granted' : 'Wallet Approver Access Revoked',
      message: nextVal 
        ? 'You have been authorized to review payment screenshots, approve/reject wallet top-ups, and process withdrawals.'
        : 'Your wallet approver permissions have been removed by the administrator.',
      type: 'admin_alert',
      read: false,
      createdAt: new Date().toISOString()
    });

    return nextVal;
  }

  // Notify admins and wallet approvers (in-app + browser notification + sound chime)
  notifyAdminsAndApprovers(title: string, message: string, relatedId?: string): void {
    const users = this.getUsers();
    const approvers = users.filter(u => this.canUserApproveWallets(u));

    approvers.forEach(approver => {
      this.addNotification({
        id: `admin_notif_${Date.now()}_${approver.id}`,
        userId: approver.id,
        title,
        message,
        type: 'admin_alert',
        relatedId,
        read: false,
        createdAt: new Date().toISOString()
      });
    });

    triggerBrowserNotification(title, message);
  }

  // Create a pending top-up deposit request with screenshot proof
  createTopUpRequest(data: {
    userId: string;
    walletId: string;
    sparks: number;
    cfaAmount: number;
    provider: 'MTN_MOMO' | 'ORANGE_MONEY';
    senderPhone: string;
    reference: string;
    screenshotUrl?: string;
    note?: string;
  }): WalletTransaction {
    const newTx: WalletTransaction = {
      id: `tx_topup_${Date.now()}`,
      walletId: data.walletId,
      userId: data.userId,
      transactionType: 'DEPOSIT',
      sparks: data.sparks,
      cfaAmount: data.cfaAmount,
      reference: data.reference,
      provider: data.provider,
      providerReference: data.senderPhone,
      screenshotUrl: data.screenshotUrl,
      momoNumber: data.senderPhone,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      note: data.note || `Top-up request: ${data.sparks} Sparks (${data.cfaAmount.toLocaleString()} CFA) via ${data.provider === 'ORANGE_MONEY' ? 'Orange Money' : 'MTN MoMo'}`
    };

    this.addTransaction(newTx);

    const user = this.getUsers().find(u => u.id === data.userId);
    const userName = user?.displayName || user?.fullName || 'User';

    this.notifyAdminsAndApprovers(
      '📥 New Manual Deposit Pending Review',
      `${userName} submitted a deposit proof for ${data.cfaAmount.toLocaleString()} CFA. Ref: ${data.reference}`,
      newTx.id
    );

    return newTx;
  }

  // Create an international manual deposit request (BTC / transfer screenshot, ~2h Admin review)
  createIntlDepositRequest(data: {
    userId: string;
    walletId: string;
    cfaAmount: number;
    displayAmountText: string;
    senderRef: string;
    screenshotUrl?: string;
    note?: string;
  }): WalletTransaction {
    const ref = `INTL-DEP-${Date.now().toString().slice(-6)}`;
    const newTx: WalletTransaction = {
      id: `tx_intl_dep_${Date.now()}`,
      walletId: data.walletId,
      userId: data.userId,
      transactionType: 'DEPOSIT',
      sparks: Math.round(data.cfaAmount / 500),
      cfaAmount: data.cfaAmount,
      reference: ref,
      provider: 'INTL_MANUAL',
      providerReference: data.senderRef,
      screenshotUrl: data.screenshotUrl,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      note: data.note || `International Manual Deposit (${data.displayAmountText} / ${data.cfaAmount.toLocaleString()} CFA)`
    };
    this.addTransaction(newTx);
    const user = this.getUsers().find(u => u.id === data.userId);
    this.notifyAdminsAndApprovers(
      '🌍 International Deposit Pending (2h SLA)',
      `${user?.displayName || 'Member'} submitted proof for ${data.displayAmountText}. Ref: ${ref}`,
      newTx.id
    );
    return newTx;
  }

  // Approve a top-up / deposit request
  approveTopUp(txId: string, reviewerName: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'DEPOSIT' || tx.status !== 'PENDING') {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const cfa = this.resolveTxCfa(tx);
    tx.status = 'COMPLETED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_topup_appr_${Date.now()}`,
      action: 'APPROVE_TOPUP',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Approved deposit of ${cfa.toLocaleString()} CFA for user ${tx.userId}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_topup_succ_${Date.now()}`,
      userId: tx.userId,
      title: '✅ Wallet Deposit Approved!',
      message: `Your deposit of ${cfa.toLocaleString()} CFA has been verified and credited to your wallet!`,
      type: 'wallet_topup',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: `Approved and credited ${cfa.toLocaleString()} CFA!` };
  }

  // Reject a top-up request
  rejectTopUp(txId: string, reviewerName: string, reason?: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'DEPOSIT' || tx.status !== 'PENDING') {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const cfa = this.resolveTxCfa(tx);
    tx.status = 'REJECTED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    tx.adminRejectionReason = reason || 'Payment could not be verified.';
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_topup_rej_${Date.now()}`,
      action: 'REJECT_TOPUP',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Rejected deposit ${txId}: ${tx.adminRejectionReason}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_topup_rej_${Date.now()}`,
      userId: tx.userId,
      title: '❌ Deposit Not Approved',
      message: `Your deposit of ${cfa.toLocaleString()} CFA was not approved. Reason: ${tx.adminRejectionReason}`,
      type: 'system',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: 'Deposit request rejected.' };
  }

  // Create a withdrawal request (KYC only required when daily withdrawals exceed 15,000 CFA)
  createWithdrawalRequest(data: {
    userId: string;
    walletId: string;
    sparks?: number;
    cfaAmount: number;
    feeCfa?: number;
    netCfaAmount?: number;
    provider: 'MTN_MOMO' | 'ORANGE_MONEY' | 'FAPSHI' | 'FLUTTERWAVE' | 'INTL_MANUAL' | 'BITCOIN';
    momoNumber: string;
    momoAccountName: string;
  }): { success: boolean; message?: string; requiresKyc?: boolean; transaction?: WalletTransaction; queuedLowFloat?: boolean } {
    const user = this.getUsers().find(u => u.id === data.userId);
    if (!user) return { success: false, message: 'User account not found.' };

    const grossCfa = data.cfaAmount > 0 ? Math.round(data.cfaAmount) : Math.round((data.sparks || 0) * 500);
    if (grossCfa < 550) {
      return { success: false, message: 'Minimum withdrawal is 550 CFA (or local equivalent).' };
    }

    const todayTotal = this.getDailyWithdrawnCfa(data.userId) + grossCfa;
    if (todayTotal > 15000 && user.kycStatus !== 'approved') {
      return {
        success: false,
        requiresKyc: true,
        message: 'ID Verification (KYC) is required to withdraw more than 15,000 CFA in a single day.'
      };
    }

    const availableCfa = this.calculateAvailableBalanceCfa(data.userId);
    if (availableCfa < grossCfa) {
      return { success: false, message: `Insufficient available balance (${availableCfa.toLocaleString()} CFA available).` };
    }

    const feeCfa = data.feeCfa ?? Math.round(grossCfa * 0.08);
    const netCfa = data.netCfaAmount ?? Math.max(0, grossCfa - feeCfa);

    const gateway = this.getGatewayConfig();
    const isIntl = data.provider === 'INTL_MANUAL' || data.provider === 'BITCOIN';
    const isLowFloat = !isIntl && gateway.fapshiFloatCfa < netCfa;
    const status: WalletTransaction['status'] = isLowFloat ? 'QUEUED_LOW_FLOAT' : 'PENDING';

    const tx: WalletTransaction = {
      id: `tx_wth_${Date.now()}`,
      walletId: data.walletId,
      userId: data.userId,
      transactionType: 'WITHDRAWAL',
      sparks: Math.round(grossCfa / 500),
      cfaAmount: grossCfa,
      feeCfa,
      netCfaAmount: netCfa,
      reference: `WTH-${Date.now().toString().slice(-6)}`,
      provider: data.provider,
      providerReference: data.momoNumber,
      momoNumber: data.momoNumber,
      momoAccountName: data.momoAccountName,
      status,
      createdAt: new Date().toISOString(),
      note: isIntl
        ? `International Manual Withdrawal: ${netCfa.toLocaleString()} CFA net (8% fee: ${feeCfa.toLocaleString()} CFA) to ${data.momoNumber} (${data.momoAccountName}) • Admin processes within 2 hours`
        : isLowFloat
        ? `Queued Payout (Flutterwave): ${netCfa.toLocaleString()} CFA net (8% fee: ${feeCfa.toLocaleString()} CFA) to ${data.momoNumber}`
        : `Flutterwave Withdrawal: ${netCfa.toLocaleString()} CFA net (8% fee: ${feeCfa.toLocaleString()} CFA) to ${data.momoNumber}`
    };

    this.addTransaction(tx);

    const userName = user.displayName || user.fullName || 'User';
    this.notifyAdminsAndApprovers(
      isIntl ? '🌍 International Withdrawal Request (2h SLA)' : isLowFloat ? '⚠️ Low-Float Withdrawal Queued' : '💸 New Cashout Request',
      `${userName} requested withdrawal of ${netCfa.toLocaleString()} CFA net to ${data.momoNumber}.`,
      tx.id
    );

    return { success: true, transaction: tx, queuedLowFloat: isLowFloat };
  }

  // Approve / Retry withdrawal and mark sent
  approveWithdrawal(txId: string, reviewerName: string, providerRef?: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'WITHDRAWAL' || (tx.status !== 'PENDING' && tx.status !== 'QUEUED_LOW_FLOAT')) {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const payoutNet = tx.netCfaAmount ?? tx.cfaAmount;
    const isIntl = tx.provider === 'INTL_MANUAL' || tx.provider === 'BITCOIN';
    const gateway = this.getGatewayConfig();
    if (!isIntl && tx.status === 'QUEUED_LOW_FLOAT' && gateway.fapshiFloatCfa < payoutNet) {
      return { success: false, message: `Gateway float (${gateway.fapshiFloatCfa.toLocaleString()} CFA) is still below ${payoutNet.toLocaleString()} CFA. Top up float first.` };
    }

    if (!isIntl && gateway.fapshiFloatCfa >= payoutNet) {
      this.setGatewayConfig({ ...gateway, fapshiFloatCfa: gateway.fapshiFloatCfa - payoutNet, updatedAt: new Date().toISOString() });
    }

    tx.status = 'COMPLETED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    if (providerRef) tx.providerReference = providerRef;
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_wth_appr_${Date.now()}`,
      action: 'APPROVE_WITHDRAWAL',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Sent payout of ${payoutNet.toLocaleString()} CFA to ${tx.momoNumber || tx.providerReference}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_wth_succ_${Date.now()}`,
      userId: tx.userId,
      title: '✅ Withdrawal Sent!',
      message: `Your withdrawal of ${payoutNet.toLocaleString()} CFA has been sent to ${tx.momoNumber}.`,
      type: 'withdrawal_status',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: `Withdrawal of ${payoutNet.toLocaleString()} CFA processed!` };
  }

  // Reject or refund queued withdrawal back to user balance
  rejectWithdrawal(txId: string, reviewerName: string, reason?: string): { success: boolean; message: string } {
    const txs = this.getTransactions();
    const tx = txs.find(t => t.id === txId);
    if (!tx || tx.transactionType !== 'WITHDRAWAL' || (tx.status !== 'PENDING' && tx.status !== 'QUEUED_LOW_FLOAT')) {
      return { success: false, message: 'Transaction not found or already processed.' };
    }

    const grossCfa = this.resolveTxCfa(tx);
    tx.status = 'REJECTED';
    tx.reviewedBy = reviewerName;
    tx.reviewedAt = new Date().toISOString();
    tx.adminRejectionReason = reason || 'Could not complete payout; returned to wallet.';
    this.setTransactions(txs);

    this.addAuditLog({
      id: `log_wth_rej_${Date.now()}`,
      action: 'REJECT_WITHDRAWAL',
      adminId: 'approver',
      adminName: reviewerName,
      targetType: 'transaction',
      targetId: txId,
      reason: `Rejected/refunded withdrawal ${txId}: ${tx.adminRejectionReason}`,
      createdAt: new Date().toISOString()
    });

    this.addNotification({
      id: `notif_wth_rej_${Date.now()}`,
      userId: tx.userId,
      title: '↩️ Withdrawal Refunded to Wallet',
      message: `Your withdrawal of ${grossCfa.toLocaleString()} CFA was returned to your available balance. Note: ${tx.adminRejectionReason}`,
      type: 'withdrawal_status',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });

    return { success: true, message: 'Withdrawal cancelled and balance unlocked in user wallet.' };
  }

  // Admin manually add or deduct money from any user wallet (International & Support desk)
  adminManualWalletAdjust(params: {
    targetUserId: string;
    direction: 'add' | 'deduct';
    cfaAmount: number;
    reason: string;
    adminUser: UserProfile;
  }): { success: boolean; message: string } {
    const user = this.getUsers().find(u => u.id === params.targetUserId);
    if (!user) return { success: false, message: 'User not found.' };
    const amt = Math.round(params.cfaAmount);
    if (amt <= 0) return { success: false, message: 'Enter an amount greater than 0.' };

    if (params.direction === 'deduct') {
      const available = this.calculateAvailableBalanceCfa(user.id);
      if (available < amt) {
        return { success: false, message: `User only has ${available.toLocaleString()} CFA available.` };
      }
    }

    const signedCfa = params.direction === 'add' ? amt : -amt;
    const now = new Date().toISOString();
    this.addTransaction({
      id: `tx_adm_adj_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'ADMIN_ADJUSTMENT',
      sparks: Math.round(signedCfa / 500),
      cfaAmount: signedCfa,
      reference: `ADM-${Date.now().toString().slice(-6)}`,
      provider: 'INTL_MANUAL',
      reviewedBy: params.adminUser.displayName,
      reviewedAt: now,
      status: 'COMPLETED',
      note: `Admin ${params.direction === 'add' ? 'credit' : 'debit'}: ${params.reason || 'Manual adjustment'}`,
      createdAt: now
    });

    this.addAuditLog({
      id: `log_adm_adj_${Date.now()}`,
      adminId: params.adminUser.id,
      adminName: params.adminUser.displayName,
      action: params.direction === 'add' ? 'ADMIN_CREDIT_WALLET' : 'ADMIN_DEBIT_WALLET',
      targetType: 'user',
      targetId: user.id,
      reason: `${params.direction === 'add' ? 'Added' : 'Deducted'} ${amt.toLocaleString()} CFA: ${params.reason}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_adm_adj_${Date.now()}`,
      userId: user.id,
      title: params.direction === 'add' ? '💰 Wallet Credited by Admin' : '💳 Wallet Adjusted by Admin',
      message: `${params.direction === 'add' ? '+' : '-'}${amt.toLocaleString()} CFA processed on your wallet (${params.reason || 'Admin desk'}).`,
      type: 'wallet_topup',
      read: false,
      createdAt: now
    });

    return {
      success: true,
      message: `${params.direction === 'add' ? 'Added' : 'Deducted'} ${amt.toLocaleString()} CFA for ${user.displayName}.`
    };
  }

  // ======================== 1. AUTH, USERNAMES & PASSWORD RECOVERY ========================
  isUsernameAvailable(username: string, excludeUserId?: string): boolean {
    const clean = username.trim().toLowerCase().replace(/^@/, '');
    if (!clean || clean.length < 3) return false;
    return !this.getUsers().some(u => u.id !== excludeUserId && (u.username || '').toLowerCase() === clean);
  }

  findUserByUsernameOrWallet(query: string): UserProfile | undefined {
    const clean = query.trim().toLowerCase().replace(/^@/, '');
    return this.getUsers().find(
      u => (u.username || '').toLowerCase() === clean || u.walletId.toLowerCase() === clean
    );
  }

  resetUserPasswordByEmail(email: string, newPassword: string): { success: boolean; message: string } {
    const cleanEmail = email.trim().toLowerCase();
    const users = this.getUsers();
    const idx = users.findIndex(u => (u.email || '').trim().toLowerCase() === cleanEmail);
    if (idx < 0) {
      return { success: false, message: 'No account found with that email address.' };
    }
    users[idx] = { ...users[idx], password: newPassword.trim(), pin: newPassword.trim() };
    this.setItem(STORAGE_KEYS.USERS, users);
    const curr = this.getCurrentUser();
    if (curr.id === users[idx].id) {
      this.setCurrentUser(users[idx]);
    }
    return { success: true, message: 'Password updated! You can now sign in with your new password.' };
  }

  // ======================== 2. PROFILE VIEWS (7D) & 24H REWIND PASS ========================
  recordProfileView(viewerId: string, viewedUserId: string): void {
    if (!viewerId || !viewedUserId || viewerId === viewedUserId) return;
    const views = this.getItem<ProfileViewRecord[]>(STORAGE_KEYS.PROFILE_VIEWS, [
      { id: 'pv_seed_1', viewerId: 'usr_sarah_bamenda', viewedUserId: 'usr_me_brandon', viewedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString() },
      { id: 'pv_seed_2', viewerId: 'usr_chloe_yaounde', viewedUserId: 'usr_me_brandon', viewedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString() },
      { id: 'pv_seed_3', viewerId: 'usr_brenda_limbe', viewedUserId: 'usr_me_brandon', viewedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString() },
    ]);
    const existingIdx = views.findIndex(v => v.viewerId === viewerId && v.viewedUserId === viewedUserId);
    const record: ProfileViewRecord = {
      id: existingIdx >= 0 ? views[existingIdx].id : `pv_${Date.now()}`,
      viewerId,
      viewedUserId,
      viewedAt: new Date().toISOString()
    };
    if (existingIdx >= 0) views[existingIdx] = record;
    else views.unshift(record);
    this.setItem(STORAGE_KEYS.PROFILE_VIEWS, views);
  }

  getWeeklyProfileViews(userId: string): ProfileViewRecord[] {
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    const views = this.getItem<ProfileViewRecord[]>(STORAGE_KEYS.PROFILE_VIEWS, [
      { id: 'pv_seed_1', viewerId: 'usr_sarah_bamenda', viewedUserId: 'usr_me_brandon', viewedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString() },
      { id: 'pv_seed_2', viewerId: 'usr_chloe_yaounde', viewedUserId: 'usr_me_brandon', viewedAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString() },
      { id: 'pv_seed_3', viewerId: 'usr_brenda_limbe', viewedUserId: 'usr_me_brandon', viewedAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString() },
    ]);
    const uniqueByViewer = new Map<string, ProfileViewRecord>();
    for (const v of views) {
      if (v.viewedUserId === userId && new Date(v.viewedAt).getTime() >= cutoff) {
        if (!uniqueByViewer.has(v.viewerId)) uniqueByViewer.set(v.viewerId, v);
      }
    }
    return Array.from(uniqueByViewer.values());
  }

  recordPass(userId: string): void {
    this.addSwipedId(userId);
    const history = this.getItem<PassedProfileRecord[]>(STORAGE_KEYS.PASSED_HISTORY, []);
    history.unshift({ userId, passedAt: new Date().toISOString() });
    this.setItem(STORAGE_KEYS.PASSED_HISTORY, history.slice(0, 50));
  }

  getLastRewindablePass(): PassedProfileRecord | null {
    const cutoff = Date.now() - 24 * 3600 * 1000;
    const history = this.getItem<PassedProfileRecord[]>(STORAGE_KEYS.PASSED_HISTORY, []);
    return history.find(h => new Date(h.passedAt).getTime() >= cutoff) || null;
  }

  rewindLastPass(): UserProfile | null {
    const last = this.getLastRewindablePass();
    if (!last) return null;
    const history = this.getItem<PassedProfileRecord[]>(STORAGE_KEYS.PASSED_HISTORY, []);
    this.setItem(STORAGE_KEYS.PASSED_HISTORY, history.filter(h => h.userId !== last.userId));
    const swiped = this.getSwipedIds().filter(id => id !== last.userId);
    this.setItem(STORAGE_KEYS.SWIPED_PROFILES, swiped);
    return this.getUsers().find(u => u.id === last.userId) || null;
  }

  // ======================== 3. INSTANT TOP-UP & GATEWAY CONFIG ========================
  getGatewayConfig(): GatewayConfig {
    return this.getItem<GatewayConfig>(STORAGE_KEYS.GATEWAY_CONFIG, {
      fapshiFloatCfa: 150000,
      fapshiEnabled: true,
      updatedAt: new Date().toISOString()
    });
  }

  setGatewayConfig(config: GatewayConfig): void {
    this.setItem(STORAGE_KEYS.GATEWAY_CONFIG, config);
  }

  processInstantTopUp(userId: string, walletId: string, cfaAmount: number, channel: 'MTN_MOMO' | 'ORANGE_MONEY'): WalletTransaction {
    const cleanCfa = Math.max(500, Math.round(cfaAmount));
    const tx: WalletTransaction = {
      id: `tx_topup_${Date.now()}`,
      walletId,
      userId,
      transactionType: 'DEPOSIT',
      sparks: Math.round(cleanCfa / 500),
      cfaAmount: cleanCfa,
      reference: `TOP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      provider: 'FAPSHI',
      providerReference: `${channel}-INSTANT`,
      status: 'COMPLETED',
      note: `Instant Topup (${channel === 'ORANGE_MONEY' ? 'Orange Money' : 'MTN MoMo'})`,
      createdAt: new Date().toISOString()
    };
    this.addTransaction(tx);
    this.addNotification({
      id: `notif_topup_${Date.now()}`,
      userId,
      title: '⚡ Instant Topup Successful!',
      message: `${cleanCfa.toLocaleString()} CFA credited to your wallet immediately.`,
      type: 'wallet_topup',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });
    return tx;
  }

  completeFapshiTopUp(params: {
    userId: string;
    walletId: string;
    cfaAmount: number;
    transId: string;
    medium?: string;
    financialTransId?: string;
  }): { transaction: WalletTransaction; alreadyCredited: boolean } {
    const existing = this.getTransactions().find(
      (t) => t.provider === 'FAPSHI' && t.providerReference === params.transId
    );
    if (existing) {
      return { transaction: existing, alreadyCredited: true };
    }

    const cleanCfa = Math.max(500, Math.round(params.cfaAmount));
    const mediumLabel =
      params.medium?.toLowerCase().includes('orange')
        ? 'Orange Money'
        : params.medium?.toLowerCase().includes('mobile')
          ? 'MTN MoMo'
          : 'Fapshi Mobile Money';

    const tx: WalletTransaction = {
      id: `tx_fapshi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      walletId: params.walletId,
      userId: params.userId,
      transactionType: 'DEPOSIT',
      sparks: Math.round(cleanCfa / 500),
      cfaAmount: cleanCfa,
      reference: params.financialTransId || params.transId,
      provider: 'FAPSHI',
      providerReference: params.transId,
      status: 'COMPLETED',
      note: `Fapshi Topup (${mediumLabel})`,
      createdAt: new Date().toISOString()
    };
    this.addTransaction(tx);
    this.addNotification({
      id: `notif_fapshi_${Date.now()}`,
      userId: params.userId,
      title: '⚡ Fapshi Topup Successful!',
      message: `${cleanCfa.toLocaleString()} CFA credited to your wallet (${mediumLabel}).`,
      type: 'wallet_topup',
      relatedId: tx.id,
      read: false,
      createdAt: new Date().toISOString()
    });
    return { transaction: tx, alreadyCredited: false };
  }

  // Legacy wrapper for any caller
  processFapshiTopUp(userId: string, walletId: string, sparks: number, channel: 'MTN_MOMO' | 'ORANGE_MONEY'): WalletTransaction {
    return this.processInstantTopUp(userId, walletId, sparks * 500, channel);
  }

  // ======================== 4. ESCROW CONTRACTS ========================
  getEscrows(): EscrowContract[] {
    return this.getItem<EscrowContract[]>(STORAGE_KEYS.ESCROWS, []);
  }

  setEscrows(escrows: EscrowContract[]): void {
    this.setItem(STORAGE_KEYS.ESCROWS, escrows);
  }

  createEscrowContract(params: {
    client: UserProfile;
    worker: UserProfile;
    title: string;
    totalSparks?: number;
    totalCfa?: number;
    plan: EscrowPlan;
  }): { success: boolean; message: string; contract?: EscrowContract } {
    if (params.client.id === params.worker.id) {
      return { success: false, message: 'You cannot create an escrow contract with yourself.' };
    }
    const totalCfa = params.totalCfa ? Math.round(params.totalCfa) : Math.round((params.totalSparks || 0) * 500);
    if (totalCfa < 500) {
      return { success: false, message: 'Escrow amount must be at least 500 CFA.' };
    }
    const availableCfa = this.calculateAvailableBalanceCfa(params.client.id);
    if (availableCfa < totalCfa) {
      return { success: false, message: `Insufficient available balance (${availableCfa.toLocaleString()} CFA available).` };
    }

    const now = new Date().toISOString();
    let releasedCfa = 0;
    let lockedCfa = totalCfa;

    if (params.plan === 'split_30_70') {
      releasedCfa = Math.max(100, Math.round(totalCfa * 0.3));
      lockedCfa = totalCfa - releasedCfa;
    }

    const contract: EscrowContract = {
      id: `esc_${Date.now()}`,
      clientId: params.client.id,
      clientName: params.client.displayName,
      workerId: params.worker.id,
      workerName: params.worker.displayName,
      workerWalletId: params.worker.walletId,
      title: params.title,
      totalSparks: Math.round(totalCfa / 500),
      releasedSparks: Math.round(releasedCfa / 500),
      lockedSparks: Math.round(lockedCfa / 500),
      totalCfa,
      releasedCfa,
      lockedCfa,
      plan: params.plan,
      status: params.plan === 'split_30_70' ? 'partially_released' : 'active',
      createdAt: now,
      updatedAt: now
    };

    const escrows = this.getEscrows();
    escrows.unshift(contract);
    this.setEscrows(escrows);

    this.addTransaction({
      id: `tx_esc_hold_${Date.now()}`,
      walletId: params.client.walletId,
      userId: params.client.id,
      transactionType: 'ESCROW_HOLD',
      sparks: Math.round(totalCfa / 500),
      cfaAmount: totalCfa,
      receiverId: params.worker.id,
      receiverWalletId: params.worker.walletId,
      reference: `ESC-${Date.now().toString().slice(-6)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Escrow funded (${params.plan}): ${params.title}`,
      createdAt: now
    });

    if (params.plan === 'split_30_70' && releasedCfa > 0) {
      this.addTransaction({
        id: `tx_esc_adv_${Date.now()}`,
        walletId: params.worker.walletId,
        userId: params.worker.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(releasedCfa / 500),
        cfaAmount: releasedCfa,
        senderId: params.client.id,
        reference: `ESC-ADV-${Date.now().toString().slice(-6)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `30% Escrow Advance from ${params.client.displayName}: ${params.title}`,
        createdAt: now
      });
    } else if (params.plan === 'upfront_locked') {
      this.addTransaction({
        id: `tx_esc_upfront_${Date.now()}`,
        walletId: params.worker.walletId,
        userId: params.worker.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(totalCfa / 500),
        cfaAmount: totalCfa,
        senderId: params.client.id,
        reference: `ESC-LCK-${Date.now().toString().slice(-6)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Upfront Locked Escrow Credit (${params.title}) - unlocks on completion`,
        createdAt: now
      });
    }

    this.addNotification({
      id: `notif_esc_new_${Date.now()}`,
      userId: params.worker.id,
      title: '🛡️ New Escrow Contract Created',
      message: `${params.client.displayName} funded ${totalCfa.toLocaleString()} CFA for "${params.title}" (${params.plan}).`,
      type: 'escrow_update',
      relatedId: contract.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: 'Escrow contract created!', contract };
  }

  releaseEscrowCfa(contractId: string, releaseCfaAmount: number, completeAll = false): { success: boolean; message: string } {
    const escrows = this.getEscrows();
    const idx = escrows.findIndex(e => e.id === contractId);
    if (idx < 0) return { success: false, message: 'Escrow not found.' };
    const esc = escrows[idx];
    const now = new Date().toISOString();

    const currentLocked = esc.lockedCfa ?? (esc.lockedSparks || 0) * 500;
    const currentReleased = esc.releasedCfa ?? (esc.releasedSparks || 0) * 500;
    const toRelease = completeAll ? currentLocked : Math.min(currentLocked, Math.round(releaseCfaAmount));
    if (toRelease <= 0) return { success: false, message: 'No remaining held funds to release.' };

    esc.lockedCfa = Math.max(0, currentLocked - toRelease);
    esc.releasedCfa = currentReleased + toRelease;
    esc.lockedSparks = Math.round(esc.lockedCfa / 500);
    esc.releasedSparks = Math.round(esc.releasedCfa / 500);
    esc.status = esc.lockedCfa === 0 ? 'completed' : 'partially_released';
    esc.updatedAt = now;

    if (esc.plan !== 'upfront_locked') {
      this.addTransaction({
        id: `tx_esc_rel_${Date.now()}`,
        walletId: esc.workerWalletId,
        userId: esc.workerId,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(toRelease / 500),
        cfaAmount: toRelease,
        senderId: esc.clientId,
        reference: `REL-${Date.now().toString().slice(-6)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Escrow release for "${esc.title}"`,
        createdAt: now
      });
    }

    escrows[idx] = esc;
    this.setEscrows(escrows);

    this.addNotification({
      id: `notif_esc_rel_${Date.now()}`,
      userId: esc.workerId,
      title: esc.status === 'completed' ? '✅ Escrow Completed & Unlocked!' : '💰 Partial Escrow Released',
      message: `${esc.clientName} released ${toRelease.toLocaleString()} CFA for "${esc.title}".`,
      type: 'escrow_update',
      relatedId: esc.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: esc.status === 'completed' ? 'Escrow completed!' : 'Partial release processed!' };
  }

  releaseEscrowSparks(contractId: string, releaseSparks: number, completeAll = false): { success: boolean; message: string } {
    return this.releaseEscrowCfa(contractId, releaseSparks * 500, completeAll);
  }

  disputeEscrow(contractId: string, reason: string): void {
    const escrows = this.getEscrows();
    const updated = escrows.map(e => e.id === contractId ? { ...e, status: 'disputed' as const, disputeReason: reason, updatedAt: new Date().toISOString() } : e);
    this.setEscrows(updated);
    this.notifyAdminsAndApprovers('⚖️ New Escrow Dispute', `Escrow ${contractId} flagged for admin arbitration: ${reason}`, contractId);
  }

  resolveEscrowDispute(contractId: string, workerPercent: number, adminName: string, notes: string): { success: boolean; message: string } {
    const escrows = this.getEscrows();
    const idx = escrows.findIndex(e => e.id === contractId);
    if (idx < 0) return { success: false, message: 'Escrow not found.' };
    const esc = escrows[idx];
    const now = new Date().toISOString();
    const users = this.getUsers();
    const client = users.find(u => u.id === esc.clientId);

    const remainingCfa = esc.lockedCfa ?? (esc.lockedSparks || 0) * 500;
    const workerShareCfa = Math.round((remainingCfa * workerPercent) / 100);
    const clientRefundCfa = remainingCfa - workerShareCfa;

    if (esc.plan === 'upfront_locked') {
      if (clientRefundCfa > 0) {
        this.addTransaction({
          id: `tx_disp_w_${Date.now()}`,
          walletId: esc.workerWalletId,
          userId: esc.workerId,
          transactionType: 'ADMIN_ADJUSTMENT',
          sparks: -Math.round(clientRefundCfa / 500),
          cfaAmount: -clientRefundCfa,
          reference: `DISP-REV-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute split clawback for "${esc.title}"`,
          createdAt: now
        });
        this.addTransaction({
          id: `tx_disp_c_${Date.now()}`,
          walletId: client?.walletId || 'WLT-CLIENT',
          userId: esc.clientId,
          transactionType: 'REFUND',
          sparks: Math.round(clientRefundCfa / 500),
          cfaAmount: clientRefundCfa,
          reference: `DISP-REF-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute refund (${100 - workerPercent}%) for "${esc.title}"`,
          createdAt: now
        });
      }
    } else {
      if (workerShareCfa > 0) {
        this.addTransaction({
          id: `tx_disp_w_${Date.now()}`,
          walletId: esc.workerWalletId,
          userId: esc.workerId,
          transactionType: 'ESCROW_RELEASE',
          sparks: Math.round(workerShareCfa / 500),
          cfaAmount: workerShareCfa,
          reference: `DISP-PAY-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute settlement (${workerPercent}%) for "${esc.title}"`,
          createdAt: now
        });
      }
      if (clientRefundCfa > 0) {
        this.addTransaction({
          id: `tx_disp_c_${Date.now()}`,
          walletId: client?.walletId || 'WLT-CLIENT',
          userId: esc.clientId,
          transactionType: 'REFUND',
          sparks: Math.round(clientRefundCfa / 500),
          cfaAmount: clientRefundCfa,
          reference: `DISP-REF-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Admin dispute refund (${100 - workerPercent}%) for "${esc.title}"`,
          createdAt: now
        });
      }
    }

    esc.lockedCfa = 0;
    esc.lockedSparks = 0;
    esc.releasedCfa = (esc.releasedCfa ?? (esc.releasedSparks || 0) * 500) + workerShareCfa;
    esc.releasedSparks = Math.round(esc.releasedCfa / 500);
    esc.status = 'completed';
    esc.resolutionNotes = notes || `Admin split: ${workerPercent}% to worker, ${100 - workerPercent}% to client.`;
    esc.updatedAt = now;
    escrows[idx] = esc;
    this.setEscrows(escrows);

    this.addAuditLog({
      id: `log_esc_disp_${Date.now()}`,
      adminId: 'admin',
      adminName,
      action: 'RESOLVE_ESCROW_DISPUTE',
      targetType: 'escrow',
      targetId: contractId,
      reason: esc.resolutionNotes,
      createdAt: now
    });

    [esc.clientId, esc.workerId].forEach(uid => {
      this.addNotification({
        id: `notif_disp_${Date.now()}_${uid}`,
        userId: uid,
        title: '⚖️ Escrow Dispute Resolved',
        message: `Admin settled "${esc.title}": ${workerShareCfa.toLocaleString()} CFA to worker, ${clientRefundCfa.toLocaleString()} CFA refunded to client.`,
        type: 'escrow_update',
        relatedId: esc.id,
        read: false,
        createdAt: now
      });
    });

    return { success: true, message: 'Escrow dispute resolved and funds settled!' };
  }

  // ======================== 5. SAVINGS & JOINT SAVINGS ========================
  getSavingsVaults(): SavingsVault[] {
    return this.getItem<SavingsVault[]>(STORAGE_KEYS.SAVINGS, []);
  }

  setSavingsVaults(vaults: SavingsVault[]): void {
    this.setItem(STORAGE_KEYS.SAVINGS, vaults);
  }

  getJointSavingsVaults(): JointSavingsVault[] {
    return this.getItem<JointSavingsVault[]>(STORAGE_KEYS.JOINT_SAVINGS, []);
  }

  setJointSavingsVaults(vaults: JointSavingsVault[]): void {
    this.setItem(STORAGE_KEYS.JOINT_SAVINGS, vaults);
  }

  depositToSavingsCfa(user: UserProfile, vaultId: string, cfaAmount: number, isJoint = false): { success: boolean; message: string } {
    const amt = Math.round(cfaAmount);
    if (amt < 100) return { success: false, message: 'Minimum deposit is 100 CFA.' };
    if (this.calculateAvailableBalanceCfa(user.id) < amt) return { success: false, message: 'Insufficient available balance.' };
    const now = new Date().toISOString();

    if (!isJoint) {
      const list = this.getSavingsVaults();
      const idx = list.findIndex(v => v.id === vaultId);
      if (idx < 0) return { success: false, message: 'Vault not found.' };
      const currCfa = list[idx].currentCfa ?? (list[idx].currentSparks || 0) * 500;
      list[idx].currentCfa = currCfa + amt;
      list[idx].currentSparks = Math.round(list[idx].currentCfa / 500);
      this.setSavingsVaults(list);
    } else {
      const list = this.getJointSavingsVaults();
      const idx = list.findIndex(v => v.id === vaultId);
      if (idx < 0) return { success: false, message: 'Joint vault not found.' };
      const v = list[idx];
      const map = { ...(v.contributionsByUserCfa || {
        [v.creatorId]: (v.creatorContributedSparks || 0) * 500,
        [v.partnerId]: (v.partnerContributedSparks || 0) * 500
      }) };
      map[user.id] = (map[user.id] || 0) + amt;
      v.contributionsByUserCfa = map;
      v.creatorContributedSparks = Math.round((map[v.creatorId] || 0) / 500);
      v.partnerContributedSparks = Math.round((map[v.partnerId] || 0) / 500);
      const jTx: JointSavingsTransaction = {
        id: `js_tx_${Date.now()}`,
        vaultId: v.id,
        userId: user.id,
        userName: user.displayName,
        type: 'deposit',
        cfaAmount: amt,
        createdAt: now
      };
      v.transactions = [jTx, ...(v.transactions || [])];
      // Reset withdrawal approvals when new deposit happens so everyone re-approves
      v.withdrawalApprovals = {};
      list[idx] = v;
      this.setJointSavingsVaults(list);
    }

    this.addTransaction({
      id: `tx_sav_dep_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'SAVINGS_DEPOSIT',
      sparks: Math.round(amt / 500),
      cfaAmount: amt,
      reference: `SAV-${Date.now().toString().slice(-6)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `${isJoint ? 'Joint ' : ''}Savings Vault Deposit (${amt.toLocaleString()} CFA)`,
      createdAt: now
    });

    return { success: true, message: `Saved ${amt.toLocaleString()} CFA into vault!` };
  }

  depositToSavings(user: UserProfile, vaultId: string, sparks: number, isJoint = false): { success: boolean; message: string } {
    return this.depositToSavingsCfa(user, vaultId, sparks * 500, isJoint);
  }

  withdrawPersonalSavings(user: UserProfile, vaultId: string): { success: boolean; message: string } {
    const list = this.getSavingsVaults();
    const idx = list.findIndex(v => v.id === vaultId && v.userId === user.id);
    if (idx < 0) return { success: false, message: 'Vault not found.' };
    const amtCfa = list[idx].currentCfa ?? (list[idx].currentSparks || 0) * 500;
    if (amtCfa <= 0) return { success: false, message: 'Nothing to withdraw.' };

    list[idx].currentCfa = 0;
    list[idx].currentSparks = 0;
    list[idx].status = 'withdrawn';
    this.setSavingsVaults(list);

    this.addTransaction({
      id: `tx_sav_wth_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'SAVINGS_WITHDRAWAL',
      sparks: Math.round(amtCfa / 500),
      cfaAmount: amtCfa,
      reference: `SAV-OUT-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Withdrew ${amtCfa.toLocaleString()} CFA from "${list[idx].title}"`,
      createdAt: new Date().toISOString()
    });
    return { success: true, message: `${amtCfa.toLocaleString()} CFA returned to your wallet!` };
  }

  approveJointSavingsWithdrawal(user: UserProfile, vaultId: string): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex(v => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];
    const members = v.memberIds && v.memberIds.length >= 2 ? v.memberIds : [v.creatorId, v.partnerId];
    v.withdrawalApprovals = { ...v.withdrawalApprovals, [user.id]: true };

    const allApproved = members.every(mid => Boolean(v.withdrawalApprovals[mid]));
    if (allApproved) {
      const map = v.contributionsByUserCfa || {
        [v.creatorId]: (v.creatorContributedSparks || 0) * 500,
        [v.partnerId]: (v.partnerContributedSparks || 0) * 500
      };
      const totalCfa = members.reduce((sum, mid) => sum + (map[mid] || 0), 0);
      const perPerson = Math.floor(totalCfa / members.length);
      let rem = totalCfa - perPerson * members.length;

      const users = this.getUsers();
      const now = new Date().toISOString();
      const newJTx: JointSavingsTransaction[] = [];

      members.forEach(mid => {
        const u = users.find(usr => usr.id === mid);
        const share = perPerson + (rem > 0 ? 1 : 0);
        if (rem > 0) rem -= 1;
        if (u && share > 0) {
          this.addTransaction({
            id: `tx_jsav_${Date.now()}_${mid.slice(-4)}`,
            walletId: u.walletId,
            userId: u.id,
            transactionType: 'SAVINGS_WITHDRAWAL',
            sparks: Math.round(share / 500),
            cfaAmount: share,
            reference: `JSAV-${Date.now().toString().slice(-5)}`,
            provider: 'INTERNAL',
            status: 'COMPLETED',
            note: `Joint Savings Equal Payout ("${v.title}")`,
            createdAt: now
          });
          newJTx.push({
            id: `js_wth_${Date.now()}_${mid.slice(-4)}`,
            vaultId: v.id,
            userId: u.id,
            userName: u.displayName,
            type: 'withdrawal',
            cfaAmount: share,
            createdAt: now
          });
        }
        map[mid] = 0;
      });

      v.contributionsByUserCfa = map;
      v.creatorContributedSparks = 0;
      v.partnerContributedSparks = 0;
      v.transactions = [...newJTx, ...(v.transactions || [])];
      v.status = 'withdrawn';
      list[idx] = v;
      this.setJointSavingsVaults(list);
      return { success: true, message: 'All members approved! Equal split paid out to all wallets.' };
    }

    list[idx] = v;
    this.setJointSavingsVaults(list);
    return { success: true, message: 'Approval recorded. Waiting for partner agreement before withdrawal.' };
  }

  getJointVaultTotalCfa(vault: JointSavingsVault): number {
    const map = vault.contributionsByUserCfa || {
      [vault.creatorId]: (vault.creatorContributedSparks || 0) * 500,
      [vault.partnerId]: (vault.partnerContributedSparks || 0) * 500
    };
    const members = vault.memberIds && vault.memberIds.length >= 2 ? vault.memberIds : [vault.creatorId, vault.partnerId];
    const uniqueIds = Array.from(new Set(members));
    return uniqueIds.reduce((sum, id) => sum + Math.max(0, map[id] || 0), 0);
  }

  getMemberWithdrawnTodayCfa(vault: JointSavingsVault, userId: string): number {
    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();
    return (vault.transactions || [])
      .filter((t) => {
        if (t.type !== 'withdrawal' || t.userId !== userId) return false;
        const dt = new Date(t.createdAt);
        return dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d;
      })
      .reduce((sum, t) => sum + Math.max(0, t.cfaAmount || 0), 0);
  }

  getMemberRemainingDailyAllowanceCfa(vault: JointSavingsVault, userId: string): number {
    const totalBalance = this.getJointVaultTotalCfa(vault);
    if (userId === vault.creatorId) return totalBalance;
    const pct = Math.max(0, Math.min(100, vault.memberDailyPercentLimits?.[userId] ?? 0));
    if (pct <= 0) return 0;
    const withdrawnToday = this.getMemberWithdrawnTodayCfa(vault, userId);
    const dailyCapPool = totalBalance + withdrawnToday;
    const maxToday = Math.floor((dailyCapPool * pct) / 100);
    return Math.max(0, Math.min(totalBalance, maxToday - withdrawnToday));
  }

  addMemberToJointVault(
    creatorId: string,
    vaultId: string,
    newMemberId: string,
    dailyPercentLimit = 5
  ): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex((v) => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];
    if (v.creatorId !== creatorId) {
      return { success: false, message: 'Only the contract creator can add members.' };
    }
    const members = Array.from(
      new Set(v.memberIds && v.memberIds.length >= 2 ? v.memberIds : [v.creatorId, v.partnerId])
    );
    if (!members.includes(newMemberId)) {
      members.push(newMemberId);
    }
    const cleanPct = Math.max(0, Math.min(100, Number(dailyPercentLimit) || 0));
    v.memberIds = members;
    v.memberDailyPercentLimits = {
      ...(v.memberDailyPercentLimits || {}),
      [newMemberId]: cleanPct
    };
    v.contributionsByUserCfa = {
      ...(v.contributionsByUserCfa || {}),
      [newMemberId]: v.contributionsByUserCfa?.[newMemberId] || 0
    };
    list[idx] = v;
    this.setJointSavingsVaults(list);

    this.addNotification({
      id: `notif_jsav_add_${Date.now()}`,
      userId: newMemberId,
      title: '🤝 Added to Joint Savings Contract',
      message: `${v.creatorName} added you to "${v.title}" (${cleanPct}% daily withdrawal limit).`,
      type: 'wallet_update',
      relatedId: v.id,
      read: false,
      createdAt: new Date().toISOString()
    });
    return { success: true, message: 'Member added to joint savings contract.' };
  }

  updateControlledJointVaultSettings(
    creatorId: string,
    vaultId: string,
    updates: {
      title?: string;
      targetCfa?: number;
      targetDate?: string;
      contractMode?: 'all_agree' | 'controlled_percentage';
      memberDailyPercentLimits?: Record<string, number>;
    }
  ): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex((v) => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];
    if (v.creatorId !== creatorId) {
      return { success: false, message: 'Only the contract creator can modify settings or limits.' };
    }
    if (updates.title && updates.title.trim()) v.title = updates.title.trim();
    if (updates.targetCfa && updates.targetCfa >= 500) {
      v.targetCfa = Math.round(updates.targetCfa);
      v.targetSparks = Math.round(updates.targetCfa / 500);
    }
    if (updates.targetDate) v.targetDate = updates.targetDate;
    if (updates.contractMode) v.contractMode = updates.contractMode;
    if (updates.memberDailyPercentLimits) {
      const cleaned: Record<string, number> = {};
      for (const [uid, pct] of Object.entries(updates.memberDailyPercentLimits)) {
        cleaned[uid] = Math.max(0, Math.min(100, Number(pct) || 0));
      }
      v.memberDailyPercentLimits = { ...(v.memberDailyPercentLimits || {}), ...cleaned };
    }
    list[idx] = v;
    this.setJointSavingsVaults(list);
    return { success: true, message: 'Contract settings updated!' };
  }

  withdrawControlledJointSavings(
    user: UserProfile,
    vaultId: string,
    cfaAmount: number,
    reason: string
  ): { success: boolean; message: string } {
    const list = this.getJointSavingsVaults();
    const idx = list.findIndex((v) => v.id === vaultId);
    if (idx < 0) return { success: false, message: 'Joint savings vault not found.' };
    const v = list[idx];

    const amt = Math.round(cfaAmount);
    if (!amt || amt <= 0) {
      return { success: false, message: 'Enter a valid withdrawal amount.' };
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { success: false, message: 'Please state a mandatory reason for this withdrawal.' };
    }

    const totalBalance = this.getJointVaultTotalCfa(v);
    if (totalBalance <= 0) {
      return { success: false, message: 'Joint vault balance is currently 0.' };
    }
    if (amt > totalBalance) {
      return {
        success: false,
        message: `Requested amount exceeds joint vault balance (${totalBalance.toLocaleString()} CFA).`
      };
    }

    const isCreator = user.id === v.creatorId;
    if (!isCreator) {
      const remainingDaily = this.getMemberRemainingDailyAllowanceCfa(v, user.id);
      const pct = v.memberDailyPercentLimits?.[user.id] ?? 0;
      if (pct <= 0) {
        return { success: false, message: 'Your daily withdrawal limit is currently 0%.' };
      }
      if (amt > remainingDaily) {
        return {
          success: false,
          message: `Daily limit (${pct}%): you can withdraw up to ${remainingDaily.toLocaleString()} CFA today.`
        };
      }
    }

    const map = {
      ...(v.contributionsByUserCfa || {
        [v.creatorId]: (v.creatorContributedSparks || 0) * 500,
        [v.partnerId]: (v.partnerContributedSparks || 0) * 500
      })
    };
    const keys = Object.keys(map).filter((k) => (map[k] || 0) > 0);
    let remainingToDeduct = amt;
    keys.forEach((k, i) => {
      if (remainingToDeduct <= 0) return;
      if (i === keys.length - 1) {
        const take = Math.min(map[k] || 0, remainingToDeduct);
        map[k] = Math.max(0, (map[k] || 0) - take);
        remainingToDeduct -= take;
      } else {
        const share = Math.min(map[k] || 0, Math.round(((map[k] || 0) / totalBalance) * amt));
        map[k] = Math.max(0, (map[k] || 0) - share);
        remainingToDeduct -= share;
      }
    });
    if (remainingToDeduct > 0) {
      for (const k of keys) {
        if (remainingToDeduct <= 0) break;
        const avail = map[k] || 0;
        const take = Math.min(avail, remainingToDeduct);
        map[k] = avail - take;
        remainingToDeduct -= take;
      }
    }

    const now = new Date().toISOString();
    v.contributionsByUserCfa = map;
    v.creatorContributedSparks = Math.round((map[v.creatorId] || 0) / 500);
    v.partnerContributedSparks = Math.round((map[v.partnerId] || 0) / 500);
    const jTx: JointSavingsTransaction = {
      id: `js_wth_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      vaultId: v.id,
      userId: user.id,
      userName: user.fullName || user.displayName,
      type: 'withdrawal',
      cfaAmount: amt,
      reason: cleanReason,
      createdAt: now
    };
    v.transactions = [jTx, ...(v.transactions || [])];
    list[idx] = v;
    this.setJointSavingsVaults(list);

    this.addTransaction({
      id: `tx_jsav_ctrl_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'SAVINGS_WITHDRAWAL',
      sparks: Math.round(amt / 500),
      cfaAmount: amt,
      reference: `JSAV-C-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Joint Savings ("${v.title}"): ${cleanReason}`,
      createdAt: now
    });

    if (!isCreator) {
      this.addNotification({
        id: `notif_jsav_ctrl_${Date.now()}`,
        userId: v.creatorId,
        title: `💸 Joint Savings Withdrawal (${v.title})`,
        message: `${user.fullName || user.displayName} withdrew ${amt.toLocaleString()} CFA. Reason: "${cleanReason}"`,
        type: 'wallet_update',
        relatedId: v.id,
        read: false,
        createdAt: now
      });
    }

    return {
      success: true,
      message: `${amt.toLocaleString()} CFA withdrawn to your wallet (${cleanReason}).`
    };
  }

  // ======================== 5B. SCHEDULED ALLOWANCE GIFTS ========================
  getAllowanceGifts(): ScheduledAllowanceGift[] {
    return this.getItem<ScheduledAllowanceGift[]>(STORAGE_KEYS.SCHEDULED_ALLOWANCES, []);
  }

  setAllowanceGifts(list: ScheduledAllowanceGift[]): void {
    this.setItem(STORAGE_KEYS.SCHEDULED_ALLOWANCES, list);
  }

  computeAllowanceStatus(gift: ScheduledAllowanceGift): {
    remainingPoolCfa: number;
    periodsElapsed: number;
    entitledTotalCfa: number;
    withdrawableNowCfa: number;
    nextDueAt: string | null;
  } {
    const remainingPoolCfa = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    if (gift.status !== 'active' || remainingPoolCfa <= 0) {
      return {
        remainingPoolCfa,
        periodsElapsed: 0,
        entitledTotalCfa: gift.withdrawnCfa,
        withdrawableNowCfa: 0,
        nextDueAt: null
      };
    }

    const createdMs = new Date(gift.createdAt).getTime();
    const nowMs = Date.now();

    if (gift.scheduleType === 'target_date') {
      const targetMs = gift.releaseDate ? new Date(`${gift.releaseDate}T00:00:00`).getTime() : createdMs;
      const isDue = nowMs >= targetMs;
      return {
        remainingPoolCfa,
        periodsElapsed: isDue ? 1 : 0,
        entitledTotalCfa: isDue ? gift.totalCfa - gift.reclaimedCfa : gift.withdrawnCfa,
        withdrawableNowCfa: isDue ? remainingPoolCfa : 0,
        nextDueAt: isDue ? null : (gift.releaseDate || null)
      };
    }

    const periodMs = gift.scheduleType === 'hourly' ? 3600 * 1000 : 24 * 3600 * 1000;
    const periodsElapsed = Math.max(1, Math.floor((nowMs - createdMs) / periodMs) + 1);
    const capCfa = gift.totalCfa - gift.reclaimedCfa;
    const entitledTotalCfa = Math.min(capCfa, periodsElapsed * Math.max(1, gift.allowancePerPeriodCfa));
    const withdrawableNowCfa = Math.min(remainingPoolCfa, Math.max(0, entitledTotalCfa - gift.withdrawnCfa));
    const nextPeriodMs = createdMs + periodsElapsed * periodMs;

    return {
      remainingPoolCfa,
      periodsElapsed,
      entitledTotalCfa,
      withdrawableNowCfa,
      nextDueAt: entitledTotalCfa < capCfa ? new Date(nextPeriodMs).toISOString() : null
    };
  }

  checkAndNotifyDueAllowances(userId: string): void {
    const list = this.getAllowanceGifts();
    let changed = false;
    const now = new Date().toISOString();

    const updated = list.map(g => {
      if (g.recipientId !== userId || g.status !== 'active' || g.notificationsMutedByRecipient) return g;
      const info = this.computeAllowanceStatus(g);
      if (info.withdrawableNowCfa > 0 && info.periodsElapsed > (g.lastDueNotifiedPeriod || 0)) {
        changed = true;
        this.addNotification({
          id: `notif_alw_due_${Date.now()}_${g.id}`,
          userId: g.recipientId,
          title: '🎁 Allowance Ready to Withdraw!',
          message: `${g.gifterName}'s allowance has ${info.withdrawableNowCfa.toLocaleString()} CFA ready for you to withdraw.`,
          type: 'allowance_due',
          relatedId: g.id,
          read: false,
          createdAt: now
        });
        return { ...g, lastDueNotifiedPeriod: info.periodsElapsed };
      }
      return g;
    });

    if (changed) this.setAllowanceGifts(updated);
  }

  createAllowanceGift(params: {
    gifter: UserProfile;
    recipient: UserProfile;
    totalCfa: number;
    scheduleType: AllowanceScheduleType;
    allowancePerPeriodCfa: number;
    releaseDate?: string;
    note?: string;
  }): { success: boolean; message: string; gift?: ScheduledAllowanceGift } {
    if (params.gifter.id === params.recipient.id) {
      return { success: false, message: 'You cannot send an allowance to yourself.' };
    }
    const total = Math.round(params.totalCfa);
    if (total < 500) {
      return { success: false, message: 'Minimum total gift amount is 500 CFA.' };
    }
    if (this.calculateAvailableBalanceCfa(params.gifter.id) < total) {
      return { success: false, message: 'Insufficient available balance in your wallet.' };
    }
    if (params.scheduleType !== 'target_date' && params.allowancePerPeriodCfa <= 0) {
      return { success: false, message: 'Set a valid withdrawal limit per period.' };
    }
    if (params.scheduleType === 'target_date' && !params.releaseDate) {
      return { success: false, message: 'Please pick a release date.' };
    }

    const now = new Date().toISOString();
    const gift: ScheduledAllowanceGift = {
      id: `alw_${Date.now()}`,
      gifterId: params.gifter.id,
      gifterName: params.gifter.displayName,
      recipientId: params.recipient.id,
      recipientName: params.recipient.displayName,
      recipientWalletId: params.recipient.walletId,
      totalCfa: total,
      withdrawnCfa: 0,
      reclaimedCfa: 0,
      scheduleType: params.scheduleType,
      allowancePerPeriodCfa: params.scheduleType === 'target_date' ? total : Math.round(params.allowancePerPeriodCfa),
      releaseDate: params.releaseDate,
      status: 'active',
      notificationsMutedByRecipient: false,
      lastDueNotifiedPeriod: 1,
      overLimitRequests: [],
      note: params.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };

    const all = this.getAllowanceGifts();
    this.setAllowanceGifts([gift, ...all]);

    // Hold funds from gifter wallet
    this.addTransaction({
      id: `tx_alw_hold_${Date.now()}`,
      walletId: params.gifter.walletId,
      userId: params.gifter.id,
      transactionType: 'ESCROW_HOLD',
      sparks: Math.round(total / 500),
      cfaAmount: total,
      receiverId: params.recipient.id,
      receiverWalletId: params.recipient.walletId,
      reference: `ALW-${Date.now().toString().slice(-6)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Scheduled Allowance to ${params.recipient.displayName} (${params.scheduleType})`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_alw_new_${Date.now()}`,
      userId: params.recipient.id,
      title: '🎁 Scheduled Allowance Gift Received!',
      message: `${params.gifter.displayName} set up a ${total.toLocaleString()} CFA allowance for you (${
        params.scheduleType === 'hourly'
          ? `${gift.allowancePerPeriodCfa.toLocaleString()} CFA/hr`
          : params.scheduleType === 'daily'
          ? `${gift.allowancePerPeriodCfa.toLocaleString()} CFA/day`
          : `Full on ${params.releaseDate}`
      }).`,
      type: 'allowance_due',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Scheduled ${total.toLocaleString()} CFA allowance sent to ${params.recipient.displayName}!`, gift };
  }

  withdrawAllowance(giftId: string, recipient: UserProfile, amountCfa?: number): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.recipientId === recipient.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    if (gift.status !== 'active') return { success: false, message: `Allowance is currently ${gift.status}.` };

    const info = this.computeAllowanceStatus(gift);
    if (info.withdrawableNowCfa <= 0) {
      return { success: false, message: 'No due allowance available to withdraw right now.' };
    }

    const take = amountCfa && amountCfa > 0 ? Math.min(info.withdrawableNowCfa, Math.round(amountCfa)) : info.withdrawableNowCfa;
    const now = new Date().toISOString();
    gift.withdrawnCfa += take;
    const left = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    if (left === 0) gift.status = 'completed';
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addTransaction({
      id: `tx_alw_rel_${Date.now()}`,
      walletId: recipient.walletId,
      userId: recipient.id,
      transactionType: 'ESCROW_RELEASE',
      sparks: Math.round(take / 500),
      cfaAmount: take,
      senderId: gift.gifterId,
      reference: `ALW-WTH-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Allowance withdrawal from ${gift.gifterName}`,
      createdAt: now
    });

    return { success: true, message: `Withdrew ${take.toLocaleString()} CFA to your main wallet!` };
  }

  requestOverLimitAllowance(giftId: string, recipient: UserProfile, requestedCfa: number, reason?: string): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.recipientId === recipient.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    const remainingPool = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    const reqAmt = Math.min(remainingPool, Math.round(requestedCfa));
    if (reqAmt <= 0) return { success: false, message: 'Enter a valid amount.' };

    const now = new Date().toISOString();
    const req: AllowanceOverLimitRequest = {
      id: `alw_req_${Date.now()}`,
      requestedCfa: reqAmt,
      reason: reason?.trim() || undefined,
      status: 'pending',
      createdAt: now
    };
    gift.overLimitRequests = [req, ...(gift.overLimitRequests || [])];
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addNotification({
      id: `notif_alw_req_${Date.now()}`,
      userId: gift.gifterId,
      title: '🔔 Extra Withdrawal Approval Needed',
      message: `${recipient.displayName} requested ${reqAmt.toLocaleString()} CFA from their allowance (${reason || 'Extra funds needed'}).`,
      type: 'allowance_request',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Sent request for ${reqAmt.toLocaleString()} CFA to ${gift.gifterName}.` };
  }

  resolveOverLimitRequest(
    giftId: string,
    requestId: string,
    gifter: UserProfile,
    decision: 'full' | 'partial' | 'reject',
    partialCfa?: number
  ): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.gifterId === gifter.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    const reqIdx = gift.overLimitRequests.findIndex(r => r.id === requestId && r.status === 'pending');
    if (reqIdx < 0) return { success: false, message: 'Pending request not found.' };

    const req = gift.overLimitRequests[reqIdx];
    const now = new Date().toISOString();
    const remainingPool = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);

    if (decision === 'reject') {
      req.status = 'rejected';
      req.approvedCfa = 0;
      req.resolvedAt = now;
      gift.overLimitRequests[reqIdx] = req;
      gift.updatedAt = now;
      list[idx] = gift;
      this.setAllowanceGifts(list);
      this.addNotification({
        id: `notif_alw_rej_${Date.now()}`,
        userId: gift.recipientId,
        title: 'Extra Allowance Request Declined',
        message: `${gifter.displayName} declined your request for ${req.requestedCfa.toLocaleString()} CFA.`,
        type: 'allowance_due',
        relatedId: gift.id,
        read: false,
        createdAt: now
      });
      return { success: true, message: 'Request declined.' };
    }

    const desired = decision === 'full' ? req.requestedCfa : Math.round(partialCfa || 0);
    const payout = Math.min(remainingPool, Math.max(0, desired));
    if (payout <= 0) return { success: false, message: 'Enter a valid partial approval amount.' };

    req.status = decision === 'full' ? 'approved_full' : 'approved_partial';
    req.approvedCfa = payout;
    req.resolvedAt = now;
    gift.overLimitRequests[reqIdx] = req;
    gift.withdrawnCfa += payout;
    if (gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa <= 0) {
      gift.status = 'completed';
    }
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addTransaction({
      id: `tx_alw_ovl_${Date.now()}`,
      walletId: gift.recipientWalletId,
      userId: gift.recipientId,
      transactionType: 'ESCROW_RELEASE',
      sparks: Math.round(payout / 500),
      cfaAmount: payout,
      senderId: gifter.id,
      reference: `ALW-OVR-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Approved extra allowance from ${gifter.displayName}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_alw_ok_${Date.now()}`,
      userId: gift.recipientId,
      title: '✅ Extra Allowance Approved!',
      message: `${gifter.displayName} approved ${payout.toLocaleString()} CFA and sent it to your wallet.`,
      type: 'allowance_due',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Approved and released ${payout.toLocaleString()} CFA to ${gift.recipientName}!` };
  }

  toggleAllowancePause(giftId: string, gifterId: string): { success: boolean; status?: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.gifterId === gifterId);
    if (idx < 0) return { success: false };
    const gift = list[idx];
    if (gift.status === 'completed' || gift.status === 'reclaimed') return { success: false };
    gift.status = gift.status === 'paused' ? 'active' : 'paused';
    gift.updatedAt = new Date().toISOString();
    list[idx] = gift;
    this.setAllowanceGifts(list);
    return { success: true, status: gift.status };
  }

  reclaimAllowanceRemaining(giftId: string, gifter: UserProfile): { success: boolean; message: string } {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.gifterId === gifter.id);
    if (idx < 0) return { success: false, message: 'Allowance not found.' };
    const gift = list[idx];
    const remaining = Math.max(0, gift.totalCfa - gift.withdrawnCfa - gift.reclaimedCfa);
    if (remaining <= 0) return { success: false, message: 'No remaining funds left to reclaim.' };

    const now = new Date().toISOString();
    gift.reclaimedCfa += remaining;
    gift.status = 'reclaimed';
    gift.updatedAt = now;
    list[idx] = gift;
    this.setAllowanceGifts(list);

    this.addTransaction({
      id: `tx_alw_rec_${Date.now()}`,
      walletId: gifter.walletId,
      userId: gifter.id,
      transactionType: 'REFUND',
      sparks: Math.round(remaining / 500),
      cfaAmount: remaining,
      reference: `ALW-REC-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Reclaimed remaining ${remaining.toLocaleString()} CFA from ${gift.recipientName}'s allowance`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_alw_rec_${Date.now()}`,
      userId: gift.recipientId,
      title: 'Allowance Reclaimed',
      message: `${gifter.displayName} reclaimed the remaining ${remaining.toLocaleString()} CFA from your scheduled allowance.`,
      type: 'allowance_due',
      relatedId: gift.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Returned ${remaining.toLocaleString()} CFA back to your main wallet!` };
  }

  toggleAllowanceNotificationMute(giftId: string, recipientId: string): boolean {
    const list = this.getAllowanceGifts();
    const idx = list.findIndex(g => g.id === giftId && g.recipientId === recipientId);
    if (idx < 0) return false;
    const next = !list[idx].notificationsMutedByRecipient;
    list[idx].notificationsMutedByRecipient = next;
    list[idx].updatedAt = new Date().toISOString();
    this.setAllowanceGifts(list);
    return next;
  }

  // ======================== 6. KYC VERIFICATION ========================
  getKYCSubmissions(): KYCSubmission[] {
    return this.getItem<KYCSubmission[]>(STORAGE_KEYS.KYC_SUBMISSIONS, [
      {
        id: 'kyc_seed_pending',
        userId: 'usr_kevin_buea',
        userName: 'Kevin Moki',
        documentType: 'national_id',
        frontPhotoUrl: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=500&auto=format&fit=crop&q=80',
        backPhotoUrl: 'https://images.unsplash.com/photo-1554224154-26032ffc0d07?w=500&auto=format&fit=crop&q=80',
        selfieWithDocUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=500&auto=format&fit=crop&q=80',
        status: 'pending',
        submittedAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString()
      }
    ]);
  }

  submitKYC(sub: KYCSubmission): void {
    const all = this.getKYCSubmissions().filter(k => k.userId !== sub.userId || k.status !== 'pending');
    all.unshift(sub);
    this.setItem(STORAGE_KEYS.KYC_SUBMISSIONS, all);

    const users = this.getUsers().map(u => u.id === sub.userId ? { ...u, kycStatus: 'pending' as const } : u);
    this.setItem(STORAGE_KEYS.USERS, users);
    const curr = this.getCurrentUser();
    if (curr.id === sub.userId) this.setCurrentUser({ ...curr, kycStatus: 'pending' });

    this.notifyAdminsAndApprovers('🪪 New KYC ID Submission', `${sub.userName} uploaded 3 ID verification photos for review.`, sub.id);
  }

  reviewKYC(subId: string, approved: boolean, reviewerName: string, reason?: string): void {
    const list = this.getKYCSubmissions();
    const idx = list.findIndex(k => k.id === subId);
    if (idx < 0) return;
    const sub = list[idx];
    const now = new Date().toISOString();
    sub.status = approved ? 'approved' : 'rejected';
    sub.reviewedAt = now;
    sub.reviewedBy = reviewerName;
    if (!approved && reason) sub.rejectionReason = reason;
    list[idx] = sub;
    this.setItem(STORAGE_KEYS.KYC_SUBMISSIONS, list);

    const users = this.getUsers().map(u => {
      if (u.id !== sub.userId) return u;
      return {
        ...u,
        isVerified: approved ? true : u.isVerified,
        kycStatus: approved ? ('approved' as const) : ('rejected' as const),
        kycBadgeTier: approved ? (this.hasVipAccess(u) ? ('gold' as const) : ('blue' as const)) : u.kycBadgeTier
      };
    });
    this.setItem(STORAGE_KEYS.USERS, users);

    const curr = this.getCurrentUser();
    if (curr.id === sub.userId) {
      this.setCurrentUser({
        ...curr,
        isVerified: approved ? true : curr.isVerified,
        kycStatus: approved ? 'approved' : 'rejected',
        kycBadgeTier: approved ? (this.hasVipAccess(curr) ? 'gold' : 'blue') : curr.kycBadgeTier
      });
    }

    this.addAuditLog({
      id: `log_kyc_${Date.now()}`,
      adminId: 'admin',
      adminName: reviewerName,
      action: approved ? 'APPROVE_KYC' : 'REJECT_KYC',
      targetType: 'kyc',
      targetId: subId,
      reason: approved ? `Approved KYC for ${sub.userName}` : `Rejected KYC: ${reason || 'Blurry document'}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_kyc_${Date.now()}`,
      userId: sub.userId,
      title: approved ? '✅ ID Verification Approved!' : '❌ ID Verification Rejected',
      message: approved
        ? 'Your Verified Badge is active! You can now create Social Pages and withdraw over 15,000 CFA/day.'
        : `Your KYC photos were rejected (${reason || 'Unclear photo'}). Please re-upload.`,
      type: 'kyc_status',
      relatedId: sub.id,
      read: false,
      createdAt: now
    });
  }

  // ======================== 7. LIFESTYLE, MOMENTS & SOCIAL PAGES ========================
  getFollowedUserIds(userId: string): string[] {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.USER_FOLLOWS, {
      usr_me_brandon: ['usr_sarah_bamenda', 'usr_chloe_yaounde']
    });
    return map[userId] || [];
  }

  toggleFollowUser(followerId: string, targetUserId: string): boolean {
    const map = this.getItem<Record<string, string[]>>(STORAGE_KEYS.USER_FOLLOWS, {
      usr_me_brandon: ['usr_sarah_bamenda', 'usr_chloe_yaounde']
    });
    const list = map[followerId] || [];
    const exists = list.includes(targetUserId);
    map[followerId] = exists ? list.filter(id => id !== targetUserId) : [...list, targetUserId];
    this.setItem(STORAGE_KEYS.USER_FOLLOWS, map);
    return !exists;
  }

  getLifestylePosts(): LifestylePost[] {
    return this.getItem<LifestylePost[]>(STORAGE_KEYS.LIFESTYLE_POSTS, [
      {
        id: 'life_1',
        authorId: 'usr_sarah_bamenda',
        authorName: 'Sarah',
        authorUsername: 'sarah',
        authorPhoto: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&auto=format&fit=crop&q=80',
        caption: 'Evening rehearsal in Up Station before Friday acoustic night.',
        mediaUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop&q=80',
        signedToken: 'sig_99182_exp_24h',
        town: 'Bamenda',
        likedBy: ['usr_me_brandon'],
        comments: [
          {
            id: 'lcmt_seed_1',
            postId: 'life_1',
            authorId: 'usr_chloe_yaounde',
            authorName: 'Chloe',
            authorUsername: 'chloe',
            authorPhoto: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
            text: 'Cannot wait for Friday night! Your acoustic set is always magic.',
            createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString()
          }
        ],
        shareCount: 1,
        createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString()
      }
    ]);
  }

  setLifestylePosts(posts: LifestylePost[]): void {
    this.setItem(STORAGE_KEYS.LIFESTYLE_POSTS, posts);
  }

  addLifestyleComment(postId: string, comment: LifestylePostComment): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) =>
      p.id === postId
        ? { ...p, comments: [...(p.comments || []), comment] }
        : p
    );
    this.setLifestylePosts(posts);
    return posts;
  }

  deleteLifestyleComment(postId: string, commentId: string, requesterId: string): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        comments: (p.comments || []).filter(
          (c) => !(c.id === commentId && c.authorId === requesterId)
        )
      };
    });
    this.setLifestylePosts(posts);
    return posts;
  }

  addLifestyleCommentReply(
    postId: string,
    commentId: string,
    reply: LifestyleCommentReply
  ): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        comments: (p.comments || []).map((c) =>
          c.id === commentId
            ? { ...c, replies: [...(c.replies || []), reply] }
            : c
        )
      };
    });
    this.setLifestylePosts(posts);
    return posts;
  }

  deleteLifestyleCommentReply(
    postId: string,
    commentId: string,
    replyId: string,
    requesterId: string
  ): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) => {
      if (p.id !== postId) return p;
      return {
        ...p,
        comments: (p.comments || []).map((c) => {
          if (c.id !== commentId) return c;
          return {
            ...c,
            replies: (c.replies || []).filter(
              (r) => !(r.id === replyId && r.authorId === requesterId)
            )
          };
        })
      };
    });
    this.setLifestylePosts(posts);
    return posts;
  }

  incrementLifestyleShareCount(postId: string): LifestylePost[] {
    const posts = this.getLifestylePosts().map((p) =>
      p.id === postId ? { ...p, shareCount: (p.shareCount || 0) + 1 } : p
    );
    this.setLifestylePosts(posts);
    return posts;
  }

  getLifestylePublicVisibilityPref(userId: string): boolean {
    const prefs = this.getItem<Record<string, boolean>>(STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS, {});
    return Boolean(prefs[userId]);
  }

  setLifestylePublicVisibilityPref(userId: string, isPublic: boolean): void {
    const prefs = this.getItem<Record<string, boolean>>(STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS, {});
    prefs[userId] = isPublic;
    this.setItem(STORAGE_KEYS.LIFESTYLE_VISIBILITY_PREFS, prefs);
  }

  getMoments(): MomentStory[] {
    const now = Date.now();
    const list = this.getItem<MomentStory[]>(STORAGE_KEYS.MOMENTS, [
      {
        id: 'mom_1',
        userId: 'usr_chloe_yaounde',
        userName: 'Chloe',
        userPhoto: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
        mediaUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=700&auto=format&fit=crop&q=80',
        caption: 'Morning espresso in Bastos ☕',
        viewedBy: [],
        createdAt: new Date(now - 2 * 3600 * 1000).toISOString(),
        expiresAt: new Date(now + 22 * 3600 * 1000).toISOString()
      }
    ]);
    return list.filter(m => new Date(m.expiresAt).getTime() > now);
  }

  setMoments(moments: MomentStory[]): void {
    this.setItem(STORAGE_KEYS.MOMENTS, moments);
  }

  getSocialPages(): SocialPage[] {
    return this.getItem<SocialPage[]>(STORAGE_KEYS.SOCIAL_PAGES, [
      {
        id: 'page_spice',
        ownerId: 'usr_junior_douala',
        ownerName: 'Junior',
        hideOwnerIdentity: true,
        name: 'Spice Lounge Bonapriso',
        handle: 'spicelounge_dla',
        category: 'Restaurant & Nightlife',
        bio: 'Curated Afro-fusion dining, weekend live music & private social tables in Douala.',
        town: 'Douala',
        avatarUrl: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&auto=format&fit=crop&q=80',
        coverUrl: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=900&auto=format&fit=crop&q=80',
        isVerified: true,
        followerIds: ['usr_me_brandon', 'usr_sarah_bamenda'],
        createdAt: new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString()
      }
    ]);
  }

  setSocialPages(pages: SocialPage[]): void {
    this.setItem(STORAGE_KEYS.SOCIAL_PAGES, pages);
  }

  setSocialPageStatus(
    pageId: string,
    status: 'active' | 'suspended' | 'banned',
    adminUser: UserProfile,
    reason?: string
  ): void {
    const pages = this.getSocialPages();
    const target = pages.find((p) => p.id === pageId);
    const now = new Date().toISOString();
    const updated = pages.map((p) =>
      p.id === pageId
        ? {
            ...p,
            status,
            suspensionReason: status === 'active' ? undefined : reason || p.suspensionReason,
            suspendedAt: status === 'active' ? undefined : p.suspendedAt || now
          }
        : p
    );
    this.setSocialPages(updated);
    this.addAuditLog({
      id: `log_pg_stat_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: `SET_PAGE_${status.toUpperCase()}`,
      targetType: 'social_page',
      targetId: pageId,
      reason: reason || `Social page status set to ${status}`,
      createdAt: now
    });
    if (target) {
      this.addNotification({
        id: `notif_pg_stat_${Date.now()}`,
        userId: target.ownerId,
        title: status === 'active' ? '✅ Social Page Reinstated' : `⚠️ Social Page ${status.toUpperCase()}`,
        message:
          status === 'active'
            ? `Your Social Page "${target.name}" has been reinstated by Admin.`
            : `Your Social Page "${target.name}" status was updated to ${status}: ${reason || 'Admin action'}.`,
        type: 'admin_alert',
        relatedId: pageId,
        read: false,
        createdAt: now
      });
    }
  }

  getPageChatThreads(): PageChatThread[] {
    return this.getItem<PageChatThread[]>(STORAGE_KEYS.PAGE_CHATS, []);
  }

  setPageChatThreads(threads: PageChatThread[]): void {
    this.setItem(STORAGE_KEYS.PAGE_CHATS, threads);
  }

  getPageChatMessages(threadId: string): PageChatMessage[] {
    return this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, []).filter(m => m.threadId === threadId);
  }

  addPageChatMessage(msg: PageChatMessage): void {
    const all = this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, []);
    all.push(msg);
    this.setItem(STORAGE_KEYS.PAGE_CHAT_MESSAGES, all);
  }

  deletePageChatMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<PageChatMessage[]>(STORAGE_KEYS.PAGE_CHAT_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    const remaining = all.filter(m => m.id !== messageId);
    this.setItem(STORAGE_KEYS.PAGE_CHAT_MESSAGES, remaining);
    const threadMsgs = remaining.filter(m => m.threadId === target.threadId);
    const latest = threadMsgs[threadMsgs.length - 1];
    const threads = this.getPageChatThreads().map(t =>
      t.id === target.threadId
        ? {
            ...t,
            lastMessageText: latest ? latest.text : 'Message deleted',
            lastMessageAt: latest ? latest.createdAt : t.lastMessageAt
          }
        : t
    );
    this.setPageChatThreads(threads);
    return true;
  }

  // ======================== 8. JOBS & WORKER SERVICES ========================
  getJobs(): JobListing[] {
    return this.getItem<JobListing[]>(STORAGE_KEYS.JOBS, [
      {
        id: 'job_1',
        ownerId: 'usr_junior_douala',
        ownerName: 'Junior',
        ownerPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
        title: 'UI/UX Mobile Designer (Contract)',
        description: 'Looking for an experienced Figma designer in Douala or remote to redesign our merchant portal.',
        salaryBudgetText: '150,000 - 250,000 CFA',
        town: 'Douala',
        category: 'Tech & Design',
        status: 'active',
        favoritedBy: [],
        applicantIds: [],
        createdAt: new Date(Date.now() - 20 * 3600 * 1000).toISOString()
      }
    ]);
  }

  setJobs(jobs: JobListing[]): void {
    this.setItem(STORAGE_KEYS.JOBS, jobs);
  }

  getWorkerServices(): WorkerServiceProfile[] {
    return this.getItem<WorkerServiceProfile[]>(STORAGE_KEYS.WORKER_SERVICES, [
      {
        id: 'svc_1',
        workerId: 'usr_chloe_yaounde',
        workerName: 'Chloe',
        workerPhoto: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
        jobTitle: 'Event & Portrait Photographer',
        description: 'High-resolution portraits, weddings, and lifestyle shoots across Yaoundé with same-week editing.',
        skills: ['Portrait Photography', 'Lightroom', 'Event Coverage'],
        pricingMode: 'fixed',
        priceSparks: 40,
        town: 'Yaoundé',
        portfolioPhotos: [
          'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600&auto=format&fit=crop&q=80',
          'https://images.unsplash.com/photo-1520854221256-17451cc331bf?w=600&auto=format&fit=crop&q=80'
        ],
        portfolioVideos: [],
        status: 'active',
        favoritedBy: [],
        createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString()
      }
    ]);
  }

  setWorkerServices(services: WorkerServiceProfile[]): void {
    this.setItem(STORAGE_KEYS.WORKER_SERVICES, services);
  }

  updateListingStatusWithAlerts(type: 'job' | 'service', listingId: string, status: 'active' | 'inactive' | 'taken'): void {
    if (type === 'job') {
      const jobs = this.getJobs();
      const target = jobs.find(j => j.id === listingId);
      if (!target) return;
      target.status = status;
      this.setJobs(jobs);
      if (status !== 'active') {
        target.favoritedBy.forEach(uid => {
          this.addNotification({
            id: `notif_fav_job_${Date.now()}_${uid}`,
            userId: uid,
            title: '📌 Saved Job Updated',
            message: `"${target.title}" was marked ${status} by the owner.`,
            type: 'saved_listing_alert',
            relatedId: target.id,
            read: false,
            createdAt: new Date().toISOString()
          });
        });
      }
    } else {
      const services = this.getWorkerServices();
      const target = services.find(s => s.id === listingId);
      if (!target) return;
      target.status = status;
      this.setWorkerServices(services);
      if (status !== 'active') {
        target.favoritedBy.forEach(uid => {
          this.addNotification({
            id: `notif_fav_svc_${Date.now()}_${uid}`,
            userId: uid,
            title: '📌 Saved Service Updated',
            message: `"${target.jobTitle}" was marked ${status}.`,
            type: 'saved_listing_alert',
            relatedId: target.id,
            read: false,
            createdAt: new Date().toISOString()
          });
        });
      }
    }
  }

  getJobInquiryThreads(): JobInquiryThread[] {
    return this.getItem<JobInquiryThread[]>(STORAGE_KEYS.JOB_INQUIRIES, []);
  }

  setJobInquiryThreads(threads: JobInquiryThread[]): void {
    this.setItem(STORAGE_KEYS.JOB_INQUIRIES, threads);
  }

  getJobInquiryMessages(threadId: string): JobInquiryMessage[] {
    return this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, []).filter(m => m.threadId === threadId);
  }

  addJobInquiryMessage(msg: JobInquiryMessage): void {
    const all = this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, []);
    all.push(msg);
    this.setItem(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, all);
  }

  deleteJobInquiryMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<JobInquiryMessage[]>(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    const remaining = all.filter(m => m.id !== messageId);
    this.setItem(STORAGE_KEYS.JOB_INQUIRY_MESSAGES, remaining);
    const threadMsgs = remaining.filter(m => m.threadId === target.threadId);
    const latest = threadMsgs[threadMsgs.length - 1];
    const threads = this.getJobInquiryThreads().map(t =>
      t.id === target.threadId
        ? {
            ...t,
            lastMessageText: latest
              ? latest.text ||
                (latest.isVoiceNote
                  ? '🎙️ Voice note'
                  : latest.imageUrl
                  ? '📷 Photo'
                  : '📎 Private Attachment')
              : 'Message deleted',
            lastMessageAt: latest ? latest.createdAt : t.lastMessageAt
          }
        : t
    );
    this.setJobInquiryThreads(threads);
    return true;
  }

  // ======================== 8B. SERVICE REVIEWS & PAGE JOB ALERTS ========================
  getServiceReviews(serviceId?: string): ServiceReview[] {
    const all = this.getItem<ServiceReview[]>(STORAGE_KEYS.SERVICE_REVIEWS, [
      {
        id: 'srev_seed_1',
        serviceId: 'svc_1',
        reviewerId: 'usr_sarah_bamenda',
        reviewerName: 'Sarah',
        reviewerPhoto: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=400&auto=format&fit=crop&q=80',
        rating: 5,
        comment: 'Super fast delivery and crisp studio portrait edits! Highly recommended in Yaoundé.',
        createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString()
      }
    ]);
    return serviceId ? all.filter(r => r.serviceId === serviceId) : all;
  }

  addServiceReview(review: ServiceReview): void {
    const all = this.getServiceReviews();
    const filtered = all.filter(r => !(r.serviceId === review.serviceId && r.reviewerId === review.reviewerId));
    filtered.unshift(review);
    this.setItem(STORAGE_KEYS.SERVICE_REVIEWS, filtered);
  }

  getServiceRatingSummary(serviceId: string): { average: number; count: number } {
    const list = this.getServiceReviews(serviceId);
    if (list.length === 0) return { average: 0, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return { average: Number((total / list.length).toFixed(1)), count: list.length };
  }

  getJobNotificationSubscriptions(userId?: string): JobNotificationSubscription[] {
    const all = this.getItem<JobNotificationSubscription[]>(STORAGE_KEYS.JOB_ALERT_SUBS, []);
    return userId ? all.filter(s => s.userId === userId) : all;
  }

  subscribeToPageJobAlerts(
    user: UserProfile,
    page: SocialPage,
    expertise: string,
    feeCfa: number
  ): { success: boolean; message: string; subscription?: JobNotificationSubscription } {
    const cleanFee = Math.max(0, Math.round(feeCfa));
    const existing = this.getJobNotificationSubscriptions(user.id).find(s => s.pageId === page.id && s.active);
    if (existing) {
      return { success: false, message: `You are already subscribed to job alerts from ${page.name}.` };
    }
    if (cleanFee > 0 && this.calculateAvailableBalanceCfa(user.id) < cleanFee) {
      return { success: false, message: `Insufficient balance (${cleanFee.toLocaleString()} CFA required).` };
    }

    const now = new Date().toISOString();
    const sub: JobNotificationSubscription = {
      id: `job_sub_${Date.now()}`,
      pageId: page.id,
      pageName: page.name,
      userId: user.id,
      expertise: expertise.trim() || 'All Expertise',
      feePaidCfa: cleanFee,
      active: true,
      createdAt: now
    };

    const all = this.getJobNotificationSubscriptions();
    all.unshift(sub);
    this.setItem(STORAGE_KEYS.JOB_ALERT_SUBS, all);

    if (cleanFee > 0) {
      this.addTransaction({
        id: `tx_jsub_out_${Date.now()}`,
        walletId: user.walletId,
        userId: user.id,
        transactionType: 'PAYMENT',
        sparks: Math.round(cleanFee / 500),
        cfaAmount: cleanFee,
        receiverId: page.ownerId,
        reference: `JALERT-${Date.now().toString().slice(-5)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Job alert subscription: ${page.name} (${sub.expertise})`,
        createdAt: now
      });
      const owner = this.getUsers().find(u => u.id === page.ownerId);
      if (owner) {
        this.addTransaction({
          id: `tx_jsub_in_${Date.now()}`,
          walletId: owner.walletId,
          userId: owner.id,
          transactionType: 'DEPOSIT',
          sparks: Math.round(cleanFee / 500),
          cfaAmount: cleanFee,
          senderId: user.id,
          reference: `JALERT-IN-${Date.now().toString().slice(-5)}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Paid job alert subscriber: ${user.displayName} (${sub.expertise})`,
          createdAt: now
        });
      }
    }

    return { success: true, message: `Subscribed to job alerts from ${page.name} for "${sub.expertise}"!`, subscription: sub };
  }

  triggerPageJobAlerts(job: JobListing): void {
    if (!job.pageId) return;
    const subs = this.getJobNotificationSubscriptions().filter(s => s.pageId === job.pageId && s.active);
    const jobText = `${job.title} ${job.category} ${job.description}`.toLowerCase();
    subs.forEach(s => {
      if (s.userId === job.ownerId) return;
      const exp = (s.expertise || '').toLowerCase().trim();
      const matches = !exp || exp === 'all' || exp === 'all expertise' || jobText.includes(exp);
      if (matches) {
        this.addNotification({
          id: `notif_pjob_${Date.now()}_${s.userId}`,
          userId: s.userId,
          title: `💼 New Job Alert from ${job.pageName || 'Page'}`,
          message: `"${job.title}" (${job.town}) matches your "${s.expertise}" alert.`,
          type: 'job_alert',
          relatedId: job.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    });
  }

  // ======================== 9. TRAVEL RIDE-SHARING ========================
  getTravelReviews(driverId?: string, rideId?: string): TravelReview[] {
    const all = this.getItem<TravelReview[]>(STORAGE_KEYS.TRAVEL_REVIEWS, [
      {
        id: 'trev_seed_1',
        rideId: 'ride_seed_junior_done_1',
        driverId: 'usr_junior_douala',
        reviewerId: 'usr_chloe_yaounde',
        reviewerName: 'Chloe Bella',
        reviewerPhoto: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&auto=format&fit=crop&q=80',
        rating: 5,
        comment: 'Smooth safe ride from Douala to Yaoundé, AC worked the whole way and arrived on time.',
        createdAt: '2026-11-22T12:00:00Z'
      }
    ]);
    return all.filter(r => {
      if (driverId && r.driverId !== driverId) return false;
      if (rideId && r.rideId !== rideId) return false;
      return true;
    });
  }

  addTravelReview(review: TravelReview): void {
    const all = this.getTravelReviews();
    const filtered = all.filter(r => !(r.rideId === review.rideId && r.reviewerId === review.reviewerId));
    filtered.unshift(review);
    this.setItem(STORAGE_KEYS.TRAVEL_REVIEWS, filtered);
  }

  getDriverRatingSummary(driverId: string): { average: number; count: number } {
    const list = this.getTravelReviews(driverId);
    if (list.length === 0) return { average: 0, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return { average: Number((total / list.length).toFixed(1)), count: list.length };
  }

  getPassengerRatings(passengerId?: string, rideId?: string): PassengerRating[] {
    const all = this.getItem<PassengerRating[]>(STORAGE_KEYS.PASSENGER_RATINGS, [
      {
        id: 'prat_seed_1',
        rideId: 'ride_seed_junior_done_1',
        driverId: 'usr_junior_douala',
        driverName: 'Junior Ebongue',
        driverPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format&fit=crop&q=80',
        passengerId: 'usr_chloe_yaounde',
        passengerName: 'Chloe Bella',
        rating: 5,
        comment: 'Punctual at pickup and respectful throughout the journey!',
        createdAt: '2026-11-22T12:15:00Z'
      }
    ]);
    return all.filter((r) => {
      if (passengerId && r.passengerId !== passengerId) return false;
      if (rideId && r.rideId !== rideId) return false;
      return true;
    });
  }

  addPassengerRating(rating: PassengerRating): void {
    const all = this.getPassengerRatings();
    const filtered = all.filter(
      (r) => !(r.rideId === rating.rideId && r.driverId === rating.driverId && r.passengerId === rating.passengerId)
    );
    filtered.unshift(rating);
    this.setItem(STORAGE_KEYS.PASSENGER_RATINGS, filtered);

    this.addNotification({
      id: `notif_prat_${Date.now()}`,
      userId: rating.passengerId,
      title: `⭐ Driver Rated You ${rating.rating}/5`,
      message: `${rating.driverName} rated your recent trip: "${rating.comment}"`,
      type: 'travel_update',
      relatedId: rating.rideId,
      read: false,
      createdAt: rating.createdAt
    });
  }

  getPassengerRatingSummary(passengerId: string): { average: number; count: number } {
    const list = this.getPassengerRatings(passengerId);
    if (list.length === 0) return { average: 0, count: 0 };
    const total = list.reduce((sum, r) => sum + r.rating, 0);
    return { average: Number((total / list.length).toFixed(1)), count: list.length };
  }

  getPassengerCompletedRideCount(passengerId: string): number {
    return this.getRideBookings().filter((b) => {
      if (b.passengerId !== passengerId || b.status === 'refunded' || b.status === 'cancelled' as any) return false;
      if (b.status === 'completed') return true;
      const escrowCfa = b.escrowCfa ?? b.escrowSparks * 500;
      const paidCfa = b.paidCfa ?? (b.paidSparks !== undefined ? b.paidSparks * 500 : 0);
      return escrowCfa > 0 && paidCfa >= escrowCfa;
    }).length;
  }

  getTravelRouteAlerts(userId?: string): TravelRouteAlertSubscription[] {
    const all = this.getItem<TravelRouteAlertSubscription[]>(STORAGE_KEYS.TRAVEL_ROUTE_ALERTS, []);
    return userId ? all.filter(a => a.userId === userId) : all;
  }

  subscribeTravelRouteAlert(
    user: UserProfile,
    fromTown: string,
    toTown: string,
    dates: string[]
  ): { success: boolean; message: string; alert?: TravelRouteAlertSubscription } {
    const feeCfa = 500;
    if (this.calculateAvailableBalanceCfa(user.id) < feeCfa) {
      return { success: false, message: 'You need 500 CFA available in your wallet to activate route notifications.' };
    }
    const cleanDates = Array.from(new Set(dates.map(d => d.trim()).filter(Boolean)));
    const now = new Date().toISOString();
    const alertObj: TravelRouteAlertSubscription = {
      id: `talert_${Date.now()}`,
      userId: user.id,
      fromTown,
      toTown,
      dates: cleanDates,
      feePaidCfa: feeCfa,
      active: true,
      createdAt: now
    };
    const all = this.getTravelRouteAlerts();
    all.unshift(alertObj);
    this.setItem(STORAGE_KEYS.TRAVEL_ROUTE_ALERTS, all);

    this.addTransaction({
      id: `tx_talert_${Date.now()}`,
      walletId: user.walletId,
      userId: user.id,
      transactionType: 'PAYMENT',
      sparks: 1,
      cfaAmount: feeCfa,
      reference: `RALERT-${Date.now().toString().slice(-5)}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Paid route alert: ${fromTown} → ${toTown}`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_talert_set_${Date.now()}`,
      userId: user.id,
      title: '🚗 Route Alert Activated',
      message: `We will notify you immediately when a ride is posted for ${fromTown} → ${toTown}${cleanDates.length > 0 ? ` on ${cleanDates.join(', ')}` : ''}.`,
      type: 'travel_route_alert',
      relatedId: alertObj.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: 'Route availability alert activated for 500 CFA!', alert: alertObj };
  }

  triggerMatchingTravelAlerts(ride: TravelRide): void {
    const alerts = this.getTravelRouteAlerts().filter(a => a.active);
    alerts.forEach(a => {
      if (a.userId === ride.driverId) return;
      const routeMatch = a.fromTown === ride.fromTown && a.toTown === ride.toTown;
      const dateMatch = a.dates.length === 0 || a.dates.includes(ride.departureDate);
      if (routeMatch && dateMatch) {
        this.addNotification({
          id: `notif_rmatch_${Date.now()}_${a.userId}`,
          userId: a.userId,
          title: `🚗 Ride Match: ${ride.fromTown} → ${ride.toTown}`,
          message: `${ride.driverName} just posted ${ride.availableSeats} seat(s) on ${ride.departureDate} at ${ride.departureTime}.`,
          type: 'travel_route_alert',
          relatedId: ride.id,
          read: false,
          createdAt: new Date().toISOString()
        });
      }
    });
  }

  getTravelRides(): TravelRide[] {
    return this.getItem<TravelRide[]>(STORAGE_KEYS.TRAVEL_RIDES, [
      {
        id: 'ride_seed_1',
        driverId: 'usr_me_brandon',
        driverName: 'Gabsa Brandon',
        driverPhoto: DEFAULT_USER.profilePicture,
        driverVerified: true,
        fromTown: 'Bamenda',
        toTown: 'Douala',
        departureDate: '2026-12-05',
        departureTime: '07:30',
        totalSeats: 4,
        availableSeats: 3,
        priceSparksPerSeat: 14,
        luggageAllowance: 'Medium Suitcase',
        plateNumber: 'NW 482 AA',
        vehiclePhotos: ['https://images.unsplash.com/photo-1549317661-bd82d8be0c2a?w=600&auto=format&fit=crop&q=80'],
        passengerInstructions: 'Meet at Commercial Avenue Total Station 15 minutes before departure.',
        status: 'scheduled',
        createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString()
      },
      {
        id: 'ride_seed_junior_open',
        driverId: 'usr_junior_douala',
        driverName: 'Junior Ebongue',
        driverPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format&fit=crop&q=80',
        driverVerified: true,
        fromTown: 'Douala',
        toTown: 'Yaoundé',
        departureDate: '2026-12-03',
        departureTime: '08:00',
        totalSeats: 4,
        availableSeats: 3,
        priceSparksPerSeat: 10,
        luggageAllowance: 'Medium Suitcase',
        plateNumber: 'LT 914 CK',
        vehiclePhotos: ['https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=600&auto=format&fit=crop&q=80'],
        passengerInstructions: 'AC SUV departing from Bonapriso Total Station.',
        status: 'scheduled',
        createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString()
      },
      {
        id: 'ride_seed_junior_done_1',
        driverId: 'usr_junior_douala',
        driverName: 'Junior Ebongue',
        driverPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format&fit=crop&q=80',
        driverVerified: true,
        fromTown: 'Douala',
        toTown: 'Yaoundé',
        departureDate: '2026-11-22',
        departureTime: '07:00',
        totalSeats: 4,
        availableSeats: 1,
        priceSparksPerSeat: 10,
        luggageAllowance: 'Medium Suitcase',
        plateNumber: 'LT 914 CK',
        vehiclePhotos: [],
        status: 'completed',
        startedAt: '2026-11-22T07:10:00Z',
        completedAt: '2026-11-22T10:55:00Z',
        createdAt: '2026-11-21T16:00:00Z'
      },
      {
        id: 'ride_seed_junior_done_2',
        driverId: 'usr_junior_douala',
        driverName: 'Junior Ebongue',
        driverPhoto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=800&auto=format&fit=crop&q=80',
        driverVerified: true,
        fromTown: 'Yaoundé',
        toTown: 'Buea',
        departureDate: '2026-11-26',
        departureTime: '09:00',
        totalSeats: 3,
        availableSeats: 0,
        priceSparksPerSeat: 12,
        luggageAllowance: 'Large Luggage',
        plateNumber: 'LT 914 CK',
        vehiclePhotos: [],
        status: 'completed',
        startedAt: '2026-11-26T09:05:00Z',
        completedAt: '2026-11-26T13:30:00Z',
        createdAt: '2026-11-25T14:20:00Z'
      }
    ]);
  }

  setTravelRides(rides: TravelRide[]): void {
    this.setItem(STORAGE_KEYS.TRAVEL_RIDES, rides);
  }

  getRideBookings(): RideBooking[] {
    return this.getItem<RideBooking[]>(STORAGE_KEYS.RIDE_BOOKINGS, [
      {
        id: 'bk_seed_done_1',
        rideId: 'ride_seed_junior_done_1',
        passengerId: 'usr_chloe_yaounde',
        passengerName: 'Chloe Bella',
        driverId: 'usr_junior_douala',
        seatsBooked: 1,
        escrowSparks: 10,
        paidSparks: 10,
        boardingCode: 'JNR8821A',
        boardingVerified: true,
        status: 'completed',
        boardedAt: '2026-11-22T07:10:00Z',
        completedAt: '2026-11-22T10:55:00Z',
        createdAt: '2026-11-21T18:00:00Z'
      },
      {
        id: 'bk_seed_done_2',
        rideId: 'ride_seed_junior_done_2',
        passengerId: 'usr_brenda_limbe',
        passengerName: 'Brenda Eyong',
        driverId: 'usr_junior_douala',
        seatsBooked: 2,
        escrowSparks: 24,
        paidSparks: 24,
        boardingCode: 'JNR4490B',
        boardingVerified: true,
        status: 'completed',
        boardedAt: '2026-11-26T09:05:00Z',
        completedAt: '2026-11-26T13:30:00Z',
        createdAt: '2026-11-25T15:10:00Z'
      }
    ]);
  }

  setRideBookings(bookings: RideBooking[]): void {
    this.setItem(STORAGE_KEYS.RIDE_BOOKINGS, bookings);
  }

  isRideCompleted(ride: TravelRide, allBookings?: RideBooking[]): boolean {
    if (ride.status === 'cancelled') return false;
    if (ride.status === 'completed') return true;
    const bookings = (allBookings || this.getRideBookings()).filter(
      b => b.rideId === ride.id && b.status !== 'refunded'
    );
    if (bookings.length === 0) return false;
    return bookings.every(b => (b.paidSparks ?? (b.status === 'completed' ? b.escrowSparks : 0)) >= b.escrowSparks);
  }

  getDriverCompletedRideCount(driverId: string): number {
    const rides = this.getTravelRides();
    const bookings = this.getRideBookings();
    return rides.filter(r => r.driverId === driverId && this.isRideCompleted(r, bookings)).length;
  }

  bookTravelRide(rideId: string, passenger: UserProfile, seats: number): { success: boolean; message: string; booking?: RideBooking } {
    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === rideId);
    if (rIdx < 0) return { success: false, message: 'Ride not found.' };
    const ride = rides[rIdx];
    if (ride.driverId === passenger.id) return { success: false, message: 'You cannot book your own ride.' };
    if (ride.status === 'completed' || ride.status === 'cancelled') {
      return { success: false, message: 'This ride is no longer open for booking.' };
    }
    if (ride.availableSeats < seats) return { success: false, message: `Only ${ride.availableSeats} seat(s) left.` };

    const priceCfaPerSeat = ride.priceCfaPerSeat ?? ride.priceSparksPerSeat * 500;
    const totalCfa = seats * priceCfaPerSeat;
    const totalSparks = Math.round(totalCfa / 500);
    if (this.calculateAvailableBalanceCfa(passenger.id) < totalCfa) {
      return { success: false, message: `Insufficient available balance (${totalCfa.toLocaleString()} CFA needed).` };
    }

    const code = Math.random().toString(36).substring(2, 10).toUpperCase();
    const now = new Date().toISOString();
    const booking: RideBooking = {
      id: `bk_${Date.now()}`,
      rideId: ride.id,
      passengerId: passenger.id,
      passengerName: passenger.displayName,
      driverId: ride.driverId,
      seatsBooked: seats,
      escrowSparks: totalSparks,
      escrowCfa: totalCfa,
      paidSparks: 0,
      paidCfa: 0,
      boardingCode: code,
      boardingVerified: false,
      status: 'escrow_held',
      createdAt: now
    };

    ride.availableSeats -= seats;
    rides[rIdx] = ride;
    this.setTravelRides(rides);

    const bookings = this.getRideBookings();
    bookings.unshift(booking);
    this.setRideBookings(bookings);

    this.addTransaction({
      id: `tx_ride_esc_${Date.now()}`,
      walletId: passenger.walletId,
      userId: passenger.id,
      transactionType: 'RIDE_ESCROW',
      sparks: totalSparks,
      cfaAmount: totalCfa,
      receiverId: ride.driverId,
      reference: `RIDE-${code}`,
      provider: 'INTERNAL',
      status: 'COMPLETED',
      note: `Ride seat escrow (${ride.fromTown} → ${ride.toTown})`,
      createdAt: now
    });

    this.addNotification({
      id: `notif_ride_bk_${Date.now()}`,
      userId: ride.driverId,
      title: '🚗 New Seat Reserved!',
      message: `${passenger.displayName} booked ${seats} seat(s) for ${ride.fromTown} → ${ride.toTown}.`,
      type: 'travel_update',
      relatedId: ride.id,
      read: false,
      createdAt: now
    });

    return { success: true, message: `Seat booked! Boarding Code: ${code}`, booking };
  }

  verifyBoardingCode(rideId: string, code: string): { success: boolean; message: string } {
    const clean = code.trim().toUpperCase();
    const bookings = this.getRideBookings();
    const idx = bookings.findIndex(
      b => b.rideId === rideId && b.boardingCode === clean && !b.boardingVerified && (b.status === 'escrow_held' || b.status === 'completed')
    );
    if (idx < 0) return { success: false, message: 'Invalid or already verified 8-character boarding code.' };

    const now = new Date().toISOString();
    const bk = bookings[idx];
    const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    let paidSoFarCfa = bk.paidCfa ?? (bk.paidSparks !== undefined ? bk.paidSparks * 500 : (bk.status === 'completed' ? escrowTotalCfa : 0));

    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === rideId);
    const ride = rIdx >= 0 ? rides[rIdx] : undefined;

    // Auto-release 30% upfront upon boarding when driver chose 30/70 split escrow
    let splitReleasedCfa = 0;
    if (ride?.escrowPlan === 'split_30_70' && paidSoFarCfa === 0 && escrowTotalCfa > 0) {
      splitReleasedCfa = Math.round(escrowTotalCfa * 0.3);
      paidSoFarCfa = splitReleasedCfa;
      bk.escrowCfa = escrowTotalCfa;
      bk.paidCfa = paidSoFarCfa;
      bk.paidSparks = Math.round(paidSoFarCfa / 500);
      const driver = this.getUsers().find(u => u.id === bk.driverId);
      if (driver) {
        this.addTransaction({
          id: `tx_ride_split30_${Date.now()}`,
          walletId: driver.walletId,
          userId: driver.id,
          transactionType: 'ESCROW_RELEASE',
          sparks: Math.round(splitReleasedCfa / 500),
          cfaAmount: splitReleasedCfa,
          senderId: bk.passengerId,
          reference: `BOARD30-${clean}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `30% boarding release (${ride.fromTown} → ${ride.toTown})`,
          createdAt: now
        });
      }
    }

    bk.boardingVerified = true;
    bk.boardedAt = bk.boardedAt || now;
    if (paidSoFarCfa < escrowTotalCfa) {
      bk.status = 'boarded';
    }
    bookings[idx] = bk;
    this.setRideBookings(bookings);

    // Mark ride as in_progress and record trip start time
    if (rIdx >= 0) {
      rides[rIdx].startedAt = rides[rIdx].startedAt || now;
      if (rides[rIdx].status === 'scheduled') {
        rides[rIdx].status = 'in_progress';
      }
      this.setTravelRides(rides);
    }

    this.addNotification({
      id: `notif_brd_${Date.now()}`,
      userId: bk.passengerId,
      title: '🎫 Boarding Code Verified',
      message: splitReleasedCfa > 0
        ? `Your boarding code ${clean} was confirmed! 30% (${splitReleasedCfa.toLocaleString()} CFA) unlocked under the 30/70 escrow plan — pay the remaining 70% when you arrive.`
        : `Your boarding code ${clean} was confirmed by the driver! Trip started — pay the driver when your trip is complete.`,
      type: 'travel_update',
      relatedId: rideId,
      read: false,
      createdAt: now
    });

    return {
      success: true,
      message: splitReleasedCfa > 0
        ? `Passenger ${bk.passengerName} boarded! 30% (${splitReleasedCfa.toLocaleString()} CFA) released per 30/70 escrow.`
        : `Passenger ${bk.passengerName} boarded! Ride completes once all ${escrowTotalCfa.toLocaleString()} CFA is paid.`
    };
  }

  setBookingForumPrivacy(bookingId: string, passengerId: string, hideInForum: boolean): void {
    const bookings = this.getRideBookings();
    let targetRideId: string | null = null;
    const updatedBookings = bookings.map((b) => {
      if (b.id === bookingId && b.passengerId === passengerId) {
        targetRideId = b.rideId;
        return { ...b, hideInForum };
      }
      return b;
    });
    this.setRideBookings(updatedBookings);

    if (targetRideId) {
      const rides = this.getTravelRides();
      const updatedRides = rides.map((r) => {
        if (r.id !== targetRideId) return r;
        const set = new Set(r.hiddenForumUserIds || []);
        if (hideInForum) {
          set.add(passengerId);
        } else {
          set.delete(passengerId);
        }
        return { ...r, hiddenForumUserIds: Array.from(set) };
      });
      this.setTravelRides(updatedRides);
    }
  }

  payTravelRide(bookingId: string, payerId: string, amountCfa?: number): { success: boolean; message: string } {
    const bookings = this.getRideBookings();
    const idx = bookings.findIndex(b => b.id === bookingId);
    if (idx < 0) return { success: false, message: 'Booking not found.' };

    const bk = bookings[idx];
    if (bk.passengerId !== payerId) {
      return { success: false, message: 'Only the passenger who booked can pay this ride.' };
    }
    if (bk.status === 'refunded' || bk.status === 'disputed') {
      return { success: false, message: `Cannot pay a booking in ${bk.status} status.` };
    }

    const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    const paidSoFarCfa = bk.paidCfa ?? (bk.paidSparks !== undefined ? bk.paidSparks * 500 : (bk.status === 'completed' ? escrowTotalCfa : 0));
    const remainingCfa = Math.max(0, escrowTotalCfa - paidSoFarCfa);
    if (remainingCfa <= 0) {
      return { success: false, message: 'All money has already been paid to the driver.' };
    }

    const releaseCfa =
      amountCfa !== undefined && amountCfa > 0
        ? Math.min(remainingCfa, Math.round(amountCfa))
        : remainingCfa;

    if (releaseCfa <= 0) {
      return { success: false, message: 'Enter a valid amount to pay.' };
    }

    const now = new Date().toISOString();
    const newPaidCfa = paidSoFarCfa + releaseCfa;
    const isFullyPaid = newPaidCfa >= escrowTotalCfa;

    bk.escrowCfa = escrowTotalCfa;
    bk.paidCfa = newPaidCfa;
    bk.paidSparks = Math.round(newPaidCfa / 500);
    if (isFullyPaid) {
      bk.status = 'completed';
      bk.completedAt = now;
    }
    bookings[idx] = bk;
    this.setRideBookings(bookings);

    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === bk.rideId);
    const ride = rIdx >= 0 ? rides[rIdx] : undefined;

    const driver = this.getUsers().find(u => u.id === bk.driverId);
    if (driver) {
      this.addTransaction({
        id: `tx_ride_pay_${Date.now()}`,
        walletId: driver.walletId,
        userId: driver.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(releaseCfa / 500),
        cfaAmount: releaseCfa,
        senderId: bk.passengerId,
        reference: `PAY-${bk.boardingCode}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: ride
          ? `Ride payment (${ride.fromTown} → ${ride.toTown})`
          : `Ride payment (${bk.boardingCode})`,
        createdAt: now
      });
    }

    if (rIdx >= 0 && rides[rIdx]) {
      const rideBookings = bookings.filter(b => b.rideId === bk.rideId && b.status !== 'refunded');
      const allPaid =
        rideBookings.length > 0 &&
        rideBookings.every(b => {
          const e = b.escrowCfa ?? b.escrowSparks * 500;
          const p = b.paidCfa ?? (b.paidSparks !== undefined ? b.paidSparks * 500 : (b.status === 'completed' ? e : 0));
          return p >= e;
        });
      if (allPaid) {
        rides[rIdx].status = 'completed';
        rides[rIdx].startedAt = rides[rIdx].startedAt || bk.boardedAt || bk.createdAt;
        rides[rIdx].completedAt = now;
        this.setTravelRides(rides);
      }
    }

    this.addNotification({
      id: `notif_rpay_${Date.now()}`,
      userId: bk.driverId,
      title: isFullyPaid ? '✅ Ride Completed & Paid in Full!' : '💰 Partial Ride Payment Received',
      message: isFullyPaid
        ? `${bk.passengerName} paid the full ${escrowTotalCfa.toLocaleString()} CFA for ${ride ? `${ride.fromTown} → ${ride.toTown}` : 'your trip'}. Ride marked completed!`
        : `${bk.passengerName} paid ${releaseCfa.toLocaleString()} CFA (${newPaidCfa.toLocaleString()}/${escrowTotalCfa.toLocaleString()} CFA paid).`,
      type: 'travel_update',
      relatedId: bk.rideId,
      read: false,
      createdAt: now
    });

    return {
      success: true,
      message: isFullyPaid
        ? `Paid ${releaseCfa.toLocaleString()} CFA! All ${escrowTotalCfa.toLocaleString()} CFA paid to driver — ride marked completed.`
        : `Paid ${releaseCfa.toLocaleString()} CFA to driver (${(escrowTotalCfa - newPaidCfa).toLocaleString()} CFA remaining).`
    };
  }

  getHoursUntilRideDeparture(ride: TravelRide): number {
    try {
      const timeStr = (ride.departureTime || '08:00').trim();
      const dt = new Date(`${ride.departureDate}T${timeStr.length === 5 ? timeStr : '08:00'}:00`);
      if (Number.isNaN(dt.getTime())) return 48;
      return (dt.getTime() - Date.now()) / (3600 * 1000);
    } catch {
      return 48;
    }
  }

  cancelRideBookingByPassenger(
    bookingId: string,
    passengerId: string
  ): { success: boolean; message: string; refundedCfa?: number } {
    const bookings = this.getRideBookings();
    const bIdx = bookings.findIndex(b => b.id === bookingId && b.passengerId === passengerId);
    if (bIdx < 0) return { success: false, message: 'Booking not found.' };
    const bk = bookings[bIdx];
    if (bk.status === 'refunded') {
      return { success: false, message: 'This booking has already been refunded.' };
    }
    if (bk.status === 'completed') {
      return { success: false, message: 'Completed trips cannot be cancelled.' };
    }

    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === bk.rideId);
    const ride = rIdx >= 0 ? rides[rIdx] : undefined;
    const hoursRemaining = ride ? this.getHoursUntilRideDeparture(ride) : 48;

    if (hoursRemaining < 24) {
      return {
        success: false,
        message: 'Free automatic refund requires cancelling at least 24 hours before departure. Use Dispute or message the driver.'
      };
    }

    const escrowCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    const paidCfa = bk.paidCfa ?? (bk.paidSparks || 0) * 500;
    const refundCfa = Math.max(0, escrowCfa - paidCfa);
    const now = new Date().toISOString();

    bookings[bIdx] = { ...bk, status: 'refunded', completedAt: now };
    this.setRideBookings(bookings);

    if (rIdx >= 0 && rides[rIdx]) {
      rides[rIdx].availableSeats = Math.min(
        rides[rIdx].totalSeats,
        rides[rIdx].availableSeats + bk.seatsBooked
      );
      this.setTravelRides(rides);
    }

    const passenger = this.getUsers().find(u => u.id === passengerId);
    if (passenger && refundCfa > 0) {
      this.addTransaction({
        id: `tx_pax_ref_${Date.now()}`,
        walletId: passenger.walletId,
        userId: passenger.id,
        transactionType: 'REFUND',
        sparks: Math.round(refundCfa / 500),
        cfaAmount: refundCfa,
        reference: `REF24-${bk.boardingCode}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `24h+ Auto-Refund: cancelled trip ${ride ? `${ride.fromTown} → ${ride.toTown}` : bk.rideId}`,
        createdAt: now
      });
      this.addNotification({
        id: `notif_pax_ref_${Date.now()}`,
        userId: passenger.id,
        title: '↩️ 24h+ Cancellation Refund Processed',
        message: `${refundCfa.toLocaleString()} CFA was automatically refunded to your wallet.`,
        type: 'travel_update',
        relatedId: bk.rideId,
        read: false,
        createdAt: now
      });
    }

    if (ride) {
      this.addNotification({
        id: `notif_drv_pax_cxl_${Date.now()}`,
        userId: ride.driverId,
        title: 'Passenger Cancelled (24h+ Before Departure)',
        message: `${bk.passengerName} cancelled ${bk.seatsBooked} seat(s) for ${ride.fromTown} → ${ride.toTown}. Seats restored.`,
        type: 'travel_update',
        relatedId: ride.id,
        read: false,
        createdAt: now
      });
    }

    return {
      success: true,
      refundedCfa: refundCfa,
      message: `Cancelled 24h+ before departure — ${refundCfa.toLocaleString()} CFA automatically refunded to your wallet!`
    };
  }

  cancelRideAndRefund(rideId: string): { success: boolean; message: string } {
    const rides = this.getTravelRides();
    const rIdx = rides.findIndex(r => r.id === rideId);
    if (rIdx < 0) return { success: false, message: 'Ride not found.' };
    rides[rIdx].status = 'cancelled';
    this.setTravelRides(rides);

    const bookings = this.getRideBookings();
    const users = this.getUsers();
    const now = new Date().toISOString();

    const updatedBookings = bookings.map(b => {
      if (b.rideId !== rideId || (b.status !== 'escrow_held' && b.status !== 'boarded')) return b;
      const escrowCfa = b.escrowCfa ?? b.escrowSparks * 500;
      const alreadyPaidCfa = b.paidCfa ?? (b.paidSparks || 0) * 500;
      const refundCfa = Math.max(0, escrowCfa - alreadyPaidCfa);
      const p = users.find(u => u.id === b.passengerId);
      if (p && refundCfa > 0) {
        this.addTransaction({
          id: `tx_ride_ref_${Date.now()}_${p.id}`,
          walletId: p.walletId,
          userId: p.id,
          transactionType: 'REFUND',
          sparks: Math.round(refundCfa / 500),
          cfaAmount: refundCfa,
          reference: `REF-${b.boardingCode}`,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Auto-refund: trip cancelled (${rides[rIdx].fromTown} → ${rides[rIdx].toTown})`,
          createdAt: now
        });
        this.addNotification({
          id: `notif_ride_ref_${Date.now()}_${p.id}`,
          userId: p.id,
          title: '↩️ Ride Cancelled & Full Escrow Refunded',
          message: `${refundCfa.toLocaleString()} CFA automatically refunded to your wallet.`,
          type: 'travel_update',
          relatedId: rideId,
          read: false,
          createdAt: now
        });
      }
      return { ...b, status: 'refunded' as const, completedAt: now };
    });

    this.setRideBookings(updatedBookings);
    return { success: true, message: 'Ride cancelled and all escrowed passenger funds automatically refunded.' };
  }

  disputeRideBooking(bookingId: string, reason: string): void {
    const bookings = this.getRideBookings();
    const updated = bookings.map(b => b.id === bookingId ? { ...b, status: 'disputed' as const, disputeReason: reason } : b);
    this.setRideBookings(updated);
    this.notifyAdminsAndApprovers('⚖️ New Travel Ride Dispute', `Booking ${bookingId} disputed: ${reason}`, bookingId);
  }

  resolveRideDispute(bookingId: string, driverPercent: number, adminName: string): { success: boolean; message: string } {
    const bookings = this.getRideBookings();
    const idx = bookings.findIndex(b => b.id === bookingId);
    if (idx < 0) return { success: false, message: 'Booking not found.' };
    const bk = bookings[idx];
    const users = this.getUsers();
    const passenger = users.find(u => u.id === bk.passengerId);
    const driver = users.find(u => u.id === bk.driverId);
    const now = new Date().toISOString();

    const escrowTotalCfa = bk.escrowCfa ?? bk.escrowSparks * 500;
    const paidSoFarCfa = bk.paidCfa ?? (bk.paidSparks || 0) * 500;
    const unpaidPoolCfa = Math.max(0, escrowTotalCfa - paidSoFarCfa);
    const driverShareCfa = Math.round((unpaidPoolCfa * driverPercent) / 100);
    const passengerRefundCfa = unpaidPoolCfa - driverShareCfa;

    if (driver && driverShareCfa > 0) {
      this.addTransaction({
        id: `tx_rdisp_d_${Date.now()}`,
        walletId: driver.walletId,
        userId: driver.id,
        transactionType: 'ESCROW_RELEASE',
        sparks: Math.round(driverShareCfa / 500),
        cfaAmount: driverShareCfa,
        reference: `RDISP-D-${Date.now().toString().slice(-5)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Travel dispute settlement (${driverPercent}%)`,
        createdAt: now
      });
    }
    if (passenger && passengerRefundCfa > 0) {
      this.addTransaction({
        id: `tx_rdisp_p_${Date.now()}`,
        walletId: passenger.walletId,
        userId: passenger.id,
        transactionType: 'REFUND',
        sparks: Math.round(passengerRefundCfa / 500),
        cfaAmount: passengerRefundCfa,
        reference: `RDISP-P-${Date.now().toString().slice(-5)}`,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Travel dispute refund (${100 - driverPercent}%)`,
        createdAt: now
      });
    }

    bk.paidCfa = paidSoFarCfa + driverShareCfa;
    bk.paidSparks = Math.round(bk.paidCfa / 500);
    bk.status = 'completed';
    bk.completedAt = now;
    bookings[idx] = bk;
    this.setRideBookings(bookings);

    if (driverPercent === 100) {
      const rides = this.getTravelRides();
      const rIdx = rides.findIndex(r => r.id === bk.rideId);
      if (rIdx >= 0) {
        const activeBks = bookings.filter(b => b.rideId === bk.rideId && b.status !== 'refunded');
        if (activeBks.length > 0 && activeBks.every(b => (b.paidCfa ?? (b.paidSparks || 0) * 500) >= (b.escrowCfa ?? b.escrowSparks * 500))) {
          rides[rIdx].status = 'completed';
          rides[rIdx].completedAt = now;
          this.setTravelRides(rides);
        }
      }
    }

    this.addAuditLog({
      id: `log_rdisp_${Date.now()}`,
      adminId: 'admin',
      adminName,
      action: 'RESOLVE_TRAVEL_DISPUTE',
      targetType: 'ride_booking',
      targetId: bookingId,
      reason: `Split booking ${escrowTotalCfa.toLocaleString()} CFA: ${driverPercent}% driver / ${100 - driverPercent}% passenger`,
      createdAt: now
    });

    return { success: true, message: 'Travel dispute settled!' };
  }

  getTripChatMessages(rideId: string): TripChatMessage[] {
    return this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, [])
      .filter(m => m.rideId === rideId)
      .map(m => ({ ...m, channel: m.channel || 'forum' }));
  }

  addTripChatMessage(msg: TripChatMessage): void {
    const all = this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, []);
    const normalized: TripChatMessage = {
      ...msg,
      channel: msg.channel || 'forum'
    };
    all.push(normalized);
    this.setItem(STORAGE_KEYS.TRIP_CHAT_MESSAGES, all);

    const ride = this.getTravelRides().find(r => r.id === normalized.rideId);
    const routeLabel = ride ? `${ride.fromTown} → ${ride.toTown}` : 'Ride Chat';
    const preview =
      normalized.text ||
      (normalized.isVoiceNote ? '🎙️ Voice note' : normalized.imageUrl ? '📷 Photo' : 'New message');

    if (normalized.channel === 'private') {
      const targetId =
        normalized.recipientId && normalized.recipientId !== normalized.senderId
          ? normalized.recipientId
          : ride && ride.driverId !== normalized.senderId
          ? ride.driverId
          : undefined;
      if (targetId) {
        this.addNotification({
          id: `notif_tchat_priv_${Date.now()}_${targetId}`,
          userId: targetId,
          title: `💬 Private Ride Inquiry (${routeLabel})`,
          message: `${normalized.senderName}: ${preview}`,
          type: 'travel_update',
          relatedId: normalized.rideId,
          read: false,
          createdAt: normalized.createdAt
        });
      }
    } else {
      const bookings = this.getRideBookings().filter(
        b => b.rideId === normalized.rideId && b.status !== 'refunded'
      );
      const participantIds = new Set<string>();
      if (ride?.driverId) participantIds.add(ride.driverId);
      bookings.forEach(b => participantIds.add(b.passengerId));
      participantIds.delete(normalized.senderId);

      participantIds.forEach((uid, idx) => {
        this.addNotification({
          id: `notif_tchat_frm_${Date.now()}_${idx}_${uid}`,
          userId: uid,
          title: `🚗 Ride Forum (${routeLabel})`,
          message: `${normalized.senderName}: ${preview}`,
          type: 'travel_update',
          relatedId: normalized.rideId,
          read: false,
          createdAt: normalized.createdAt
        });
      });
    }
  }

  deleteTripChatMessage(messageId: string, senderId: string): boolean {
    const all = this.getItem<TripChatMessage[]>(STORAGE_KEYS.TRIP_CHAT_MESSAGES, []);
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== senderId) return false;
    this.setItem(STORAGE_KEYS.TRIP_CHAT_MESSAGES, all.filter(m => m.id !== messageId));
    return true;
  }

  // ======================== 10. EVENT TICKETS & DAILY CREATION LIMITS ========================
  getEventTickets(): EventTicket[] {
    return this.getItem<EventTicket[]>(STORAGE_KEYS.EVENT_TICKETS, []);
  }

  setEventTickets(tickets: EventTicket[]): void {
    this.setItem(STORAGE_KEYS.EVENT_TICKETS, tickets);
  }

  purchaseEventTicket(event: EventItem, buyer: UserProfile): { success: boolean; message: string; ticket?: EventTicket } {
    const priceCfa = event.ticketPriceCfa ?? (event.ticketPriceSparks || 0) * 500;
    const priceSparks = Math.round(priceCfa / 500);
    if (priceCfa > 0 && this.calculateAvailableBalanceCfa(buyer.id) < priceCfa) {
      return { success: false, message: `You need ${priceCfa.toLocaleString()} CFA to buy this ticket.` };
    }
    const ticketCode = `TCK-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const now = new Date().toISOString();
    const ticket: EventTicket = {
      id: `tkt_${Date.now()}`,
      eventId: event.id,
      eventTitle: event.title,
      eventShareCode: event.shareCode || event.id,
      holderId: buyer.id,
      holderName: buyer.displayName,
      ticketCode,
      priceSparks,
      priceCfa,
      status: 'valid',
      purchasedAt: now
    };
    const tickets = this.getEventTickets();
    tickets.unshift(ticket);
    this.setEventTickets(tickets);

    if (priceCfa > 0) {
      this.addTransaction({
        id: `tx_tkt_buy_${Date.now()}`,
        walletId: buyer.walletId,
        userId: buyer.id,
        transactionType: 'TICKET_PURCHASE',
        sparks: priceSparks,
        cfaAmount: priceCfa,
        receiverId: event.creatorId,
        reference: ticketCode,
        provider: 'INTERNAL',
        status: 'COMPLETED',
        note: `Event ticket for "${event.title}"`,
        createdAt: now
      });
      const creator = this.getUsers().find(u => u.id === event.creatorId);
      if (creator) {
        this.addTransaction({
          id: `tx_tkt_pay_${Date.now()}`,
          walletId: creator.walletId,
          userId: creator.id,
          transactionType: 'DEPOSIT',
          sparks: priceSparks,
          cfaAmount: priceCfa,
          senderId: buyer.id,
          reference: ticketCode,
          provider: 'INTERNAL',
          status: 'COMPLETED',
          note: `Ticket sale: "${event.title}" (${buyer.displayName})`,
          createdAt: now
        });
      }
    }

    return { success: true, message: `Ticket issued: ${ticketCode}`, ticket };
  }

  verifyEventTicketCode(code: string): { valid: boolean; ticket?: EventTicket; message: string } {
    const clean = code.trim().toUpperCase();
    const tickets = this.getEventTickets();
    const idx = tickets.findIndex(t => t.ticketCode.toUpperCase() === clean);
    if (idx < 0) return { valid: false, message: 'Ticket code not found.' };
    const ticket = tickets[idx];
    if (ticket.status === 'checked_in') {
      return { valid: true, ticket, message: `Already checked in (${ticket.holderName}).` };
    }
    ticket.status = 'checked_in';
    ticket.checkedInAt = new Date().toISOString();
    tickets[idx] = ticket;
    this.setEventTickets(tickets);
    return { valid: true, ticket, message: `Valid ticket! Checked in ${ticket.holderName} for "${ticket.eventTitle}".` };
  }

  getDailyCreatedCount(userId: string, type: 'linkup' | 'event'): number {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const cutoff = startOfDay.getTime();
    if (type === 'linkup') {
      return this.getLinkUps().filter(p => p.userId === userId && new Date(p.createdAt).getTime() >= cutoff).length;
    }
    return this.getEvents().filter(e => e.creatorId === userId && new Date(e.createdAt).getTime() >= cutoff).length;
  }

  // ======================== 11. BROADCASTS, DELEGATION & LIVE ANALYTICS ========================
  getBroadcasts(): BroadcastAnnouncement[] {
    return this.getItem<BroadcastAnnouncement[]>(STORAGE_KEYS.BROADCASTS, []);
  }

  setBroadcasts(list: BroadcastAnnouncement[]): void {
    this.setItem(STORAGE_KEYS.BROADCASTS, list);
  }

  markBroadcastRead(broadcastId: string, userId: string): void {
    const list = this.getBroadcasts();
    const updated = list.map(b => {
      if (b.id !== broadcastId) return b;
      if (b.readByUserIds.includes(userId)) return b;
      return { ...b, readByUserIds: [...b.readByUserIds, userId] };
    });
    this.setBroadcasts(updated);
  }

  toggleBroadcastDelegate(userId: string, adminUser: UserProfile): boolean {
    const users = this.getUsers();
    const target = users.find(u => u.id === userId);
    if (!target) return false;
    const nextVal = !target.canSendBroadcasts;
    this.setItem(STORAGE_KEYS.USERS, users.map(u => u.id === userId ? { ...u, canSendBroadcasts: nextVal } : u));
    const curr = this.getCurrentUser();
    if (curr.id === userId) this.setCurrentUser({ ...curr, canSendBroadcasts: nextVal });
    this.addAuditLog({
      id: `log_bcast_del_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: nextVal ? 'GRANT_BROADCAST_DELEGATE' : 'REVOKE_BROADCAST_DELEGATE',
      targetType: 'user',
      targetId: userId,
      reason: `${nextVal ? 'Delegated' : 'Revoked'} broadcast announcement permissions`,
      createdAt: new Date().toISOString()
    });
    return nextVal;
  }

  setUserAccountStatus(userId: string, status: 'active' | 'suspended' | 'banned', adminUser: UserProfile, reason?: string): void {
    const users = this.getUsers().map(u => u.id === userId ? { ...u, status, suspensionReason: reason } : u);
    this.setItem(STORAGE_KEYS.USERS, users);
    this.addAuditLog({
      id: `log_usr_stat_${Date.now()}`,
      adminId: adminUser.id,
      adminName: adminUser.displayName,
      action: `SET_USER_${status.toUpperCase()}`,
      targetType: 'user',
      targetId: userId,
      reason: reason || `Account status set to ${status}`,
      createdAt: new Date().toISOString()
    });
  }

  recordHeartbeat(userId: string, currentPage: string): void {
    const beats = this.getItem<ActivityHeartbeat[]>(STORAGE_KEYS.HEARTBEATS, []);
    const now = new Date().toISOString();
    const idx = beats.findIndex(b => b.userId === userId);
    if (idx >= 0) {
      beats[idx] = { ...beats[idx], currentPage, lastBeatAt: now };
    } else {
      beats.push({ userId, currentPage, lastBeatAt: now, sessionStartAt: now });
    }
    this.setItem(STORAGE_KEYS.HEARTBEATS, beats);

    // Update persisted lastSeenAt for offline fallback display
    const users = this.getUsers();
    const uIdx = users.findIndex(u => u.id === userId);
    if (uIdx >= 0) {
      const prevSeen = users[uIdx].lastSeenAt ? new Date(users[uIdx].lastSeenAt).getTime() : 0;
      if (Date.now() - prevSeen > 20000) {
        users[uIdx] = { ...users[uIdx], lastSeenAt: now };
        this.setItem(STORAGE_KEYS.USERS, users);
        const curr = this.getCurrentUser();
        if (curr.id === userId) {
          this.setItem(STORAGE_KEYS.CURRENT_USER, { ...curr, lastSeenAt: now });
        }
      }
    }
  }

  recordPageVisit(page: string, durationSeconds: number): void {
    const stats = this.getItem<PageTrafficStat[]>(STORAGE_KEYS.PAGE_TRAFFIC, [
      { page: 'discover', visits: 42, totalDurationSeconds: 1840 },
      { page: 'wallet', visits: 19, totalDurationSeconds: 920 },
      { page: 'travel', visits: 12, totalDurationSeconds: 640 },
    ]);
    const idx = stats.findIndex(s => s.page === page);
    if (idx >= 0) {
      stats[idx] = {
        page,
        visits: stats[idx].visits + 1,
        totalDurationSeconds: stats[idx].totalDurationSeconds + Math.max(1, Math.round(durationSeconds))
      };
    } else {
      stats.push({ page, visits: 1, totalDurationSeconds: Math.max(1, Math.round(durationSeconds)) });
    }
    this.setItem(STORAGE_KEYS.PAGE_TRAFFIC, stats);
  }

  getLiveAnalytics(): {
    activeUsersLast90s: ActivityHeartbeat[];
    pageTraffic: PageTrafficStat[];
  } {
    const cutoff = Date.now() - 90 * 1000;
    const beats = this.getItem<ActivityHeartbeat[]>(STORAGE_KEYS.HEARTBEATS, []);
    const active = beats.filter(b => new Date(b.lastBeatAt).getTime() >= cutoff);
    const pageTraffic = this.getItem<PageTrafficStat[]>(STORAGE_KEYS.PAGE_TRAFFIC, [
      { page: 'discover', visits: 42, totalDurationSeconds: 1840 },
      { page: 'wallet', visits: 19, totalDurationSeconds: 920 },
      { page: 'travel', visits: 12, totalDurationSeconds: 640 },
    ]);
    return { activeUsersLast90s: active, pageTraffic };
  }

  // ======================== 12. INTL WALLET CONFIG, WELCOME MSG & ADMIN SUPPORT CHAT ========================
  getIntlPaymentConfig(): IntlPaymentConfig {
    return this.getItem<IntlPaymentConfig>(STORAGE_KEYS.INTL_PAYMENT_CONFIG, DEFAULT_INTL_PAYMENT_CONFIG);
  }

  setIntlPaymentConfig(cfg: IntlPaymentConfig): void {
    this.setItem(STORAGE_KEYS.INTL_PAYMENT_CONFIG, cfg);
  }

  getWelcomeMessageConfig(): WelcomeMessageConfig {
    return this.getItem<WelcomeMessageConfig>(STORAGE_KEYS.WELCOME_MESSAGE_CONFIG, DEFAULT_WELCOME_CONFIG);
  }

  setWelcomeMessageConfig(cfg: WelcomeMessageConfig): void {
    this.setItem(STORAGE_KEYS.WELCOME_MESSAGE_CONFIG, cfg);
  }

  deliverWelcomeMessageToNewUser(user: UserProfile): void {
    const cfg = this.getWelcomeMessageConfig();
    if (!cfg.enabled) return;
    const isFr = user.preferredLanguage === 'fr';
    const title = isFr ? cfg.titleFr : cfg.titleEn;
    const body = isFr ? cfg.messageFr : cfg.messageEn;
    const now = new Date().toISOString();

    this.addNotification({
      id: `notif_welcome_${Date.now()}_${user.id}`,
      userId: user.id,
      title,
      message: body,
      type: 'admin_welcome',
      read: false,
      createdAt: now
    });

    this.addAdminSupportMessage({
      id: `sup_welcome_${Date.now()}_${user.id}`,
      threadUserId: user.id,
      senderId: 'usr_me_brandon',
      senderName: 'Platform Admin',
      senderRole: 'admin',
      text: `${title}\n${body}`,
      createdAt: now
    });
  }

  getAdminSupportMessages(threadUserId?: string): AdminSupportMessage[] {
    const all = this.getItem<AdminSupportMessage[]>(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, []);
    return threadUserId ? all.filter(m => m.threadUserId === threadUserId) : all;
  }

  addAdminSupportMessage(msg: AdminSupportMessage): void {
    const all = this.getAdminSupportMessages();
    all.push(msg);
    this.setItem(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, all);

    if (msg.senderRole === 'user') {
      this.notifyAdminsAndApprovers(
        '💬 New User Support Message',
        `${msg.senderName}: ${msg.text || (msg.isVoiceNote ? 'Voice note' : 'Photo attachment')}`,
        msg.threadUserId
      );
    } else {
      this.addNotification({
        id: `notif_admin_reply_${Date.now()}_${msg.threadUserId}`,
        userId: msg.threadUserId,
        title: '💬 Reply from Platform Admin',
        message: msg.text || (msg.isVoiceNote ? 'Admin sent a voice note' : 'Admin sent an image'),
        type: 'admin_support',
        relatedId: msg.threadUserId,
        read: false,
        createdAt: msg.createdAt
      });
    }
  }

  deleteAdminSupportMessage(messageId: string, requesterId: string): boolean {
    const all = this.getAdminSupportMessages();
    const target = all.find(m => m.id === messageId);
    if (!target || target.senderId !== requesterId) return false;
    this.setItem(STORAGE_KEYS.ADMIN_SUPPORT_MESSAGES, all.filter(m => m.id !== messageId));
    return true;
  }

  getAdminSupportThreads(): { userId: string; userName: string; userPhoto: string; lastMessage: AdminSupportMessage }[] {
    const all = this.getAdminSupportMessages();
    const users = this.getUsers();
    const byThread: Record<string, AdminSupportMessage[]> = {};
    all.forEach(m => {
      if (!byThread[m.threadUserId]) byThread[m.threadUserId] = [];
      byThread[m.threadUserId].push(m);
    });
    return Object.entries(byThread)
      .map(([uid, msgs]) => {
        const sorted = [...msgs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const u = users.find(usr => usr.id === uid);
        return {
          userId: uid,
          userName: u?.displayName || sorted[0].senderName || 'Member',
          userPhoto: u?.profilePicture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
          lastMessage: sorted[0]
        };
      })
      .sort((a, b) => new Date(b.lastMessage.createdAt).getTime() - new Date(a.lastMessage.createdAt).getTime());
  }
}

// Play audio notification chime using Web Audio API
export function playChimeSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    
    // First tone
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    gain1.gain.setValueAtTime(0.18, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // Second chime tone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.12); // A5
    gain2.gain.setValueAtTime(0.22, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.45);
  } catch (e) {
    // Audio context may require user interaction
  }
}

// Fire system browser desktop notification (works even if user is on another tab/window)
export function triggerBrowserNotification(title: string, body: string): void {
  try {
    playChimeSound();
  } catch (e) {}

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return;
  }

  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
        tag: `judmispark-${Date.now()}`
      });
    } catch (e) {
      console.warn('Browser notification error:', e);
    }
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(perm => {
      if (perm === 'granted') {
        try {
          new Notification(title, {
            body,
            icon: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
            tag: `judmispark-${Date.now()}`
          });
        } catch (e) {}
      }
    });
  }
}

export const storage = new StorageManager();
