import { BRAND_ASSETS } from '../data/defaults';

export function resolveMediaUrl(
  url: string | undefined,
  mediaMap: Record<string, string>,
  fallback: string = BRAND_ASSETS.edpBottle
): string {
  if (!url) return fallback;
  if (url.startsWith('cloud:')) {
    const mediaId = url.slice(6);
    return mediaMap[mediaId] || fallback;
  }
  return url;
}

export function resolveProductImage(
  imageUrl: string | undefined,
  mediaMap: Record<string, string>
): string {
  return resolveMediaUrl(imageUrl, mediaMap, BRAND_ASSETS.edpBottle);
}

export function isCloudVideoRef(url: string | undefined): boolean {
  if (!url) return false;
  return /^cloudvideo:[a-zA-Z0-9_-]{3,128}$/.test(url.trim());
}

export function isLegacyEphemeralUploadUrl(url: string | undefined): boolean {
  if (!url) return false;
  return url.trim().startsWith('/uploads/');
}

export function getSafeYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim(), window.location.origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.slice(1).split('/')[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        videoId = parsed.searchParams.get('v') || '';
      } else if (
        parsed.pathname.startsWith('/shorts/') ||
        parsed.pathname.startsWith('/embed/')
      ) {
        videoId = parsed.pathname.split('/')[2] || '';
      }
    }
    return /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)
      ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`
      : null;
  } catch {
    return null;
  }
}

export function isSafeMediaUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (isCloudVideoRef(trimmed)) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
