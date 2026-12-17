const PUBLIC_STORE_FALLBACK_URL =
  'https://ais-pre-hkzfjpclr72nzwdshmyn2y-159375062290.asia-east1.run.app';

export function getPublicStoreUrl(): string {
  if (typeof window === 'undefined') return PUBLIC_STORE_FALLBACK_URL;
  const host = window.location.hostname.toLowerCase();
  if (host.startsWith('ais-dev-') || host === 'localhost' || host === '127.0.0.1') {
    return PUBLIC_STORE_FALLBACK_URL;
  }
  return window.location.origin;
}

export async function shareOrCopyStoreLink(payload: {
  title: string;
  text: string;
  url: string;
}): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'failed';
      }
    }
  }

  try {
    await navigator.clipboard.writeText(`${payload.text}\n${payload.url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function buildWhatsAppShareHref(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
