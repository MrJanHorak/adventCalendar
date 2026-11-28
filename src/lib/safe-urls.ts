/** Limit external resources to web URLs and supported video embed hosts. */
export function isSafeWebUrl(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); } catch { return false; }
}

export function isSafeVideoUrl(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (!isSafeWebUrl(value) || typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (
      (url.hostname === 'www.youtube.com' && /^\/embed\/[\w-]+$/.test(url.pathname)) ||
      (url.hostname === 'player.vimeo.com' && /^\/video\/\d+$/.test(url.pathname))
    );
  } catch { return false; }
}
