import React from 'react';
import { Check, CheckCheck } from 'lucide-react';

// Same single-tick / double-tick read receipt used in Match chat, now shared by
// every other chat in the app.
export const MessageTicks: React.FC<{ read?: boolean; onDark?: boolean }> = ({
  read,
  onDark = false
}) => (
  <span
    className={`inline-flex items-center align-middle ml-1 ${onDark ? 'text-white/90' : 'text-[#FF4A70]'}`}
    title={read ? 'Seen' : 'Sent'}
  >
    {read ? <CheckCheck size={11} /> : <Check size={11} />}
  </span>
);

// Fire-and-forget read receipt for non-Match chats. Call when a chat opens or
// when new messages arrive while the chat is visible.
export function markChatRead(endpoint: string, body: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;
  void fetch(endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'read', ...body })
  }).catch(() => undefined);
}
