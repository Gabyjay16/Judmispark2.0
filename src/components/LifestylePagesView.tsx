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
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { PresenceBadge } from './PresenceBadge';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';
import {
  SwipeToReplyBubble,
  ReplyQuotePreview,
  ReplyComposerBanner
} from './SwipeToReplyBubble';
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
  Building2
} from 'lucide-react';

interface LifestylePagesViewProps {
  currentUser: UserProfile;
  onOpenProfile?: (user: UserProfile) => void;
  onNavigate?: (tab: 'linkup' | 'travel' | 'talk' | 'jobs' | 'events') => void;
  onOpenKYC?: () => void;
}

export const LifestylePagesView: React.FC<LifestylePagesViewProps> = ({
  currentUser,
  onOpenProfile,
  onNavigate,
  onOpenKYC
}) => {
  const [subTab, setSubTab] = useState<'feed' | 'pages' | 'page_chats'>('feed');
  const [searchPeopleQuery, setSearchPeopleQuery] = useState('');
  const [showFindPeople, setShowFindPeople] = useState(false);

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
  const allUsers = storage
    .getUsers()
    .filter((u) => u.status === 'active' && u.id !== currentUser.id)
    .filter(
      (u) =>
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        u.town.toLowerCase().includes(q)
    );

  const refreshAll = () => {
    setFollowedIds(storage.getFollowedUserIds(currentUser.id));
    setPosts(storage.getLifestylePosts());
    setMoments(storage.getMoments());
    setPages(storage.getSocialPages());
    setPageThreads(storage.getPageChatThreads());
  };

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
      setFeedback('Please choose a photo or video file.');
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

  const handleToggleFollowUser = (targetId: string) => {
    storage.toggleFollowUser(currentUser.id, targetId);
    refreshAll();
  };

  const handleToggleFollowPage = (pageId: string) => {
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
      setFeedback('Please upload a photo or video for your 24h Moment.');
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
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 24 * 3600 * 1000).toISOString()
    };
    storage.setMoments([story, ...moments]);
    setNewMoment({ mediaUrl: '', mediaType: 'image', caption: '' });
    setIsCreatingMoment(false);
    refreshAll();
  };

  const handleOpenMoment = (m: MomentStory) => {
    if (!m.viewedBy.includes(currentUser.id)) {
      const updated = moments.map((item) =>
        item.id === m.id ? { ...item, viewedBy: [...item.viewedBy, currentUser.id] } : item
      );
      storage.setMoments(updated);
      setMoments(updated);
    }
    setViewingMoment(m);
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPost.mediaUrl || !newPost.caption.trim()) {
      setFeedback('Please add both a photo or video and caption.');
      return;
    }

    const postingAsPage =
      newPost.authorType === 'page'
        ? myOwnedPages.find((p) => p.id === newPost.selectedPageId) || myOwnedPages[0]
        : undefined;

    if (postingAsPage && (postingAsPage.status === 'suspended' || postingAsPage.status === 'banned')) {
      setFeedback('This page is currently suspended awaiting admin review and cannot publish new posts.');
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
        title: `${currentUser.displayName} commented on your post`,
        message: text || 'Sent a photo in comments',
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
        title: `${currentUser.displayName} replied to your comment`,
        message: text || 'Sent a photo reply',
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
    const shareText = `${post.authorName} on Judmi (${post.town}): "${post.caption}" — ${shareUrl}`;

    let shared = false;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${post.authorName} on Judmi`,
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
      setFeedback('Identity Verification (KYC) is required before creating a Social Page.');
      return;
    }
    if (!newPage.name.trim() || !newPage.handle.trim()) {
      setFeedback('Page name and @handle are required.');
      return;
    }
    const cleanHandle = newPage.handle.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (pages.some((p) => p.handle.toLowerCase() === cleanHandle)) {
      setFeedback('That page @handle is already taken.');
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
      bio: newPage.bio.trim() || 'Official page on Judmi',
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
    setFeedback(`Social Page "${page.name}" launched!`);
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
        ? `Report submitted. Because more than 8 users reported this page, it has been automatically suspended awaiting admin action.`
        : 'Page report submitted to Platform Admin with your evidence.'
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
        lastMessageText: 'Started a page inquiry',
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
          ? `${activeThread.pageName} (Owner)`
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

    const recipientId =
      activeThread.ownerId === currentUser.id ? activeThread.visitorId : activeThread.ownerId;
    storage.addNotification({
      id: `notif_pg_${Date.now()}`,
      userId: recipientId,
      title: `New Page Message • ${activeThread.pageName}`,
      message: `${msg.senderName}: ${msg.text}`,
      type: 'page_message',
      relatedId: activeThread.id,
      read: false,
      createdAt: msg.createdAt
    });
  };

  // Visibility filtering for both User posts & Social Page posts (hide suspended/banned targets)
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
      if (p.visibility === 'public') return true;
      if (p.authorId === currentUser.id) return true;
      return Boolean(pg?.followerIds.includes(currentUser.id));
    }
    if (p.visibility === 'public') return true;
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

  const visibleMoments = moments.filter(
    (m) =>
      m.visibility !== 'followers' ||
      m.userId === currentUser.id ||
      followedIds.includes(m.userId)
  );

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
        className="bg-white border border-[#EFE3DB] rounded-3xl overflow-hidden shadow-sm"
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
                    <Building2 size={9} /> Page
                  </span>
                )}
              </div>
              <p className="text-[10px] text-[#8A767E] flex items-center gap-1.5 flex-wrap">
                <span>
                  {post.town} · {new Date(post.createdAt).toLocaleDateString()}
                </span>
                {post.visibility === 'public' ? (
                  <span className="text-[#FF4A70] font-bold inline-flex items-center gap-0.5">
                    · <Globe size={10} /> Public
                  </span>
                ) : (
                  <span className="text-emerald-700 font-bold inline-flex items-center gap-0.5">
                    · <Lock size={10} /> Followers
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
                  isPagePost && postPage
                    ? handleToggleFollowPage(postPage.id)
                    : handleToggleFollowUser(post.authorId)
                }
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  isFollowingAuthorOrPage
                    ? 'bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E]'
                    : 'bg-[#FF4A70] text-white shadow-xs'
                }`}
              >
                {isFollowingAuthorOrPage ? <UserCheck size={11} /> : <UserPlus size={11} />}
                <span>{isFollowingAuthorOrPage ? 'Following' : 'Follow'}</span>
              </button>
            )}
            {isPagePost && postPage && (
              <button
                type="button"
                onClick={() => setReportingPage(postPage)}
                title="Report Page"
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
                {post.likedBy.length} {post.likedBy.length === 1 ? 'Like' : 'Likes'}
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
                {postComments.length} {postComments.length === 1 ? 'Comment' : 'Comments'}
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
                {isJustShared ? 'Shared!' : shareCount > 0 ? `Share (${shareCount})` : 'Share'}
              </span>
            </button>
          </div>

          {/* Comments List & Photo/Reply Controls */}
          {isCommentsOpen && (
            <div className="space-y-2.5 pt-2 border-t border-[#F4EAE3]">
              {postComments.length === 0 ? (
                <p className="text-[11px] text-[#8A767E] text-center py-1">
                  No comments yet. Be the first to comment!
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
                                      title="Delete comment"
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
                                  alt="Comment attachment"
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
                                <span>{isReplyingHere ? 'Cancel' : 'Reply'}</span>
                              </button>
                              {commentReplies.length > 0 && (
                                <span className="text-[10px] text-[#8A767E] font-medium">
                                  {commentReplies.length}{' '}
                                  {commentReplies.length === 1 ? 'reply' : 'replies'}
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
                                              title="Delete reply"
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
                                          alt="Reply attachment"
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
                                      Reply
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
                                  alt="Reply preview"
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
                                title="Attach photo to reply"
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
                                placeholder={`Reply to ${
                                  replyTarget?.targetAuthorName || comment.authorName
                                }...`}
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
                      alt="Comment attachment preview"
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
                    title="Attach photo"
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
                    placeholder="Write a comment..."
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
      {/* Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#2D151E] whitespace-nowrap">
          Your circle
        </h2>

        <div className="flex items-center gap-1.5 flex-wrap">
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('linkup')}
                className="px-3 py-2 rounded-full bg-white hover:bg-[#F8EFEA] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Zap size={13} className="text-[#F39C24]" />
                <span>Link Up</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('travel')}
                className="px-3 py-2 rounded-full bg-white hover:bg-[#F8EFEA] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Car size={13} className="text-[#FF4A70]" />
                <span>Travel</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('talk')}
                className="px-3 py-2 rounded-full bg-white hover:bg-[#F8EFEA] border border-[#E5D7CE] text-[#2D151E] text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageCircle size={13} className="text-[#FF4A70]" />
                <span>Talk</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search people & pages */}
      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A767E]" />
        <input
          type="text"
          value={searchPeopleQuery}
          onChange={(e) => {
            setSearchPeopleQuery(e.target.value);
            if (e.target.value.trim()) setShowFindPeople(true);
          }}
          placeholder="Search people or pages..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#EFE3DB] rounded-full text-xs text-[#2D151E] placeholder:text-[#8A767E] shadow-2xs focus:outline-none focus:border-[#FF4A70]"
        />
      </div>

      {feedback && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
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
              <Clock size={11} /> 24h stories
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
            <span>{subTab === 'pages' ? 'New Page' : 'Post'}</span>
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
            <span className="text-[11px] font-semibold text-[#2D151E]">Your Moment</span>
          </button>

          {visibleMoments.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleOpenMoment(m)}
              className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
            >
              <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF874F] group-hover:scale-105 transition">
                <img
                  src={m.userPhoto}
                  alt={m.userName}
                  className="w-13 h-13 rounded-full object-cover border-2 border-white"
                />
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
        <h3 className="text-sm font-extrabold text-[#2D151E]">Latest posts</h3>
        <button
          type="button"
          onClick={() => {
            setShowFindPeople((prev) => !prev);
            if (subTab === 'page_chats') setSubTab('feed');
          }}
          className={`px-3.5 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer whitespace-nowrap ${
            showFindPeople || subTab === 'pages'
              ? 'bg-[#2D151E] text-white border-[#2D151E]'
              : 'bg-white text-[#2D151E] border-[#E5D7CE] hover:bg-[#F8EFEA]'
          }`}
        >
          Find people & pages
        </button>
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
          <span>Feed</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('pages')}
          className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            subTab === 'pages' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          <Store size={13} />
          <span>Social Pages</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('page_chats')}
          className={`py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
            subTab === 'page_chats' ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
          }`}
        >
          <MessageCircle size={13} />
          <span>Page Chats ({myThreads.length})</span>
        </button>
      </div>

      {/* People to Follow Strip */}
      {(showFindPeople || subTab === 'feed') && (
        <div className="bg-white border border-[#EFE3DB] rounded-3xl p-3.5 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#2D151E]">People You Can Follow</span>
            <span className="text-[11px] text-[#8A767E]">Following {followedIds.length}</span>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {allUsers.map((u) => {
              const isFollowing = followedIds.includes(u.id);
              return (
                <div
                  key={u.id}
                  className="min-w-[130px] bg-[#FAF4F0] border border-[#E5D7CE] rounded-2xl p-2.5 flex flex-col items-center text-center gap-1.5 shrink-0"
                >
                  <img
                    src={u.profilePicture}
                    alt={u.displayName}
                    onClick={() => onOpenProfile && onOpenProfile(u)}
                    className="w-11 h-11 rounded-full object-cover border border-white shadow-xs cursor-pointer"
                  />
                  <div className="w-full">
                    <p className="text-xs font-bold text-[#2D151E] truncate">{u.displayName}</p>
                    <p className="text-[10px] text-[#8A767E] truncate">
                      {u.username ? `@${u.username}` : u.town}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFollowUser(u.id)}
                    className={`w-full py-1 px-2 rounded-full text-[10px] font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
                      isFollowing
                        ? 'bg-white border border-[#E5D7CE] text-[#2D151E]'
                        : 'bg-[#FF4A70] text-white'
                    }`}
                  >
                    {isFollowing ? <UserCheck size={11} /> : <UserPlus size={11} />}
                    <span>{isFollowing ? 'Following' : 'Follow'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 1: FEED */}
      {subTab === 'feed' && (
        <div className="space-y-4">
          {followersFeedPosts.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-3">
              <Users size={28} className="mx-auto text-[#FF4A70]" />
              <div>
                <p className="text-sm font-extrabold text-[#2D151E]">A little quiet here</p>
                <p className="text-xs text-[#8A767E] mt-1 max-w-xs mx-auto">
                  Follow people and pages, or share something from your day.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreatingPost(true)}
                className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF7558] text-white text-xs font-extrabold shadow-md shadow-rose-500/20 cursor-pointer"
              >
                Share a post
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
              <Plus size={14} /> Create Social Page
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
                          <span>· {pg.followerIds.length} followers</span>
                          {pg.hideOwnerIdentity ? (
                            <span className="inline-flex items-center gap-0.5 text-[#8A767E]">
                              · <EyeOff size={10} /> Owner Hidden
                            </span>
                          ) : (
                            <span>· Managed by {pg.ownerName}</span>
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
                          {isFollowing ? 'Following' : 'Follow'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setReportingPage(pg)}
                        title="Report Page"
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
                            ? 'Page Banned by Admin'
                            : 'Suspended — Awaiting Admin Action'}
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
                        <span>Post as Page</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenPageChat(pg)}
                      className="flex-1 py-2 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <MessageCircle size={13} />
                      <span>{isOwner ? 'View Inbox' : 'Message Page'}</span>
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
              <p className="text-sm font-bold text-[#2D151E]">No Page Chats Yet</p>
              <p className="text-xs text-[#8A767E]">
                Message any Social Page for customer service, bookings, or business inquiries.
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
                  <span className="text-[11px] font-bold text-[#FF4A70] shrink-0">Open Chat →</span>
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
              <h3 className="text-sm font-extrabold text-[#2D151E]">Share 24h Moment</h3>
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
                <span>Upload Moment Photo or Video</span>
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
              placeholder="Optional caption (disappears in 24h)..."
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
                <p className="text-xs font-bold text-[#2D151E]">Visible to all users (Public)</p>
                <p className="text-[10px] text-[#8A767E] leading-snug">
                  Anyone on Judmi can see this, not only people who follow you. Your choice is remembered.
                </p>
              </div>
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              Publish 24h Moment
            </button>
          </form>
        </div>
      )}

      {/* MODAL: VIEW MOMENT */}
      {viewingMoment && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-[#1C1216] rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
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
                    24h Moment · {viewingMoment.viewedBy.length} views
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
            {viewingMoment.mediaType === 'video' || viewingMoment.mediaUrl.startsWith('data:video/') ? (
              <video
                src={viewingMoment.mediaUrl}
                controls
                autoPlay
                playsInline
                className="w-full max-h-[65vh] object-contain bg-black"
              />
            ) : (
              <img
                src={viewingMoment.mediaUrl}
                alt="Story"
                className="w-full max-h-[65vh] object-cover"
              />
            )}
            {viewingMoment.caption && (
              <p className="p-4 text-xs text-white text-center">{viewingMoment.caption}</p>
            )}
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
                  ? 'Create Social Page Post'
                  : isPublicVisibility
                  ? 'Create Public Lifestyle Post'
                  : 'Post to Followers Feed'}
              </h3>
              <button type="button" onClick={() => setIsCreatingPost(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {myOwnedPages.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">Post As:</p>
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
                    Myself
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
                    My Page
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
                <span>Upload Photo or Video</span>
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
                  ? 'Share a lifestyle update with everyone...'
                  : 'Share a lifestyle update with followers...'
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
                <p className="text-xs font-bold text-[#2D151E]">Visible to all users (Public)</p>
                <p className="text-[10px] text-[#8A767E] leading-snug">
                  Check to share publicly with all users, not only followers. Choice is remembered for future posts.
                </p>
              </div>
            </label>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {isPublicVisibility ? 'Publish to All Users' : 'Publish to Followers'}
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
                Identity Verification Required
              </h3>
              <p className="text-xs text-[#8A767E] leading-relaxed">
                For community safety, users must complete Identity Verification (KYC) before creating a Social Page.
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
                  Verify My Identity Now
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleCreatePage}
              className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#2D151E]">Create Public Social Page</h3>
                <button type="button" onClick={() => setIsCreatingPage(false)} className="cursor-pointer">
                  <X size={16} />
                </button>
              </div>

              <input
                type="text"
                required
                value={newPage.name}
                onChange={(e) => setNewPage({ ...newPage, name: e.target.value })}
                placeholder="Business or Creator Page Name"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
              <input
                type="text"
                required
                value={newPage.handle}
                onChange={(e) => setNewPage({ ...newPage, handle: e.target.value })}
                placeholder="Custom @handle (e.g. bamenda_bakes)"
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E] font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newPage.category}
                  onChange={(e) => setNewPage({ ...newPage, category: e.target.value })}
                  placeholder="Category"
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
                placeholder="Describe what your page offers..."
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />

              <label className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-[#2D151E]">Hide Personal Owner Identity</p>
                  <p className="text-[10px] text-[#8A767E]">
                    Visitors see your page name without revealing your personal profile.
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
                Launch Social Page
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
                <span>Report Page: {reportingPage.name}</span>
              </h3>
              <button type="button" onClick={() => setReportingPage(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#8A767E] mb-1">Reason Category</label>
              <select
                value={reportCategory}
                onChange={(e) =>
                  setReportCategory(e.target.value as ModerationReport['category'])
                }
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              >
                <option value="Scam">Scam / Fraud</option>
                <option value="Fake identity">Fake identity / Impersonation</option>
                <option value="Spam">Spam / Misleading</option>
                <option value="Harassment">Harassment</option>
                <option value="Inappropriate content">Inappropriate content</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                Describe what happened
              </label>
              <textarea
                rows={3}
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Explain why you are reporting this page..."
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
            </div>

            <label className="flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-xs font-bold text-[#2D151E] cursor-pointer">
              <ImageIcon size={14} className="text-[#FF4A70]" />
              <span>Attach Evidence Photos ({reportEvidencePhotos.length}/6)</span>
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
                    <img src={src} alt={`Evidence ${i + 1}`} className="w-full h-full object-cover" />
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
              Submit Report to Admin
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
                  Send a message to {activeThread.pageName}.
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
                              title="Delete message"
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
                placeholder="Write a customer inquiry..."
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
              aria-label="Close photo"
              className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <X size={16} />
            </button>
            <img
              src={viewingCommentPhoto}
              alt="Comment photo"
              className="w-full max-h-[75vh] object-contain bg-[#FAF4F0]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
