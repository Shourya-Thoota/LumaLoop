/** The site moved from lumaloop.vibhavgpt.com to lumaloop.vibhav.app. */
export const PUBLIC_ORIGIN = 'https://lumaloop.vibhav.app';
const FORMER_HOST = 'lumaloop.vibhavgpt.com';

/**
 * Where a page opened at the former address now lives, or null.
 * The API and files (anything with an extension) keep working at both addresses, so a tab that is already open does not break.
 */
export function forwardedAddress(req, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return null;
  if (String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '') !== FORMER_HOST) return null;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') || /\.[A-Za-z0-9]+$/.test(url.pathname)) return null;
  const target = new URL(PUBLIC_ORIGIN);
  target.pathname = url.pathname;
  target.search = url.search;
  return target.href;
}
