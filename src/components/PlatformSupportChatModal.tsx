import React, { useEffect, useRef, useState } from 'react';
import {
  AdminSupportMessage,
  ChatReplyQuote,
  UserProfile
} from '../types';
import { storage } from '../utils/storage';
import { realtime } from '../utils/realtime';
import { processAndUploadMediaFile } from '../utils/mediaUpload';
import { useTranslation } from '../utils/i18n';
import { PresenceBadge } from './PresenceBadge';
import { AudioPlayer } from './AudioPlayer';
import { AudioRecorder } from './AudioRecorder';
import { RecordedAudioData } from '../utils/audio';
import {
  ReplyComposerBanner,
  ReplyQuotePreview,
  SwipeToReplyBubble
} from './SwipeToReplyBubble';
import { MessageTicks } from './MessageTicks';
import {
  Image as ImageIcon,
  Maximize2,
  Mic,
  Reply,
  Send,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';

interface PlatformSupportChatModalProps {
  currentUser: UserProfile;
  targetUserId?: string;
  targetUserName?: string;
  asAdmin?: boolean;
  onClose: () => void;
  onRefresh?: () => void;
}

export const PlatformSupportChatModal: React.FC<PlatformSupportChatModalProps> = ({
  currentUser,
  targetUserId,
  targetUserName,
  asAdmin = false,
  onClose,
  onRefresh
}) => {
  const { lang } = useTranslation();
  const isFr = lang === 'fr';
  const txText = (en: string, fr: string) => (isFr ? fr : en);

  const threadUserId = asAdmin && targetUserId ? targetUserId : currentUser.id;
  const supportRoomId = `support_${threadUserId}`;
  const adminFallbackUser = storage
    .getUsers()
    .find((u) => u.role === 'admin');
  const otherUserId = asAdmin ? threadUserId : adminFallbackUser?.id;
  const otherUser = otherUserId
    ? storage.getUsers().find((u) => u.id === otherUserId)
    : undefined;
  const [messages, setMessages] = useState<AdminSupportMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null);
  const [isRecordingOpen, setIsRecordingOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatReplyQuote | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const loadMessages = () => {
    setMessages(storage.getAdminSupportMessages(threadUserId));
  };

  useEffect(() => {
    loadMessages();
  }, [threadUserId]);

  // Server-sync this support thread (initial load + live polling).
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void storage.hydrateSupportChat(threadUserId).then((msgs) => {
        if (!cancelled) setMessages(msgs);
      });
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [threadUserId]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
      realtime.sendTyping(supportRoomId, currentUser.id, currentUser.displayName, false);
    };
  }, [supportRoomId, currentUser.id, currentUser.displayName]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void processAndUploadMediaFile(file).then((url) => {
      if (url) setSelectedPhotoUrl(url);
    });
    if (e.target) e.target.value = '';
  };

  const buildQuote = (msg: AdminSupportMessage): ChatReplyQuote => ({
    messageId: msg.id,
    senderName: msg.senderName,
    textPreview: msg.text || (msg.isVoiceNote ? txText('🎙️ Voice note', '🎙️ Note vocale') : msg.imageUrl ? txText('📷 Photo', '📷 Photo') : 'Message')
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !selectedPhotoUrl) return;

    const msg: AdminSupportMessage = {
      id: `sup_${Date.now()}`,
      threadUserId,
      senderId: currentUser.id,
      senderName: asAdmin ? txText('Platform Admin', 'Admin Plateforme') : currentUser.displayName,
      senderRole: asAdmin ? 'admin' : 'user',
      text: inputText.trim() || undefined,
      imageUrl: selectedPhotoUrl || undefined,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString()
    };

    storage.addAdminSupportMessage(msg);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    realtime.sendTyping(supportRoomId, currentUser.id, currentUser.displayName, false);
    setInputText('');
    setSelectedPhotoUrl(null);
    setReplyingTo(null);
    loadMessages();
    onRefresh?.();
  };

  const handleVoiceComplete = (voiceData: RecordedAudioData) => {
    const msg: AdminSupportMessage = {
      id: `sup_v_${Date.now()}`,
      threadUserId,
      senderId: currentUser.id,
      senderName: asAdmin ? txText('Platform Admin', 'Admin Plateforme') : currentUser.displayName,
      senderRole: asAdmin ? 'admin' : 'user',
      voiceUrl: voiceData.blobUrl,
      voiceDuration: voiceData.duration,
      isVoiceNote: true,
      replyTo: replyingTo || undefined,
      createdAt: new Date().toISOString()
    };
    storage.addAdminSupportMessage(msg);
    setIsRecordingOpen(false);
    setReplyingTo(null);
    loadMessages();
    onRefresh?.();
  };

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-md"
      style={{ height: 'var(--app-vh, 100dvh)' }}
    >
      <div className="bg-white border border-[#EFE3DB] rounded-3xl w-full max-w-lg h-full flex flex-col shadow-2xl overflow-hidden text-[#2D151E]">
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Header */}
        <div className="p-4 border-b border-[#EFE3DB] bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#F73B66] to-[#FF874F] text-white flex items-center justify-center shrink-0 shadow-sm">
              <ShieldCheck size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-[#2D151E] truncate">
                {asAdmin
                  ? txText(`Support Thread: ${targetUserName || 'Member'}`, `Fil Support : ${targetUserName || 'Membre'}`)
                  : txText('Talk with Platform Admin', 'Parler à l’Admin')}
              </h3>
              <div className="flex items-center gap-2 flex-wrap">
                <PresenceBadge
                  userId={otherUserId}
                  roomId={supportRoomId}
                  fallbackLastSeen={otherUser?.lastSeenAt}
                  currentUserId={currentUser.id}
                />
                <span className="text-[10px] text-[#8A767E] truncate">
                  · {txText('Swipe any message right to reply', 'Glisser à droite pour répondre')}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-full text-[#8A767E] hover:text-[#2D151E] hover:bg-[#FAF4F0] flex items-center justify-center transition cursor-pointer"
            aria-label={txText('Close support chat', 'Fermer le chat support')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF4F0]">
          {messages.length === 0 ? (
            <div className="bg-white border border-[#EFE3DB] rounded-2xl p-6 text-center space-y-2 max-w-sm mx-auto mt-6">
              <ShieldCheck size={28} className="text-[#FF4A70] mx-auto" />
              <h4 className="text-sm font-bold text-[#2D151E]">
                {asAdmin
                  ? txText('No messages in this thread yet', 'Aucun message dans ce fil')
                  : txText('Direct Line to Platform Admin', 'Ligne directe avec l’Admin')}
              </h4>
              <p className="text-xs text-[#8A767E]">
                {asAdmin
                  ? txText('Send a text, image, or voice note to help this customer.', 'Envoyez un texte, une image ou un vocal pour aider ce membre.')
                  : txText('Ask questions, upload payment screenshots, or send a voice note directly to our team.', 'Posez vos questions, envoyez une capture ou une note vocale à notre équipe.')}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = asAdmin ? msg.senderRole === 'admin' : msg.senderId === currentUser.id;
              return (
                <SwipeToReplyBubble
                  key={msg.id}
                  alignRight={isMe}
                  onReply={() => setReplyingTo(buildQuote(msg))}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-2.5 text-xs leading-relaxed space-y-1.5 ${
                      isMe
                        ? 'bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] text-white rounded-tr-xs shadow-xs'
                        : 'bg-white text-[#2D151E] rounded-tl-xs border border-[#EFE3DB] shadow-2xs'
                    }`}
                  >
                    <div className={`text-[10px] font-bold px-1 ${isMe ? 'text-white/90' : 'text-[#FF4A70]'}`}>
                      {msg.senderName}
                    </div>

                    <ReplyQuotePreview replyTo={msg.replyTo} onDarkBubble={isMe} />

                    {msg.imageUrl && (
                      <div
                        className="relative overflow-hidden rounded-xl cursor-pointer group/img max-w-xs"
                        onClick={() => setLightboxUrl(msg.imageUrl || null)}
                      >
                        <img
                          src={msg.imageUrl}
                          alt="Support attachment"
                          className="w-full max-h-60 object-cover rounded-xl"
                        />
                        <span className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/60 text-white opacity-0 group-hover/img:opacity-100 transition">
                          <Maximize2 size={14} />
                        </span>
                      </div>
                    )}

                    {msg.isVoiceNote && (
                      <div className="min-w-[200px] p-1">
                        <AudioPlayer
                          audioUrl={msg.voiceUrl}
                          duration={msg.voiceDuration || 4}
                          userName={msg.senderName}
                          seed={msg.id}
                          compact={false}
                        />
                      </div>
                    )}

                    {msg.text && <p className="px-1 whitespace-pre-wrap">{msg.text}</p>}
                    {msg.senderId === currentUser.id && (
                      <MessageTicks read={Boolean(msg.readByAdmin || msg.readByUser)} />
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[10px] text-[#8A767E] mt-1 px-1">
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(buildQuote(msg))}
                      className="inline-flex items-center gap-0.5 hover:text-[#FF4A70] cursor-pointer"
                      title={txText('Reply', 'Répondre')}
                    >
                      <Reply size={11} /> {txText('Reply', 'Répondre')}
                    </button>
                    {msg.senderId === currentUser.id && (
                      <button
                        type="button"
                        onClick={() => {
                          if (storage.deleteAdminSupportMessage(msg.id, currentUser.id)) {
                            loadMessages();
                            onRefresh?.();
                          }
                        }}
                        className="hover:text-rose-600 cursor-pointer"
                        title={txText('Delete', 'Supprimer')}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </SwipeToReplyBubble>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Selected photo preview */}
        {selectedPhotoUrl && (
          <div className="px-3.5 py-2 bg-[#FAF4F0] border-t border-[#EFE3DB] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img src={selectedPhotoUrl} alt="Preview" className="w-11 h-11 rounded-xl object-cover border border-[#FF4A70]" />
              <span className="text-xs font-semibold text-[#2D151E]">{txText('Photo attached', 'Photo jointe')}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPhotoUrl(null)}
              className="p-1.5 rounded-full bg-white border border-[#E5D7CE] text-[#8A767E] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <ReplyComposerBanner replyingTo={replyingTo} onCancel={() => setReplyingTo(null)} />

        {/* Composer */}
        <form onSubmit={handleSend} className="p-3 bg-white border-t border-[#EFE3DB] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border cursor-pointer transition ${
              selectedPhotoUrl
                ? 'bg-[#FF4A70] text-white border-[#FF4A70]'
                : 'bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#2D151E] border-[#E5D7CE]'
            }`}
            title={txText('Attach photo', 'Joindre une photo')}
          >
            <ImageIcon size={18} />
          </button>

          <button
            type="button"
            onClick={() => setIsRecordingOpen(true)}
            className="w-11 h-11 rounded-full bg-[#FAF4F0] hover:bg-[#F2E7DF] text-[#FF4A70] border border-[#E5D7CE] flex items-center justify-center shrink-0 cursor-pointer transition"
            title={txText('Record voice note', 'Enregistrer un vocal')}
          >
            <Mic size={18} />
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => {
              const val = e.target.value;
              setInputText(val);
              if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
              if (val.trim()) {
                realtime.sendTyping(
                  supportRoomId,
                  currentUser.id,
                  asAdmin ? 'Platform Admin' : currentUser.displayName,
                  true
                );
                typingTimerRef.current = window.setTimeout(() => {
                  realtime.sendTyping(
                    supportRoomId,
                    currentUser.id,
                    asAdmin ? 'Platform Admin' : currentUser.displayName,
                    false
                  );
                }, 2000);
              } else {
                realtime.sendTyping(
                  supportRoomId,
                  currentUser.id,
                  asAdmin ? 'Platform Admin' : currentUser.displayName,
                  false
                );
              }
            }}
            placeholder={asAdmin ? txText('Write reply to customer...', 'Répondre au membre...') : txText('Message platform admin...', 'Écrire à l’admin...')}
            className="flex-1 bg-[#FAF4F0] border border-[#E5D7CE] rounded-full py-2.5 px-4 text-xs text-[#2D151E] placeholder-[#8A767E] focus:outline-none focus:border-[#FF4A70]"
          />

          <button
            type="submit"
            disabled={!inputText.trim() && !selectedPhotoUrl}
            className="w-11 h-11 rounded-full bg-gradient-to-r from-[#F73B66] via-[#FF5864] to-[#FF874F] hover:opacity-95 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/20 cursor-pointer"
          >
            <Send size={16} />
          </button>
        </form>

        {/* Lightbox */}
        {lightboxUrl && (
          <div
            className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
            onClick={() => setLightboxUrl(null)}
          >
            <img
              src={lightboxUrl}
              alt="Enlarged attachment"
              className="max-h-[82vh] max-w-full rounded-2xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}

        {/* Voice recorder */}
        {isRecordingOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <AudioRecorder
              isRegistration={false}
              userName={currentUser.displayName}
              onRecordingComplete={handleVoiceComplete}
              onCancel={() => setIsRecordingOpen(false)}
              title={txText('Voice Note to Support', 'Note vocale au support')}
              description={txText('Record your voice message cleanly.', 'Enregistrez votre message vocal clairement.')}
            />
          </div>
        )}
      </div>
    </div>
  );
};
