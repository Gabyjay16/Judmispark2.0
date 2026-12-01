import React from 'react';
import { useUserPresence } from '../utils/realtime';

interface PresenceBadgeProps {
  userId?: string;
  roomId?: string;
  fallbackLastSeen?: string;
  currentUserId?: string;
  compact?: boolean;
  className?: string;
}

export const PresenceBadge: React.FC<PresenceBadgeProps> = ({
  userId,
  roomId,
  fallbackLastSeen,
  currentUserId,
  compact = false,
  className = ''
}) => {
  const { isOnline, isTyping, statusText } = useUserPresence(
    userId,
    roomId,
    fallbackLastSeen,
    currentUserId
  );

  if (isTyping) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-bold italic text-[#FF4A70] ${className}`}
      >
        <span className="flex items-center gap-0.5">
          <span className="w-1 h-1 rounded-full bg-[#FF4A70] animate-bounce" />
          <span className="w-1 h-1 rounded-full bg-[#FF4A70] animate-bounce [animation-delay:0.15s]" />
          <span className="w-1 h-1 rounded-full bg-[#FF4A70] animate-bounce [animation-delay:0.3s]" />
        </span>
        <span>{statusText}</span>
      </span>
    );
  }

  if (isOnline) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 ${className}`}
      >
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
        <span>{compact ? 'Online' : statusText}</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium text-[#8A767E] ${className}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-[#C8B7AD] shrink-0" />
      <span className="truncate">{statusText}</span>
    </span>
  );
};
