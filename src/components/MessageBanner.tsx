import React, { useEffect, useState } from 'react';
import { X, MessageCircle } from 'lucide-react';

export interface IncomingMessageBannerData {
  senderName: string;
  text: string;
  conversationId: string;
  senderId?: string;
}

interface MessageBannerProps {
  data: IncomingMessageBannerData | null;
  onOpen: (data: IncomingMessageBannerData) => void;
  onDismiss: () => void;
}

/**
 * WhatsApp-style heads-up: slides down from the top for a few seconds when a
 * message arrives, then disappears on its own. The OS notification stays in
 * the shade — this is the in-app "drop down" preview.
 */
export const MessageBanner: React.FC<MessageBannerProps> = ({ data, onOpen, onDismiss }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!data) {
      setVisible(false);
      return;
    }
    // Next frame, so the enter transition runs from translateY(-120%).
    const raf = requestAnimationFrame(() => setVisible(true));
    const timer = setTimeout(() => {
      setVisible(false);
      // Let the exit transition finish before clearing the data.
      setTimeout(onDismiss, 320);
    }, 5200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [data, onDismiss]);

  if (!data) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[200] w-[calc(100%-1rem)] max-w-md top-2"
      style={{
        transform: visible ? 'translate(-50%, 0)' : 'translate(-50%, -140%)',
        opacity: visible ? 1 : 0,
        transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1), opacity 250ms ease'
      }}
    >
      <button
        type="button"
        onClick={() => onOpen(data)}
        className="w-full flex items-center gap-3 text-left bg-white/95 backdrop-blur-md border border-[#EFE3DB] rounded-2xl shadow-2xl px-3.5 py-3 active:scale-[0.99] transition"
      >
        <span className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-tr from-[#FF4A70] to-[#FF7B60] text-white flex items-center justify-center shadow-md shadow-rose-500/20">
          <MessageCircle size={19} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-extrabold text-[#2D151E] truncate">{data.senderName}</span>
            <span className="text-[10px] font-semibold text-[#FF4A70] shrink-0 uppercase tracking-wider">New message</span>
          </span>
          <span className="block text-xs text-[#7A666F] truncate mt-0.5">{data.text}</span>
        </span>
      </button>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          setVisible(false);
          setTimeout(onDismiss, 320);
        }}
        className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#2D151E] text-white flex items-center justify-center shadow-lg cursor-pointer hover:bg-black"
      >
        <X size={13} />
      </button>
    </div>
  );
};
