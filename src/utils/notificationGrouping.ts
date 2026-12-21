import { InAppNotification } from '../types';

// WhatsApp-style: everything from one person folds under ONE row, regardless of
// notification type (match, message, call, gift, etc.). Never key by type.
export function notificationGroupKey(n: InAppNotification): string {
  const explicit = String(n.groupKey || '').trim();
  if (explicit) return explicit;
  if (n.senderId) return `peer:${n.senderId}`;
  const rel = String(n.relatedId || '').trim();
  if (rel) return `peer:${rel}`;
  return `peer:${n.title || 'unknown'}`;
}

// Extract the peer's app user id from a peer-keyed group ("peer:<id>") so a
// tapped notification can open the right conversation/profile.
export function peerIdFromGroupKey(key: string): string {
  return key.startsWith('peer:') ? key.slice('peer:'.length) : '';
}
