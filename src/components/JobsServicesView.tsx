import React, { useState } from 'react';
import {
  UserProfile,
  JobListing,
  JobDocumentAttachment,
  WorkerServiceProfile,
  JobInquiryThread,
  JobInquiryMessage,
  EscrowPlan,
  ChatReplyQuote,
  SocialPage
} from '../types';
import { storage } from '../utils/storage';
import { useDeepLinkGlow } from '../utils/deepLinkGlow';
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { PresenceBadge } from './PresenceBadge';
import { CAMEROON_TOWN_NAMES } from '../utils/cameroonTowns';
import {
  formatMoney,
  formatTimeAgo,
  cfaToLocalAmount,
  localToCfaAmount,
  getCurrencyMeta
} from '../utils/currency';
import { AudioPlayer } from './AudioPlayer';
import { AudioRecorder } from './AudioRecorder';
import { RecordedAudioData } from '../utils/audio';
import { StarRatingDisplay } from './StarRatingDisplay';
import { EscrowConfirmModal } from './EscrowConfirmModal';
import { useTranslation } from '../utils/i18n';
import {
  SwipeToReplyBubble,
  ReplyQuotePreview,
  ReplyComposerBanner
} from './SwipeToReplyBubble';
import { MessageTicks, markChatRead } from './MessageTicks';
import {
  Briefcase,
  Wrench,
  Heart,
  MessageSquare,
  Plus,
  Search,
  MapPin,
  Lock,
  Paperclip,
  Send,
  X,
  Upload,
  CheckCircle2,
  Check,
  Image as ImageIcon,
  Video,
  FileText,
  Download,
  Mic,
  Trash2,
  Share2,
  Pencil,
  Star,
  ShieldCheck,
  Clock,
  BellRing,
  Building2,
  Copy,
  ChevronDown,
  ChevronUp,
  Calendar
} from 'lucide-react';

interface JobsServicesViewProps {
  currentUser: UserProfile;
  isGuest?: boolean;
  initialJobId?: string | null;
  initialThreadId?: string | null;
  onInitialThreadHandled?: () => void;
  onInitialJobHandled?: () => void;
  onRequireRegistration?: (tier: 'simple' | 'full') => void;
  onViewProfile?: (user: UserProfile) => void;
  onRefreshUser?: () => void;
}

const ESCROW_LABELS: Record<EscrowPlan, { label: string; short: string; desc: string }> = {
  full_hold: {
    label: '100% Hold Until Completion',
    short: 'Escrow: 100% Hold',
    desc: 'Full payment stays safely locked until the client marks the job finished.'
  },
  split_30_70: {
    label: '30% Upfront / 70% On Finish',
    short: 'Escrow: 30% / 70% Split',
    desc: '30% releases immediately to start work; 70% releases when completed.'
  },
  upfront_locked: {
    label: 'Upfront Milestone Lock',
    short: 'Escrow: Milestone Lock',
    desc: "Send the full amount to service provider's wallet. He can see it but can't use the money till you approve."
  }
};

export const JobsServicesView: React.FC<JobsServicesViewProps> = ({
  currentUser,
  isGuest = false,
  initialJobId,
  initialThreadId,
  onInitialThreadHandled,
  onInitialJobHandled,
  onRequireRegistration,
  onViewProfile,
  onRefreshUser
}) => {
  const [activeTab, setActiveTab] = useState<'jobs' | 'services' | 'saved' | 'inquiries'>('jobs');
  const [searchQuery, setSearchQuery] = useState('');
  const [townFilter, setTownFilter] = useState('All');

  const [jobs, setJobs] = useState<JobListing[]>(storage.getJobs());
  const [services, setServices] = useState<WorkerServiceProfile[]>(storage.getWorkerServices());
  const [threads, setThreads] = useState<JobInquiryThread[]>(storage.getJobInquiryThreads());
  const [pages, setPages] = useState<SocialPage[]>(storage.getSocialPages());

  const myOwnedPages = pages.filter((p) => p.ownerId === currentUser.id);
  const currencyMeta = getCurrencyMeta(currentUser);

  // Create Job Modal
  const [isCreatingJob, setIsCreatingJob] = useState(false);
  const [newJob, setNewJob] = useState({
    title: '',
    description: '',
    salaryInputLocal: '',
    employmentType: 'Full-time' as 'Full-time' | 'Part-time' | 'One-time gig',
    escrowPlan: null as EscrowPlan | null,
    town: 'All Towns',
    category: 'General',
    authorType: 'user' as 'user' | 'page',
    selectedPageId: myOwnedPages[0]?.id || '',
    hideDetailsUntilFollow: false,
    jobAlertFeeLocal: '',
    photos: [] as string[],
    documents: [] as JobDocumentAttachment[]
  });
  // Editing an existing job (owner only). Reuses the create form pre-filled.
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Create Service Modal
  const [isCreatingService, setIsCreatingService] = useState(false);
  const [newService, setNewService] = useState({
    jobTitle: '',
    description: '',
    pricingMode: 'fixed' as 'fixed' | 'per_request',
    priceLocal: String(cfaToLocalAmount(5000, currentUser)),
    preferredEscrowPlan: '' as '' | EscrowPlan,
    town: currentUser.town || 'Bamenda',
    quarter: '',
    portfolioPhotos: [] as string[],
    portfolioVideos: [] as string[]
  });

  // Reviews Modal (Service)
  const [reviewService, setReviewService] = useState<WorkerServiceProfile | null>(null);
  const [deletingService, setDeletingService] = useState<WorkerServiceProfile | null>(null);
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [listingInbox, setListingInbox] = useState<{
    listingType: 'job' | 'service';
    listingId: string;
    listingTitle: string;
  } | null>(null);
  const [mediaEditService, setMediaEditService] = useState<WorkerServiceProfile | null>(null);
  const [mediaEditPhotos, setMediaEditPhotos] = useState<string[]>([]);
  const [mediaEditVideos, setMediaEditVideos] = useState<string[]>([]);
  const [mediaEditEscrowPlan, setMediaEditEscrowPlan] = useState<'' | EscrowPlan>('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Public Escrow Start Modal
  const [escrowService, setEscrowService] = useState<WorkerServiceProfile | null>(null);
  const [openEscrowChoiceJobId, setOpenEscrowChoiceJobId] = useState<string | null>(null);
  const escrowRequestIdRef = React.useRef('');
  const [escrowTitle, setEscrowTitle] = useState('');
  const [escrowAmountLocal, setEscrowAmountLocal] = useState('');
  const [escrowPlanChoice, setEscrowPlanChoice] = useState<EscrowPlan>('full_hold');
  const [pendingServiceEscrowConfirm, setPendingServiceEscrowConfirm] = useState(false);

  // Job Alert Subscription Modal
  const [alertJobTarget, setAlertJobTarget] = useState<JobListing | null>(null);
  const [alertExpertise, setAlertExpertise] = useState('');
  const [isGeneralAlertOpen, setIsGeneralAlertOpen] = useState(false);
  const [generalAlertKeywords, setGeneralAlertKeywords] = useState('');

  // Share Modal
  const [shareItem, setShareItem] = useState<{ title: string; subtitle: string; url: string } | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Inquiry Chat
  const [activeThread, setActiveThread] = useState<JobInquiryThread | null>(null);
  const [threadMessages, setThreadMessages] = useState<JobInquiryMessage[]>([]);
  const [msgText, setMsgText] = useState('');
  const [msgPhotoUrl, setMsgPhotoUrl] = useState('');
  const [msgAttachmentUrl, setMsgAttachmentUrl] = useState('');
  const [msgAttachmentName, setMsgAttachmentName] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  const [isInquiryVoiceOpen, setIsInquiryVoiceOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const jobTypingTimerRef = React.useRef<number | null>(null);

  const { lang } = useTranslation();
  const { glowProps } = useDeepLinkGlow();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const ESCROW_LABELS_LOC = isFr
    ? {
        full_hold: {
          label: '100% Bloqué jusqu’à la fin',
          short: 'Séquestre : 100% Bloqué',
          desc: 'Le paiement complet reste bloqué en toute sécurité jusqu’à validation finale.'
        },
        split_30_70: {
          label: '30% Avance / 70% À la fin',
          short: 'Séquestre : 30% / 70%',
          desc: '30% libérés immédiatement pour démarrer ; 70% à la livraison.'
        },
        upfront_locked: {
          label: 'Verrouillage par Jalon',
          short: 'Séquestre : Par Jalon',
          desc: 'Envoyez le montant total au portefeuille du prestataire. Il peut le voir mais ne peut pas l’utiliser tant que vous ne l’approuvez pas.'
        }
      }
    : ESCROW_LABELS;

  React.useEffect(() => {
    const tId = activeThread?.id;
    return () => {
      if (jobTypingTimerRef.current) window.clearTimeout(jobTypingTimerRef.current);
      if (tId) {
        realtime.sendTyping(`job_${tId}`, currentUser.id, currentUser.displayName, false);
      }
    };
  }, [activeThread?.id, currentUser.id, currentUser.displayName]);

  const refreshAll = () => {
    setJobs(storage.getJobs());
    setServices(storage.getWorkerServices());
    setThreads(storage.getJobInquiryThreads());
    setPages(storage.getSocialPages());
  };

  React.useEffect(() => {
    void storage.hydrateMarketplace().then(() => {
      refreshAll();
    });
    const onHydrated = () => refreshAll();
    window.addEventListener('judmispark_storage_hydrated', onHydrated);
    return () => window.removeEventListener('judmispark_storage_hydrated', onHydrated);
  }, [currentUser.id]);

  // Open a job from a shared link (?job=<id>), even for guests who see it
  // read-only. hydrateMarketplace above loads the public D1 job list.
  React.useEffect(() => {
    if (!initialJobId) return;
    const target = storage.getJobs().find((j) => j.id === initialJobId);
    if (target) {
      setActiveTab('jobs');
      setExpandedJobId(target.id);
      setSearchQuery('');
      setTownFilter('All');
    }
    onInitialJobHandled?.();
  }, [initialJobId, jobs.length]);

  const requireSimpleAccess = (): boolean => {
    if (isGuest) {
      onRequireRegistration?.('simple');
      return false;
    }
    return true;
  };

  const handleOpenCreateModal = () => {
    // Posting jobs/services only needs a signed-in (simple) account.
    // Full registration is reserved for Match interactions.
    if (!requireSimpleAccess()) return;
    if (activeTab === 'services') {
      setIsCreatingService(true);
    } else {
      setEditingJobId(null);
      setNewJob((prev) => ({
        ...prev,
        selectedPageId: prev.selectedPageId || myOwnedPages[0]?.id || ''
      }));
      setIsCreatingJob(true);
    }
  };

  const handleOpenEditJob = (job: JobListing) => {
    if (!requireSimpleAccess()) return;
    setEditingJobId(job.id);
    setNewJob({
      title: job.title,
      description: job.description,
      salaryInputLocal: job.salaryCfa ? String(cfaToLocalAmount(job.salaryCfa, currentUser)) : '',
      employmentType: (job.employmentType || 'Full-time') as 'Full-time' | 'Part-time' | 'One-time gig',
      escrowPlan: job.escrowPlan || null,
      town: job.town || 'All Towns',
      category: job.category || 'General',
      authorType: (job.authorType || 'user') as 'user' | 'page',
      selectedPageId: job.pageId || myOwnedPages[0]?.id || '',
      hideDetailsUntilFollow: Boolean(job.hideDetailsUntilFollow),
      jobAlertFeeLocal: job.jobAlertFeeCfa ? String(cfaToLocalAmount(job.jobAlertFeeCfa, currentUser)) : '',
      photos: job.photos || [],
      documents: job.documents || []
    });
    setIsCreatingJob(true);
  };

  const handleToggleFavJob = (jobId: string) => {
    if (!requireSimpleAccess()) return;
    const updated = jobs.map((j) => {
      if (j.id !== jobId) return j;
      const fav = j.favoritedBy.includes(currentUser.id);
      return {
        ...j,
        favoritedBy: fav ? j.favoritedBy.filter((id) => id !== currentUser.id) : [...j.favoritedBy, currentUser.id]
      };
    });
    storage.setJobs(updated);
    setJobs(updated);
  };

  const handleToggleFavService = (svcId: string) => {
    if (!requireSimpleAccess()) return;
    const updated = services.map((s) => {
      if (s.id !== svcId) return s;
      const fav = s.favoritedBy.includes(currentUser.id);
      return {
        ...s,
        favoritedBy: fav ? s.favoritedBy.filter((id) => id !== currentUser.id) : [...s.favoritedBy, currentUser.id]
      };
    });
    storage.setWorkerServices(updated);
    setServices(updated);
  };

  const handleFollowPageForJob = (pageId: string) => {
    if (!requireSimpleAccess()) return;
    const targetPage = storage.getSocialPages().find((p) => p.id === pageId);
    if (targetPage) {
      storage.collectionInteract('social_pages', pageId, targetPage.followerIds.includes(currentUser.id) ? 'unfollow' : 'follow');
    }
    const allPages = storage.getSocialPages();
    const updated = allPages.map((p) => {
      if (p.id !== pageId) return p;
      const isFollowing = p.followerIds.includes(currentUser.id);
      return {
        ...p,
        followerIds: isFollowing
          ? p.followerIds.filter((id) => id !== currentUser.id)
          : [...p.followerIds, currentUser.id]
      };
    });
    storage.setSocialPages(updated);
    setPages(updated);
    setFeedback(txText('Page follow status updated! Full job details unlocked.', 'Abonnement mis à jour ! Détails de l’offre débloqués.'));
  };

  const handleOpenMediaEdit = (svc: WorkerServiceProfile) => {
    setMediaEditService(svc);
    setMediaEditPhotos([...svc.portfolioPhotos]);
    setMediaEditVideos([...svc.portfolioVideos]);
    setMediaEditEscrowPlan(svc.preferredEscrowPlan || '');
  };

  const handleEditPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      void processAndUploadMediaFile(file, { publicUpload: true }).then((res) => {
        if (res) {
          setMediaEditPhotos((prev) => (prev.length < 12 ? [...prev, res] : prev));
        }
      });
    });
    e.target.value = '';
  };

  const handleEditVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      if (!file.type.startsWith('video/')) return;
      void processAndUploadMediaFile(file, { publicUpload: true }).then((res) => {
        if (res) {
          setMediaEditVideos((prev) => (prev.length < 6 ? [...prev, res] : prev));
        }
      });
    });
    e.target.value = '';
  };

  const handleSaveServiceMedia = async () => {
    if (!mediaEditService) return;
    const saved = storage.updateWorkerServiceMedia(
      mediaEditService.id,
      currentUser.id,
      mediaEditPhotos,
      mediaEditVideos,
      mediaEditEscrowPlan
    );
    const targetId = mediaEditService.id;
    setMediaEditService(null);
    if (!saved) {
      setFeedback(txText('You can only edit your own services.', 'Vous ne pouvez modifier que vos propres services.'));
      return;
    }
    const updatedSvc = storage.getWorkerServices().find((s) => s.id === targetId);
    if (updatedSvc) {
      void fetch('/api/marketplace/services', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: targetId, service: updatedSvc })
      }).catch(() => undefined);
    }
    refreshAll();
    setFeedback(txText('Service updated!', 'Service mis à jour !'));
  };

  const handleDeleteService = () => {
    if (!deletingService) return;
    const targetId = deletingService.id;
    const deleted = storage.deleteWorkerService(targetId, currentUser.id);
    const title = deletingService.jobTitle;
    setDeletingService(null);
    if (!deleted) {
      setFeedback(txText('You can only delete your own services.', 'Vous ne pouvez supprimer que vos propres services.'));
      return;
    }
    void fetch('/api/marketplace/services', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: targetId })
    }).catch(() => undefined);
    refreshAll();
    setFeedback(txText(`Service "${title}" deleted.`, `Service « ${title} » supprimé.`));
  };

  // Applicant saves their preferred escrow plan on the job, then carries it
  // into the inquiry so the owner can start escrow with that same plan.
  const handleSetApplicantEscrow = (job: JobListing, plan: EscrowPlan) => {
    const updated = jobs.map((j) =>
      j.id === job.id
        ? { ...j, applicantEscrowPlans: { ...(j.applicantEscrowPlans || {}), [currentUser.id]: plan } }
        : j
    );
    storage.setJobs(updated);
    setJobs(updated);
    void fetch('/api/marketplace/jobs', {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: job.id, job: updated.find((j) => j.id === job.id) })
    }).catch(() => undefined);
    setFeedback(txText('Escrow choice saved.', 'Choix du séquestre enregistré.'));
  };

  const handleStatusChange = (
    type: 'job' | 'service',
    listingId: string,
    status: 'active' | 'inactive' | 'taken'
  ) => {
    storage.updateListingStatusWithAlerts(type, listingId, status);
    void fetch(type === 'job' ? '/api/marketplace/jobs' : '/api/marketplace/services', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: listingId, status })
    }).catch(() => undefined);
    refreshAll();
    setFeedback(
      txText(
        `Listing marked "${status}". Saved-list alerts sent automatically.`,
        `Annonce marquée "${status}". Alertes envoyées aux favoris.`
      )
    );
  };

  const handleJobPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = 8 - newJob.photos.length;
    if (remaining <= 0) {
      setFeedback(txText('Maximum 8 photos allowed per job listing.', 'Maximum 8 photos autorisées par offre.'));
      e.target.value = '';
      return;
    }
    files.slice(0, remaining).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      void processAndUploadMediaFile(file, { publicUpload: true }).then((res) => {
        if (res) {
          setNewJob((prev) =>
            prev.photos.length < 8
              ? { ...prev, photos: [...prev.photos, res] }
              : prev
          );
        }
      });
    });
    e.target.value = '';
  };

  const handleJobDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      void processAndUploadMediaFile(file).then((res) => {
        if (res) {
          setNewJob((prev) => ({
            ...prev,
            documents: [
              ...prev.documents,
              { name: file.name, url: res, mimeType: file.type || 'application/octet-stream' }
            ]
          }));
        }
      });
    });
    e.target.value = '';
  };

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJob.title.trim() || !newJob.description.trim()) {
      setFeedback(txText('Title and description are required.', 'Le titre et la description sont requis.'));
      return;
    }
    const cleanSalaryDigits = newJob.salaryInputLocal.replace(/[^\d.]/g, '');
    const numericLocal = Number(cleanSalaryDigits) || 0;
    if (numericLocal <= 0) {
      setFeedback(txText('Please enter the salary/budget for this job.', 'Veuillez saisir le salaire/budget pour ce poste.'));
      return;
    }
    const salaryCfa = localToCfaAmount(numericLocal, currentUser);
    const formattedSalary = formatMoney(salaryCfa, currentUser);

    const postingAsPage =
      newJob.authorType === 'page'
        ? myOwnedPages.find((p) => p.id === newJob.selectedPageId) || myOwnedPages[0]
        : undefined;

    const alertFeeLocal = Number(newJob.jobAlertFeeLocal.replace(/[^\d.]/g, '')) || 0;
    const alertFeeCfa = alertFeeLocal > 0 ? localToCfaAmount(alertFeeLocal, currentUser) : 0;

    const existing = editingJobId ? jobs.find((j) => j.id === editingJobId) : undefined;
    const listing: JobListing = {
      id: existing?.id || `job_${Date.now()}`,
      ownerId: existing?.ownerId || currentUser.id,
      ownerName: postingAsPage ? postingAsPage.name : existing?.ownerName || currentUser.displayName,
      ownerPhoto: postingAsPage ? postingAsPage.avatarUrl : existing?.ownerPhoto || currentUser.profilePicture,
      authorType: postingAsPage ? 'page' : (existing?.authorType || 'user'),
      pageId: postingAsPage?.id,
      pageName: postingAsPage?.name,
      pageAvatar: postingAsPage?.avatarUrl,
      hideDetailsUntilFollow: postingAsPage ? Boolean(newJob.hideDetailsUntilFollow) : false,
      jobAlertFeeCfa: postingAsPage ? alertFeeCfa : 0,
      title: newJob.title.trim(),
      description: newJob.description.trim(),
      salaryBudgetText: formattedSalary,
      salaryCfa: salaryCfa || undefined,
      employmentType: newJob.employmentType,
      escrowPlan: newJob.escrowPlan || undefined,
      town: newJob.town || 'All Towns',
      category: newJob.category,
      photos: newJob.photos.slice(0, 8),
      documents: newJob.documents,
      status: existing?.status || 'active',
      favoritedBy: existing?.favoritedBy || [],
      applicantIds: existing?.applicantIds || [],
      createdAt: existing?.createdAt || new Date().toISOString()
    };

    storage.setJobs(existing ? jobs.map((j) => (j.id === listing.id ? listing : j)) : [listing, ...jobs]);
    if (existing) {
      void fetch('/api/marketplace/jobs', {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: listing.id, job: listing })
      }).catch(() => undefined);
    } else {
      void fetch('/api/marketplace/jobs', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job: listing })
      }).catch(() => undefined);
    }
    if (existing) {
      // Shared link is ID-based, so it automatically reflects the edited info.
      setIsCreatingJob(false);
      setEditingJobId(null);
      refreshAll();
      setFeedback(txText('Job updated! Your share link now shows the new details.', 'Offre mise à jour ! Votre lien affiche les nouvelles informations.'));
      return;
    }
    void fetch('/api/job-alerts/publish', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: listing.id,
        title: listing.title,
        description: listing.description,
        category: listing.category,
        town: listing.town
      })
    }).catch(() => undefined);
    storage.triggerGeneralJobAlerts(listing);
    if (postingAsPage) {
      storage.triggerPageJobAlerts(listing);
    }
    setNewJob({
      title: '',
      description: '',
      salaryInputLocal: '',
      employmentType: 'Full-time',
      escrowPlan: null,
      town: 'All Towns',
      category: 'General',
      authorType: 'user',
      selectedPageId: myOwnedPages[0]?.id || '',
      hideDetailsUntilFollow: false,
      jobAlertFeeLocal: '',
      photos: [],
      documents: []
    });
    setIsCreatingJob(false);
    refreshAll();
    setFeedback(txText('Job published!', 'Offre publiée !'));
  };

  const handlePortfolioPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = 12 - newService.portfolioPhotos.length;
    files.slice(0, remaining).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      void processAndUploadMediaFile(file, { publicUpload: true }).then((res) => {
        if (res) {
          setNewService((prev) =>
            prev.portfolioPhotos.length < 12
              ? { ...prev, portfolioPhotos: [...prev.portfolioPhotos, res] }
              : prev
          );
        }
      });
    });
  };

  const handlePortfolioVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = 6 - newService.portfolioVideos.length;
    files.slice(0, remaining).forEach((file) => {
      if (!file.type.startsWith('video/')) return;
      void processAndUploadMediaFile(file, { publicUpload: true }).then((res) => {
        if (res) {
          setNewService((prev) =>
            prev.portfolioVideos.length < 6
              ? { ...prev, portfolioVideos: [...prev.portfolioVideos, res] }
              : prev
          );
        }
      });
    });
  };

  const handleCreateService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newService.jobTitle.trim()) {
      setFeedback(txText('Job Title is mandatory for Worker Service profiles.', 'Le titre du métier est obligatoire pour un profil prestataire.'));
      return;
    }
    const parsedLocal = Number(newService.priceLocal) || 0;
    const priceCfa = newService.pricingMode === 'fixed' ? Math.max(500, localToCfaAmount(parsedLocal, currentUser)) : undefined;

    const svc: WorkerServiceProfile = {
      id: `svc_${Date.now()}`,
      workerId: currentUser.id,
      workerName: currentUser.displayName,
      workerPhoto: currentUser.profilePicture,
      jobTitle: newService.jobTitle.trim(),
      description: newService.description.trim(),
      skills: [],
      pricingMode: newService.pricingMode,
      priceCfa,
      preferredEscrowPlan: newService.preferredEscrowPlan || undefined,
      town: newService.town,
      quarter: newService.quarter.trim() || undefined,
      portfolioPhotos: newService.portfolioPhotos.slice(0, 12),
      portfolioVideos: newService.portfolioVideos.slice(0, 6),
      status: 'active',
      favoritedBy: [],
      createdAt: new Date().toISOString()
    };
    storage.setWorkerServices([svc, ...services]);
    void fetch('/api/marketplace/services', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service: svc })
    }).catch(() => undefined);
    setNewService({
      jobTitle: '',
      description: '',
      pricingMode: 'fixed',
      priceLocal: String(cfaToLocalAmount(5000, currentUser)),
      preferredEscrowPlan: '',
      town: currentUser.town || 'Bamenda',
      quarter: '',
      portfolioPhotos: [],
      portfolioVideos: []
    });
    setIsCreatingService(false);
    refreshAll();
    setFeedback(txText('Service profile published!', 'Profil de service publié !'));
  };

  const handleStartInquiry = (
    listingType: 'job' | 'service',
    listingId: string,
    listingTitle: string,
    ownerId: string,
    ownerName: string
  ) => {
    if (!requireSimpleAccess()) return;
    if (ownerId === currentUser.id) {
      setActiveTab('inquiries');
      return;
    }
    if (listingType === 'job') {
      const updated = jobs.map((j) =>
        j.id === listingId && !j.applicantIds.includes(currentUser.id)
          ? { ...j, applicantIds: [...j.applicantIds, currentUser.id] }
          : j
      );
      storage.setJobs(updated);
      setJobs(updated);
    }

    const existing = threads.find(
      (t) =>
        t.listingId === listingId &&
        t.applicantId === currentUser.id &&
        t.ownerId === ownerId
    );
    let thread = existing;
    if (!thread) {
      thread = {
        id: `inq_${Date.now()}`,
        listingType,
        listingId,
        listingTitle,
        ownerId,
        applicantId: currentUser.id,
        applicantName: currentUser.displayName,
        ownerName,
        escrowPlan: (() => {
          const job = jobs.find((j) => j.id === listingId);
          return job?.escrowPlan || job?.applicantEscrowPlans?.[currentUser.id] || null;
        })(),
        lastMessageText: `Inquiry started for "${listingTitle}"`,
        lastMessageAt: new Date().toISOString()
      };
      const next = [thread, ...threads];
      storage.setJobInquiryThreads(next);
      setThreads(next);
    }
    setActiveThread(thread);
    setThreadMessages(storage.getJobInquiryMessages(thread.id));
    setReplyingTo(null);
  };

  React.useEffect(() => {
    if (!initialThreadId) return;
    const thread = storage.getJobInquiryThreads().find((t) => t.id === initialThreadId);
    if (!thread) return;
    setActiveThread(thread);
    setThreadMessages(storage.getJobInquiryMessages(thread.id));
    setActiveTab('inquiries');
    onInitialThreadHandled?.();
  }, [initialThreadId]);

  React.useEffect(() => {
    if (!activeThread) return;
    void fetch('/api/push/read', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: activeThread.id })
    }).catch(() => undefined);
  }, [activeThread?.id]);

  // Server-sync the open listing inquiry (initial load + live polling).
  React.useEffect(() => {
    const threadId = activeThread?.id;
    if (!threadId) return;
    let cancelled = false;
    const load = () => {
      void storage.hydrateJobInquiryChat(threadId).then((msgs) => {
        if (!cancelled) {
          setThreadMessages(msgs);
          markChatRead('/api/job-inquiry-messages', { threadId });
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

  const handleOpenListingChat = (
    listingType: 'job' | 'service',
    listingId: string,
    listingTitle: string,
    ownerId: string,
    ownerName: string
  ) => {
    if (!requireSimpleAccess()) return;
    if (ownerId === currentUser.id) {
      // Owner: see everyone who messaged about this specific listing.
      setListingInbox({ listingType, listingId, listingTitle });
      return;
    }
    handleStartInquiry(listingType, listingId, listingTitle, ownerId, ownerName);
  };

  const handleOpenEscrowForService = (svc: WorkerServiceProfile) => {
    if (!requireSimpleAccess()) return;
    const defaultCfa = svc.priceCfa ?? (svc.priceSparks ? svc.priceSparks * 500 : 5000);
    setEscrowService(svc);
    escrowRequestIdRef.current = crypto.randomUUID();
    setEscrowTitle(`${svc.jobTitle} (${svc.workerName})`);
    setEscrowAmountLocal(String(cfaToLocalAmount(defaultCfa, currentUser)));
    setEscrowPlanChoice(svc.preferredEscrowPlan || 'full_hold');
  };

  const handleSubmitServiceEscrow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!escrowService) return;
    const worker = storage.getUsers().find((u) => u.id === escrowService.workerId);
    if (!worker) {
      setFeedback(txText('Service provider profile not found.', 'Prestataire introuvable.'));
      return;
    }
    const localVal = Number(escrowAmountLocal) || 0;
    const cfaVal = localToCfaAmount(localVal, currentUser);
    if (cfaVal <= 0) {
      setFeedback(txText('Please enter a valid escrow amount.', 'Veuillez saisir un montant valide.'));
      return;
    }
    setPendingServiceEscrowConfirm(true);
  };

  const handleConfirmServiceEscrow = async () => {
    if (!escrowService) return;
    const worker = storage.getUsers().find((u) => u.id === escrowService.workerId);
    if (!worker) {
      setPendingServiceEscrowConfirm(false);
      setFeedback(txText('Service provider profile not found.', 'Prestataire introuvable.'));
      return;
    }
    const localVal = Number(escrowAmountLocal) || 0;
    const cfaVal = localToCfaAmount(localVal, currentUser);
    const title = escrowTitle.trim() || escrowService.jobTitle;

    let serverError: string | null = null;
    try {
      const response = await fetch('/api/escrow/create', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workerId: escrowService.workerId,
          title,
          amountCfa: cfaVal,
          plan: escrowPlanChoice,
          requestId: escrowRequestIdRef.current || crypto.randomUUID()
        })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setPendingServiceEscrowConfirm(false);
        setFeedback(txText('Escrow funded securely on the server!', 'Séquestre financé en toute sécurité sur le serveur !'));
        setEscrowService(null);
        onRefreshUser?.();
        return;
      }
      serverError = data?.error || 'Could not create this escrow on the server.';
    } catch {
      serverError = null;
    }
    if (serverError) {
      setPendingServiceEscrowConfirm(false);
      setFeedback(serverError);
      return;
    }

    const res = storage.createEscrowContract({
      client: currentUser,
      worker,
      title,
      totalCfa: cfaVal,
      plan: escrowPlanChoice
    });
    setPendingServiceEscrowConfirm(false);
    setFeedback(res.message);
    if (res.success) {
      setEscrowService(null);
      onRefreshUser?.();
    }
  };

  const handleOpenServiceReviews = (svc: WorkerServiceProfile) => {
    setReviewService(svc);
    setReviewRating(5);
    setReviewComment('');
  };

  const handleSubmitServiceReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewService) return;
    if (reviewService.workerId === currentUser.id) {
      setFeedback(txText('You cannot rate your own service.', 'Vous ne pouvez pas noter votre propre service.'));
      return;
    }
    if (!requireSimpleAccess()) return;
    if (!reviewComment.trim()) return;
    storage.addServiceReview({
      id: `srev_${Date.now()}`,
      serviceId: reviewService.id,
      reviewerId: currentUser.id,
      reviewerName: currentUser.displayName,
      reviewerPhoto: currentUser.profilePicture,
      rating: reviewRating,
      comment: reviewComment.trim(),
      createdAt: new Date().toISOString()
    });
    setReviewComment('');
    refreshAll();
    setFeedback(txText('Thank you! Your service review has been saved.', 'Merci ! Votre avis sur ce service a été enregistré.'));
  };

  const handleSubscribeGeneralJobAlerts = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireSimpleAccess()) return;
    const res = storage.subscribeToGeneralJobAlerts(currentUser, generalAlertKeywords);
    setFeedback(res.message);
    if (res.success) {
      void fetch('/api/job-alerts/subscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywords: generalAlertKeywords })
      }).catch(() => undefined);
      setIsGeneralAlertOpen(false);
      setGeneralAlertKeywords('');
      onRefreshUser?.();
    }
  };

  const handleSubscribePageJobAlerts = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertJobTarget || !alertJobTarget.pageId) return;
    if (!requireSimpleAccess()) return;
    const page = pages.find((p) => p.id === alertJobTarget.pageId);
    if (!page) return;
    const fee = alertJobTarget.jobAlertFeeCfa || 0;
    const res = storage.subscribeToPageJobAlerts(currentUser, page, alertExpertise, fee);
    setFeedback(res.message);
    if (res.success) {
      setAlertJobTarget(null);
      setAlertExpertise('');
      onRefreshUser?.();
    }
  };

  const handleShareListing = (title: string, subtitle: string, id: string) => {
    const url = `${window.location.origin}/?job=${encodeURIComponent(id)}`;
    const shareText = `${title}\n${subtitle}\n${txText('View on JudmiSpark', 'Voir sur JudmiSpark')}`;
    if (navigator.share) {
      navigator
        .share({ title, text: shareText, url })
        .catch(() => setShareItem({ title, subtitle: shareText, url }));
    } else {
      setShareItem({ title, subtitle: shareText, url });
    }
  };

  const handleInquiryPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processAndUploadMediaFile(file).then((res) => {
      if (res) setMsgPhotoUrl(res);
    });
    e.target.value = '';
  };

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processAndUploadMediaFile(file).then((res) => {
      if (res) {
        setMsgAttachmentUrl(res);
        setMsgAttachmentName(file.name);
      }
    });
    e.target.value = '';
  };

  const handleSendInquiryMsg = (e?: React.FormEvent, voiceData?: RecordedAudioData) => {
    if (e) e.preventDefault();
    if (!activeThread) return;
    if (!voiceData && !msgText.trim() && !msgPhotoUrl && !msgAttachmentUrl) return;
    const now = new Date().toISOString();
    const signedUrl =
      msgAttachmentUrl || msgPhotoUrl
        ? `private://job-inquiries/${activeThread.id}/${Date.now()}?sig=${Math.random()
            .toString(36)
            .substring(2, 10)}&exp=15m`
        : undefined;

    const msg: JobInquiryMessage = {
      // Use a server-accepted id so the server keeps it (job-inquiry-messages.js
      // only preserves ids starting with "msg_"). Otherwise hydration returns a
      // second copy with a different id and the message renders twice.
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      threadId: activeThread.id,
      senderId: currentUser.id,
      senderName: currentUser.displayName,
      text: msgText.trim() || undefined,
      imageUrl: msgPhotoUrl || undefined,
      attachmentUrl: msgAttachmentUrl || undefined,
      attachmentName: msgAttachmentName || undefined,
      attachmentSignedUrl: signedUrl,
      voiceUrl: voiceData?.blobUrl,
      voiceDuration: voiceData?.duration,
      isVoiceNote: Boolean(voiceData),
      replyTo: replyingTo || undefined,
      createdAt: now
    };
    storage.addJobInquiryMessage(msg);
    if (jobTypingTimerRef.current) window.clearTimeout(jobTypingTimerRef.current);
    realtime.sendTyping(`job_${activeThread.id}`, currentUser.id, currentUser.displayName, false);
    const summaryText =
      msg.text ||
      (msg.isVoiceNote
        ? 'Voice note'
        : msg.imageUrl
        ? 'Photo'
        : 'Private Attachment');
    const updated = threads.map((t) =>
      t.id === activeThread.id
        ? { ...t, lastMessageText: summaryText, lastMessageAt: now }
        : t
    );
    storage.setJobInquiryThreads(updated);
    setThreads(updated);
    setThreadMessages(storage.getJobInquiryMessages(activeThread.id));
    setMsgText('');
    setMsgPhotoUrl('');
    setMsgAttachmentUrl('');
    setMsgAttachmentName('');
    setReplyingTo(null);
    setIsInquiryVoiceOpen(false);

    const recipientId =
      activeThread.ownerId === currentUser.id ? activeThread.applicantId : activeThread.ownerId;
    storage.addNotification({
      id: `notif_inq_${Date.now()}`,
      userId: recipientId,
      title: `Job Inquiry • ${activeThread.listingTitle}`,
      message: `${currentUser.displayName}: ${summaryText}`,
      type: 'job_inquiry',
      relatedId: activeThread.id,
      senderId: currentUser.id,
      groupKey: `peer:${currentUser.id}`,
      read: false,
      createdAt: now
    });
  };

  const handleDeleteInquiryMessage = (messageId: string) => {
    if (!activeThread) return;
    if (storage.deleteJobInquiryMessage(messageId, currentUser.id)) {
      setThreadMessages(storage.getJobInquiryMessages(activeThread.id));
      setThreads(storage.getJobInquiryThreads());
    }
  };

  const filterMatch = (text: string, town: string) => {
    const q = searchQuery.trim().toLowerCase();
    const normalizedTown = town.trim().toLowerCase();
    const matchTown =
      townFilter === 'All' ||
      normalizedTown === 'all towns' ||
      normalizedTown === 'all' ||
      normalizedTown === townFilter.toLowerCase();
    const matchQuery = !q || text.toLowerCase().includes(q);
    return matchTown && matchQuery;
  };

  const filteredJobs = jobs.filter((j) =>
    filterMatch(`${j.title} ${j.description} ${j.category} ${j.employmentType || ''}`, j.town)
  );
  const filteredServices = services.filter((s) =>
    filterMatch(`${s.jobTitle} ${s.description} ${s.skills.join(' ')} ${s.quarter || ''}`, s.town)
  );
  const savedJobs = jobs.filter((j) => j.favoritedBy.includes(currentUser.id));
  const savedServices = services.filter((s) => s.favoritedBy.includes(currentUser.id));
  const myInquiries = threads.filter(
    (t) => t.applicantId === currentUser.id || t.ownerId === currentUser.id
  );

  return (
    <div className="max-w-md md:max-w-2xl mx-auto w-full px-4 py-3 space-y-4 pb-24">
      {/* Header */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FFF0F2] border border-[#FFE0E4] flex items-center justify-center shrink-0">
            <Briefcase size={20} className="text-[#FF4A70]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-black text-[#2D151E] leading-tight">
              {txText('Jobs & Services', 'Emplois & Services')}
            </h2>
            <p className="text-[11px] text-[#8A767E] leading-snug">
              {isGuest
                ? txText(
                    'Public job & artisan marketplace • Register to apply, save, or hire',
                    'Marché public d’emplois & artisans • Inscrivez-vous pour postuler, sauvegarder ou engager'
                  )
                : txText(
                    'Escrow-protected work & isolated job inquiries',
                    'Missions protégées par séquestre & discussions pro séparées'
                  )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (!requireSimpleAccess()) return;
              setIsGeneralAlertOpen(true);
            }}
            className="py-2.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer truncate"
          >
            <BellRing size={14} className="text-[#FF4A70] shrink-0" />
            <span className="truncate">{txText('Job Alerts 500 CFA', 'Alertes 500 CFA')}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="py-2.5 px-3 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md shadow-rose-500/20 cursor-pointer truncate"
          >
            <Plus size={14} className="shrink-0" />
            <span className="truncate">{activeTab === 'services' ? txText('Add Service', 'Ajouter Service') : txText('Post Job', 'Publier Offre')}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[92%] max-w-md shadow-xl p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 size={14} className="shrink-0" /> {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer shrink-0">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Search + Town Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="sm:col-span-2 relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A767E]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={txText('Search jobs, skills, artisans...', 'Rechercher emplois, compétences, artisans...')}
            className="w-full pl-9 pr-3 py-2 bg-white border border-[#E5D7CE] rounded-xl text-xs text-[#2D151E] focus:outline-none focus:border-[#FF4A70]"
          />
        </div>
        <select
          value={townFilter}
          onChange={(e) => setTownFilter(e.target.value)}
          className="bg-white border border-[#E5D7CE] rounded-xl px-3 py-2 text-xs text-[#2D151E]"
        >
          <option value="All">{txText('All Towns', 'Toutes les Villes')}</option>
          {CAMEROON_TOWN_NAMES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-[#F2E7DF] border border-[#E5D7CE] rounded-2xl text-[11px] font-bold">
        {[
          { id: 'jobs', label: `${txText('Jobs', 'Emplois')} (${filteredJobs.length})` },
          { id: 'services', label: `${txText('Services', 'Services')} (${filteredServices.length})` },
          { id: 'saved', label: `${txText('Saved', 'Favoris')} (${isGuest ? 0 : savedJobs.length + savedServices.length})` },
          { id: 'inquiries', label: `${txText('Inquiries', 'Messages')} (${isGuest ? 0 : myInquiries.length})` }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              if ((t.id === 'saved' || t.id === 'inquiries') && !requireSimpleAccess()) return;
              setActiveTab(t.id as typeof activeTab);
            }}
            className={`py-2 rounded-xl transition cursor-pointer ${
              activeTab === t.id ? 'bg-white text-[#FF4A70] shadow-xs' : 'text-[#8A767E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* JOBS BOARD */}
      {activeTab === 'jobs' && (
        <div className="space-y-3">
          {filteredJobs.map((job) => {
            const isFav = !isGuest && job.favoritedBy.includes(currentUser.id);
            const isOwner = !isGuest && job.ownerId === currentUser.id;
            const jobPage = job.pageId ? pages.find((p) => p.id === job.pageId) : undefined;
            const isFollowingPage =
              !isGuest && Boolean(jobPage?.followerIds.includes(currentUser.id));
            const isLockedByPage =
              job.authorType === 'page' &&
              Boolean(job.hideDetailsUntilFollow) &&
              !isOwner &&
              !isFollowingPage;

            const salaryDisplay = job.salaryCfa
              ? formatMoney(job.salaryCfa, currentUser)
              : job.salaryBudgetText;
            const ownerAvatar =
              job.pageAvatar ||
              storage.getUsers().find((u) => u.id === job.ownerId)?.profilePicture ||
              job.photos?.[0] ||
              '';

            return (
              <div
                key={job.id}
                onClick={() => setExpandedJobId((prev) => (prev === job.id ? null : job.id))}
                {...glowProps([job.id, (job as any).shareCode])}
                className={`bg-white border border-[#EFE3DB] hover:border-[#FF4A70]/45 rounded-3xl p-4 shadow-sm transition cursor-pointer ${glowProps([job.id, (job as any).shareCode]).className}`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {ownerAvatar ? (
                      <img
                        src={ownerAvatar}
                        alt={job.ownerName}
                        className="w-12 h-12 rounded-2xl object-cover border border-[#E5D7CE] shrink-0"
                      />
                    ) : (
                      <span className="w-12 h-12 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] text-[#FF4A70] font-black text-sm flex items-center justify-center shrink-0">
                        {(job.ownerName || '?').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-[#2D151E]">{job.title}</h3>
                      {job.employmentType && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] text-[#2D151E] border border-[#E5D7CE]">
                          {job.employmentType}
                        </span>
                      )}
                      {job.escrowPlan && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                          <ShieldCheck size={10} /> {ESCROW_LABELS_LOC[job.escrowPlan].short}
                        </span>
                      )}
                      {job.authorType === 'page' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                          <Building2 size={10} /> {job.pageName || job.ownerName}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          job.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {job.status === 'active'
                          ? txText('active', 'actif')
                          : job.status === 'taken'
                          ? txText('taken', 'pourvu')
                          : txText('inactive', 'inactif')}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#8A767E] mt-0.5 truncate">
                      {txText('Posted by', 'Publié par')} {job.ownerName} • {job.town}
                    </p>

                    <div className="flex items-center gap-2 flex-wrap mt-1.5">
                      {!isLockedByPage && (
                        <span className="text-xs font-black text-[#FF4A70]">
                          {salaryDisplay} <span className="text-[#8A767E] font-medium">• {job.category}</span>
                        </span>
                      )}
                      <span className="text-[10px] text-[#8A767E] inline-flex items-center gap-1">
                        <Clock size={10} /> {formatTimeAgo(job.createdAt, lang)}
                      </span>
                      {((job.photos?.length || 0) > 0 || (job.documents?.length || 0) > 0) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#5C454F]">
                          {(job.photos?.length || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <ImageIcon size={10} className="text-[#FF4A70]" />
                              {job.photos!.length}
                            </span>
                          )}
                          {(job.documents?.length || 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <FileText size={10} className="text-[#FF4A70]" />
                              {job.documents!.length}
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedJobId((prev) => (prev === job.id ? null : job.id))}
                      title={expandedJobId === job.id ? txText('Show less', 'Voir moins') : txText('View full job', 'Voir l’offre complète')}
                      className="p-2 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                    >
                      <ChevronDown size={14} className={`transition-transform ${expandedJobId === job.id ? 'rotate-180' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleShareListing(job.title, `${salaryDisplay} • ${job.town} • ${job.employmentType || txText('Full-time', 'Temps plein')}`, job.id)
                      }
                      className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                      title={txText('Share Job', 'Partager l’offre')}
                    >
                      <Share2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavJob(job.id)}
                      className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] cursor-pointer"
                      title={txText('Save to Favorites', 'Ajouter aux favoris')}
                    >
                      <Heart
                        size={15}
                        className={isFav ? 'fill-[#FF4A70] text-[#FF4A70]' : 'text-[#8A767E]'}
                      />
                    </button>
                  </div>
                </div>

                {/* Expanded full job details (inline dropdown, same shape as services) */}
                {expandedJobId === job.id && (
                  <div
                    className="mt-3 space-y-3 rounded-2xl bg-[#FAF4F0] border border-[#EFE3DB] p-3.5 animate-fade-in"
                    onClick={(e) => e.stopPropagation()}
                  >
                {isLockedByPage && jobPage ? (
                  <div className="p-3.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-[#2D151E] flex items-center gap-1.5">
                        <Lock size={13} className="text-[#FF4A70]" />
                        {txText('Full job details locked to page followers', 'Détails complets réservés aux abonnés de la page')}
                      </p>
                      <p className="text-[11px] text-[#8A767E]">
                        {txText('Follow', 'Suivez')} <strong>{jobPage.name}</strong>{' '}
                        {txText('to read full responsibilities, pay & apply.', 'pour lire les missions, le salaire et postuler.')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleFollowPageForJob(jobPage.id)}
                      className="py-2 px-4 rounded-full bg-[#FF4A70] text-white text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      {txText('Follow', 'Suivre')} {jobPage.name}
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      <h4 className="text-xs font-extrabold text-[#2D151E] mb-1">
                        {txText('About this job', 'À propos de cette offre')}
                      </h4>
                      <p className="text-xs text-[#2D151E]/90 leading-relaxed whitespace-pre-line">{job.description}</p>
                    </div>

                    {job.photos && job.photos.length > 0 && (
                      <div className="grid grid-cols-3 gap-2">
                        {job.photos.map((photoUrl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPreviewPhoto(photoUrl)}
                            className="rounded-xl overflow-hidden border border-[#E5D7CE] cursor-pointer hover:opacity-90 transition aspect-square"
                            title={txText('View photo', 'Voir la photo')}
                          >
                            <img
                              src={photoUrl}
                              alt={`${job.title} photo ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {job.documents && job.documents.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {job.documents.map((doc, idx) => (
                          <a
                            key={`${doc.name}_${idx}`}
                            href={doc.url}
                            download={doc.name}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[11px] font-bold text-[#2D151E] transition"
                          >
                            <FileText size={12} className="text-[#FF4A70] shrink-0" />
                            <span className="max-w-[160px] truncate">{doc.name}</span>
                            <Download size={11} className="text-[#8A767E] shrink-0" />
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {/* Compact collapsible escrow selector (keeps the card short) */}
                {!isOwner && job.employmentType === 'One-time gig' && !job.escrowPlan && !isLockedByPage && (() => {
                  const chosen = job.applicantEscrowPlans?.[currentUser.id] as EscrowPlan | undefined;
                  const expanded = openEscrowChoiceJobId === job.id;
                  return (
                    <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 overflow-hidden">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setOpenEscrowChoiceJobId(expanded ? null : job.id); }}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
                          <span className="text-[11px] font-extrabold text-emerald-900 truncate">
                            {chosen
                              ? `${txText('Escrow', 'S?questre')}: ${ESCROW_LABELS_LOC[chosen].short}`
                              : txText('Escrow protection (optional)', 'Protection s?questre (optionnel)')}
                          </span>
                        </span>
                        <span className="text-[10px] font-extrabold text-emerald-700 shrink-0">
                          {expanded ? txText('Hide', 'Masquer') : chosen ? txText('Change', 'Changer') : txText('Choose', 'Choisir')}
                        </span>
                      </button>
                      {expanded && (
                        <div className="px-3 pb-2.5 space-y-1.5 border-t border-emerald-200/70 pt-2">
                          {(['full_hold', 'split_30_70', 'upfront_locked'] as EscrowPlan[]).map((plan) => (
                            <button
                              key={plan}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetApplicantEscrow(job, plan);
                                setOpenEscrowChoiceJobId(null);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-xl border cursor-pointer ${
                                chosen === plan ? 'bg-white border-[#FF4A70]' : 'bg-white/70 border-emerald-200'
                              }`}
                            >
                              <span className="block text-[11px] font-bold text-[#2D151E]">{ESCROW_LABELS_LOC[plan].label}</span>
                              <span className="block text-[10px] text-[#8A767E]">{ESCROW_LABELS_LOC[plan].desc}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="flex items-center justify-between gap-2 text-[11px] text-[#8A767E] pt-1.5 border-t border-[#F2E7DF] flex-wrap">
                  <span className="flex items-center gap-1">
                    <MapPin size={11} /> {job.town}
                  </span>

                  <div className="flex items-center gap-1.5 ml-auto">
                    {job.authorType === 'page' && job.pageId && !isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!requireSimpleAccess()) return;
                          setAlertJobTarget(job);
                          setAlertExpertise('');
                        }}
                        className="py-1.5 px-3 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[#2D151E] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <BellRing size={12} className="text-[#FF4A70]" />
                        <span>
                          {txText('Job Alerts', 'Alertes Emploi')}{' '}
                          {job.jobAlertFeeCfa && job.jobAlertFeeCfa > 0
                            ? `(${formatMoney(job.jobAlertFeeCfa, currentUser)})`
                            : txText('(Free)', '(Gratuit)')}
                        </span>
                      </button>
                    )}

                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleOpenEditJob(job); }}
                          className="py-1.5 px-3 rounded-full bg-[#2D151E] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          title={txText('Edit job', 'Modifier le poste')}
                        >
                          <Pencil size={12} />
                          <span>{txText('Edit', 'Modifier')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenListingChat('job', job.id, job.title, job.ownerId, job.ownerName)}
                          className="py-1.5 px-3 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare size={12} />
                          <span>
                            {txText('Chat', 'Discussion')} ({threads.filter((t) => t.listingId === job.id).length})
                          </span>
                        </button>
                        <select
                          value={job.status}
                          onChange={(e) =>
                            handleStatusChange('job', job.id, e.target.value as 'active' | 'inactive' | 'taken')
                          }
                          className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-2.5 py-1 text-[11px] font-bold text-[#2D151E]"
                        >
                          <option value="active">{txText('Active', 'Actif')}</option>
                          <option value="taken">{txText('Taken', 'Pourvu')}</option>
                          <option value="inactive">{txText('Inactive', 'Inactif')}</option>
                        </select>
                      </>
                    ) : (
                      !isLockedByPage && (
                        <button
                          type="button"
                          disabled={job.status !== 'active'}
                          onClick={() =>
                            handleOpenListingChat('job', job.id, job.title, job.ownerId, job.ownerName)
                          }
                          className="py-1.5 px-3.5 rounded-full bg-[#2D151E] hover:bg-black text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          {isGuest ? <ShieldCheck size={12} /> : <MessageSquare size={12} />}
                          <span>{isGuest ? txText('Apply (register with Google)', 'Postuler (inscription Google)') : txText('Chat', 'Discussion')}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* WORKER SERVICES MARKETPLACE */}
      {activeTab === 'services' && (
        <div className="space-y-3">
          {filteredServices.map((svc) => {
            const isFav = !isGuest && svc.favoritedBy.includes(currentUser.id);
            const isOwner = !isGuest && svc.workerId === currentUser.id;
            const serviceCfa = svc.priceCfa ?? (svc.priceSparks ? svc.priceSparks * 500 : undefined);
            const rating = storage.getServiceRatingSummary(svc.id);
            const mediaCount = svc.portfolioPhotos.length + svc.portfolioVideos.length;

            return (
              <div
                key={svc.id}
                onClick={() => setExpandedServiceId((prev) => (prev === svc.id ? null : svc.id))}
                className={`bg-white border border-[#EFE3DB] hover:border-[#FF4A70]/45 rounded-3xl p-4 shadow-sm transition cursor-pointer ${glowProps([svc.id, (svc as any).shareCode]).className}`}
                onClickCapture={glowProps([svc.id, (svc as any).shareCode]).onClickCapture}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        if (!onViewProfile) return;
                        const provider = storage.getUsers().find((u) => u.id === svc.workerId);
                        if (provider) {
                          e.stopPropagation();
                          onViewProfile(provider);
                        }
                      }}
                      title={txText('View profile', 'Voir le profil')}
                      className="shrink-0 cursor-pointer"
                    >
                      <img
                        src={svc.workerPhoto}
                        alt={svc.workerName}
                        className="w-12 h-12 rounded-2xl object-cover border border-[#E5D7CE] hover:ring-2 hover:ring-[#FF4A70]/40 transition"
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-extrabold text-[#2D151E] truncate">{svc.jobTitle}</h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                            svc.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {svc.status === 'active'
                            ? txText('active', 'actif')
                            : svc.status === 'taken'
                            ? txText('taken', 'réservé')
                            : txText('inactive', 'inactif')}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#8A767E] mt-0.5 truncate">
                        {svc.workerName} • {svc.town}
                        {svc.quarter ? ` • ${svc.quarter}` : ''}
                      </p>

                      <div className="flex items-center gap-2 flex-wrap mt-1.5">
                        <span className="text-xs font-black text-[#FF4A70]">
                          {svc.pricingMode === 'fixed' && serviceCfa
                            ? formatMoney(serviceCfa, currentUser)
                            : txText('Per-Request Quote', 'Sur Devis')}
                        </span>
                        <StarRatingDisplay
                          rating={rating.average}
                          count={rating.count}
                          size={11}
                        />
                        {svc.preferredEscrowPlan && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <ShieldCheck size={10} />
                            {txText('Escrow', 'Séquestre')}
                          </span>
                        )}
                        {mediaCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#5C454F]">
                            {svc.portfolioPhotos.length > 0 && (
                              <span className="inline-flex items-center gap-0.5">
                                <ImageIcon size={10} className="text-[#FF4A70]" />
                                {svc.portfolioPhotos.length}
                              </span>
                            )}
                            {svc.portfolioVideos.length > 0 && (
                              <span className="inline-flex items-center gap-0.5">
                                <Video size={10} className="text-[#FF4A70]" />
                                {svc.portfolioVideos.length}
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedServiceId((prev) => (prev === svc.id ? null : svc.id))}
                      title={expandedServiceId === svc.id ? txText('Show less', 'Voir moins') : txText('View full service', 'Voir le service complet')}
                      className="p-2 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                    >
                      <ChevronDown size={14} className={`transition-transform ${expandedServiceId === svc.id ? 'rotate-180' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleShareListing(
                          svc.jobTitle,
                          `${svc.workerName} • ${svc.town}`,
                          svc.id
                        )
                      }
                      className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                      title={txText('Share Service', 'Partager le service')}
                    >
                      <Share2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavService(svc.id)}
                      className="p-2 rounded-full bg-[#FAF4F0] cursor-pointer"
                      title={txText('Save Service', 'Sauvegarder')}
                    >
                      <Heart
                        size={15}
                        className={isFav ? 'fill-[#FF4A70] text-[#FF4A70]' : 'text-[#8A767E]'}
                      />
                    </button>
                  </div>
                </div>

                {/* Expanded full service details (inline dropdown) */}
                {expandedServiceId === svc.id && (
                  <div
                    className="mt-3 space-y-3 rounded-2xl bg-[#FAF4F0] border border-[#EFE3DB] p-3.5 animate-fade-in"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {svc.preferredEscrowPlan && (
                      <div className="flex items-start gap-2 text-xs px-3 py-2.5 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <ShieldCheck size={14} className="shrink-0 mt-0.5" />
                        <span>
                          <strong>{ESCROW_LABELS_LOC[svc.preferredEscrowPlan].label}:</strong>{' '}
                          {ESCROW_LABELS_LOC[svc.preferredEscrowPlan].desc}
                        </span>
                      </div>
                    )}

                    {svc.description?.trim() && (
                      <div>
                        <h4 className="text-xs font-extrabold text-[#2D151E] mb-1">
                          {txText('About this service', 'À propos de ce service')}
                        </h4>
                        <p className="text-xs text-[#2D151E]/90 leading-relaxed whitespace-pre-line">
                          {svc.description}
                        </p>
                      </div>
                    )}

                    {svc.skills.filter(
                      (sk) => sk.trim().toLowerCase() !== svc.jobTitle.trim().toLowerCase()
                    ).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {svc.skills
                          .filter((sk) => sk.trim().toLowerCase() !== svc.jobTitle.trim().toLowerCase())
                          .map((sk) => (
                            <span
                              key={sk}
                              className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#2D151E]"
                            >
                              {sk}
                            </span>
                          ))}
                      </div>
                    )}

                    {(svc.portfolioPhotos.length > 0 || svc.portfolioVideos.length > 0) && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-extrabold text-[#2D151E]">
                          {txText('Photos & Videos', 'Photos & Vidéos')} ({svc.portfolioPhotos.length + svc.portfolioVideos.length})
                        </h4>
                        {svc.portfolioPhotos.length > 0 && (
                          <div className="grid grid-cols-3 gap-2">
                            {svc.portfolioPhotos.map((p, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setPreviewPhoto(p)}
                                className="rounded-xl overflow-hidden border border-[#E5D7CE] cursor-pointer aspect-square"
                              >
                                <img src={p} alt={`Portfolio ${idx + 1}`} className="w-full h-full object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                        {svc.portfolioVideos.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {svc.portfolioVideos.map((v, idx) => (
                              <video
                                key={`vid_${idx}`}
                                src={v}
                                controls
                                className="w-full h-40 rounded-xl object-cover border border-[#E5D7CE] bg-black"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <p className="flex items-center gap-1.5 text-[11px] text-[#8A767E]">
                      <Calendar size={12} />
                      <span>
                        {txText('Service published:', 'Service publié le')}{' '}
                        {new Date(svc.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F2E7DF] flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenServiceReviews(svc)}
                        className="py-1.5 px-3 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] text-[11px] font-bold text-[#2D151E] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Star size={12} className="text-amber-500" />
                        <span>{txText('Reviews', 'Avis')} ({rating.count})</span>
                      </button>

                      <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleOpenEscrowForService(svc)}
                          disabled={isOwner || svc.status !== 'active'}
                          className="py-1.5 px-3 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck size={12} />
                          <span>{txText('Start Escrow', 'Démarrer Séquestre')}</span>
                        </button>

                        {isOwner ? (
                          <>
                            <select
                              value={svc.status}
                              onChange={(e) =>
                                handleStatusChange(
                                  'service',
                                  svc.id,
                                  e.target.value as 'active' | 'inactive' | 'taken'
                                )
                              }
                              className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-2.5 py-1 text-[11px] font-bold text-[#2D151E]"
                            >
                              <option value="active">{txText('Active', 'Actif')}</option>
                              <option value="taken">{txText('Booked / Taken', 'Réservé')}</option>
                              <option value="inactive">{txText('Inactive', 'Inactif')}</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleOpenListingChat('service', svc.id, svc.jobTitle, svc.workerId, svc.workerName)}
                              className="py-1.5 px-3 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare size={12} />
                              <span>
                                {txText('Chat', 'Discussion')} ({threads.filter((t) => t.listingId === svc.id).length})
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenMediaEdit(svc)}
                              className="py-1.5 px-3 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[11px] font-bold text-[#2D151E] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ImageIcon size={12} className="text-[#FF4A70]" />
                              <span>{txText('Edit service', 'Modifier')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingService(svc)}
                              className="py-1.5 px-3 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 size={12} />
                              <span>{txText('Delete', 'Supprimer')}</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={svc.status !== 'active'}
                              onClick={() => handleOpenListingChat('service', svc.id, svc.jobTitle, svc.workerId, svc.workerName)}
                              className="py-1.5 px-3.5 rounded-full bg-[#FF4A70]/10 text-[#FF4A70] border border-[#FF4A70]/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <MessageSquare size={12} />
                              <span>{txText('Chat', 'Discussion')}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SAVED FAVORITES */}
      {activeTab === 'saved' && (
        <div className="space-y-3">
          {savedJobs.length === 0 && savedServices.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-2">
              <Heart size={24} className="mx-auto text-[#FF4A70]" />
              <p className="text-sm font-bold text-[#2D151E]">{txText('No Saved Listings Yet', 'Aucun favori pour l’instant')}</p>
              <p className="text-xs text-[#8A767E]">
                {txText(
                  'Tap the heart on any job or service profile to receive automatic alerts if its status changes.',
                  'Appuyez sur le cœur d’une offre ou d’un service pour recevoir une alerte si son statut change.'
                )}
              </p>
            </div>
          ) : (
            <>
              {savedJobs.map((j) => (
                <div key={j.id} className="bg-white border border-[#EFE3DB] rounded-2xl p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-extrabold text-[#2D151E]">{j.title}</p>
                    <p className="text-[11px] text-[#8A767E]">
                      {txText('Job', 'Emploi')} • {j.town} • {txText('Status:', 'Statut :')} <strong>{j.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFavJob(j.id)}
                    className="text-[11px] font-bold text-rose-600 cursor-pointer"
                  >
                    {txText('Remove', 'Retirer')}
                  </button>
                </div>
              ))}
              {savedServices.map((s) => (
                <div key={s.id} className="bg-white border border-[#EFE3DB] rounded-2xl p-3.5 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-extrabold text-[#2D151E]">{s.jobTitle}</p>
                    <p className="text-[11px] text-[#8A767E]">
                      {txText('Service', 'Service')} ({s.workerName}) • {s.town} • {txText('Status:', 'Statut :')} <strong>{s.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFavService(s.id)}
                    className="text-[11px] font-bold text-rose-600 cursor-pointer"
                  >
                    {txText('Remove', 'Retirer')}
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* ISOLATED INQUIRIES */}
      {activeTab === 'inquiries' && (
        <div className="space-y-2.5">
          {myInquiries.length === 0 ? (
            <div className="p-8 bg-white border border-[#EFE3DB] rounded-3xl text-center space-y-2">
              <Lock size={24} className="mx-auto text-[#FF4A70]" />
              <p className="text-sm font-bold text-[#2D151E]">{txText('No Work Inquiries Yet', 'Aucun message professionnel')}</p>
              <p className="text-xs text-[#8A767E]">
                {txText(
                  'Work inquiries live in private threads separate from personal dating chats.',
                  'Les discussions professionnelles restent dans des fils privés séparés des rencontres.'
                )}
              </p>
            </div>
          ) : (
            myInquiries.map((t) => {
              const otherPartyId = t.ownerId === currentUser.id ? t.applicantId : t.ownerId;
              const otherParty = storage.getUsers().find((u) => u.id === otherPartyId);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveThread(t);
                    setThreadMessages(storage.getJobInquiryMessages(t.id));
                    setReplyingTo(null);
                  }}
                  className="w-full bg-white border border-[#EFE3DB] hover:border-[#FF4A70]/40 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  {otherParty?.profilePicture ? (
                    <img
                      src={otherParty.profilePicture}
                      alt={otherParty.displayName}
                      className="w-11 h-11 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] font-black flex items-center justify-center shrink-0">
                      {(otherParty?.displayName || t.applicantName).charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF4F0] border border-[#E5D7CE] text-[#FF4A70] uppercase">
                        {t.listingType}
                      </span>
                      <p className="text-xs font-extrabold text-[#2D151E] truncate">{t.listingTitle}</p>
                      <PresenceBadge
                        compact
                        userId={otherPartyId}
                        roomId={`job_${t.id}`}
                        fallbackLastSeen={otherParty?.lastSeenAt}
                        currentUserId={currentUser.id}
                      />
                    </div>
                    <p className="text-[11px] text-[#8A767E] truncate mt-0.5">
                      {t.applicantName} ↔ {t.ownerName}: {t.lastMessageText}
                    </p>
                  </div>
                  <MessageSquare size={16} className="text-[#FF4A70] shrink-0" />
                </button>
              );
            })
          )}
        </div>
      )}

      {/* MODAL: POST JOB */}
      {isCreatingJob && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateJob}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E]">
                {editingJobId ? txText('Edit Job / Gig', 'Modifier l’Offre / Mission') : txText('Post Job / Gig', 'Publier une Offre / Mission')}
              </h3>
              <button type="button" onClick={() => { setIsCreatingJob(false); setEditingJobId(null); }} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {/* Post As Self vs Social Page */}
            {myOwnedPages.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2">
                <p className="text-[11px] font-bold text-[#2D151E]">{txText('Publish Job As:', 'Publier en tant que :')}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewJob({ ...newJob, authorType: 'user' })}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      newJob.authorType === 'user'
                        ? 'bg-[#2D151E] text-white border-[#2D151E]'
                        : 'bg-white text-[#8A767E] border-[#E5D7CE]'
                    }`}
                  >
                    {txText('Myself', 'Moi-même')} ({currentUser.displayName})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewJob({ ...newJob, authorType: 'page' })}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                      newJob.authorType === 'page'
                        ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                        : 'bg-white text-[#8A767E] border-[#E5D7CE]'
                    }`}
                  >
                    {txText('My Page', 'Ma Page')}
                  </button>
                </div>

                {newJob.authorType === 'page' && (
                  <div className="space-y-2 pt-1">
                    <select
                      value={newJob.selectedPageId}
                      onChange={(e) => setNewJob({ ...newJob, selectedPageId: e.target.value })}
                      className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                    >
                      {myOwnedPages.map((pg) => (
                        <option key={pg.id} value={pg.id}>
                          {pg.name} (@{pg.handle})
                        </option>
                      ))}
                    </select>

                    <label className="flex items-start gap-2 text-[11px] text-[#2D151E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newJob.hideDetailsUntilFollow}
                        onChange={(e) =>
                          setNewJob({ ...newJob, hideDetailsUntilFollow: e.target.checked })
                        }
                        className="mt-0.5 accent-[#FF4A70]"
                      />
                      <span>
                        {txText(
                          'Show only job title until user follows page (full details unlock after following)',
                          'Afficher uniquement le titre jusqu’à ce que le membre suive la page'
                        )}
                      </span>
                    </label>

                    <div>
                      <label className="block text-[10px] font-bold text-[#8A767E] mb-1">
                        {txText(
                          `Paid Job Alert Subscription Fee (${currencyMeta.label}, optional 0 = free)`,
                          `Frais d’abonnement aux alertes (${currencyMeta.label}, 0 = gratuit)`
                        )}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={newJob.jobAlertFeeLocal}
                        onChange={(e) =>
                          setNewJob({ ...newJob, jobAlertFeeLocal: e.target.value })
                        }
                        placeholder={`${txText('e.g.', 'ex.')} ${cfaToLocalAmount(1000, currentUser)}`}
                        className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2 text-xs text-[#2D151E]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <input
              type="text"
              required
              value={newJob.title}
              onChange={(e) => setNewJob({ ...newJob, title: e.target.value })}
              placeholder={txText('Job Title (e.g. Delivery Rider, React Developer)', 'Titre du poste (ex. Livreur, Développeur)')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <textarea
              rows={3}
              required
              value={newJob.description}
              onChange={(e) => setNewJob({ ...newJob, description: e.target.value })}
              placeholder={txText('Role responsibilities, timeline, and requirements...', 'Missions, délais et compétences requises...')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <div>
              <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                {txText('Job type', 'Type de poste')}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Full-time', 'Part-time', 'One-time gig'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setNewJob({ ...newJob, employmentType: type })}
                    className={`py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      newJob.employmentType === type
                        ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                        : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#8A767E] hover:text-[#2D151E]'
                    }`}
                  >
                    {type === 'Full-time' ? txText('Full-time', 'Temps plein') : type === 'Part-time' ? txText('Part-time', 'Temps partiel') : txText('One-time gig', 'Mission ponctuelle')}
                  </button>
                ))}
              </div>
            </div>

            {newJob.employmentType === 'One-time gig' && (
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                <p className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1">
                  <ShieldCheck size={13} className="text-emerald-600" />
                  {txText('Preferred Escrow Protection (optional)', 'Séquestre préféré (facultatif)')}
                </p>
                <p className="text-[10px] text-emerald-800">
                  {txText('Choose a protection for this gig. If you skip it, each applicant will choose the escrow they want.', 'Choisissez une protection pour cette mission. Si vous ne choisissez pas, chaque candidat choisira son séquestre.')}
                </p>
                {(['full_hold', 'split_30_70', 'upfront_locked'] as EscrowPlan[]).map((plan) => (
                  <label key={plan} className="flex items-start gap-2 p-2 rounded-xl bg-white border border-emerald-200 cursor-pointer">
                    <input type="radio" name="job_escrow_plan" checked={newJob.escrowPlan === plan}
                      onChange={() => setNewJob({ ...newJob, escrowPlan: plan })} className="mt-0.5 accent-[#FF4A70]" />
                    <span>
                      <span className="block text-[11px] font-bold text-[#2D151E]">{ESCROW_LABELS_LOC[plan].label}</span>
                      <span className="block text-[10px] text-[#8A767E]">{ESCROW_LABELS_LOC[plan].desc}</span>
                    </span>
                  </label>
                ))}
                {newJob.escrowPlan && (
                  <button type="button" onClick={() => setNewJob({ ...newJob, escrowPlan: null })}
                    className="text-[10px] font-bold text-[#FF4A70] cursor-pointer">
                    {txText('Clear escrow choice', 'Effacer le choix')}
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-[#8A767E] mb-1">
                {txText('Salary / Budget', 'Salaire / Budget')} <span className="text-[#FF4A70]">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  required
                  value={newJob.salaryInputLocal}
                  onKeyDown={(e) => {
                    if (['e', 'E', '+', '-', '.'].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) =>
                    setNewJob({ ...newJob, salaryInputLocal: e.target.value.replace(/\D/g, '') })
                  }
                  placeholder={`${txText('Salary', 'Salaire')} (${currencyMeta.label})`}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
                <select
                  value={newJob.town}
                  onChange={(e) => setNewJob({ ...newJob, town: e.target.value })}
                  className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                >
                <option value="All Towns">{txText('All Towns', 'Toutes les Villes')}</option>
                {CAMEROON_TOWN_NAMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-[11px] font-bold text-[#2D151E] ${
                  newJob.photos.length >= 8 ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[#F2E7DF]'
                }`}
              >
                <ImageIcon size={13} className="text-[#FF4A70]" />
                <span>Photos ({newJob.photos.length}/8)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={newJob.photos.length >= 8}
                  onChange={handleJobPhotoUpload}
                  className="hidden"
                />
              </label>
              <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-[11px] font-bold text-[#2D151E] cursor-pointer hover:bg-[#F2E7DF]">
                <FileText size={13} className="text-[#FF4A70]" />
                <span>{txText('Add Document', 'Ajouter Document')} ({newJob.documents.length})</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.rtf,.csv,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                  multiple
                  onChange={handleJobDocumentUpload}
                  className="hidden"
                />
              </label>
            </div>

            {newJob.photos.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {newJob.photos.map((photo, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-[#E5D7CE] aspect-square">
                    <img src={photo} alt={`Job upload ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setNewJob((prev) => ({
                          ...prev,
                          photos: prev.photos.filter((_, i) => i !== idx)
                        }))
                      }
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {newJob.documents.length > 0 && (
              <div className="space-y-1.5">
                {newJob.documents.map((doc, idx) => (
                  <div
                    key={`${doc.name}_${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 font-bold text-[#2D151E] min-w-0">
                      <FileText size={13} className="text-[#FF4A70] shrink-0" />
                      <span className="truncate">{doc.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewJob((prev) => ({
                          ...prev,
                          documents: prev.documents.filter((_, i) => i !== idx)
                        }))
                      }
                      className="text-rose-600 font-bold cursor-pointer shrink-0"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Publish Job Opening', 'Publier l’Offre d’Emploi')}
            </button>
          </form>
        </div>
      )}

      {/* JOB PHOTO PREVIEW LIGHTBOX */}
      {previewPhoto && (
        <div
          className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewPhoto(null)}
        >
          <div className="relative max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-[#2D151E] flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X size={16} />
            </button>
            <img
              src={previewPhoto}
              alt="Attachment preview"
              className="w-full max-h-[80vh] object-contain rounded-2xl bg-black"
            />
          </div>
        </div>
      )}

      {/* MODAL: CREATE WORKER SERVICE */}
      {isCreatingService && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateService}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2D151E] flex items-center gap-1.5">
                <Wrench size={15} className="text-[#FF4A70]" />
                <span>{txText('Create Worker Service Profile', 'Créer un Profil Prestataire')}</span>
              </h3>
              <button type="button" onClick={() => setIsCreatingService(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <input
              type="text"
              required
              value={newService.jobTitle}
              onChange={(e) => setNewService({ ...newService, jobTitle: e.target.value })}
              placeholder={txText('Mandatory Job Title (e.g. Licensed Electrician)', 'Métier / Titre (ex. Électricien agréé)')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <textarea
              rows={3}
              value={newService.description}
              onChange={(e) => setNewService({ ...newService, description: e.target.value })}
              placeholder={txText('Describe your experience and work guarantee...', 'Décrivez votre expérience et vos garanties...')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={newService.pricingMode}
                onChange={(e) =>
                  setNewService({ ...newService, pricingMode: e.target.value as 'fixed' | 'per_request' })
                }
                className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              >
                <option value="fixed">{txText('Fixed Price', 'Tarif Fixe')} ({currencyMeta.label})</option>
                <option value="per_request">{txText('Per-Request Quote', 'Sur Devis')}</option>
              </select>
              {newService.pricingMode === 'fixed' ? (
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={newService.priceLocal}
                  onChange={(e) => setNewService({ ...newService, priceLocal: e.target.value })}
                  placeholder={`${txText('Price', 'Prix')} (${currencyMeta.label})`}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                />
              ) : (
                <select
                  value={newService.town}
                  onChange={(e) => setNewService({ ...newService, town: e.target.value })}
                  className="bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
                >
                  {CAMEROON_TOWN_NAMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {newService.pricingMode === 'fixed' && (
              <select
                value={newService.town}
                onChange={(e) => setNewService({ ...newService, town: e.target.value })}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              >
                {CAMEROON_TOWN_NAMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={newService.quarter}
              onChange={(e) => setNewService({ ...newService, quarter: e.target.value })}
              placeholder={txText(
                'Your quarter (e.g. Bonapriso, Molyko, Bastos...)',
                'Votre quartier (ex. Bonapriso, Molyko, Bastos...)'
              )}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />

            {/* Preferred Escrow Option (Optional but advisable) */}
            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1">
                  <ShieldCheck size={13} className="text-emerald-600" />
                  {txText('Preferred Escrow Protection', 'Option de Séquestre Préférée')}
                </p>
                <span className="text-[10px] font-semibold text-emerald-700">
                  {txText('Optional • Recommended', 'Optionnel • Conseillé')}
                </span>
              </div>
              <div className="space-y-1.5">
                {(['full_hold', 'split_30_70', 'upfront_locked'] as EscrowPlan[]).map((plan) => (
                  <label
                    key={plan}
                    className={`flex items-start gap-2 p-2 rounded-xl border text-[11px] cursor-pointer ${
                      newService.preferredEscrowPlan === plan
                        ? 'bg-white border-emerald-500 text-[#2D151E]'
                        : 'bg-white/60 border-emerald-200/70 text-[#8A767E]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="escrow_plan"
                      checked={newService.preferredEscrowPlan === plan}
                      onChange={() =>
                        setNewService({ ...newService, preferredEscrowPlan: plan })
                      }
                      className="mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <p className="font-bold text-[#2D151E]">{ESCROW_LABELS_LOC[plan].label}</p>
                      <p className="text-[10px] text-[#8A767E]">{ESCROW_LABELS_LOC[plan].desc}</p>
                    </div>
                  </label>
                ))}
                {newService.preferredEscrowPlan && (
                  <button
                    type="button"
                    onClick={() => setNewService({ ...newService, preferredEscrowPlan: '' })}
                    className="text-[10px] font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                  >
                    {txText('Clear escrow choice', 'Effacer le choix séquestre')}
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-[11px] font-bold text-[#2D151E] cursor-pointer">
                <ImageIcon size={13} className="text-[#FF4A70]" />
                <span>Photos ({newService.portfolioPhotos.length}/12)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePortfolioPhotoUpload}
                  className="hidden"
                />
              </label>
              <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-[11px] font-bold text-[#2D151E] cursor-pointer">
                <Video size={13} className="text-[#FF4A70]" />
                <span>{txText('Videos', 'Vidéos')} ({newService.portfolioVideos.length}/6)</span>
                <input
                  type="file"
                  accept="video/*"
                  multiple
                  onChange={handlePortfolioVideoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Publish Worker Service', 'Publier le Service')}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE SERVICE */}
      {deletingService && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center gap-2">
              <Trash2 size={18} className="text-rose-600" />
              <h3 className="text-sm font-black text-[#2D151E]">
                {txText('Delete this service?', 'Supprimer ce service ?')}
              </h3>
            </div>
            <p className="text-xs text-[#8A767E] leading-relaxed">
              {txText(
                `"${deletingService.jobTitle}" will be permanently removed, along with its reviews and inquiries. This cannot be undone.`,
                `« ${deletingService.jobTitle} » sera définitivement supprimé, avec ses avis et demandes. Action irréversible.`
              )}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingService(null)}
                className="flex-1 py-2.5 rounded-full border border-[#E5D7CE] bg-[#FAF4F0] text-[#5C454F] font-bold text-xs cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={handleDeleteService}
                className="flex-1 py-2.5 rounded-full bg-rose-600 text-white font-bold text-xs cursor-pointer"
              >
                {txText('Delete Service', 'Supprimer le service')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT SERVICE MEDIA (after posting) */}
      {mediaEditService && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <ImageIcon size={15} className="text-[#FF4A70]" />
                <span>
                  {txText('Edit Service', 'Modifier le service')} — {mediaEditService.jobTitle}
                </span>
              </h3>
              <button type="button" onClick={() => setMediaEditService(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div>
              <p className="text-[11px] font-bold text-[#2D151E] mb-1.5">
                {txText('Photos', 'Photos')} ({mediaEditPhotos.length}/12)
              </p>
              {mediaEditPhotos.length > 0 ? (
                <div className="flex flex-wrap gap-2 mb-2">
                  {mediaEditPhotos.map((photo, index) => (
                    <div key={index} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E5D7CE]">
                      <img src={photo} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        aria-label={txText('Remove photo', 'Retirer la photo')}
                        onClick={() => setMediaEditPhotos((prev) => prev.filter((_, i) => i !== index))}
                        className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 text-white cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#8A767E] mb-2">{txText('No photos yet.', 'Aucune photo pour l’instant.')}</p>
              )}
              {mediaEditPhotos.length < 12 && (
                <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-[11px] font-bold text-[#2D151E] cursor-pointer">
                  <ImageIcon size={13} className="text-[#FF4A70]" />
                  <span>{txText('Add Photos', 'Ajouter des photos')}</span>
                  <input type="file" accept="image/*" multiple onChange={handleEditPhotoUpload} className="hidden" />
                </label>
              )}
            </div>

            <div>
              <p className="text-[11px] font-bold text-[#2D151E] mb-1.5">
                {txText('Videos', 'Vidéos')} ({mediaEditVideos.length}/6)
              </p>
              {mediaEditVideos.length > 0 ? (
                <div className="flex flex-wrap gap-2 mb-2">
                  {mediaEditVideos.map((video, index) => (
                    <div key={index} className="relative w-28 h-20 rounded-xl overflow-hidden border border-[#E5D7CE] bg-black">
                      <video src={video} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        aria-label={txText('Remove video', 'Retirer la vidéo')}
                        onClick={() => setMediaEditVideos((prev) => prev.filter((_, i) => i !== index))}
                        className="absolute top-0.5 right-0.5 p-1 rounded-full bg-black/60 text-white cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#8A767E] mb-2">{txText('No videos yet.', 'Aucune vidéo pour l’instant.')}</p>
              )}
              {mediaEditVideos.length < 6 && (
                <label className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border border-dashed border-[#D7C4B8] bg-[#FAF4F0] text-[11px] font-bold text-[#2D151E] cursor-pointer">
                  <Video size={13} className="text-[#FF4A70]" />
                  <span>{txText('Add Videos', 'Ajouter des vidéos')}</span>
                  <input type="file" accept="video/*" multiple onChange={handleEditVideoUpload} className="hidden" />
                </label>
              )}
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1">
                  <ShieldCheck size={13} className="text-emerald-600" />
                  {txText('Preferred Escrow Protection', 'Option de Séquestre Préférée')}
                </p>
                <span className="text-[10px] font-semibold text-emerald-700">
                  {txText('Optional • Recommended', 'Optionnel • Conseillé')}
                </span>
              </div>
              <div className="space-y-1.5">
                {(['full_hold', 'split_30_70', 'upfront_locked'] as EscrowPlan[]).map((plan) => (
                  <label
                    key={plan}
                    className={`flex items-start gap-2 p-2 rounded-xl border text-[11px] cursor-pointer ${
                      mediaEditEscrowPlan === plan
                        ? 'bg-white border-emerald-500 text-[#2D151E]'
                        : 'bg-white/60 border-emerald-200/70 text-[#8A767E]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit_escrow_plan"
                      checked={mediaEditEscrowPlan === plan}
                      onChange={() => setMediaEditEscrowPlan(plan)}
                      className="mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <p className="font-bold text-[#2D151E]">{ESCROW_LABELS_LOC[plan].label}</p>
                      <p className="text-[10px] text-[#8A767E]">{ESCROW_LABELS_LOC[plan].desc}</p>
                    </div>
                  </label>
                ))}
                {mediaEditEscrowPlan && (
                  <button
                    type="button"
                    onClick={() => setMediaEditEscrowPlan('')}
                    className="text-[10px] font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer"
                  >
                    {txText('Clear escrow choice', 'Effacer le choix séquestre')}
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMediaEditService(null)}
                className="flex-1 py-2.5 rounded-full border border-[#E5D7CE] bg-[#FAF4F0] text-[#5C454F] font-bold text-xs cursor-pointer"
              >
                {txText('Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                onClick={handleSaveServiceMedia}
                className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-bold text-xs cursor-pointer"
              >
                {txText('Save Changes', 'Enregistrer les modifications')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SERVICE REVIEWS */}
      {reviewService && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <div>
                <h3 className="text-sm font-black text-[#2D151E]">
                  {reviewService.jobTitle} — {txText('Reviews', 'Avis')}
                </h3>
                <p className="text-[11px] text-[#8A767E]">{txText('By', 'Par')} {reviewService.workerName}</p>
              </div>
              <button type="button" onClick={() => setReviewService(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {/* Submit Review Form */}
            {reviewService.workerId === currentUser.id ? (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                {txText(
                  'This is your service, so you cannot rate yourself. Reviews from your customers will appear below.',
                  'Ceci est votre service, vous ne pouvez donc pas vous noter vous-même. Les avis de vos clients apparaîtront ci-dessous.'
                )}
              </div>
            ) : (
            <form onSubmit={handleSubmitServiceReview} className="p-3.5 rounded-2xl bg-[#FAF4F0] border border-[#E5D7CE] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#2D151E]">{txText('Rate this service', 'Noter ce service')}</span>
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
                placeholder={txText('Share your experience with this provider...', 'Partagez votre expérience avec ce prestataire...')}
                className="w-full bg-white border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-full bg-[#2D151E] text-white text-xs font-extrabold cursor-pointer"
              >
                {isGuest ? txText('Register to Submit Review', 'Inscrivez-vous pour noter') : txText('Post Review', 'Publier l’Avis')}
              </button>
            </form>
            )}

            {/* Reviews List */}
            <div className="space-y-2.5">
              {storage.getServiceReviews(reviewService.id).length === 0 ? (
                <p className="text-center text-xs text-[#8A767E] py-4">
                  {txText('No reviews yet. Be the first to leave feedback!', 'Aucun avis pour le moment. Soyez le premier !')}
                </p>
              ) : (
                storage.getServiceReviews(reviewService.id).map((rev) => (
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
      )}

      {/* MODAL: START ESCROW TRANSACTION */}
      {escrowService && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitServiceEscrow}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-emerald-600" />
                <span>{txText('Start Escrow Transaction', 'Démarrer Transaction Séquestre')}</span>
              </h3>
              <button type="button" onClick={() => setEscrowService(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-[#8A767E]">
              {txText('Hiring', 'Recrutement de')} <strong>{escrowService.workerName}</strong> • {txText('Available wallet:', 'Solde disponible :')}{' '}
              <strong className="text-[#2D151E]">
                {formatMoney(storage.calculateAvailableBalanceCfa(currentUser.id), currentUser)}
              </strong>
            </p>

            <div>
              <label className="block text-[11px] font-bold text-[#2D151E] mb-1">
                {txText('Work / Contract Title', 'Titre de la mission / contrat')}
              </label>
              <input
                type="text"
                required
                value={escrowTitle}
                onChange={(e) => setEscrowTitle(e.target.value)}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#2D151E] mb-1">
                {txText('Agreed Amount', 'Montant Convenu')} ({currencyMeta.label})
              </label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={escrowAmountLocal}
                onChange={(e) => setEscrowAmountLocal(e.target.value)}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#2D151E] mb-1">
                {txText('Escrow Plan', 'Option de Séquestre')}
              </label>
              <select
                value={escrowPlanChoice}
                onChange={(e) => setEscrowPlanChoice(e.target.value as EscrowPlan)}
                className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
              >
                <option value="full_hold">{ESCROW_LABELS_LOC.full_hold.label}</option>
                <option value="split_30_70">{ESCROW_LABELS_LOC.split_30_70.label}</option>
                <option value="upfront_locked">{ESCROW_LABELS_LOC.upfront_locked.label}</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Lock Escrow Funds & Start Work', 'Bloquer les Fonds & Démarrer')}
            </button>
          </form>
        </div>
      )}

      <EscrowConfirmModal
        isOpen={pendingServiceEscrowConfirm && Boolean(escrowService)}
        title={escrowTitle.trim() || escrowService?.jobTitle}
        amountLabel={formatMoney(
          localToCfaAmount(Number(escrowAmountLocal) || 0, currentUser),
          currentUser
        )}
        recipientLabel={escrowService?.workerName}
        details={ESCROW_LABELS_LOC[escrowPlanChoice].label}
        onConfirm={handleConfirmServiceEscrow}
        onCancel={() => setPendingServiceEscrowConfirm(false)}
      />

      {/* MODAL: GENERAL JOB ALERTS SUBSCRIPTION */}
      {isGeneralAlertOpen && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubscribeGeneralJobAlerts}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <BellRing size={16} className="text-[#FF4A70]" />
                <span>{txText('Job Alerts', 'Alertes Emploi')}</span>
              </h3>
              <button type="button" onClick={() => setIsGeneralAlertOpen(false)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              {txText(
                'Choose job titles or type the work you want. We notify you when a matching job is posted.',
                'Choisissez des métiers ou écrivez le travail souhaité. Vous serez alerté lorsqu’une offre correspondante sera publiée.'
              )}
            </p>
            {jobs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {Array.from(
                  new Set([...jobs.map((j) => j.title), ...jobs.map((j) => j.category)])
                )
                  .slice(0, 8)
                  .map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() =>
                        setGeneralAlertKeywords((prev) =>
                          prev.includes(suggestion)
                            ? prev
                            : [prev, suggestion].filter(Boolean).join(', ').slice(0, 240)
                        )
                      }
                      className="px-2.5 py-1 rounded-full border border-[#E5D7CE] bg-[#FAF4F0] text-[10px] font-bold text-[#5C454F] cursor-pointer"
                    >
                      {suggestion}
                    </button>
                  ))}
              </div>
            )}
            <input
              type="text"
              value={generalAlertKeywords}
              onChange={(e) => setGeneralAlertKeywords(e.target.value)}
              placeholder={txText('e.g. Delivery Rider, Plumber, React Developer', 'ex. Livreur, Plombier, Développeur React')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <div className="p-2.5 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-xs flex justify-between">
              <span className="text-[#8A767E]">{txText('One-time fee:', 'Frais unique :')}</span>
              <strong className="text-[#2D151E]">{formatMoney(500, currentUser)}</strong>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Activate Job Alerts', 'Activer les Alertes')}
            </button>
          </form>
        </div>
      )}

      {/* MODAL: PAGE JOB ALERTS SUBSCRIPTION */}
      {alertJobTarget && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubscribePageJobAlerts}
            className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <BellRing size={16} className="text-[#FF4A70]" />
                <span>{txText('Subscribe to Job Alerts', 'S’abonner aux Alertes Emploi')}</span>
              </h3>
              <button type="button" onClick={() => setAlertJobTarget(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[#8A767E]">
              {txText('Get notified whenever', 'Recevez une alerte dès que')} <strong>{alertJobTarget.pageName}</strong>{' '}
              {txText('posts new openings matching your skill or expertise.', 'publie de nouvelles offres correspondant à votre profil.')}
            </p>
            <input
              type="text"
              value={alertExpertise}
              onChange={(e) => setAlertExpertise(e.target.value)}
              placeholder={txText('Your expertise (e.g. Delivery, Tech, Plumbing, or All)', 'Votre domaine (ex. Livraison, Tech, Plomberie, ou Tout)')}
              className="w-full bg-[#FAF4F0] border border-[#E5D7CE] rounded-xl p-2.5 text-xs text-[#2D151E]"
            />
            <div className="p-2.5 rounded-xl bg-[#FAF4F0] border border-[#E5D7CE] text-xs flex justify-between">
              <span className="text-[#8A767E]">{txText('Subscription Fee:', 'Frais d’abonnement :')}</span>
              <strong className="text-[#2D151E]">
                {alertJobTarget.jobAlertFeeCfa && alertJobTarget.jobAlertFeeCfa > 0
                  ? formatMoney(alertJobTarget.jobAlertFeeCfa, currentUser)
                  : txText('Free', 'Gratuit')}
              </strong>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#F73B66] to-[#FF874F] text-white font-extrabold text-xs cursor-pointer"
            >
              {txText('Activate Alert Subscription', 'Activer l’Abonnement')}
            </button>
          </form>
        </div>
      )}

      {/* SHARE MODAL */}
      {shareItem && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-sm w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE3DB] pb-3">
              <h3 className="text-sm font-black text-[#2D151E] flex items-center gap-1.5">
                <Share2 size={16} className="text-[#FF4A70]" />
                <span>{txText('Share Listing', 'Partager l’Annonce')}</span>
              </h3>
              <button type="button" onClick={() => setShareItem(null)} className="cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div>
              <p className="text-xs font-extrabold text-[#2D151E]">{shareItem.title}</p>
              <p className="text-[11px] text-[#8A767E]">{shareItem.subtitle}</p>
            </div>
            <a
              href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareItem.title} (${shareItem.subtitle}) on Judmi: ${shareItem.url}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {txText('Share on WhatsApp', 'Partager sur WhatsApp')}
            </a>
            <div className="flex items-center gap-2 bg-[#FAF4F0] p-1.5 rounded-xl border border-[#E5D7CE]">
              <input
                type="text"
                readOnly
                value={shareItem.url}
                className="bg-transparent text-xs text-[#2D151E] px-2 flex-1 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(shareItem.url);
                  setCopiedShare(true);
                  setTimeout(() => setCopiedShare(false), 1800);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#FF4A70] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy size={12} />
                <span>{copiedShare ? txText('Copied!', 'Copié !') : txText('Copy', 'Copier')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ISOLATED JOB INQUIRY CHAT */}
      {/* MODAL: PER-LISTING CHAT INBOX (owner sees everyone who messaged about this card) */}
      {listingInbox && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-[#2D151E] truncate">
                  {txText('Messages', 'Messages')} — {listingInbox.listingTitle}
                </h3>
                <p className="text-[11px] text-[#8A767E]">
                  {threads.filter((t) => t.listingId === listingInbox.listingId).length}{' '}
                  {txText('conversation(s)', 'conversation(s)')}
                </p>
              </div>
              <button type="button" onClick={() => setListingInbox(null)} className="cursor-pointer shrink-0">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {threads
                .filter((t) => t.listingId === listingInbox.listingId && t.ownerId === currentUser.id)
                .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
                .map((t) => {
                  const applicant = storage.getUsers().find((u) => u.id === t.applicantId);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setListingInbox(null);
                        setActiveThread(t);
                        setThreadMessages(storage.getJobInquiryMessages(t.id));
                        setReplyingTo(null);
                      }}
                      className="w-full bg-[#FAF4F0] hover:bg-[#F2E7DF] border border-[#E5D7CE] rounded-2xl p-3 flex items-center gap-3 text-left cursor-pointer"
                    >
                      {applicant?.profilePicture ? (
                        <img
                          src={applicant.profilePicture}
                          alt={t.applicantName}
                          className="w-11 h-11 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <span className="w-11 h-11 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] font-black flex items-center justify-center shrink-0">
                          {t.applicantName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-extrabold text-[#2D151E] truncate">
                          {t.applicantName}
                        </span>
                        <span className="block text-[11px] text-[#8A767E] truncate">
                          {t.lastMessageText}
                        </span>
                      </span>
                      <span className="text-[10px] text-[#8A767E] shrink-0">
                        {new Date(t.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </button>
                  );
                })}
              {threads.filter((t) => t.listingId === listingInbox.listingId && t.ownerId === currentUser.id).length === 0 && (
                <p className="text-center text-xs text-[#8A767E] py-6">
                  {txText('No messages about this listing yet.', 'Aucun message pour cette annonce pour le moment.')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {activeThread && (() => {
        const otherPartyId =
          activeThread.ownerId === currentUser.id
            ? activeThread.applicantId
            : activeThread.ownerId;
        const otherParty = storage.getUsers().find((u) => u.id === otherPartyId);
        return (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#EFE3DB] rounded-3xl max-w-md w-full h-[78vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-[#EFE3DB] flex items-center justify-between bg-[#FAF4F0]">
              <div className="flex items-center gap-2.5 min-w-0">
                {otherParty?.profilePicture ? (
                  <img
                    src={otherParty.profilePicture}
                    alt={otherParty.displayName}
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] font-black flex items-center justify-center shrink-0">
                    {(otherParty?.displayName || activeThread.applicantName).charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#2D151E] truncate">
                  {activeThread.listingTitle} ·{' '}
                  <span className="text-[#8A767E] font-semibold">
                    {otherParty?.displayName ||
                      (activeThread.ownerId === currentUser.id
                        ? activeThread.applicantName
                        : activeThread.ownerName)}
                  </span>
                </p>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <PresenceBadge
                    userId={otherPartyId}
                    roomId={`job_${activeThread.id}`}
                    fallbackLastSeen={otherParty?.lastSeenAt}
                    currentUserId={currentUser.id}
                  />
                  {activeThread.escrowPlan && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                      <ShieldCheck size={10} /> {ESCROW_LABELS_LOC[activeThread.escrowPlan].short}
                    </span>
                  )}
                  <span className="text-[10px] text-[#8A767E] inline-flex items-center gap-1">
                    <Lock size={10} className="text-emerald-600" /> {txText('Private Inquiry', 'Discussion Privée')}
                  </span>
                </div>
                </div>
              </div>
              <button type="button" onClick={() => setActiveThread(null)} className="p-1.5 rounded-full bg-white cursor-pointer">
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#FAF4F0]/40">
              {threadMessages.length === 0 ? (
                <p className="text-center text-xs text-[#8A767E] mt-8">
                  {txText(
                    'Send your proposal, CV, or portfolio attachment securely here.',
                    'Envoyez votre proposition, CV ou portfolio en toute sécurité ici.'
                  )}
                </p>
              ) : (
                threadMessages.map((m) => {
                  const mine = m.senderId === currentUser.id;
                  const isAttachmentImage = Boolean(m.attachmentUrl && m.attachmentUrl.startsWith('data:image/'));
                  const senderPhoto = mine
                    ? currentUser.profilePicture
                    : storage.getUsers().find((u) => u.id === m.senderId)?.profilePicture;
                  const quote: ChatReplyQuote = {
                    messageId: m.id,
                    senderName: m.senderName,
                    textPreview: m.text || (m.isVoiceNote ? txText('Voice note', 'Note vocale') : m.imageUrl ? 'Photo' : txText('Attachment', 'Pièce jointe'))
                  };
                  return (
                    <SwipeToReplyBubble
                      key={m.id}
                      alignRight={mine}
                      onReply={() => setReplyingTo(quote)}
                    >
                      <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <div className="flex items-center gap-1.5 mb-0.5">
                          {!mine && senderPhoto && (
                            <img src={senderPhoto} alt={m.senderName} className="w-5 h-5 rounded-full object-cover" />
                          )}
                          <span className="text-[10px] text-[#8A767E]">{m.senderName}</span>
                          {mine && (
                            <button
                              type="button"
                              onClick={() => handleDeleteInquiryMessage(m.id)}
                              title={txText('Delete message', 'Supprimer')}
                              className="text-[#8A767E] hover:text-rose-600 transition cursor-pointer p-0.5"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                        <div
                          className={`p-3 rounded-2xl text-xs max-w-[82%] space-y-1.5 ${
                            mine
                              ? 'bg-[#2D151E] text-white rounded-br-xs'
                              : 'bg-white border border-[#EFE3DB] text-[#2D151E] rounded-bl-xs'
                          }`}
                        >
                          {m.replyTo && (
                            <ReplyQuotePreview replyTo={m.replyTo} onDarkBubble={mine} />
                          )}
                          {m.imageUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewPhoto(m.imageUrl || null)}
                              className="block rounded-xl overflow-hidden cursor-pointer"
                            >
                              <img src={m.imageUrl} alt="Shared photo" className="max-h-44 rounded-xl object-cover" />
                            </button>
                          )}
                          {(m.voiceUrl || m.isVoiceNote) && (
                            <div className="min-w-[190px]">
                              <AudioPlayer
                                audioUrl={m.voiceUrl}
                                duration={m.voiceDuration || 4}
                                userName={mine ? txText('You', 'Vous') : m.senderName}
                                seed={m.id}
                                compact={false}
                              />
                            </div>
                          )}
                          {m.text && <p>{m.text}</p>}
                          {mine && <MessageTicks read={m.read} onDark />}
                          {m.attachmentUrl && (
                            <div className="space-y-1">
                              {isAttachmentImage ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewPhoto(m.attachmentUrl || null)}
                                  className="block rounded-xl overflow-hidden cursor-pointer"
                                >
                                  <img src={m.attachmentUrl} alt="Attachment" className="max-h-36 rounded-xl object-cover" />
                                </button>
                              ) : (
                                <a
                                  href={m.attachmentUrl}
                                  download={m.attachmentName || 'document'}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
                                    mine
                                      ? 'bg-white/10 border-white/20 text-white'
                                      : 'bg-[#FAF4F0] border-[#E5D7CE] text-[#2D151E]'
                                  }`}
                                >
                                  <FileText size={13} className="shrink-0" />
                                  <span className="truncate max-w-[150px]">{m.attachmentName || txText('Download Document', 'Télécharger')}</span>
                                  <Download size={11} className="shrink-0" />
                                </a>
                              )}
                            </div>
                          )}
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

            {(msgPhotoUrl || msgAttachmentUrl) && (
              <div className="px-4 py-2 bg-[#FAF4F0] border-t border-[#EFE3DB] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                {msgPhotoUrl && (
                  <div className="flex items-center gap-2">
                    <img src={msgPhotoUrl} alt="Photo preview" className="w-9 h-9 rounded-lg object-cover border border-[#FF4A70]" />
                    <span className="font-bold text-[#2D151E]">{txText('Photo ready', 'Photo prête')}</span>
                    <button type="button" onClick={() => setMsgPhotoUrl('')} className="text-rose-600 font-bold cursor-pointer">
                      <X size={13} />
                    </button>
                  </div>
                )}
                {msgAttachmentUrl && (
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-emerald-700 flex items-center gap-1">
                      <Upload size={12} /> {msgAttachmentName || txText('Private document ready', 'Document privé prêt')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMsgAttachmentUrl('');
                        setMsgAttachmentName('');
                      }}
                      className="text-rose-600 font-bold cursor-pointer"
                    >
                      {txText('Remove', 'Retirer')}
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={(e) => handleSendInquiryMsg(e)} className="p-3 border-t border-[#EFE3DB] flex items-center gap-1.5 bg-white">
              <label className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border border-[#E5D7CE] cursor-pointer shrink-0" title={txText('Send Photo', 'Envoyer Photo')}>
                <ImageIcon size={15} />
                <input type="file" accept="image/*" onChange={handleInquiryPhotoUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setIsInquiryVoiceOpen(true)}
                title={txText('Send Audio Voice Note', 'Envoyer Note Vocale')}
                className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#FF4A70] border border-[#E5D7CE] cursor-pointer shrink-0"
              >
                <Mic size={15} />
              </button>
              <label className="p-2 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border border-[#E5D7CE] cursor-pointer shrink-0" title={txText('Attach Private Document', 'Joindre Document Privé')}>
                <Paperclip size={15} />
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.txt,.csv,.xls,.xlsx"
                  onChange={handleAttachmentUpload}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={msgText}
                onChange={(e) => {
                  const val = e.target.value;
                  setMsgText(val);
                  if (!activeThread) return;
                  const roomId = `job_${activeThread.id}`;
                  if (jobTypingTimerRef.current) window.clearTimeout(jobTypingTimerRef.current);
                  if (val.trim()) {
                    realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, true);
                    jobTypingTimerRef.current = window.setTimeout(() => {
                      realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                    }, 2000);
                  } else {
                    realtime.sendTyping(roomId, currentUser.id, currentUser.displayName, false);
                  }
                }}
                placeholder={txText('Write a work message...', 'Écrire un message professionnel...')}
                className="flex-1 min-w-0 bg-[#FAF4F0] border border-[#E5D7CE] rounded-full px-3.5 py-2 text-xs text-[#2D151E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!msgText.trim() && !msgPhotoUrl && !msgAttachmentUrl}
                className="p-2.5 rounded-full bg-[#FF4A70] disabled:opacity-40 text-white cursor-pointer shrink-0"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>
        );
      })()}

      {/* MODAL: SERVICE DETAILS (PICTURES, VIDEOS, FULL INFO & ACTIONS) */}
      {/* MODAL: INQUIRY VOICE RECORDER */}
      {isInquiryVoiceOpen && activeThread && (
        <div className="fixed top-0 left-0 right-0 h-[var(--app-vh,100dvh)] z-60 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <AudioRecorder
            isRegistration={false}
            userName={currentUser.displayName}
            onRecordingComplete={(voiceData) => handleSendInquiryMsg(undefined, voiceData)}
            onCancel={() => setIsInquiryVoiceOpen(false)}
            title={txText('Record Work Voice Note', 'Enregistrer Note Vocale Pro')}
            description={txText(
              `Send a private audio note for "${activeThread.listingTitle}".`,
              `Envoyez une note vocale privée pour "${activeThread.listingTitle}".`
            )}
          />
        </div>
      )}
    </div>
  );
};
