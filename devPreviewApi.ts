import express, { Router } from 'express';
import crypto from 'crypto';

interface PreviewProfile {
  id: string;
  walletId: string;
  email: string;
  username: string;
  fullName: string;
  displayName: string;
  phoneNumber: string;
  role: 'admin' | 'user';
  dateOfBirth: string;
  age: number;
  gender: 'male' | 'female' | 'non-binary' | 'other';
  genderPreference: 'everyone' | 'women' | 'men';
  nationality: string;
  countryCode: string;
  currency: string;
  preferredLanguage: 'en' | 'fr';
  town: string;
  neighborhood: string;
  profilePicture: string;
  photos: string[];
  videos: Array<{ id: string; url: string; duration: number; title?: string; thumbnail?: string; createdAt: string }>;
  bio: string;
  interests: string[];
  relationshipIntention: string;
  relationshipIntentions: string[];
  isVerified: boolean;
  kycStatus: 'unverified' | 'pending' | 'approved' | 'rejected';
  kycBadgeTier?: 'blue' | 'gold';
  status: 'active' | 'suspended' | 'banned';
  registrationVoiceUrl: string;
  registrationVoiceDuration: number;
  registrationVoiceDate: string;
  isPremium: boolean;
  referralCode: string;
  canApproveWallets: boolean;
  canSendBroadcasts: boolean;
  canReviewKyc: boolean;
  discreteTalkNotifications: boolean;
  registrationTier: 'simple' | 'full';
  hasSeenDiscoverHints: boolean;
  lastSeenAt: string;
  currentPage?: string;
  createdAt: string;
}

const ADMIN_PREVIEW_PROFILE: PreviewProfile = {
  id: 'usr_admin_gabyjay',
  walletId: 'WLT-GABYJAY1',
  email: 'gabyjay16@gmail.com',
  username: 'gaby_jay',
  fullName: 'Gabsa Brandon',
  displayName: 'Gabsa Brandon',
  phoneNumber: '+237 670000001',
  role: 'admin',
  dateOfBirth: '1995-06-16',
  age: 31,
  gender: 'male',
  genderPreference: 'everyone',
  nationality: 'Cameroon',
  countryCode: 'CM',
  currency: 'XAF',
  preferredLanguage: 'en',
  town: 'Bamenda',
  neighborhood: 'Up Station',
  profilePicture:
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80',
  photos: [
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500&auto=format&fit=crop&q=80'
  ],
  videos: [],
  bio: 'Platform Administrator',
  interests: ['Technology', 'Startups', 'Travel', 'Networking'],
  relationshipIntention: 'Networking',
  relationshipIntentions: ['Networking', 'Friendship'],
  isVerified: true,
  kycStatus: 'approved',
  kycBadgeTier: 'gold',
  status: 'active',
  registrationVoiceUrl: '',
  registrationVoiceDuration: 0,
  registrationVoiceDate: '2025-01-01T00:00:00.000Z',
  isPremium: true,
  referralCode: 'GABYJAY1',
  canApproveWallets: true,
  canSendBroadcasts: true,
  canReviewKyc: true,
  discreteTalkNotifications: true,
  registrationTier: 'full',
  hasSeenDiscoverHints: true,
  lastSeenAt: new Date().toISOString(),
  currentPage: 'discover',
  createdAt: '2025-01-01T00:00:00.000Z'
};

const SAMPLE_PREVIEW_MEMBERS: PreviewProfile[] = [
  {
    id: 'usr_preview_amara',
    walletId: 'WLT-AMARA002',
    email: 'amara.preview@example.test',
    username: 'amara_spark',
    fullName: 'Amara Ndi',
    displayName: 'Amara',
    phoneNumber: '+237 670000002',
    role: 'user',
    dateOfBirth: '1998-04-12',
    age: 28,
    gender: 'female',
    genderPreference: 'everyone',
    nationality: 'Cameroon',
    countryCode: 'CM',
    currency: 'XAF',
    preferredLanguage: 'en',
    town: 'Douala',
    neighborhood: 'Bonapriso',
    profilePicture:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500&auto=format&fit=crop&q=80'
    ],
    videos: [],
    bio: 'Product designer & weekend traveler.',
    interests: ['Art', 'Travel', 'Coffee'],
    relationshipIntention: 'Relationship',
    relationshipIntentions: ['Relationship', 'Friendship'],
    isVerified: true,
    kycStatus: 'approved',
    kycBadgeTier: 'blue',
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 0,
    registrationVoiceDate: '2025-02-01T00:00:00.000Z',
    isPremium: true,
    referralCode: 'AMARA002',
    canApproveWallets: false,
    canSendBroadcasts: false,
    canReviewKyc: false,
    discreteTalkNotifications: true,
    registrationTier: 'full',
    hasSeenDiscoverHints: true,
    lastSeenAt: new Date().toISOString(),
    currentPage: 'discover',
    createdAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'usr_preview_brice',
    walletId: 'WLT-BRICE003',
    email: 'brice.preview@example.test',
    username: 'brice_k',
    fullName: 'Brice Kamga',
    displayName: 'Brice',
    phoneNumber: '+237 670000003',
    role: 'user',
    dateOfBirth: '1996-09-21',
    age: 30,
    gender: 'male',
    genderPreference: 'everyone',
    nationality: 'Cameroon',
    countryCode: 'CM',
    currency: 'XAF',
    preferredLanguage: 'fr',
    town: 'Yaoundé',
    neighborhood: 'Bastos',
    profilePicture:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500&auto=format&fit=crop&q=80'
    ],
    videos: [],
    bio: 'Freelance web developer & photographer.',
    interests: ['Photography', 'Technology', 'Music'],
    relationshipIntention: 'Networking',
    relationshipIntentions: ['Networking'],
    isVerified: true,
    kycStatus: 'approved',
    kycBadgeTier: 'blue',
    status: 'active',
    registrationVoiceUrl: '',
    registrationVoiceDuration: 0,
    registrationVoiceDate: '2025-02-10T00:00:00.000Z',
    isPremium: true,
    referralCode: 'BRICE003',
    canApproveWallets: false,
    canSendBroadcasts: false,
    canReviewKyc: false,
    discreteTalkNotifications: true,
    registrationTier: 'full',
    hasSeenDiscoverHints: true,
    lastSeenAt: new Date().toISOString(),
    currentPage: 'jobs',
    createdAt: '2025-02-10T00:00:00.000Z'
  }
];

function canonicalPair(a: string, b: string): string {
  return [a, b].sort().join('|');
}

export function createDevPreviewRouter(): Router {
  const router = express.Router();

  let previewLoggedOut = false;
  const users: PreviewProfile[] = [
    { ...ADMIN_PREVIEW_PROFILE },
    ...SAMPLE_PREVIEW_MEMBERS.map((u) => ({ ...u }))
  ];
  let activeUserId = ADMIN_PREVIEW_PROFILE.id;

  const accountStateByUser = new Map<string, Map<string, { key: string; value: unknown; createdAt: string; updatedAt: string }>>();
  const jobs: any[] = [];
  const services: any[] = [];
  const conversations: any[] = [];
  const messages: any[] = [];
  const likes: any[] = [];
  const collections = new Map<string, any[]>();
  const communityMessages: any[] = [];
  const pageThreads: any[] = [];
  const moments: any[] = [];
  const events: any[] = [];
  const jobInquiries: any[] = [];
  const jobInquiryMessages: any[] = [];
  const auditLogs: any[] = [];
  const reports: any[] = [];
  const broadcasts: any[] = [];
  const supportMessages: any[] = [];
  const kycSubmissions: any[] = [];
  const escrows: any[] = [];
  const notifications: any[] = [];
  const callSignals: any[] = [];
  const callHistory: any[] = [];
  const follows: Array<{ followerId: string; followedId: string; createdAt: string }> = [];
  const pageViews: Array<{ page: string; durationSeconds: number; createdAt: string }> = [];

  const getActiveUser = (): PreviewProfile | null => {
    if (previewLoggedOut) return null;
    return users.find((u) => u.id === activeUserId) || users[0] || null;
  };

  const getCollection = (name: string): any[] => {
    if (!collections.has(name)) collections.set(name, []);
    return collections.get(name)!;
  };

  // Auth & session
  router.get('/auth/session', (_req, res) => {
    const user = getActiveUser();
    if (!user) {
      return res.json({ authenticated: false, session: null, user: null });
    }
    return res.json({
      authenticated: true,
      session: {
        appUserId: user.id,
        walletId: user.walletId,
        email: user.email
      },
      user
    });
  });

  router.post('/auth/session', (_req, res) => {
    previewLoggedOut = true;
    return res.json({ authenticated: false });
  });

  router.get('/auth/config', (_req, res) => {
    return res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || '' });
  });

  router.get('/auth/username-available', (req, res) => {
    const raw = String(req.query.username || '').trim().toLowerCase().replace(/^@/, '');
    const taken = users.some((u) => u.username.toLowerCase() === raw);
    return res.json({ available: !taken, suggestions: taken ? [`${raw}_1`, `${raw}_2`] : [] });
  });

  router.post('/auth/login', (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim().toLowerCase();
    const matched =
      users.find(
        (u) =>
          u.email.toLowerCase() === identifier ||
          u.username.toLowerCase() === identifier.replace(/^@/, '') ||
          u.phoneNumber.replace(/\D/g, '') === identifier.replace(/\D/g, '')
      ) || users[0];
    activeUserId = matched.id;
    previewLoggedOut = false;
    return res.json({
      authenticated: true,
      session: { appUserId: matched.id, walletId: matched.walletId, email: matched.email },
      user: matched
    });
  });

  router.post('/auth/register', (req, res) => {
    const p = req.body?.profile || {};
    const id = `usr_${crypto.randomUUID().slice(0, 8)}`;
    const walletId = `WLT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const isAdminEmail = String(p.email || req.body?.email || '').trim().toLowerCase() === 'gabyjay16@gmail.com';
    const created: PreviewProfile = {
      ...ADMIN_PREVIEW_PROFILE,
      id,
      walletId,
      email: String(p.email || req.body?.email || '').trim().toLowerCase(),
      username: String(p.username || `member_${id.slice(-4)}`).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') || `member_${id.slice(-4)}`,
      fullName: String(p.fullName || p.displayName || 'Member').trim(),
      displayName: String(p.displayName || p.fullName || 'Member').trim(),
      phoneNumber: String(p.phoneNumber || req.body?.phoneNumber || ''),
      role: isAdminEmail ? 'admin' : 'user',
      registrationTier: p.registrationTier === 'full' ? 'full' : 'simple',
      isPremium: isAdminEmail || p.registrationTier === 'full',
      isVerified: isAdminEmail,
      kycStatus: isAdminEmail ? 'approved' : 'unverified',
      canApproveWallets: isAdminEmail,
      canSendBroadcasts: isAdminEmail,
      canReviewKyc: isAdminEmail,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString()
    };
    users.unshift(created);
    activeUserId = created.id;
    previewLoggedOut = false;
    return res.status(201).json({
      authenticated: true,
      session: { appUserId: created.id, walletId: created.walletId, email: created.email },
      user: created
    });
  });

  router.put('/auth/profile', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in to update your profile.' });
    const patch = req.body?.profile || {};
    Object.assign(user, {
      ...patch,
      id: user.id,
      walletId: user.walletId,
      email: user.email,
      role: user.role
    });
    return res.json({ authenticated: true, user });
  });

  // Profiles
  router.get('/profiles', (_req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in to browse member profiles.' });
    return res.json({ profiles: users });
  });

  // Account state
  router.get('/app/state', (_req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in to access app state.' });
    const userState = accountStateByUser.get(user.id);
    return res.json({ records: userState ? Array.from(userState.values()) : [] });
  });

  router.put('/app/state', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in to update app state.' });
    const key = String(req.body?.key || '');
    if (!key) return res.status(400).json({ error: 'Key required.' });
    if (!accountStateByUser.has(user.id)) accountStateByUser.set(user.id, new Map());
    const now = new Date().toISOString();
    const entry = { key, value: req.body?.value ?? null, createdAt: now, updatedAt: now };
    accountStateByUser.get(user.id)!.set(key, entry);
    return res.json({ ok: true, key, createdAt: now, updatedAt: now });
  });

  // Wallet
  router.get('/wallet/summary', (_req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in to view your wallet ledger.' });
    const isAdmin = user.role === 'admin';
    return res.json({
      walletId: user.walletId,
      confirmedTopupsCfa: isAdmin ? 50000 : 0,
      confirmedTopupCount: isAdmin ? 1 : 0,
      receivedTransfersCfa: 0,
      sentTransfersCfa: 0,
      withdrawnCfa: 0,
      withdrawnTodayCfa: 0,
      escrowCreditsCfa: 0,
      escrowLockedCfa: 0,
      escrowHeldCfa: 0,
      balanceCfa: isAdmin ? 50000 : 0,
      payouts: [],
      ledger: [],
      transfers: []
    });
  });

  router.get('/wallet/ledger', (_req, res) => {
    return res.json({ ledger: [], transfers: [] });
  });

  // Marketplace Jobs & Services
  router.get('/marketplace/jobs', (_req, res) => res.json({ jobs }));
  router.post('/marketplace/jobs', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const job = { ...(req.body?.job || {}), id: req.body?.job?.id || `job_${crypto.randomUUID()}`, employerId: user.id };
    const idx = jobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) jobs[idx] = job;
    else jobs.unshift(job);
    return res.status(201).json({ job });
  });
  router.put('/marketplace/jobs', (req, res) => {
    const id = String(req.body?.id || '');
    const idx = jobs.findIndex((j) => j.id === id);
    if (idx < 0) return res.status(404).json({ error: 'Job not found.' });
    jobs[idx] = { ...jobs[idx], ...(req.body?.job || {}), ...(req.body?.status ? { status: req.body.status } : {}) };
    return res.json({ job: jobs[idx] });
  });
  router.delete('/marketplace/jobs', (req, res) => {
    const id = String(req.body?.id || req.query.id || '');
    const idx = jobs.findIndex((j) => j.id === id);
    if (idx >= 0) jobs.splice(idx, 1);
    return res.json({ ok: true });
  });

  router.get('/marketplace/services', (_req, res) => res.json({ services }));
  router.post('/marketplace/services', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const input = req.body?.service || {};
    const service = {
      ...input,
      id: input.id || `svc_${crypto.randomUUID()}`,
      workerId: user.id,
      description: typeof input.description === 'string' ? input.description.trim() : '',
      status: input.status || 'active',
      createdAt: input.createdAt || new Date().toISOString()
    };
    const idx = services.findIndex((s) => s.id === service.id);
    if (idx >= 0) services[idx] = service;
    else services.unshift(service);
    return res.status(201).json({ service });
  });
  router.put('/marketplace/services', (req, res) => {
    const id = String(req.body?.id || '');
    const idx = services.findIndex((s) => s.id === id);
    if (idx < 0) return res.status(404).json({ error: 'Service not found.' });
    const patch = req.body?.service || {};
    const description =
      typeof patch.description === 'string' ? patch.description.trim() : (services[idx].description || '');
    services[idx] = {
      ...services[idx],
      ...patch,
      description,
      ...(req.body?.status ? { status: req.body.status } : {})
    };
    return res.json({ service: services[idx] });
  });
  router.delete('/marketplace/services', (req, res) => {
    const id = String(req.body?.id || req.query.id || '');
    const idx = services.findIndex((s) => s.id === id);
    if (idx >= 0) services.splice(idx, 1);
    return res.json({ ok: true });
  });

  // Match conversations, messages, likes
  router.get('/match/conversations', (_req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    return res.json({
      conversations: conversations.filter((c) => Array.isArray(c.participants) && c.participants.includes(user.id))
    });
  });

  router.post('/match/conversations', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const otherId = String(req.body?.withUserId || '').trim();
    if (!otherId) return res.status(400).json({ error: 'Target user required.' });
    const pair = canonicalPair(user.id, otherId);
    let conv = conversations.find((c) => canonicalPair(c.participants[0], c.participants[1]) === pair);
    if (!conv) {
      const now = new Date().toISOString();
      conv = {
        id: req.body?.conversationId || `match_${crypto.randomUUID()}`,
        participants: [user.id, otherId],
        matchedAt: now,
        lastMessageAt: now,
        lastMessageText: '',
        lastMessageSenderId: user.id,
        userMessageCounts: { [user.id]: 0, [otherId]: 0 },
        userHasSentVoiceNote: { [user.id]: false, [otherId]: false },
        isVoiceVerified: false,
        isIdentityRevealed: { [user.id]: false, [otherId]: false },
        unreadCountByUser: { [user.id]: 0, [otherId]: 0 },
        status: 'active',
        matchSource: req.body?.matchSource || 'match'
      };
      conversations.unshift(conv);
    }
    return res.status(201).json({ conversation: conv });
  });

  router.get('/match/messages', (req, res) => {
    const conversationId = String(req.query.conversationId || '');
    return res.json({ messages: messages.filter((m) => m.conversationId === conversationId) });
  });

  router.post('/match/messages', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const body = req.body || {};
    if (body.action === 'read' || body.action === 'delete') {
      if (body.action === 'delete' && body.messageId) {
        const idx = messages.findIndex((m) => m.id === body.messageId && m.senderId === user.id);
        if (idx >= 0) messages.splice(idx, 1);
      }
      if (body.action === 'read' && body.conversationId) {
        // Mark messages addressed to the reader as read so the sender sees
        // double ticks (matches the production D1 handler).
        for (const m of messages) {
          if (m.conversationId === body.conversationId && m.receiverId === user.id) m.read = true;
        }
      }
      return res.json({ ok: true });
    }
    const receiverId = String(body.withUserId || body.receiverId || '');
    const pair = receiverId ? canonicalPair(user.id, receiverId) : '';
    let conv = conversations.find((c) => c.id === body.conversationId) ||
      (pair ? conversations.find((c) => canonicalPair(c.participants[0], c.participants[1]) === pair) : undefined);
    const now = new Date().toISOString();
    if (!conv && receiverId) {
      conv = {
        id: body.conversationId || `match_${crypto.randomUUID()}`,
        participants: [user.id, receiverId],
        matchedAt: now,
        lastMessageAt: now,
        lastMessageText: '',
        lastMessageSenderId: user.id,
        userMessageCounts: { [user.id]: 0, [receiverId]: 0 },
        userHasSentVoiceNote: { [user.id]: false, [receiverId]: false },
        isVoiceVerified: false,
        isIdentityRevealed: { [user.id]: false, [receiverId]: false },
        unreadCountByUser: { [user.id]: 0, [receiverId]: 0 },
        status: 'active',
        matchSource: body.matchSource || 'match'
      };
      conversations.unshift(conv);
    }
    const existingMsg = body.id ? messages.find((m) => m.id === body.id) : null;
    if (existingMsg) {
      return res.json({ message: existingMsg, conversation: conv });
    }
    const msg = {
      id: body.id || `msg_${crypto.randomUUID()}`,
      conversationId: conv?.id || body.conversationId,
      senderId: user.id,
      receiverId,
      text: body.text,
      imageUrl: body.imageUrl,
      voiceUrl: body.voiceUrl,
      voiceDuration: body.voiceDuration,
      isVoiceNote: Boolean(body.isVoiceNote),
      replyTo: body.replyTo,
      read: false,
      createdAt: body.createdAt || now
    };
    messages.push(msg);
    if (conv) {
      conv.lastMessageAt = now;
      conv.lastMessageText = msg.text || (msg.isVoiceNote ? '🎤 Voice message' : '📷 Photo');
      conv.lastMessageSenderId = user.id;
    }
    return res.status(201).json({ message: msg, conversation: conv });
  });

  router.get('/match/likes', (_req, res) => res.json({ likes }));
  router.post('/match/likes', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const like = {
      id: req.body?.id || `like_${crypto.randomUUID()}`,
      fromUserId: user.id,
      toUserId: req.body?.toUserId,
      type: req.body?.type || 'single_tap_like',
      createdAt: new Date().toISOString()
    };
    const idx = likes.findIndex((l) => l.fromUserId === like.fromUserId && l.toUserId === like.toUserId);
    if (idx >= 0) likes[idx] = like;
    else likes.unshift(like);
    return res.status(201).json({ like });
  });

  // Shared collections
  router.get('/collections/:name', (req, res) => {
    return res.json({ items: getCollection(req.params.name) });
  });
  router.post('/collections/:name', (req, res) => {
    const col = getCollection(req.params.name);
    const item = req.body?.item;
    if (item && item.id) {
      const idx = col.findIndex((entry) => entry.id === item.id);
      if (idx >= 0) col[idx] = item;
      else col.unshift(item);
      return res.status(201).json({ item });
    }
    return res.json({ ok: true });
  });
  router.delete('/collections/:name', (req, res) => {
    const col = getCollection(req.params.name);
    const id = String(req.query.id || req.body?.id || '');
    const idx = col.findIndex((entry) => entry.id === id);
    if (idx >= 0) col.splice(idx, 1);
    return res.json({ ok: true });
  });

  // Community, moments, events, job inquiries
  router.get('/community/messages', (req, res) => {
    const { kind, roomId } = req.query;
    return res.json({
      messages: communityMessages.filter((m) => m.kind === kind && m.roomId === roomId)
    });
  });
  router.post('/community/messages', (req, res) => {
    if (req.body?.action === 'delete') return res.json({ ok: true });
    const msg = req.body?.message || req.body;
    if (msg?.id && !communityMessages.some((m) => m.id === msg.id)) {
      communityMessages.push(msg);
    }
    return res.status(201).json({ message: msg });
  });

  router.get('/community/page-threads', (_req, res) => res.json({ threads: pageThreads }));
  router.post('/community/page-threads', (req, res) => {
    const thread = req.body?.thread;
    if (thread?.id) {
      const idx = pageThreads.findIndex((t) => t.id === thread.id);
      if (idx >= 0) pageThreads[idx] = thread;
      else pageThreads.unshift(thread);
    }
    return res.status(201).json({ thread });
  });

  router.get('/moments', (_req, res) => res.json({ moments }));
  router.post('/moments', (req, res) => {
    const moment = req.body?.moment;
    if (moment?.id) {
      const idx = moments.findIndex((m) => m.id === moment.id);
      if (idx >= 0) moments[idx] = moment;
      else moments.unshift(moment);
    }
    return res.status(201).json({ moment });
  });
  router.delete('/moments', (req, res) => {
    const id = String(req.query.id || '');
    const idx = moments.findIndex((m) => m.id === id);
    if (idx >= 0) moments.splice(idx, 1);
    return res.json({ ok: true });
  });

  router.get('/events', (_req, res) => res.json({ events }));
  router.post('/events', (req, res) => {
    const ev = req.body?.event;
    if (ev?.id) {
      const idx = events.findIndex((e) => e.id === ev.id);
      if (idx >= 0) events[idx] = ev;
      else events.unshift(ev);
    }
    return res.status(201).json({ event: ev });
  });

  router.get('/job-inquiries', (_req, res) => res.json({ threads: jobInquiries }));
  router.post('/job-inquiries', (req, res) => {
    const thread = req.body?.thread;
    if (thread?.id) {
      const idx = jobInquiries.findIndex((t) => t.id === thread.id);
      if (idx >= 0) jobInquiries[idx] = thread;
      else jobInquiries.unshift(thread);
    }
    return res.status(201).json({ thread });
  });
  router.get('/job-inquiry-messages', (req, res) => {
    const threadId = String(req.query.threadId || '');
    return res.json({ messages: jobInquiryMessages.filter((m) => m.threadId === threadId) });
  });
  router.post('/job-inquiry-messages', (req, res) => {
    const msg = req.body?.message || req.body;
    if (msg?.id) jobInquiryMessages.push(msg);
    return res.status(201).json({ message: msg });
  });

  // Admin & Moderation & Support
  router.get('/admin/traffic', (_req, res) => {
    const now = new Date().toISOString();
    const map = new Map<string, { page: string; visits: number; totalDurationSeconds: number }>();
    for (const v of pageViews) {
      const existing = map.get(v.page) || { page: v.page, visits: 0, totalDurationSeconds: 0 };
      existing.visits += 1;
      existing.totalDurationSeconds += v.durationSeconds;
      map.set(v.page, existing);
    }
    return res.json({
      stats: Array.from(map.values()),
      totalViews: pageViews.length,
      viewsToday: pageViews.length,
      activeUsers: users.map((u) => ({
        userId: u.id,
        currentPage: u.currentPage || 'discover',
        lastBeatAt: u.lastSeenAt || now,
        sessionStartAt: u.lastSeenAt || now
      }))
    });
  });

  router.get('/admin/kyc', (_req, res) => res.json({ submissions: kycSubmissions }));
  router.post('/admin/kyc/:id', (req, res) => {
    const sub = kycSubmissions.find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ error: 'Submission not found.' });
    sub.status = req.body?.status === 'approved' ? 'approved' : 'rejected';
    sub.rejectionReason = req.body?.rejectionReason;
    sub.reviewedAt = new Date().toISOString();
    return res.json({ submission: sub });
  });
  router.post('/admin/assign', (req, res) => {
    const target = users.find((u) => u.id === req.body?.userId);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (typeof req.body?.canReviewKyc === 'boolean') target.canReviewKyc = req.body.canReviewKyc;
    if (typeof req.body?.canApproveWallets === 'boolean') target.canApproveWallets = req.body.canApproveWallets;
    if (typeof req.body?.canSendBroadcasts === 'boolean') target.canSendBroadcasts = req.body.canSendBroadcasts;
    return res.json({
      ok: true,
      userId: target.id,
      flags: {
        canReviewKyc: target.canReviewKyc,
        canApproveWallets: target.canApproveWallets,
        canSendBroadcasts: target.canSendBroadcasts
      }
    });
  });

  router.get('/audit-logs', (_req, res) => res.json({ logs: auditLogs }));
  router.post('/audit-logs', (req, res) => {
    const log = req.body?.log || req.body;
    if (log?.id) auditLogs.unshift(log);
    return res.status(201).json({ log });
  });

  router.get('/reports', (_req, res) => res.json({ reports }));
  router.post('/reports', (req, res) => {
    const rep = req.body?.report || req.body;
    if (rep?.id) {
      const idx = reports.findIndex((r) => r.id === rep.id);
      if (idx >= 0) reports[idx] = { ...reports[idx], ...rep };
      else reports.unshift(rep);
    }
    return res.status(201).json({ report: rep });
  });

  router.get('/broadcasts', (_req, res) => res.json({ broadcasts }));
  router.post('/broadcasts', (req, res) => {
    const b = req.body?.broadcast || req.body;
    if (b?.id) {
      const idx = broadcasts.findIndex((entry) => entry.id === b.id);
      if (idx >= 0) broadcasts[idx] = { ...broadcasts[idx], ...b };
      else broadcasts.unshift(b);
    }
    return res.status(201).json({ broadcast: b });
  });

  router.get('/support', (_req, res) => res.json({ messages: supportMessages }));
  router.post('/support', (req, res) => {
    const msg = req.body?.message || req.body;
    if (msg?.id) supportMessages.push(msg);
    return res.status(201).json({ message: msg });
  });

  // KYC, Escrow, Push, Calls, Presence, Fapshi
  router.get('/kyc/submissions', (_req, res) => res.json({ submissions: kycSubmissions }));
  router.post('/kyc/submissions', (req, res) => {
    const sub = { ...(req.body || {}), id: req.body?.id || `kyc_${crypto.randomUUID()}`, status: 'pending' };
    kycSubmissions.unshift(sub);
    return res.status(201).json({ submission: sub });
  });

  router.get('/escrow', (_req, res) => res.json({ contracts: escrows }));
  router.get('/escrow/disputes', (_req, res) => res.json({ disputes: escrows.filter((e) => e.status === 'disputed') }));
  router.post('/escrow/dispute/resolve', (_req, res) => res.json({ ok: true }));

  router.get('/push/config', (_req, res) => res.json({ enabled: false, publicKey: '' }));
  router.get('/push/notifications', (_req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    return res.json({ notifications: notifications.filter((n) => n.appUserId === user.id) });
  });
  router.post('/push/subscribe', (_req, res) => res.json({ ok: true }));
  router.post('/push/unsubscribe', (_req, res) => res.json({ ok: true }));
  router.post('/push/notify', (_req, res) => res.json({ ok: true }));
  router.post('/push/read', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const ids = Array.isArray(req.body?.ids) ? new Set(req.body.ids) : null;
    for (let i = notifications.length - 1; i >= 0; i--) {
      if (notifications[i].appUserId !== user.id) continue;
      if (!ids || ids.has(notifications[i].id)) notifications.splice(i, 1);
    }
    return res.json({ ok: true });
  });

  router.get('/follows', (_req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    return res.json({
      following: follows.filter((f) => f.followerId === user.id).map((f) => f.followedId),
      followers: follows.filter((f) => f.followedId === user.id).map((f) => f.followerId)
    });
  });
  router.post('/follows', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const targetUserId = String(req.body?.userId || req.body?.targetUserId || '').trim();
    if (!targetUserId || targetUserId === user.id) {
      return res.status(400).json({ error: 'Choose another member to follow.' });
    }
    const exists = follows.some((f) => f.followerId === user.id && f.followedId === targetUserId);
    if (!exists) {
      const now = new Date().toISOString();
      follows.push({ followerId: user.id, followedId: targetUserId, createdAt: now });
      if (req.body?.silent !== true) {
        notifications.unshift({
          id: crypto.randomUUID(),
          appUserId: targetUserId,
          title: user.displayName,
          senderName: user.displayName,
          senderAppUserId: user.id,
          senderPhoto: user.profilePicture,
          body: 'Started following you',
          fullBody: 'Started following you',
          type: 'follow',
          tag: `follow-${user.id}-${targetUserId}`,
          url: '/?tab=lifestyle',
          createdAt: now,
          delivered: 0,
          readAt: null
        });
      }
    }
    return res.status(exists ? 200 : 201).json({
      ok: true,
      following: true,
      userId: targetUserId,
      notified: !exists && req.body?.silent !== true
    });
  });
  router.delete('/follows', (req, res) => {
    const user = getActiveUser();
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const targetUserId = String(req.body?.userId || req.body?.targetUserId || '').trim();
    const idx = follows.findIndex((f) => f.followerId === user.id && f.followedId === targetUserId);
    if (idx >= 0) follows.splice(idx, 1);
    return res.json({ ok: true, following: false, userId: targetUserId, removed: idx >= 0 });
  });

  router.get('/calls/signals', (_req, res) => res.json({ signals: callSignals }));
  router.post('/calls/signals', (req, res) => {
    const sig = { ...(req.body || {}), id: callSignals.length + 1, createdAt: new Date().toISOString() };
    callSignals.push(sig);
    return res.status(201).json({ signal: sig });
  });
  router.get('/calls/ice', (_req, res) =>
    res.json({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })
  );
  router.get('/calls/history', (_req, res) => res.json({ history: callHistory }));
  router.post('/calls/history', (_req, res) => res.json({ ok: true }));

  router.post('/presence', (req, res) => {
    const user = getActiveUser();
    if (user) {
      user.lastSeenAt = new Date().toISOString();
      if (typeof req.body?.currentPage === 'string') user.currentPage = req.body.currentPage;
    }
    return res.json({ ok: true });
  });

  router.post('/page-view', (req, res) => {
    pageViews.push({
      page: String(req.body?.page || 'discover'),
      durationSeconds: Number(req.body?.durationSeconds || 0),
      createdAt: new Date().toISOString()
    });
    return res.json({ ok: true });
  });

  router.get('/fapshi/config', (_req, res) =>
    res.json({
      configured: false,
      collectionEnabled: false,
      environment: 'sandbox',
      payoutConfigured: false,
      payoutEnabled: false,
      payoutEnvironment: 'sandbox'
    })
  );
  router.get('/fapshi/orders/pending', (_req, res) => res.json({ orders: [] }));
  router.get('/fapshi/orders/history', (_req, res) => res.json({ orders: [] }));
  router.get('/fapshi/payout/history', (_req, res) => res.json({ payouts: [] }));

  router.use((_req, res) => {
    return res.status(404).json({ error: 'Preview API endpoint not found.' });
  });

  return router;
}
