// Detects stock/default/Google avatars that were never uploaded by the user.
// Full registration and Discovery must not accept these as real profile photos.
const DEFAULT_PHOTO_IDS = [
  'photo-1534528741775-53994a69daeb',
  'photo-1507003211169-0a1dd7228f2d',
  'photo-1531746020798-e6953c6e8e04',
  'photo-1517841905240-472988babdf9'
];

export function isDefaultAvatar(url?: string | null): boolean {
  const value = String(url || '').trim();
  if (!value) return true;
  try {
    if (value.startsWith('/api/media/')) return false; // app-uploaded photo
    const parsed = new URL(value);
    if (parsed.hostname === 'googleusercontent.com' || parsed.hostname.endsWith('.googleusercontent.com')) return true;
    if (parsed.pathname.includes('photo-')) {
      return DEFAULT_PHOTO_IDS.some((id) => value.includes(id));
    }
    return false;
  } catch {
    return false;
  }
}

// Full registration requires an app-uploaded picture (or a genuinely custom
// https photo that is not one of the stock defaults).
export function isAcceptedProfilePicture(url?: string | null): boolean {
  const value = String(url || '').trim();
  if (!value) return false;
  return !isDefaultAvatar(value);
}
