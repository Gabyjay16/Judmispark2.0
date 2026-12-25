import React, { useState } from 'react';
import {
  UserProfile,
  LifestylePost,
  LifestylePostComment,
  LifestyleCommentReply,
  MomentStory,
  SocialPage,
  PageChatThread,
  PageChatMessage,
  ChatReplyQuote,
  ModerationReport
} from '../types';
import { storage } from '../utils/storage';
import { useDeepLinkGlow } from '../utils/deepLinkGlow';
import { useTranslation } from '../utils/i18n';
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { PresenceBadge } from './PresenceBadge';
import { RoommateView } from './RoommateView';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';
import {
  SwipeToReplyBubble,
  ReplyQuotePreview,
  ReplyComposerBanner
} from './SwipeToReplyBubble';
import { MessageTicks, markChatRead } from './MessageTicks';
import {
  AlertTriangle,
  Heart,
  Plus,
  Lock,
  BadgeCheck,
  MessageCircle,
  Send,
  Users,
  Store,
  Clock,
  X,
  Upload,
  UserPlus,
  UserCheck,
  EyeOff,
  MapPin,
  Zap,
  Car,
  Search,
  Trash2,
  Share2,
  Check,
  CornerDownRight,
  Image as ImageIcon,
  Globe,
  Flag,
  ShieldCheck,
  Building2,
  Home
} from 'lucide-react';

interface LifestylePagesViewProps {
  currentUser: UserProfile;
  onOpenProfile?: (user: UserProfile) => void;
  onNavigate?: (tab: 'linkup' | 'travel' | 'talk' | 'jobs' | 'events') => void;
  onOpenKYC?: () => void;
  onDiscover?: () => void;
  balanceCfa?: number;
  onPurchaseRoommateAccess?: () => Promise<{ ok: boolean; message: string }>;
  onOpenChatWithUser?: (ownerId: string, initialMessage?: string) => void;
  onRefreshBalance?: () => void;
}

export const LifestylePagesView: React.FC<LifestylePagesViewProps> = ({
  currentUser,
  onOpenProfile,
  onNavigate,
  onOpenKYC,
  onDiscover,
  balanceCfa = 0,
  onPurchaseRoommateAccess,
  onOpenChatWithUser,
  onRefreshBalance
}) => {
  const { lang } = useTranslation();
  const { glowProps } = useDeepLinkGlow();
  const txText = (en: string, fr: string) => (lang === 'fr' ? fr : en);
  const [subTab, setSubTab] = useState<'feed' | 'pages' | 'page_chats' | 'roommate'>('feed');
  const [searchPeopleQuery, setSearchPeopleQuery] = useState('');

  const [followedIds, setFollowedIds] = useState<string[]>(storage.getFollowedUserIds(currentUser.id));
  const [posts, setPosts] = useState<LifestylePost[]>(storage.getLifestylePosts());
  const [moments, setMoments] = useState<MomentStory[]>(storage.getMoments());
  const [pages, setPages] = useState<SocialPage[]>(storage.getSocialPages());
  const [pageThreads, setPageThreads] = useState<PageChatThread[]>(storage.getPageChatThreads());

  const myOwnedPages = pages.filter((p) => p.ownerId === currentUser.id);

  // Remembered post visibility preference ('public' = all users, false = followers only)
  const [isPublicVisibility, setIsPublicVisibility] = useState<boolean>(() =>
    storage.getLifestylePublicVisibilityPref(currentUser.id)
  );

  // Modals
  const [isCreatingMoment, setIsCreatingMoment] = useState(false);
  const [newMoment, setNewMoment] = useState({
    mediaUrl: '',
    mediaType: 'image' as 'image' | 'video',
    caption: ''
  });
  const [viewingMoment, setViewingMoment] = useState<MomentStory | null>(null);
  const [momentCommentText, setMomentCommentText] = useState('');
  const [momentZoom, setMomentZoom] = useState(1);
  const [momentPan, setMomentPan] = useState({ x: 0, y: 0 });
  const momentPointerRef = React.useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [isCreatingPost, setIsCreatingPost] = useState(false);
  const [newPost, setNewPost] = useState({
    caption: '',
    mediaUrl: '',
    mediaType: 'image' as 'image' | 'video',
    authorType: 'user' as 'user' | 'page',
    selectedPageId: myOwnedPages[0]?.id || ''
  });

  const [isCreatingPage, setIsCreatingPage] = useState(false);
  const [newPage, setNewPage] = useState({
    name: '',
    handle: '',
    category: 'Lifestyle & Creators',
    bio: '',
    town: currentUser.town || 'Bamenda',
    avatarUrl: currentUser.profilePicture,
    hideOwnerIdentity: false
  });

  // Report Page Modal
  const [reportingPage, setReportingPage] = useState<SocialPage | null>(null);
  const [reportCategory, setReportCategory] = useState<ModerationReport['category']>('Scam');
  const [reportReason, setReportReason] = useState('');
  const [reportEvidencePhotos, setReportEvidencePhotos] = useState<string[]>([]);

  // Page Chat
  const [activeThread, setActiveThread] = useState<PageChatThread | null>(null);
  const [threadMessages, setThreadMessages] = useState<PageChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  const pageTypingTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const tId = activeThread?.id;
  
  return () => {
      if (pageTypingTimerRef.current) window.clearTimeout(pageTypingTimerRef.current);
      if (tId) {
        realtime.sendTyping(`page_${tId}`, currentUser.id, currentUser.displayName, false);
      }
    };
  }, [activeThread?.id, currentUser.id, currentUser.displayName]);

  // Server-sync the open page chat (initial load + live polling).
  React.useEffect(() => {
    const threadId = activeThread?.id;
    if (!threadId) return;
    let cancelled = false;
    const load = () => {
      void storage.hydratePageChat(threadId).then((msgs) => {
        if (!cancelled) {
          setThreadMessages(msgs);
          markChatRead('/api/community/messages', { kind: 'page', roomId: threadId });
        }
      });
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeThread?.id]);

  // Comments
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentPhotoDrafts, setCommentPhotoDrafts] = useState<Record<string, string>>({});
  const [openCommentsByPost, setOpenCommentsByPost] = useState<Record<string, boolean>>({});
  const [replyTarget, setReplyTarget] = useState<{
    postId: string;
    commentId: string;
    targetAuthorId: string;
    targetAuthorName: string;
  } | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyPhotoDrafts, setReplyPhotoDrafts] = useState<Record<string, string>>({});
  const [viewingCommentPhoto, setViewingCommentPhoto] = useState<string | null>(null);
  const [sharedPostId, setSharedPostId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const q = searchPeopleQuery.trim().toLowerCase();

  const refreshAll = () => {
    setFollowedIds(storage.getFollowedUserIds(currentUser.id));
    setPosts(storage.getLifestylePosts());
    setMoments(storage.getMoments());
    setPages(storage.getSocialPages());
    setPageThreads(storage.getPageChatThreads());
  };

  // Follows, posts, moments and pages hydrate from the server on login and on
  // the periodic refresh; keep this view in sync without a manual reload.
  React.useEffect(() => {
    refreshAll();
    const onHydrated = () => refreshAll();
    window.addEventListener('judmispark_storage_hydrated', onHydrated);
    return () => window.removeEventListener('judmispark_storage_hydrated', onHydrated);
  }, [currentUser.id]);

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (url: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    void processAndUploadMediaFile(file, { publicUpload: true }).then((url) => {
      if (url) onResult(url);
    });
  };

  const handleMediaUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (url: string, mediaType: 'image' | 'video') => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setFeedback(txText('Please choose a photo or video file.', 'Veuillez choisir un fichier photo ou vidéo.'));
      return;
    }
    void processAndUploadMediaFile(file, { publicUpload: true }).then((url) => {
      if (url) onResult(url, isVideo ? 'video' : 'image');
    });
  };

  const handleReportPhotosUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.slice(0, 6 - reportEvidencePhotos.length).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      void processAndUploadMediaFile(file).then((res) => {
        if (res) {
          setReportEvidencePhotos((prev) => [...prev.slice(0, 5), res]);
        }
      });
    });
    e.target.value = '';
  };

  const handleVisibilityChange = (checked: boolean) => {
    setIsPublicVisibility(checked);
    storage.setLifestylePublicVisibilityPref(currentUser.id, checked);
  };

  const handleToggleFollowUser = async (targetId: string) => {
    if (!targetId || targetId === currentUser.id) return;
    const wasFollowing = followedIds.includes(targetId);
    const next = !wasFollowing;
    setFollowedIds((prev) =>
      next ? Array.from(new Set([...prev, targetId])) : prev.filter((id) => id !== targetId)
    );
    const result = await storage.setFollowUser(currentUser.id, targetId, next);
    refreshAll();
    if (result !== next) {
      setFeedback(
        next
          ? txText('Could not follow this member. Please try again.', 'Impossible de suivre ce membre. Réessayez.')
          : txText('Could not unfollow this member. Please try again.', 'Impossible de ne plus suivre ce membre. Réessayez.')
      );
    }
  };

  const handleToggleFollowPage = (pageId: string) => {
    const targetPage = pages.find((pg) => pg.id === pageId);
    if (targetPage) {
      storage.collectionInteract('social_pages', pageId, targetPage.followerIds.includes(currentUser.id) ? 'unfollow' : 'follow');
    }
    const updated = pages.map((pg) => {
      if (pg.id !== pageId) return pg;
      const follows = pg.followerIds.includes(currentUser.id);
      return {
        ...pg,
        followerIds: follows
          ? pg.followerIds.filter((id) => id !== currentUser.id)
          : [...pg.followerIds, currentUser.id]
      };
    });
    storage.setSocialPages(updated);
    setPages(updated);
  };

  const handleCreateMoment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMoment.mediaUrl) {
      setFeedback(txText('Please upload a photo or video for your 24h Moment.', 'Veuillez importer une photo ou vidéo pour votre Moment 24h.'));
      return;
    }
    const now = Date.now();
    const story: MomentStory = {
      id: `mom_${now}`,
      userId: currentUser.id,
      userName: currentUser.displayName,
      userPhoto: currentUser.profilePicture,
      mediaUrl: newMoment.mediaUrl,
      mediaType: newMoment.mediaType,
      visibility: isPublicVisibility ? 'public' : 'followers',
      caption: newMoment.caption.trim() || undefined,
      viewedBy: [],
      likedBy: [],
      comments: [],
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 3600 * 1000).toISOString()
    };
    storage.setMoments([story, ...moments]);
    setNewMoment({ mediaUrl: '', mediaType: 'image', caption: '' });
    setIsCreatingMoment(false);
    refreshAll();
  };

  const handleOpenMoment = (m: MomentStory) => {
    setMomentZoom(1);
    setMomentPan({ x: 0, y: 0 });
    setMomentCommentText('');
    if (!m.viewedBy.includes(currentUser.id)) {
      storage.momentInteract(m.id, 'view');
      const updated = moments.map((item) =>
        item.id === m.id ? { ...item, viewedBy: [...item.viewedBy, currentUser.id] } : item
      );
      storage.setMoments(updated);
      setMoments(updated);
      setViewingMoment(updated.find((item) => item.id === m.id) || m);
      return;
    }
    setViewingMoment(m);
  };

  const updateViewingMoment = (updater: (moment: MomentStory) => MomentStory): MomentStory | undefined => {
    if (!viewingMoment) return undefined;
    const updated = moments.map((item) => (item.id === viewingMoment.id ? updater(item) : item));
    storage.setMoments(updated);
    setMoments(updated);
    const next = updated.find((item) => item.id === viewingMoment.id);
    if (next) setViewingMoment(next);
    return next;
  };

  const handleToggleMomentLike = () => {
    if (!viewingMoment) return;
    const likedBy = viewingMoment.likedBy || [];
    const alreadyLiked = likedBy.includes(currentUser.id);
    storage.momentInteract(viewingMoment.id, alreadyLiked ? 'unlike' : 'like');
    updateViewingMoment((moment) => ({
      ...moment,
      likedBy: alreadyLiked
        ? (moment.likedBy || []).filter((id) => id !== currentUser.id)
        : [...(moment.likedBy || []), currentUser.id]
    }));
    if (!alreadyLiked && viewingMoment.userId !== currentUser.id) {
      storage.addNotification({
        id: `notif_mom_like_${Date.now()}`,
        userId: viewingMoment.userId,
        title: currentUser.displayName,
        message: txText('liked your moment ❤️', 'a aimé votre moment ❤️'),
        type: 'match',
        relatedId: viewingMoment.id,
        senderId: currentUser.id,
        groupKey: `peer:${currentUser.id}`,
        read: false,
        createdAt: new Date().toISOString()
      });
    }
  };

  const handleAddMomentComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingMoment) return;
    const text = momentCommentText.trim();
    if (!text) return;
    const comment = {
      id: `momc_${Date.now()}`,
      userId: currentUser.id,
      userName: currentUser.displayName,
      userPhoto: currentUser.profilePicture,
      text,
      createdAt: new Date().toISOString()
    };
    updateViewingMoment((moment) => ({
      ...moment,
      comments: [...(moment.comments || []), comment]
    }));
    storage.momentInteract(viewingMoment.id, 'comment', comment);
    setMomentCommentText('');
    if (viewingMoment.userId !== currentUser.id) {
      storage.addNotification({
        id: `notif_mom_comment_${Date.now()}`,
        userId: viewingMoment.userId,
        title: currentUser.displayName,
        message: text,
        type: 'message',
        relatedId: viewingMoment.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    }
  };

  const goToAdjacentMoment = (direction: 'next' | 'prev') => {
    if (!viewingMoment) return;
    const index = visibleMoments.findIndex((item) => item.id === viewingMoment.id);
    if (index < 0) return;
    const target =
      direction === 'next' ? visibleMoments[index + 1] : visibleMoments[index - 1];
    if (!target) {
      if (direction === 'next') setViewingMoment(null);
      return;
    }
    handleOpenMoment(target);
  };

  const clampMomentPan = (value: number) => Math.max(-220, Math.min(220, value));

  const handleMomentPointerDown = (e: React.PointerEvent) => {
    momentPointerRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: momentPan.x,
      origY: momentPan.y
    };
  };

  const handleMomentPointerMove = (e: React.PointerEvent) => {
    const start = momentPointerRef.current;
    if (!start || start.pointerId !== e.pointerId || momentZoom <= 1) return;
    setMomentPan({
      x: clampMomentPan(start.origX + (e.clientX - start.startX)),
      y: clampMomentPan(start.origY + (e.clientY - start.startY))
    });
  };

  const handleMomentPointerUp = (e: React.PointerEvent) => {
    const start = momentPointerRef.current;
    momentPointerRef.current = null;
    if (!start || start.pointerId !== e.pointerId || momentZoom > 1) return;
    const dx = e.clientX - start.startX;
    const dy = e.clientY - start.startY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      goToAdjacentMoment(dx < 0 ? 'next' : 'prev');
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPost.mediaUrl || !newPost.caption.trim()) {
      setFeedback(txText('Please add both a photo or video and caption.', 'Veuillez ajouter une photo ou vidéo ainsi qu’une légende.'));
      return;
    }

    const postingAsPage =
      newPost.authorType === 'page'
        ? myOwnedPages.find((p) => p.id === newPost.selectedPageId) || myOwnedPages[0]
        : undefined;

    if (postingAsPage && (postingAsPage.status === 'suspended' || postingAsPage.status === 'banned')) {
      setFeedback(txText('This page is currently suspended awaiting admin review and cannot publish new posts.', 'Cette page est actuellement suspendue en attente d’examen par l’administrateur et ne peut pas publier.'));
      return;
    }

    const token = `sig_${Math.random().toString(36).substring(2, 10)}_priv`;
    const post: LifestylePost = {
      id: `life_${Date.now()}`,
      authorId: currentUser.id,
      authorName: postingAsPage ? postingAsPage.name : currentUser.displayName,
      authorUsername: postingAsPage ? postingAsPage.handle : currentUser.username,
      authorPhoto: postingAsPage ? postingAsPage.avatarUrl : currentUser.profilePicture,
      authorType: postingAsPage ? 'page' : 'user',
      pageId: postingAsPage?.id,
      pageName: postingAsPage?.name,
      pageAvatar: postingAsPage?.avatarUrl,
      caption: newPost.caption.trim(),
      mediaUrl: newPost.mediaUrl,
      mediaType: newPost.mediaType,
      visibility: isPublicVisibility ? 'public' : 'followers',
      signedToken: token,
      town: postingAsPage ? postingAsPage.town : currentUser.town,
      likedBy: [],
      createdAt: new Date().toISOString()
    };
    storage.setLifestylePosts([post, ...posts]);
    setNewPost({
      caption: '',
      mediaUrl: '',
      mediaType: 'image',
      authorType: 'user',
      selectedPageId: myOwnedPages[0]?.id || ''
    });
    setIsCreatingPost(false);
    refreshAll();
  };

  const handleToggleLikePost = (postId: string) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (targetPost) {
      storage.collectionInteract('lifestyle_posts', postId, targetPost.likedBy.includes(currentUser.id) ? 'unlike' : 'like');
    }
    const updated = posts.map((p) => {
      if (p.id !== postId) return p;
      const liked = p.likedBy.includes(currentUser.id);
      return {
        ...p,
        likedBy: liked ? p.likedBy.filter((id) => id !== currentUser.id) : [...p.likedBy, currentUser.id]
      };
    });
    storage.setLifestylePosts(updated);
    setPosts(updated);
  };

  const handleAddPostComment = (e: React.FormEvent, post: LifestylePost) => {
    e.preventDefault();
    const text = (commentDrafts[post.id] || '').trim();
    const photo = commentPhotoDrafts[post.id] || '';
    if (!text && !photo) return;

    const newComment: LifestylePostComment = {
      id: `lcmt_${Date.now()}`,
      postId: post.id,
      authorId: currentUser.id,
      authorName: currentUser.displayName || currentUser.fullName,
      authorUsername: currentUser.username,
      authorPhoto: currentUser.profilePicture,
      text,
      imageUrl: photo || undefined,
      createdAt: new Date().toISOString()
    };

    const updated = storage.addLifestyleComment(post.id, newComment);
    setPosts(updated);
    setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
    setCommentPhotoDrafts((prev) => {
      const next = { ...prev };
      delete next[post.id];
      return next;
    });

    if (post.authorId !== currentUser.id) {
      storage.addNotification({
        id: `notif_lcmt_${Date.now()}`,
        userId: post.authorId,
        title: txText(`${currentUser.displayName} commented on your post`, `${currentUser.displayName} a commenté votre publication`),
        message: text || txText('Sent a photo in comments', 'A envoyé une photo en commentaire'),
        type: 'system',
        relatedId: post.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    }
  };

  const handleDeletePostComment = (postId: string, commentId: string) => {
    const updated = storage.deleteLifestyleComment(postId, commentId, currentUser.id);
    setPosts(updated);
  };

  const handleAddCommentReply = (
    e: React.FormEvent,
    post: LifestylePost,
    comment: LifestylePostComment
  ) => {
    e.preventDefault();
    const text = (replyDrafts[comment.id] || '').trim();
    const photo = replyPhotoDrafts[comment.id] || '';
    if (!text && !photo) return;

    const targetName =
      replyTarget?.commentId === comment.id
        ? replyTarget.targetAuthorName
        : comment.authorName;
    const targetAuthorId =
      replyTarget?.commentId === comment.id
        ? replyTarget.targetAuthorId
        : comment.authorId;

    const newReply: LifestyleCommentReply = {
      id: `lrep_${Date.now()}`,
      commentId: comment.id,
      authorId: currentUser.id,
      authorName: currentUser.displayName || currentUser.fullName,
      authorUsername: currentUser.username,
      authorPhoto: currentUser.profilePicture,
      replyToName: targetName,
      text,
      imageUrl: photo || undefined,
      createdAt: new Date().toISOString()
    };

    const updated = storage.addLifestyleCommentReply(post.id, comment.id, newReply);
    setPosts(updated);
    setReplyDrafts((prev) => ({ ...prev, [comment.id]: '' }));
    setReplyPhotoDrafts((prev) => {
      const next = { ...prev };
      delete next[comment.id];
      return next;
    });
    setReplyTarget(null);

    if (targetAuthorId !== currentUser.id) {
      storage.addNotification({
        id: `notif_lrep_${Date.now()}`,
        userId: targetAuthorId,
        title: txText(`${currentUser.displayName} replied to your comment`, `${currentUser.displayName} a répondu à votre commentaire`),
        message: text || txText('Sent a photo reply', 'A envoyé une photo en réponse'),
        type: 'system',
        relatedId: post.id,
        read: false,
        createdAt: new Date().toISOString()
      });
    }
  };

  const handleDeleteCommentReply = (postId: string, commentId: string, replyId: string) => {
    const updated = storage.deleteLifestyleCommentReply(postId, commentId, replyId, currentUser.id);
    setPosts(updated);
  };

  const handleSharePost = async (post: LifestylePost) => {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    const shareText = `${post.authorName} ${txText('on', 'sur')} Judmi (${post.town}): "${post.caption}" — ${shareUrl}`;

    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${post.authorName} ${txText('on', 'sur')} Judmi`,
          text: `${post.authorName}: ${post.caption}`,
          url: shareUrl
        });
        shared = true;
      } catch {
        // Fallback to clipboard copy
      }
    }

    if (!shared && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText);
      } catch {
        // Ignore clipboard permission errors
      }
    }

    const updated = storage.incrementLifestyleShareCount(post.id);
    setPosts(updated);
    setSharedPostId(post.id);
    setTimeout(() => {
      setSharedPostId((prev) => (prev === post.id ? null : prev));
    }, 2500);
  };

  const handleCreatePage = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.kycStatus !== 'approved') {
      setFeedback(txText('Identity Verification (KYC) is required before creating a Social Page.', 'La vérification d’identité (KYC) est requise avant de créer une Page Sociale.'));
      return;
    }
    if (!newPage.name.trim() || !newPage.handle.trim()) {
      setFeedback(txText('Page name and @handle are required.', 'Le nom de la page et le @pseudo sont requis.'));
      return;
    }
    const cleanHandle = newPage.handle.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (pages.some((p) => p.handle.toLowerCase() === cleanHandle)) {
      setFeedback(txText('That page @handle is already taken.', 'Ce @pseudo de page est déjà utilisé.'));
      return;
    }

    const page: SocialPage = {
      id: `page_${Date.now()}`,
      ownerId: currentUser.id,
      ownerName: currentUser.displayName,
      hideOwnerIdentity: newPage.hideOwnerIdentity,
      name: newPage.name.trim(),
      handle: cleanHandle,
      category: newPage.category,
      bio: newPage.bio.trim() || txText('Official page on Judmi', 'Page officielle sur Judmi'),
      town: newPage.town,
      avatarUrl: newPage.avatarUrl || currentUser.profilePicture,
      isVerified: true,
      followerIds: [currentUser.id],
      createdAt: new Date().toISOString()
    };
    storage.setSocialPages([page, ...pages]);
    setNewPage({
      name: '',
      handle: '',
      category: 'Lifestyle & Creators',
      bio: '',
      town: currentUser.town || 'Bamenda',
      avatarUrl: currentUser.profilePicture,
      hideOwnerIdentity: false
    });
    setIsCreatingPage(false);
    refreshAll();
    setFeedback(txText(`Social Page "${page.name}" launched!`, `Page Sociale « ${page.name} » lancée !`));
  };

  const handleSubmitPageReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingPage || !reportReason.trim()) return;
    const report: ModerationReport = {
      id: `rep_pg_${Date.now()}`,
      reporterId: currentUser.id,
      reporterName: currentUser.displayName,
      targetType: 'social_page',
      targetId: reportingPage.id,
      targetUserId: reportingPage.ownerId,
      targetUserName: `${reportingPage.name} (@${reportingPage.handle})`,
      category: reportCategory,
      reason: reportReason.trim(),
      evidencePhotos: reportEvidencePhotos,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    const res = storage.addReport(report);
    refreshAll();
    setReportingPage(null);
    setReportReason('');
    setReportEvidencePhotos([]);
    setFeedback(
      res.autoSuspended
        ? txText(
            'Report submitted. Because more than 8 users reported this page, it has been automatically suspended awaiting admin action.',
            'Signalement envoyé. Plus de 8 utilisateurs ayant signalé cette page, elle a été automatiquement suspendue en attente d’action.'
          )
        : txText('Page report submitted to Platform Admin with your evidence.', 'Signalement envoyé à l’administrateur avec vos preuves.')
    );
  };

  const handleOpenPageChat = (page: SocialPage) => {
    if (page.ownerId === currentUser.id) {
      setSubTab('page_chats');
      return;
    }
    const existing = pageThreads.find(
      (t) => t.pageId === page.id && t.visitorId === currentUser.id
    );
    let thread = existing;
    if (!thread) {
      thread = {
        id: `pg_thr_${Date.now()}`,
        pageId: page.id,
        pageName: page.name,
        pageAvatar: page.avatarUrl,
        visitorId: currentUser.id,
        visitorName: currentUser.displayName,
        ownerId: page.ownerId,
        lastMessageText: txText('Started a page inquiry', 'A démarré une discussion'),
        lastMessageAt: new Date().toISOString()
      };
      const next = [thread, ...pageThreads];
      storage.setPageChatThreads(next);
      setPageThreads(next);
    }
    setActiveThread(thread);
    setThreadMessages(storage.getPageChatMessages(thread.id));
    setReplyingTo(null);
  };

  const handleOpenExistingThread = (thread: PageChatThread) => {
    setActiveThread(thread);
    setThreadMessages(storage.getPageChatMessages(thread.id));
    setReplyingTo(null);
  };

  const handleSendPageMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !chatInput.trim()) return;
    const msg: PageChatMessage = {
      id: `pg_msg_${Date.now()}`,
      threadId: activeThread.id,
      senderId: currentUser.id,
      senderName:
        activeThread.ownerId === currentUser.id
          ? `${activeThread.pageName} (${txText('Owner', 'Propriétaire')})`
          : currentUser.displayName,
      text: chatInput.trim(),
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString()
    };
    storage.addPageChatMessage(msg);
    if (pageTypingTimerRef.current) window.clearTimeout(pageTypingTimerRef.current);
    realtime.sendTyping(`page_${activeThread.id}`, currentUser.id, currentUser.displayName, false);
    const updatedThreads = pageThreads.map((t) =>
      t.id === activeThread.id
        ? { ...t, lastMessageText: msg.text, lastMessageAt: msg.createdAt }
        : t
    );
    storage.setPageChatThreads(updatedThreads);
    setPageThreads(updatedThreads);
    setThreadMessages(storage.getPageChatMessages(activeThread.id));
    setChatInput('');
    setReplyingTo(null);

    // The other party is push-notified by the server when the message syncs.
  };

  // Visibility filtering: the Lifestyle feed is a FOLLOWING feed. It only
  // shows your own posts, posts from members you follow, and posts from pages
  // you own or follow (suspended/banned targets stay hidden).
  const isPostVisibleToViewer = (p: LifestylePost) => {
    const allPlatformUsers = storage.getUsers();
    const authorUser = allPlatformUsers.find((u) => u.id === p.authorId);
    if (
      authorUser &&
      (authorUser.status === 'suspended' || authorUser.status === 'banned') &&
      p.authorId !== currentUser.id
    ) {
      return false;
    }
    if (p.authorType === 'page' && p.pageId) {
      const pg = pages.find((item) => item.id === p.pageId);
      if (pg && (pg.status === 'suspended' || pg.status === 'banned') && pg.ownerId !== currentUser.id) {
        return false;
      }
      if (p.authorId === currentUser.id || (pg && pg.ownerId === currentUser.id)) return true;
      return Boolean(pg?.followerIds.includes(currentUser.id));
    }
    if (p.authorId === currentUser.id) return true;
    return followedIds.includes(p.authorId);
  };

  const followersFeedPosts = posts
    .filter(isPostVisibleToViewer)
    .filter(
      (p) =>
        !q ||
        p.authorName.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.town.toLowerCase().includes(q)
    );

  // 24h moments are visible only from people you follow (plus your own).
  const nowMs = Date.now();
  const visibleMoments = moments
    .filter(
      (m) =>
        new Date(m.expiresAt).getTime() > nowMs &&
        (m.userId === currentUser.id || followedIds.includes(m.userId))
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Following · 24h feed: followed members with an active moment first (latest
  // moment each), then followed members who are quiet today.
  const platformUsers = storage.getUsers();
  const followingFeed = followedIds
    .map((id) => platformUsers.find((u) => u.id === id))
    .filter((u): u is UserProfile => Boolean(u))
    .filter((u) => u.status === 'active' && u.id !== currentUser.id)
    .map((user) => ({
      user,
      moment: visibleMoments.find((m) => m.userId === user.id) || null
    }))
    .sort((a, b) => {
      if (a.moment && !b.moment) return -1;
      if (!a.moment && b.moment) return 1;
      if (a.moment && b.moment) {
        return new Date(b.moment.createdAt).getTime() - new Date(a.moment.createdAt).getTime();
      }
      return a.user.displayName.localeCompare(b.user.displayName);
    });

  const momentTimeLeft = (expiresAt: string) => {
    const ms = new Date(expiresAt).getTime() - Date.now();
    if (ms <= 0) return '';
    const hours = Math.floor(ms / 3600000);
    const mins = Math.max(1, Math.round((ms % 3600000) / 60000));
    if (hours >= 1) return txText(`${hours}h left`, `${hours}h restantes`);
    return txText(`${mins}m left`, `${mins}min restantes`);
  };

  const filteredPages = pages.filter((pg) => {
    const isHidden = (pg.status === 'suspended' || pg.status === 'banned') && pg.ownerId !== currentUser.id;
    if (isHidden) return false;
    return (
      !q ||
      pg.name.toLowerCase().includes(q) ||
      pg.handle.toLowerCase().includes(q) ||
      pg.category.toLowerCase().includes(q)
    );
  });

  const myThreads = pageThreads.filter(
    (t) => t.visitorId === currentUser.id || t.ownerId === currentUser.id
  );

  const renderPostCard = (post: LifestylePost) => {
    const isLiked = post.likedBy.includes(currentUser.id);
    const postComments = post.comments || [];
    const isCommentsOpen = Boolean(openCommentsByPost[post.id]);
    const shareCount = post.shareCount || 0;
    const isJustShared = sharedPostId === post.id;
    const isPagePost = post.authorType === 'page' && Boolean(post.pageId);
    const postPage = isPagePost ? pages.find((pg) => pg.id === post.pageId) : undefined;
    const isOwnPost = post.authorId === currentUser.id;
    const isFollowingAuthorOrPage = isPagePost && postPage
      ? postPage.followerIds.includes(currentUser.id)
      : followedIds.includes(post.authorId);

    return (
      <div
        key={post.id}
        className={`bg-white border border-[#EFE3DB] rounded-3xl overflow-hidden shadow-sm ${glowProps([post.id, post.pageId]).className}`}
        onClickCapture={glowProps([post.id, post.pageId]).onClickCapture}
      >
        {/* Top Row with Follow Button at TOP RIGHT */}
        <div className="p-3.5 flex items-center justify-between gap-2">
          <div
            onClick={() => {
              if (!isPagePost) {
                const authorUser = storage.getUsers().find((u) => u.id === post.authorId);
                if (authorUser && onOpenProfile) onOpenProfile(authorUser);
              }
            }}
            className={`flex items-center gap-2.5 min-w-0 ${!isPagePost ? 'cursor-pointer' : ''}`}
          >
            <img
              src={post.authorPhoto}
              alt={post.authorName}
              className="w-9 h-9 rounded-full object-cover border border-[#E5D7CE] shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-extrabold text-[#2D151E] truncate">
                  {post.authorName}
                </p>
                {isPagePost && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-0.5">
                    <Building2 size={9} /> {txText('Page', 'Page')}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[#8A767E] flex items-center gap-1.5 flex-wrap">
                <span>
                  {post.town} · {new Date(post.createdAt).toLocaleDateString()}
                </span>
                {post.visibility === 'public' ? (
                  <span className="text-[#FF4A70] font-bold inline-flex items-center gap-0.5">
                    · <Globe size={10} /> {txText('Public', 'Public')}
                  </span>
                ) : (
                  <span className="text-emerald-700 font-bold inline-flex items-center gap-0.5">
                    · <Lock size={10} /> {txText('Followers', 'Abonnés')}
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Top-right Follow & Report actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!isOwnPost && (
              <button
                type="button"
                onClick={() =>
                  void (isPagePost && postPage
                    ? handleToggleFollowPage(postPage.id)
                    : handleToggleFollowUser(post.authorId))
                }
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  isFollowingAuthorOrPage
                    ? 'bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E]'
                    : 'bg-[#FF4A70] text-white shadow-xs'
                }`}
              >
                {isFollowingAuthorOrPage ? <UserCheck size={11} /> : <UserPlus size={11} />}
                <span>{isFollowingAuthorOrPage ? txText('Following', 'Abonné') : txText('Follow', 'Suivre')}</span>
              </button>
            )}
            {isPagePost && postPage && (
              <button
                type="button"
                onClick={() => setReportingPage(postPage)}
                title={txText('Report Page', 'Signaler la page')}
                className="p-1.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] hover:text-rose-600 cursor-pointer"
              >
                <Flag size={12} />
              </button>
            )}
          </div>
        </div>

        {post.mediaType === 'video' || post.mediaUrl.startsWith('data:video/') ? (
          <video
            src={post.mediaUrl}
            controls
            playsInline
            className="w-full max-h-96 object-cover bg-black"
          />
        ) : (
          <img
            src={post.mediaUrl}
            alt={post.caption}
            className="w-full max-h-96 object-cover bg-[#FAF4F0]"
          />
        )}

        <div className="p-4 space-y-3">
          <p className="text-xs text-[#2D151E] leading-relaxed">{post.caption}</p>

          {/* Bottom Action Bar: Like, Comment, Share (full unobstructed width) */}
          <div className="flex items-center justify-between pt-2 border-t border-[#F4EAE3] gap-2">
            <button
              type="button"
              onClick={() => handleToggleLikePost(post.id)}
              className={`flex items-center gap-1.5 text-xs font-bold cursor-pointer transition ${
                isLiked ? 'text-[#FF4A70]' : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              <Heart size={16} className={isLiked ? 'fill-[#FF4A70]' : ''} />
              <span>
                {post.likedBy.length} {post.likedBy.length === 1 ? txText('Like', 'J’aime') : txText('Likes', 'J’aime')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenCommentsByPost((prev) => ({
                  ...prev,
                  [post.id]: !isCommentsOpen
                }));
              }}
              className={`flex items-center gap-1.5 text-xs font-bold cursor-pointer transition ${
                isCommentsOpen ? 'text-[#FF4A70]' : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              <MessageCircle size={16} />
              <span>
                {postComments.length} {postComments.length === 1 ? txText('Comment', 'Commentaire') : txText('Comments', 'Commentaires')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSharePost(post)}
              className={`flex items-center gap-1.5 text-xs font-bold cursor-pointer transition ${
                isJustShared ? 'text-emerald-600' : 'text-[#8A767E] hover:text-[#2D151E]'
              }`}
            >
              {isJustShared ? <Check size={16} /> : <Share2 size={16} />}
              <span>
                {isJustShared ? txText('Shared!', 'Partagé !') : shareCount > 0 ? `${txText('Share', 'Partager')} (${shareCount})` : txText('Share', 'Partager')}
              </span>
            </button>
          </div>

          {/* Comments List & Photo/Reply Controls */}
          {isCommentsOpen && (
            <div className="space-y-2.5 pt-2 border-t border-[#F4EAE3]">
              {postComments.length === 0 ? (
                <p className="text-[11px] text-[#8A767E] text-center py-1">
                  {txText('No comments yet. Be the first to comment!', 'Aucun commentaire. Soyez le premier à commenter !')}
                </p>
              ) : (
                <div className="space-y-2">
                  {postComments.map((comment) => {
                    const isMine = comment.authorId === currentUser.id;
                    const commentReplies = comment.replies || [];
                    const isReplyingHere =
                      replyTarget?.postId === post.id && replyTarget?.commentId === comment.id;
                    return (
                      <div key={comment.id} className="space-y-1.5">
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              const u = storage.getUsers().find((usr) => usr.id === comment.authorId);
                              if (u && onOpenProfile) onOpenProfile(u);
                            }}
                            className="shrink-0 cursor-pointer"
                          >
                            {comment.authorPhoto ? (
                              <img
                                src={comment.authorPhoto}
                                alt={comment.authorName}
                                className="w-7 h-7 rounded-full object-cover border border-[#E5D7CE]"
                              />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] text-[11px] font-extrabold flex items-center justify-center">
                                {comment.authorName.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div className="bg-[#FAF4F0] border border-[#EFE3DB] rounded-2xl px-3 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-extrabold text-[#2D151E] truncate">
                                  {comment.authorName}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[10px] text-[#8A767E]">
                                    {new Date(comment.createdAt).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                  {isMine && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePostComment(post.id, comment.id)}
                                      title={txText('Delete comment', 'Supprimer le commentaire')}
                                      className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  )}
                                </div>
                              </div>
                              {comment.text && (
                                <p className="text-xs text-[#2D151E] mt-0.5 leading-snug break-words">
                                  {comment.text}
                                </p>
                              )}
                              {comment.imageUrl && (
                                <img
                                  src={comment.imageUrl}
                                  alt={txText('Comment attachment', 'Pièce jointe')}
                                  onClick={() => setViewingCommentPhoto(comment.imageUrl || null)}
                                  className="mt-1.5 rounded-xl max-h-52 w-auto max-w-full object-cover border border-[#E5D7CE] cursor-pointer hover:opacity-95 transition"
                                />
                              )}
                            </div>

                            <div className="flex items-center gap-3 px-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyTarget(
                                    isReplyingHere
                                      ? null
                                      : {
                                          postId: post.id,
                                          commentId: comment.id,
                                          targetAuthorId: comment.authorId,
                                          targetAuthorName: comment.authorName
                                        }
                                  )
                                }
                                className={`inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition ${
                                  isReplyingHere
                                    ? 'text-[#FF4A70]'
                                    : 'text-[#8A767E] hover:text-[#2D151E]'
                                }`}
                              >
                                <CornerDownRight size={11} />
                                <span>{isReplyingHere ? txText('Cancel', 'Annuler') : txText('Reply', 'Répondre')}</span>
                              </button>
                              {commentReplies.length > 0 && (
                                <span className="text-[10px] text-[#8A767E] font-medium">
                                  {commentReplies.length}{' '}
                                  {commentReplies.length === 1 ? txText('reply', 'réponse') : txText('replies', 'réponses')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {commentReplies.length > 0 && (
                          <div className="ml-8 pl-2.5 border-l-2 border-[#EFE3DB] space-y-1.5">
                            {commentReplies.map((reply) => {
                              const isMyReply = reply.authorId === currentUser.id;
                              return (
                                <div key={reply.id} className="flex items-start gap-2">
                                  {reply.authorPhoto ? (
                                    <img
                                      src={reply.authorPhoto}
                                      alt={reply.authorName}
                                      className="w-6 h-6 rounded-full object-cover border border-[#E5D7CE] shrink-0"
                                    />
                                  ) : (
                                    <div className="w-6 h-6 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] text-[10px] font-extrabold flex items-center justify-center shrink-0">
                                      {reply.authorName.charAt(0).toUpperCase()}
                                    </div>
                                  )}

                                  <div className="flex-1 min-w-0">
                                    <div className="bg-[#FAF4F0]/80 border border-[#EFE3DB] rounded-2xl px-2.5 py-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-extrabold text-[#2D151E] truncate">
                                          {reply.authorName}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="text-[10px] text-[#8A767E]">
                                            {new Date(reply.createdAt).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit'
                                            })}
                                          </span>
                                          {isMyReply && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleDeleteCommentReply(
                                                  post.id,
                                                  comment.id,
                                                  reply.id
                                                )
                                              }
                                              title={txText('Delete reply', 'Supprimer la réponse')}
                                              className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer"
                                            >
                                              <Trash2 size={10} />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      {(reply.text || reply.replyToName) && (
                                        <p className="text-[11px] text-[#2D151E] mt-0.5 leading-snug break-words">
                                          {reply.replyToName && (
                                            <span className="font-bold text-[#FF4A70] mr-1">
                                              @{reply.replyToName}
                                            </span>
                                          )}
                                          {reply.text}
                                        </p>
                                      )}
                                      {reply.imageUrl && (
                                        <img
                                          src={reply.imageUrl}
                                          alt={txText('Reply attachment', 'Pièce jointe')}
                                          onClick={() =>
                                            setViewingCommentPhoto(reply.imageUrl || null)
                                          }
                                          className="mt-1.5 rounded-xl max-h-44 w-auto max-w-full object-cover border border-[#E5D7CE] cursor-pointer hover:opacity-95 transition"
                                        />
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReplyTarget({
                                          postId: post.id,
                                          commentId: comment.id,
                                          targetAuthorId: reply.authorId,
                                          targetAuthorName: reply.authorName
                                        })
                                      }
                                      className="px-2 pt-0.5 text-[10px] font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                                    >
                                      {txText('Reply', 'Répondre')}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {isReplyingHere && (
                          <div className="ml-8 space-y-1.5 pt-0.5">
                            {replyPhotoDrafts[comment.id] && (
                              <div className="relative inline-block">
                                <img
                                  src={replyPhotoDrafts[comment.id]}
                                  alt={txText('Reply preview', 'Aperçu')}
                                  className="h-16 w-16 rounded-xl object-cover border border-[#E5D7CE]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReplyPhotoDrafts((prev) => {
                                      const next = { ...prev };
                                      delete next[comment.id];
                                      return next;
                                    })
                                  }
                                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#2D151E] text-white flex items-center justify-center shadow cursor-pointer"
                                >
                                  <X size={10} />
                                </button>
                              </div>
                            )}
                            <form
                              onSubmit={(e) => handleAddCommentReply(e, post, comment)}
                              className="flex items-center gap-1.5"
                            >
                              <label
                                title={txText('Attach photo to reply', 'Joindre une photo')}
                                className="p-1.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] hover:text-[#FF4A70] transition cursor-pointer shrink-0"
                              >
                                <ImageIcon size={13} />
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => {
                                    handleImageUpload(e, (url) =>
                                      setReplyPhotoDrafts((prev) => ({
                                        ...prev,
                                        [comment.id]: url
                                      }))
                                    );
                                    e.target.value = '';
                                  }}
                                  className="hidden"
                                />
                              </label>
                              <input
                                type="text"
                                value={replyDrafts[comment.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [comment.id]: e.target.value
                                  }))
                                }
                                placeholder={txText(
                                  `Reply to ${replyTarget?.targetAuthorName || comment.authorName}...`,
                                  `Répondre à ${replyTarget?.targetAuthorName || comment.authorName}...`
                                )}
                                className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] focus:border-[#FF4A70] focus:outline-none rounded-full px-3 py-1.5 text-[11px] text-[#2D151E]"
                              />
                              <button
                                type="submit"
                                disabled={
                                  !(replyDrafts[comment.id] || '').trim() &&
                                  !replyPhotoDrafts[comment.id]
                                }
                                className="p-1.5 rounded-full bg-[#FF4A70] text-white cursor-pointer disabled:opacity-40 transition shrink-0"
                              >
                                <Send size={12} />
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Write a Comment Input */}
              <div className="space-y-1.5 pt-1">
                {commentPhotoDrafts[post.id] && (
                  <div className="ml-9 relative inline-block">
                    <img
                      src={commentPhotoDrafts[post.id]}
                      alt={txText('Comment attachment preview', 'Aperçu')}
                      className="h-20 w-20 rounded-xl object-cover border border-[#E5D7CE]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCommentPhotoDrafts((prev) => {
                          const next = { ...prev };
                          delete next[post.id];
                          return next;
                        })
                      }
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#2D151E] text-white flex items-center justify-center shadow cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                )}

                <form
                  onSubmit={(e) => handleAddPostComment(e, post)}
                  className="flex items-center gap-1.5"
                >
                  <label
                    title={txText('Attach photo', 'Joindre une photo')}
                    className="p-2 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] hover:text-[#FF4A70] transition cursor-pointer shrink-0"
                  >
                    <ImageIcon size={14} />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        handleImageUpload(e, (url) =>
                          setCommentPhotoDrafts((prev) => ({
                            ...prev,
                            [post.id]: url
                          }))
                        );
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    id={`comment-input-${post.id}`}
                    type="text"
                    value={commentDrafts[post.id] || ''}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder={txText('Write a comment...', 'Écrire un commentaire...')}
                    className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] focus:border-[#FF4A70] focus:outline-none rounded-full px-3.5 py-2 text-xs text-[#2D151E]"
                  />
                  <button
                    type="submit"
                    disabled={
                      !(commentDrafts[post.id] || '').trim() && !commentPhotoDrafts[post.id]
                    }
                    className="p-2 rounded-full bg-[#FF4A70] text-white cursor-pointer disabled:opacity-40 transition shrink-0"
                  >
                    <Send size={13} />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-md md:max-w-2xl mx-auto w-full px-4 py-3 space-y-4 pb-24">
      {/* Top row: quick section pills; no heading so all four fit on one line */}
      <div className="flex items-center justify-center gap-1 flex-wrap">
          {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('linkup')}
                className="px-2.5 py-2 rounded-full bg-white hover:bg-[#F8EFEA] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Zap size={12} className="text-[#F39C24]" />
                <span>Link Up</span>
              </button>
          )}

              <button
                type="button"
                onClick={() => setSubTab('roommate')}
                className={`px-2.5 py-2 rounded-full border text-[11px] font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0 ${
                  subTab === 'roommate'
                    ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                    : 'bg-white hover:bg-[#F8EFEA] border-[#E5D7CE] text-[#2D151E]'
                }`}
              >
                <Home size={12} className={subTab === 'roommate' ? 'text-white' : 'text-[#FF4A70]'} />
                <span>{txText('Roommate', 'Colocataire')}</span>
              </button>

          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('travel')}
                className="px-2.5 py-2 rounded-full bg-white hover:bg-[#F8EFEA] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Car size={12} className="text-[#FF4A70]" />
                <span>{txText('Travel', 'Trajets')}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('talk')}
                className="px-2.5 py-2 rounded-full bg-white hover:bg-[#F8EFEA] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageCircle size={12} className="text-[#FF4A70]" />
                <span>Talk</span>
              </button>
            </>
          )}
      </div>

      {/* Search people & pages */}
      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A767E]" />
        <input
          type="text"
          value={searchPeopleQuery}
          onChange={(e) => {
            setSearchPeopleQuery(e.target.value);
          }}
          placeholder={txText('Search people or pages...', 'Rechercher des personnes ou des pages...')}
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#EFE3DB] rounded-full text-xs text-[#2D151E] placeholder:text-[#8A767E] shadow-2xs focus:outline-none focus:border-[#FF4A70]"
        />
      </div>

      {feedback && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Moments Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#2D151E]">Moments</h3>
            <span className="text-[11px] text-[#8A767E] flex items-center gap-1">
              <Clock size={11} /> {txText('24h stories', 'Stories 24h')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (subTab === 'pages') {
                setIsCreatingPage(true);
              } else {
                setNewPost((prev) => ({
                  ...prev,
                  selectedPageId: prev.selectedPageId || myOwnedPages[0]?.id || ''
                }));
                setIsCreatingPost(true);
              }
            }}
            className="px-3 py-1.5 rounded-full text-xs font-bold text-[#2D151E] hover:bg-white border border-transparent hover:border-[#E5D7CE] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            <span>{subTab === 'pages' ? txText('New Page', 'Nouvelle page') : txText('Post', 'Publier')}</span>
          </button>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setIsCreatingMoment(true)}
            className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
          >
            <div className="w-14 h-14 rounded-full border-2 border-dashed border-[#FF4A70] bg-white flex items-center justify-center text-[#FF4A70] group-hover:scale-105 transition">
              <Plus size={20} />
            </div>
            <span className="text-[11px] font-semibold text-[#2D151E]">{txText('Your Moment', 'Votre Moment')}</span>
          </button>

          {visibleMoments.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleOpenMoment(m)}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
            >
              <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] group-hover:scale-105 transition">
                {m.mediaType === 'video' || m.mediaUrl.startsWith('data:video/') ? (
                  <video
                    src={m.mediaUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-13 h-13 rounded-full object-cover border-2 border-white pointer-events-none"
                  />
                ) : (
                  <img
                    src={m.mediaUrl}
                    alt={m.userName}
                    className="w-13 h-13 rounded-full object-cover border-2 border-white"
                  />
                )}
              </div>
              <span className="text-[11px] font-semibold text-[#2D151E] max-w-[60px] truncate">
                {m.userName}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-[#EAE0D8]" />

      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('Latest from people you follow', 'Publications des personnes suivies')}</h3>
        {onDiscover && (
          <button
            type="button"
            onClick={onDiscover}
            className="px-3.5 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer whitespace-nowrap bg-white text-[#2D151E] border-[#E5D7CE] hover:bg-[#F8EFEA]"
          >
            {txText('Find people', 'Trouver des membres')}
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F2E7DF] border border-[#E5D7CE] rounded-2xl text-xs font-bold">
        <button
          type="button"
          onClick={() => setSubTab('feed')}
          className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            subTab === 'feed' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          <Users size={13} />
          <span>{txText('Feed', 'Fil')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('pages')}
          className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            subTab === 'pages' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          <Store size={13} />
          <span>{txText('Social Pages', 'Pages Sociales')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('page_chats')}
          className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            subTab === 'page_chats' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          <MessageCircle size={13} />
          <span>{txText('Page Chats', 'Chats Pages')} ({myThreads.length})</span>
        </button>
      </div>

      {subTab === 'roommate' && onPurchaseRoommateAccess && onOpenChatWithUser && (
        <RoommateView
          currentUser={currentUser}
          balanceCfa={balanceCfa}
          onPurchaseAccess={onPurchaseRoommateAccess}
          onOpenChatWithUser={onOpenChatWithUser}
          onOpenProfile={onOpenProfile}
          onRefreshBalance={onRefreshBalance}
        />
      )}

      {/* Following · 24h feed: only people the viewer follows, with their
          active 24h moments. */}
      {subTab === 'feed' && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-3.5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] text-white flex items-center justify-center shrink-0 shadow-sm">
                <Clock size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#2D151E] truncate">
                  {txText('Following · 24h feed', 'Abonnements · Fil 24h')}
                </p>
                <p className="text-[10px] text-[#8A767E] truncate">
                  {txText('Fresh 24h moments from people you follow', 'Moments 24h récents des personnes que vous suivez')}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-[#2D151E] bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-2.5 py-1 shrink-0">
              {followedIds.length} {txText('Following', 'Abonnements')}
            </span>
          </div>

          {followingFeed.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF4F0] border border-dashed border-[#E5D7CE] p-4 text-center space-y-2">
              <p className="text-xs font-extrabold text-[#2D151E]">
                {txText('You are not following anyone yet', 'Vous ne suivez encore personne')}
              </p>
              <p className="text-[11px] text-[#8A767E] max-w-xs mx-auto">
                {txText(
                  'Follow people from Discover — their 24h moments and posts will show up here.',
                  'Suivez des membres depuis Découvrir — leurs moments 24h et publications apparaîtront ici.'
                )}
              </p>
              {onDiscover && (
                <button
                  type="button"
                  onClick={onDiscover}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF7558] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <UserPlus size={13} />
                  <span>{txText('Find people in Discover', 'Trouver des membres dans Découvrir')}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
              {followingFeed.map(({ user, moment }) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    if (moment) handleOpenMoment(moment);
                    else if (onOpenProfile) onOpenProfile(user);
                  }}
                  className="min-w-[132px] max-w-[132px] text-left rounded-2xl overflow-hidden border border-[#E5D7CE] bg-[#FAF4F0] shrink-0 cursor-pointer group"
                >
                  {moment ? (
                    <div className="relative h-28 w-full bg-neutral-900 overflow-hidden">
                      {moment.mediaType === 'video' || moment.mediaUrl.startsWith('data:video/') ? (
                        <video
                          src={moment.mediaUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                      ) : (
                        <img
                          src={moment.mediaUrl}
                          alt={moment.userName}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                      )}
                      <span className="absolute top-1.5 left-1.5 p-0.5 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF874F]">
                        <img
                          src={user.profilePicture}
                          alt={user.displayName}
                          className="w-7 h-7 rounded-full object-cover border-2 border-white"
                        />
                      </span>
                      <span className="absolute top-1.5 right-1.5 text-[9px] font-extrabold bg-black/65 text-white rounded-full px-1.5 py-0.5">
                        {momentTimeLeft(moment.expiresAt)}
                      </span>
                      <span className="absolute bottom-1.5 left-1.5 text-[9px] font-bold text-white bg-[#FF4A70] rounded-full px-1.5 py-0.5 inline-flex items-center gap-0.5 shadow-sm">
                        <Clock size={9} /> 24h
                      </span>
                    </div>
                  ) : (
                    <div className="h-28 w-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#FAF4F0] to-[#F2E7DF]">
                      <span className="p-0.5 rounded-full border-2 border-dashed border-[#E5D7CE]">
                        <img
                          src={user.profilePicture}
                          alt={user.displayName}
                          className="w-11 h-11 rounded-full object-cover"
                        />
                      </span>
                      <span className="text-[9px] font-semibold text-[#8A767E]">
                        {txText('Quiet today', 'Calme aujourd’hui')}
                      </span>
                    </div>
                  )}
                  <div className="p-2">
                    <p className="text-[11px] font-extrabold text-[#2D151E] truncate">{user.displayName}</p>
                    <p className="text-[10px] text-[#8A767E] truncate">
                      {moment
                        ? (moment.caption || txText('New 24h moment', 'Nouveau moment 24h'))
                        : (user.username ? `@${user.username}` : user.town)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 1: FEED */}
      {subTab === 'feed' && (
        <div className="space-y-4">
          {followersFeedPosts.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-3">
              <Users size={28} className="mx-auto text-[#FF4A70]" />
              <div>
                <p className="text-sm font-extrabold text-[#2D151E]">{txText('A little quiet here', 'Un peu calme par ici')}</p>
                <p className="text-xs text-[#8A767E] mt-1 max-w-xs mx-auto">
                  {txText('Follow people from Discover, or share something from your day.', 'Suivez des membres depuis Découvrir, ou partagez un moment de votre journée.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreatingPost(true)}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF7558] text-white text-xs font-extrabold shadow-md shadow-rose-500/20 cursor-pointer"
              >
                {txText('Share a post', 'Partager une publication')}
              </button>
            </div>
          ) : (
            followersFeedPosts.map(renderPostCard)
          )}
        </div>
      )}

      {/* SUB-TAB 2: SOCIAL PAGES */}
      {subTab === 'pages' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsCreatingPage(true)}
              className="py-2 px-4 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Plus size={14} /> {txText('Create Social Page', 'Créer une Page Sociale')}
            </button>
          </div>
          {filteredPages.map((pg) => {
            const isFollowing = pg.followerIds.includes(currentUser.id);
            const isOwner = pg.ownerId === currentUser.id;
            const pagePosts = posts.filter(
              (p) => p.pageId === pg.id && isPostVisibleToViewer(p)
            );
            return (
              <div key={pg.id} className="space-y-2.5">
                <div className="bg-white border border-[#EFE3DB] rounded-3xl p-4 space-y-3 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={pg.avatarUrl}
                        alt={pg.name}
                        className="w-13 h-13 rounded-2xl object-cover border border-[#E5D7CE] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-extrabold text-[#2D151E]">{pg.name}</h3>
                          {pg.isVerified && (
                            <BadgeCheck size={15} className="text-blue-500 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] font-bold text-[#FF4A70]">
                          @{pg.handle} ·{' '}
                          <span className="text-[#8A767E] font-medium">{pg.category}</span>
                        </p>
                        <div className="flex items-center gap-2 text-[11px] text-[#8A767E] mt-0.5 flex-wrap">
                          <span className="flex items-center gap-0.5">
                            <MapPin size={10} /> {pg.town}
                          </span>
                          <span>· {pg.followerIds.length} {txText('followers', 'abonnés')}</span>
                          {pg.hideOwnerIdentity ? (
                            <span className="inline-flex items-center gap-0.5 text-[#8A767E]">
                              · <EyeOff size={10} /> {txText('Owner Hidden', 'Propriétaire masqué')}
                            </span>
                          ) : (
                            <span>· {txText('Managed by', 'Géré par')} {pg.ownerName}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Top-right Follow + Report buttons */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isOwner && (
                        <button
                          type="button"
                          onClick={() => handleToggleFollowPage(pg.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                            isFollowing
                              ? 'bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E]'
                              : 'bg-[#FF4A70] text-white'
                          }`}
                        >
                          {isFollowing ? txText('Following', 'Abonné') : txText('Follow', 'Suivre')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setReportingPage(pg)}
                        title={txText('Report Page', 'Signaler la page')}
                        className="p-2 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] hover:text-rose-600 cursor-pointer"
                      >
                        <Flag size={13} />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-[#2D151E]/90 leading-relaxed">{pg.bio}</p>

                  {(pg.status === 'suspended' || pg.status === 'banned') && (
                    <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] flex items-start gap-2">
                      <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold">
                          {pg.status === 'banned'
                            ? txText('Page Banned by Admin', 'Page bannie par l’administrateur')
                            : txText('Suspended — Awaiting Admin Action', 'Suspendue — En attente d’action admin')}
                        </p>
                        {pg.suspensionReason && (
                          <p className="text-[10px] text-amber-800 mt-0.5">{pg.suspensionReason}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1 border-t border-[#F2E7DF]">
                    {isOwner && pg.status !== 'suspended' && pg.status !== 'banned' && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewPost((prev) => ({
                            ...prev,
                            authorType: 'page',
                            selectedPageId: pg.id
                          }));
                          setIsCreatingPost(true);
                        }}
                        className="flex-1 py-2 rounded-full bg-[#2D151E] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>{txText('Post as Page', 'Publier en tant que page')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenPageChat(pg)}
                      className="flex-1 py-2 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <MessageCircle size={13} />
                      <span>{isOwner ? txText('View Inbox', 'Voir la boîte') : txText('Message Page', 'Écrire à la page')}</span>
                    </button>
                  </div>
                </div>

                {/* Page Posts displayed beneath the page card with full Like/Comment/Share */}
                {pagePosts.length > 0 && (
                  <div className="space-y-3 pl-2 border-l-2 border-[#FF4A70]/30">
                    {pagePosts.map(renderPostCard)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SUB-TAB 3: PAGE CHATS */}
      {subTab === 'page_chats' && (
        <div className="space-y-2.5">
          {myThreads.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-2">
              <MessageCircle size={24} className="mx-auto text-[#FF4A70]" />
              <p className="text-sm font-bold text-[#2D151E]">{txText('No Page Chats Yet', 'Aucune discussion de page')}</p>
              <p className="text-xs text-[#8A767E]">
                {txText('Message any Social Page for customer service, bookings, or business inquiries.', 'Écrivez à n’importe quelle Page Sociale pour le service client, des réservations ou des demandes.')}
              </p>
            </div>
          ) : (
            myThreads.map((t) => {
              const otherPartyId = t.ownerId === currentUser.id ? t.visitorId : t.ownerId;
              const otherParty = storage.getUsers().find((u) => u.id === otherPartyId);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleOpenExistingThread(t)}
                  className="w-full bg-white border border-[#EFE3DB] hover:border-[#FF4A70]/40 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={t.pageAvatar}
                      alt={t.pageName}
                      className="w-11 h-11 rounded-2xl object-cover border border-[#E5D7CE] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-extrabold text-[#2D151E] truncate">
                          {t.pageName} ·{' '}
                          <span className="text-[#8A767E] font-medium">{t.visitorName}</span>
                        </p>
                        <PresenceBadge
                          compact
                          userId={otherPartyId}
                          roomId={`page_${t.id}`}
                          fallbackLastSeen={otherParty?.lastSeenAt}
                          currentUserId={currentUser.id}
                        />
                      </div>
                      <p className="text-[11px] text-[#8A767E] truncate mt-0.5">{t.lastMessageText}</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-[#FF4A70] shrink-0">{txText('Open Chat →', 'Ouvrir →')}</span>
                </button>
              );
            })
          )}
        </div>
      )}

      {/* MODAL: CREATE MOMENT */}
      {isCreatingMoment && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateMoment}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('Share 24h Moment', 'Partager un Moment 24h')}</h3>
              <button type="button" onClick={() => setIsCreatingMoment(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {newMoment.mediaUrl ? (
              <div className="relative">
                {newMoment.mediaType === 'video' ? (
                  <video
                    src={newMoment.mediaUrl}
                    controls
                    playsInline
                    className="w-full h-48 object-cover rounded-2xl bg-black"
                  />
                ) : (
                  <img
                    src={newMoment.mediaUrl}
                    alt="Moment"
                    className="w-full h-48 object-cover rounded-2xl"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setNewMoment({ ...newMoment, mediaUrl: '', mediaType: 'image' })}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed border-[#E5D7CE] rounded-2xl bg-[#FAF4F0] cursor-pointer text-xs font-bold text-[#8A767E]">
                <Upload size={20} className="text-[#FF4A70]" />
                <span>{txText('Upload Moment Photo or Video', 'Importer photo ou vidéo')}</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={(e) =>
                    handleMediaUpload(e, (url, mediaType) =>
                      setNewMoment({ ...newMoment, mediaUrl: url, mediaType })
                    )
                  }
                  className="hidden"
                />
              </label>
            )}
            <input
              type="text"
              value={newMoment.caption}
              onChange={(e) => setNewMoment({ ...newMoment, caption: e.target.value })}
              placeholder={txText('Optional caption (disappears in 24h)...', 'Légende optionnelle (disparaît après 24h)...')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />

            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublicVisibility}
                onChange={(e) => handleVisibilityChange(e.target.checked)}
                className="accent-[#FF4A70] w-4 h-4 mt-0.5 shrink-0 cursor-pointer"
              />
              <div>
                <p className="text-xs font-bold text-[#2D151E]">{txText('Visible to all users (Public)', 'Visible par tous (Public)')}</p>
                <p className="text-[10px] text-[#8A767E] leading-snug">
                  {txText(
                    'Anyone on Judmi can see this, not only people who follow you. Your choice is remembered.',
                    'Tout le monde sur Judmi peut voir ceci, pas seulement vos abonnés. Votre choix est mémorisé.'
                  )}
                </p>
              </div>
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Publish 24h Moment', 'Publier le Moment 24h')}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: VIEW MOMENT */}
      {viewingMoment && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="max-w-sm w-full max-h-[var(--app-vh,100dvh)] overflow-y-auto bg-[#1C1216] rounded-3xl border border-white/10 shadow-2xl">
            <div className="p-3.5 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <img
                  src={viewingMoment.userPhoto}
                  alt={viewingMoment.userName}
                  className="w-8 h-8 rounded-full object-cover"
                />
                <div>
                  <p className="text-xs font-bold">{viewingMoment.userName}</p>
                  <p className="text-[10px] text-white/60">
                    {txText('24h Moment', 'Moment 24h')} · {viewingMoment.viewedBy.length} {txText('views', 'vues')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingMoment(null)}
                className="p-1.5 rounded-full bg-white/10 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="relative overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing"
              onPointerDown={handleMomentPointerDown}
              onPointerMove={handleMomentPointerMove}
              onPointerUp={handleMomentPointerUp}
              onPointerCancel={() => { momentPointerRef.current = null; }}
              onDoubleClick={() => {
                if (viewingMoment.mediaType === 'video' || viewingMoment.mediaUrl.startsWith('data:video/')) return;
                if (momentZoom > 1) {
                  setMomentZoom(1);
                  setMomentPan({ x: 0, y: 0 });
                } else {
                  setMomentZoom(2.5);
                }
              }}
            >
              {viewingMoment.mediaType === 'video' || viewingMoment.mediaUrl.startsWith('data:video/') ? (
                <video
                  src={viewingMoment.mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[55vh] object-contain bg-black"
                />
              ) : (
                <img
                  src={viewingMoment.mediaUrl}
                  alt="Story"
                  draggable={false}
                  style={{
                    transform: `translate(${momentPan.x}px, ${momentPan.y}px) scale(${momentZoom})`,
                    transition: momentPointerRef.current ? 'none' : 'transform 200ms ease-out'
                  }}
                  className="w-full max-h-[55vh] object-cover"
                />
              )}
            </div>
            {viewingMoment.caption && (
              <p className="px-4 pt-3 text-xs text-white text-center">{viewingMoment.caption}</p>
            )}

            {/* Moment actions: like + comments */}
            <div className="px-4 pt-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleMomentLike}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer border ${
                    (viewingMoment.likedBy || []).includes(currentUser.id)
                      ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                      : 'bg-white/10 text-white border-white/20'
                  }`}
                >
                  <Heart size={13} className={(viewingMoment.likedBy || []).includes(currentUser.id) ? 'fill-white' : ''} />
                  <span>{(viewingMoment.likedBy || []).length}</span>
                  <span>{txText('Likes', 'J’aime')}</span>
                </button>
                <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/10 text-white border border-white/20">
                  <MessageCircle size={13} />
                  <span>{(viewingMoment.comments || []).length}</span>
                  <span>{txText('Comments', 'Commentaires')}</span>
                </span>
              </div>

              {(viewingMoment.comments || []).length > 0 && (
                <div className="mt-3 space-y-2 max-h-40 overflow-y-auto pr-1">
                  {(viewingMoment.comments || []).map((comment) => (
                    <div key={comment.id} className="flex items-start gap-2">
                      <img
                        src={comment.userPhoto}
                        alt={comment.userName}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] text-white leading-snug">
                          <span className="font-bold">{comment.userName}</span>{' '}
                          <span className="text-white/85">{comment.text}</span>
                        </p>
                        <p className="text-[9px] text-white/45">
                          {new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddMomentComment} className="flex items-center gap-2 mt-3 pb-4">
                <img
                  src={currentUser.profilePicture}
                  alt={currentUser.displayName}
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
                <input
                  type="text"
                  value={momentCommentText}
                  onChange={(e) => setMomentCommentText(e.target.value)}
                  placeholder={txText('Add a comment...', 'Ajouter un commentaire...')}
                  className="flex-1 min-w-0 bg-white/10 border border-white/15 rounded-full px-3 py-2 text-xs text-white placeholder-white/50 focus:outline-none focus:border-[#FF4A70]"
                />
                <button
                  type="submit"
                  disabled={!momentCommentText.trim()}
                  aria-label={txText('Send comment', 'Envoyer le commentaire')}
                  className="p-2 rounded-full bg-[#FF4A70] text-white cursor-pointer disabled:opacity-40 shrink-0"
                >
                  <Send size={14} />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE LIFESTYLE / PAGE POST */}
      {isCreatingPost && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePost}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {newPost.authorType === 'page'
                  ? txText('Create Social Page Post', 'Publier sur la Page Sociale')
                  : isPublicVisibility
                  ? txText('Create Public Lifestyle Post', 'Créer une publication publique')
                  : txText('Post to Followers Feed', 'Publier pour vos abonnés')}
              </h3>
              <button type="button" onClick={() => setIsCreatingPost(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {myOwnedPages.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">{txText('Post As:', 'Publier en tant que :')}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewPost({ ...newPost, authorType: 'user' })}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      newPost.authorType === 'user'
                        ? 'bg-[#2D151E] text-white border-[#2D151E]'
                        : 'bg-white text-[#8A767E] border-[#E5D7CE]'
                    }`}
                  >
                    {txText('Myself', 'Moi-même')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewPost({ ...newPost, authorType: 'page' })}
                    className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      newPost.authorType === 'page'
                        ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                        : 'bg-white text-[#8A767E] border-[#E5D7CE]'
                    }`}
                  >
                    {txText('My Page', 'Ma Page')}
                  </button>
                </div>
                {newPost.authorType === 'page' && (
                  <select
                    value={newPost.selectedPageId}
                    onChange={(e) => setNewPost({ ...newPost, selectedPageId: e.target.value })}
                    className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                  >
                    {myOwnedPages.map((pg) => (
                      <option key={pg.id} value={pg.id}>
                        {pg.name} (@{pg.handle})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {newPost.mediaUrl ? (
              <div className="relative">
                {newPost.mediaType === 'video' ? (
                  <video
                    src={newPost.mediaUrl}
                    controls
                    playsInline
                    className="w-full h-44 object-cover rounded-2xl bg-black"
                  />
                ) : (
                  <img
                    src={newPost.mediaUrl}
                    alt="Post"
                    className="w-full h-44 object-cover rounded-2xl"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setNewPost({ ...newPost, mediaUrl: '', mediaType: 'image' })}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed border-[#E5D7CE] rounded-2xl bg-[#FAF4F0] cursor-pointer text-xs font-bold text-[#8A767E]">
                <Upload size={20} className="text-[#FF4A70]" />
                <span>{txText('Upload Photo or Video', 'Importer photo ou vidéo')}</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={(e) =>
                    handleMediaUpload(e, (url, mediaType) =>
                      setNewPost({ ...newPost, mediaUrl: url, mediaType })
                    )
                  }
                  className="hidden"
                />
              </label>
            )}
            <textarea
              rows={3}
              required
              value={newPost.caption}
              onChange={(e) => setNewPost({ ...newPost, caption: e.target.value })}
              placeholder={
                isPublicVisibility
                  ? txText('Share a lifestyle update with everyone...', 'Partagez une actualité avec tout le monde...')
                  : txText('Share a lifestyle update with followers...', 'Partagez une actualité avec vos abonnés...')
              }
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />

            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] cursor-pointer">
              <input
                type="checkbox"
                checked={isPublicVisibility}
                onChange={(e) => handleVisibilityChange(e.target.checked)}
                className="accent-[#FF4A70] w-4 h-4 mt-0.5 shrink-0 cursor-pointer"
              />
              <div>
                <p className="text-xs font-bold text-[#2D151E]">{txText('Visible to all users (Public)', 'Visible par tous (Public)')}</p>
                <p className="text-[10px] text-[#8A767E] leading-snug">
                  {txText(
                    'Check to share publicly with all users, not only followers. Choice is remembered for future posts.',
                    'Cochez pour partager publiquement avec tous, pas uniquement vos abonnés. Choix mémorisé.'
                  )}
                </p>
              </div>
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {isPublicVisibility ? txText('Publish to All Users', 'Publier pour tous') : txText('Publish to Followers', 'Publier aux abonnés')}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: CREATE SOCIAL PAGE (KYC-GATED) */}
      {isCreatingPage && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          {currentUser.kycStatus !== 'approved' ? (
            <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-6 space-y-4 text-center shadow-2xl">
              <div className="flex justify-end">
                <button type="button" onClick={() => setIsCreatingPage(false)} className="cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <ShieldCheck size={36} className="mx-auto text-[#FF4A70]" />
              <h3 className="text-base font-black text-[#2D151E]">
                {txText('Identity Verification Required', 'Vérification d’identité requise')}
              </h3>
              <p className="text-xs text-[#8A767E] leading-relaxed">
                {txText(
                  'For community safety, users must complete Identity Verification (KYC) before creating a Social Page.',
                  'Pour la sécurité de la communauté, la vérification d’identité (KYC) est requise avant de créer une Page Sociale.'
                )}
              </p>
              {onOpenKYC && (
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingPage(false);
                    onOpenKYC();
                  }}
                  className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
                >
                  {txText('Verify My Identity Now', 'Vérifier mon identité')}
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleCreatePage}
              className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#2D151E]">{txText('Create Public Social Page', 'Créer une Page Sociale publique')}</h3>
                <button type="button" onClick={() => setIsCreatingPage(false)} className="cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              <input
                type="text"
                required
                value={newPage.name}
                onChange={(e) => setNewPage({ ...newPage, name: e.target.value })}
                placeholder={txText('Business or Creator Page Name', 'Nom de l’entreprise ou page créateur')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
              <input
                type="text"
                required
                value={newPage.handle}
                onChange={(e) => setNewPage({ ...newPage, handle: e.target.value })}
                placeholder={txText('Custom @handle (e.g. bamenda_bakes)', 'Pseudo @personnalisé (ex. bamenda_bakes)')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newPage.category}
                  onChange={(e) => setNewPage({ ...newPage, category: e.target.value })}
                  placeholder={txText('Category', 'Catégorie')}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
                <select
                  value={newPage.town}
                  onChange={(e) => setNewPage({ ...newPage, town: e.target.value })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                >
                  {CAMEROON_TOWN_NAMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={newPage.bio}
                onChange={(e) => setNewPage({ ...newPage, bio: e.target.value })}
                placeholder={txText('Describe what your page offers...', 'Décrivez ce que propose votre page...')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />

              <label className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-[#2D151E]">{txText('Hide Personal Owner Identity', 'Masquer l’identité du propriétaire')}</p>
                  <p className="text-[10px] text-[#8A767E]">
                    {txText('Visitors see your page name without revealing your personal profile.', 'Les visiteurs voient le nom de la page sans voir votre profil personnel.')}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={newPage.hideOwnerIdentity}
                  onChange={(e) => setNewPage({ ...newPage, hideOwnerIdentity: e.target.checked })}
                  className="accent-[#FF4A70] w-4 h-4"
                />
              </label>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
              >
                {txText('Launch Social Page', 'Lancer la Page Sociale')}
              </button>
            </form>
          )}
        </div>
      )}

      {/* MODAL: REPORT SOCIAL PAGE (TEXT + EVIDENCE PHOTOS) */}
      {reportingPage && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitPageReport}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Flag size={16} className="text-rose-600" />
                <span>{txText(`Report Page: ${reportingPage.name}`, `Signaler la page : ${reportingPage.name}`)}</span>
              </h3>
              <button type="button" onClick={() => setReportingPage(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#8A767E] mb-1">{txText('Reason Category', 'Motif du signalement')}</label>
              <select
                value={reportCategory}
                onChange={(e) =>
                  setReportCategory(e.target.value as ModerationReport['category'])
                }
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              >
                <option value="Scam">{txText('Scam / Fraud', 'Arnaque / Fraude')}</option>
                <option value="Fake identity">{txText('Fake identity / Impersonation', 'Fausse identité / Usurpation')}</option>
                <option value="Spam">{txText('Spam / Misleading', 'Spam / Contenu trompeur')}</option>
                <option value="Harassment">{txText('Harassment', 'Harcèlement')}</option>
                <option value="Inappropriate content">{txText('Inappropriate content', 'Contenu inapproprié')}</option>
                <option value="Other">{txText('Other', 'Autre')}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                {txText('Describe what happened', 'Décrivez ce qui s’est passé')}
              </label>
              <textarea
                rows={3}
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder={txText('Explain why you are reporting this page...', 'Expliquez pourquoi vous signalez cette page...')}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
            </div>

            <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-xs font-bold text-[#2D151E] cursor-pointer">
              <ImageIcon size={14} className="text-[#FF4A70]" />
              <span>{txText(`Attach Evidence Photos (${reportEvidencePhotos.length}/6)`, `Joindre des captures (${reportEvidencePhotos.length}/6)`)}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleReportPhotosUpload}
                className="hidden"
              />
            </label>

            {reportEvidencePhotos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {reportEvidencePhotos.map((src, i) => (
                  <div key={i} className="relative rounded-xl overflow-hidden aspect-square border border-[#E5D7CE]">
                    <img src={src} alt={`${txText('Evidence', 'Preuve')} ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setReportEvidencePhotos((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Submit Report to Admin', 'Envoyer le signalement à l’admin')}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: PAGE CHAT DRAWER */}
      {activeThread && (() => {
        const otherPartyId =
          activeThread.ownerId === currentUser.id ? activeThread.visitorId : activeThread.ownerId;
        const otherParty = storage.getUsers().find((u) => u.id === otherPartyId);
        return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full h-[75vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-[#EFE3DB] flex items-center justify-between bg-[#FAF4F0]">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={activeThread.pageAvatar}
                  alt={activeThread.pageName}
                  className="w-9 h-9 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#2D151E] truncate">
                    {activeThread.pageName}
                    {activeThread.ownerId === currentUser.id && (
                      <span className="text-[#8A767E] font-semibold"> · {activeThread.visitorName}</span>
                    )}
                  </p>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <PresenceBadge
                      userId={otherPartyId}
                      roomId={`page_${activeThread.id}`}
                      fallbackLastSeen={otherParty?.lastSeenAt}
                      currentUserId={currentUser.id}
                    />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveThread(null)}
                className="p-1.5 rounded-full bg-white cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#FAF4F0]/50">
              {threadMessages.length === 0 ? (
                <p className="text-center text-xs text-[#8A767E] mt-8">
                  {txText(`Send a message to ${activeThread.pageName}.`, `Envoyez un message à ${activeThread.pageName}.`)}
                </p>
              ) : (
                threadMessages.map((msg) => {
                  const mine = msg.senderId === currentUser.id;
                  const quote: ChatReplyQuote = {
                    messageId: msg.id,
                    senderName: msg.senderName,
                    textPreview: msg.text
                  };
                  return (
                    <SwipeToReplyBubble
                      key={msg.id}
                      alignRight={mine}
                      onReply={() => setReplyingTo(quote)}
                    >
                      <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="text-[10px] text-[#8A767E]">{msg.senderName}</span>
                          {mine && (
                            <button
                              type="button"
                              onClick={() => {
                                if (storage.deletePageChatMessage(msg.id, currentUser.id)) {
                                  setThreadMessages(storage.getPageChatMessages(activeThread.id));
                                  setPageThreads(storage.getPageChatThreads());
                                }
                              }}
                              title={txText('Delete message', 'Supprimer le message')}
                              className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                        <div
                          className={`px-3.5 py-2 rounded-2xl text-xs max-w-[80%] space-y-1 ${
                            mine
                              ? 'bg-[#FF4A70] text-white rounded-br-xs'
                              : 'bg-white border border-[#EFE3DB] text-[#2D151E] rounded-bl-xs'
                          }`}
                        >
                          {msg.replyTo && (
                            <ReplyQuotePreview replyTo={msg.replyTo} onDarkBubble={mine} />
                          )}
                          <span>{msg.text}</span>
                          {mine && <MessageTicks read={msg.read} onDark />}
                        </div>
                      </div>
                    </SwipeToReplyBubble>
                  );
                })
              )}
            </div>

            {replyingTo && (
              <ReplyComposerBanner replyingTo={replyingTo} onCancel={() => setReplyingTo(null)} />
            )}

            <form
              onSubmit={handleSendPageMessage}
              className="p-3 border-t border-[#EFE3DB] flex items-center gap-2 bg-white"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setChatInput(val);
                  if (!activeThread) return;
                  const roomId = `page_${activeThread.id}`;
                  if (pageTypingTimerRef.current) window.clearTimeout(pageTypingTimerRef.current);
                  if (val.trim()) {
                    realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, true);
                    pageTypingTimerRef.current = window.setTimeout(() => {
                      realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                    }, 2000);
                  } else {
                    realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                  }
                }}
                placeholder={txText('Write a customer inquiry...', 'Écrire un message client...')}
                className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-3.5 py-2 text-xs text-[#2D151E] focus:outline-none"
              />
              <button
                type="submit"
                className="p-2.5 rounded-full bg-[#FF4A70] text-white cursor-pointer"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
        );
      })()}

      {/* MODAL: COMMENT PHOTO LIGHTBOX */}
      {viewingCommentPhoto && (
        <div
          onClick={() => setViewingCommentPhoto(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-md w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#EFE3DB]"
          >
            <button
              type="button"
              onClick={() => setViewingCommentPhoto(null)}
              aria-label={txText('Close photo', 'Fermer la photo')}
              className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <X size={16} />
            </button>
            <img
              src={viewingCommentPhoto}
              alt={txText('Comment photo', 'Photo du commentaire')}
              className="w-full max-h-[75vh] object-contain bg-[#FAF4F0]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
