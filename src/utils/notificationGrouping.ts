import { InAppNotification } from '../types';

// WhatsApp-style: everything from one person/conversation folds under ONE row,
// regardless of notification type (match, message, call, etc.). Never key by
// type or display title.
export function notificationGroupKey(n: InAppNotification): string {
  // A stable conversation id is the best identity for a peer thread.
  if (n.groupKey) return n.groupKey;
  const rel = String(n.relatedId || '');
  if (rel) return `peer:${rel}`;
  // Fall back to the sender display name only when there is no id.
  return `peer:${n.title || 'unknown'}`;
}
