import React, { useRef, useState } from 'react';
import { Reply } from 'lucide-react';
import { ChatReplyQuote } from '../types';
import { useTranslation } from '../utils/i18n';

interface SwipeToReplyBubbleProps {
  onReply: () => void;
  children: React.ReactNode;
  alignRight?: boolean;
}

export const SwipeToReplyBubble: React.FC<SwipeToReplyBubbleProps> = ({
  onReply,
  children,
  alignRight = false
}) => {
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const activeAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const triggeredRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent) => {
    // Only primary mouse button or touch
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    activeAxisRef.current = 'none';
    triggeredRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (activeAxisRef.current === 'none') {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        activeAxisRef.current = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      } else {
        return;
      }
    }

    if (activeAxisRef.current === 'y') return;

    // Left-to-right drag triggers reply like WhatsApp
    if (dx > 0) {
      const clamped = Math.min(64, dx);
      setDragX(clamped);
      if (clamped >= 44) {
        triggeredRef.current = true;
      }
    } else {
      setDragX(0);
    }
  };

  const finishDrag = () => {
    if (triggeredRef.current) {
      onReply();
    }
    startXRef.current = null;
    startYRef.current = null;
    activeAxisRef.current = 'none';
    triggeredRef.current = false;
    setDragX(0);
  };

  const progress = Math.min(1, dragX / 44);

  return (
    <div
      className={`relative flex items-center w-full select-none ${
        alignRight ? 'justify-end' : 'justify-start'
      }`}
      style={{ touchAction: 'pan-y' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onPointerLeave={finishDrag}
    >
      {/* Left Reply Indicator Revealed on Drag */}
      {dragX > 4 && (
        <div
          className="absolute left-1 flex items-center justify-center w-8 h-8 rounded-full bg-[#FF4A70]/15 text-[#FF4A70] pointer-events-none transition-transform"
          style={{
            opacity: progress,
            transform: `scale(${0.7 + progress * 0.35})`
          }}
        >
          <Reply size={15} />
        </div>
      )}

      <div
        className={`w-full flex flex-col ${alignRight ? 'items-end' : 'items-start'}`}
        style={{
          transform: `translateX(${dragX}px)`,
          transition: dragX === 0 ? 'transform 160ms ease-out' : 'none'
        }}
      >
        {children}
      </div>
    </div>
  );
};

interface ReplyQuotePreviewProps {
  replyTo?: ChatReplyQuote;
  onDarkBubble?: boolean;
}

export const ReplyQuotePreview: React.FC<ReplyQuotePreviewProps> = ({
  replyTo,
  onDarkBubble = false
}) => {
  if (!replyTo) return null;
  return (
    <div
      className={`mb-1.5 px-2.5 py-1.5 rounded-xl border-l-3 text-[11px] leading-snug ${
        onDarkBubble
          ? 'bg-black/20 border-white/80 text-white/95'
          : 'bg-[#FAF4F0] border-[#FF4A70] text-[#5C454F]'
      }`}
    >
      <p className={`text-[10px] font-extrabold truncate ${onDarkBubble ? 'text-white' : 'text-[#FF4A70]'}`}>
        ↩ {replyTo.senderName}
      </p>
      <p className="truncate opacity-90">{replyTo.textPreview}</p>
    </div>
  );
};

interface ReplyComposerBannerProps {
  replyingTo: ChatReplyQuote | null;
  onCancel: () => void;
}

export const ReplyComposerBanner: React.FC<ReplyComposerBannerProps> = ({
  replyingTo,
  onCancel
}) => {
  const { lang } = useTranslation();
  if (!replyingTo) return null;
  return (
    <div className="px-3.5 py-2 bg-[#FAF4F0] border-t border-[#EFE3DB] flex items-center justify-between gap-2 text-xs">
      <div className="min-w-0 border-l-3 border-[#FF4A70] pl-2.5">
        <p className="text-[10px] font-extrabold text-[#FF4A70] truncate">
          {lang === 'fr' ? `Réponse à ${replyingTo.senderName}` : `Replying to ${replyingTo.senderName}`}
        </p>
        <p className="text-[11px] text-[#5C454F] truncate">{replyingTo.textPreview}</p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="px-2 py-1 rounded-full bg-white border border-[#E5D7CE] text-[10px] font-bold text-[#8A767E] hover:text-[#2D151E] cursor-pointer shrink-0"
      >
        {lang === 'fr' ? 'Annuler' : 'Cancel'}
      </button>
    </div>
  );
};
