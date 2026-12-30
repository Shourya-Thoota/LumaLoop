/**
 * Account API:
 * - "Sign in with Vibhav" through the Shuttle auth broker (start + poll).
 * - A wallpaper log per account (names and times only; video files never leave the device).
 */
import { createHash, randomBytes } from 'node:crypto';
import { clientIp, isSameOrigin, parseCookies, readJsonBody, sendJson, sessionCookie, SESSION_COOKIE } from './http.mjs';

const BROKER_START_URL = process.env.LUMALOOP_BROKER_START_URL || 'https://shuttle.vibhavgpt.com/api/auth/start';
const BROKER_POLL_URL = process.env.LUMALOOP_BROKER_POLL_URL || 'https://shuttle.vibhavgpt.com/api/auth/poll';
const ALLOWED_AUTH_ORIGINS = new Set(
  (process.env.LUMALOOP_ALLOWED_AUTH_ORIGINS || 'https://vibhav.app,https://vibhavgpt.com')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
);

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const PENDING_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 20;
const MAX_VIDEO_BYTES = 150 * 1024 * 1024;
const SCENES = new Map([
  ['mountain', 'Mountain dusk'],
  ['desert', 'Desert light'],
  ['ocean', 'Ocean night'],
]);

/* ---------- Small helpers ---------- */

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    out += code < 32 || code === 127 ? ' ' : ch;
  }
  return out.trim().slice(0, max);
}

function cleanVideoName(value) {
  if (typeof value !== 'string') return 'Your video';
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code >= 32 && code !== 127) out += ch;
  }
  return out.trim().slice(0, 180) || 'Your video';
}

/** Keep only well-formed wallpaper entries, newest first, at most 20. */
function sanitizeEntries(input) {
  if (!Array.isArray(input)) return [];
  const now = Date.now();
  const byKey = new Map();
  for (const raw of input.slice(0, 200)) {
    if (!raw || typeof raw !== 'object') continue;
    const stamp = Math.min(Math.round(Number(raw.lastUsedAt)), now + 24 * 60 * 60 * 1000);
    if (!Number.isFinite(stamp) || stamp <= 0) continue;
    let entry = null;
    if (raw.kind === 'scene' && typeof raw.scene === 'string' && SCENES.has(raw.scene)) {
      entry = { key: `scene:${raw.scene}`, kind: 'scene', scene: raw.scene, name: SCENES.get(raw.scene), lastUsedAt: stamp };
    } else if (raw.kind === 'video') {
      const size = Math.round(Number(raw.size));
      if (!Number.isFinite(size) || size <= 0 || size > MAX_VIDEO_BYTES) continue;
      const name = cleanVideoName(raw.name);
      entry = { key: `video:${name}:${size}`, kind: 'video', name, size, lastUsedAt: stamp };
    }
    if (!entry) continue;
    const current = byKey.get(entry.key);
    if (!current || entry.lastUsedAt > current.lastUsedAt) byKey.set(entry.key, entry);
  }
  return [...byKey.values()].sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, MAX_ENTRIES);
}

/** Merge two logs by entry key. The newest use of each wallpaper wins. */
function mergeEntries(...lists) {
  const byKey = new Map();
  for (const list of lists) {
    for (const entry of list) {
      const current = byKey.get(entry.key);
      if (!current || entry.lastUsedAt > current.lastUsedAt) byKey.set(entry.key, entry);
    }
  }
  return [...byKey.values()].sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, MAX_ENTRIES);
}

// One log write at a time per account, so two tabs or devices cannot overwrite each other's entries.
const logLocks = new Map();

function updateLog(store, accountId, incoming) {
  const previous = logLocks.get(accountId) || Promise.resolve();
  const run = previous.catch(() => undefined).then(async () => {
    // The store merges under its own lock too, so separate app instances cannot overwrite each other.
    return store.mergeLog(accountId, (existing) => mergeEntries(sanitizeEntries(existing), incoming));
  });
  logLocks.set(accountId, run);
  const clear = () => {
    if (logLocks.get(accountId) === run) logLocks.delete(accountId);
  };
  run.then(clear, clear);
  return run;
}

function accountForClient(account) {
  return { id: account.id, name: account.name, email: account.email, avatarUrl: account.avatarUrl, plan: account.plan };
}

function fromBrokerAccount(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = cleanText(String(raw.account_id ?? raw.id ?? ''), 200);
  if (!id) return null;
  const info = raw.info && typeof raw.info === 'object' ? raw.info : {};
  let avatarUrl = '';
  try {
    const url = new URL(String(info.avatar_url || ''));
    if (url.protocol === 'https:') avatarUrl = url.toString().slice(0, 500);
  } catch {
    avatarUrl = '';
  }
  return {
    id,
    name: cleanText(info.name, 80),
    email: cleanText(info.email, 160),
    avatarUrl,
    plan: cleanText(typeof raw.plan === 'string' ? raw.plan : '', 40),
  };
}

async function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const rateBuckets = new Map();

function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (rateBuckets.size > 5000) {
    for (const [bucketKey, value] of rateBuckets) {
      if (value.resetAt <= now) rateBuckets.delete(bucketKey);
    }
  }
  return bucket.count <= limit;
}

async function getAuth(req, store) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || token.length < 20 || token.length > 200) return null;
  const tokenHash = sha256(token);
  const session = await store.getSession(tokenHash);
  if (!session) return null;
  const account = await store.getAccount(session.accountId);
  if (!account) return null;
  return { tokenHash, account };
}

/* ---------- API ---------- */

export async function handleApi(req, res, url, store, pendingSignIns) {
  const pathname = url.pathname;
  const method = req.method || 'GET';
  const ip = clientIp(req);

  if (pathname === '/api/auth/session' && method === 'GET') {
    if (!rateLimit(`session:${ip}`, 300, 60_000)) return sendJson(res, 429, { error: 'Too many requests. Wait a minute and try again.' });
    const auth = await getAuth(req, store);
    return sendJson(res, 200, { signedIn: Boolean(auth), account: auth ? accountForClient(auth.account) : null });
  }

  // Every request that changes something must come from this site.
  if (method !== 'GET' && method !== 'HEAD' && !isSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Request blocked.' });
  }

  if (pathname === '/api/auth/start' && method === 'POST') {
    if (!rateLimit(`start:${ip}`, 20, 10 * 60_000)) {
      return sendJson(res, 429, { error: 'Too many sign-in attempts. Wait a few minutes and try again.' });
    }
    const now = Date.now();
    for (const [key, value] of pendingSignIns) {
      if (now - value.createdAt > PENDING_TTL_MS) pendingSignIns.delete(key);
    }
    if (pendingSignIns.size > 1000) return sendJson(res, 503, { error: 'Sign-in is busy right now. Try again in a minute.' });

    let broker;
    try {
      const response = await fetchWithTimeout(
        BROKER_START_URL,
        { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ app: 'lumaloop' }) },
        10000,
      );
      broker = await response.json().catch(() => null);
      if (!response.ok || !broker || typeof broker.authUrl !== 'string' || typeof broker.state !== 'string' || !broker.state) {
        throw new Error(`Unexpected broker start response (${response.status}).`);
      }
    } catch (error) {
      console.error('Sign-in start failed:', error.message);
      return sendJson(res, 502, { error: 'Vibhav sign-in is not available right now. Try again in a minute.' });
    }

    let authUrl = null;
    try {
      authUrl = new URL(broker.authUrl);
    } catch {
      authUrl = null;
    }
    if (!authUrl || !ALLOWED_AUTH_ORIGINS.has(authUrl.origin)) {
      console.error('Sign-in start returned an unexpected auth URL:', broker.authUrl);
      return sendJson(res, 502, { error: 'Vibhav sign-in is not available right now. Try again in a minute.' });
    }

    const state = randomBytes(24).toString('base64url');
    pendingSignIns.set(state, { brokerState: broker.state, createdAt: now });
    return sendJson(res, 200, { state, authUrl: authUrl.toString() });
  }

  // POST so the same-origin check above applies; a cross-site navigation or GET cannot complete a sign-in.
  if (pathname === '/api/auth/poll' && method === 'POST') {
    if (!rateLimit(`poll:${ip}`, 240, 60_000)) return sendJson(res, 429, { error: 'Too many requests. Wait a minute and try again.' });
    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message || 'Could not read the request.' });
    }
    const state = typeof body.state === 'string' ? body.state : '';
    const pending = state ? pendingSignIns.get(state) : null;
    if (!pending) return sendJson(res, 404, { error: 'Sign-in request expired. Try again.' });
    if (Date.now() - pending.createdAt > PENDING_TTL_MS) {
      pendingSignIns.delete(state);
      return sendJson(res, 410, { error: 'Sign-in request expired. Try again.' });
    }

    let brokerResponse;
    let payload = null;
    try {
      const pollUrl = new URL(BROKER_POLL_URL);
      pollUrl.searchParams.set('state', pending.brokerState);
      brokerResponse = await fetchWithTimeout(pollUrl, { headers: { Accept: 'application/json' } }, 8000);
      payload = await brokerResponse.json().catch(() => null);
    } catch (error) {
      console.error('Sign-in poll failed:', error.message);
      return sendJson(res, 502, { error: 'Could not reach the sign-in service. Try again.' });
    }
    if (brokerResponse.status === 404 || brokerResponse.status === 410) {
      pendingSignIns.delete(state);
      return sendJson(res, 404, { error: 'Sign-in request expired. Try again.' });
    }
    if (!brokerResponse.ok || !payload) {
      return sendJson(res, 502, { error: 'Could not reach the sign-in service. Try again.' });
    }
    if (payload.status !== 'complete') return sendJson(res, 200, { status: 'pending' });

    // A broker state can complete only once.
    pendingSignIns.delete(state);
    const account = fromBrokerAccount(payload.account);
    if (!account) {
      console.error('Sign-in completed without a usable Vibhav profile.');
      return sendJson(res, 502, { error: 'Could not read your Vibhav profile. Try again.' });
    }
    await store.upsertAccount(account);
    const token = randomBytes(32).toString('base64url');
    await store.createSession(sha256(token), account.id, Date.now() + SESSION_SECONDS * 1000);
    return sendJson(
      res,
      200,
      { status: 'complete', account: accountForClient(account) },
      { 'Set-Cookie': sessionCookie(req, token, SESSION_SECONDS) },
    );
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const auth = await getAuth(req, store);
    if (auth) await store.deleteSession(auth.tokenHash);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
  }

  if (pathname === '/api/wallpapers' && method === 'GET') {
    if (!rateLimit(`wallpapers-get:${ip}`, 240, 60_000)) return sendJson(res, 429, { error: 'Too many requests. Wait a minute and try again.' });
    const auth = await getAuth(req, store);
    if (!auth) return sendJson(res, 401, { error: 'Sign in to sync your wallpaper log.' });
    return sendJson(res, 200, { entries: sanitizeEntries(await store.getLog(auth.account.id)) });
  }

  if (pathname === '/api/wallpapers' && method === 'PUT') {
    if (!rateLimit(`wallpapers-put:${ip}`, 120, 60_000)) return sendJson(res, 429, { error: 'Too many requests. Wait a minute and try again.' });
    const auth = await getAuth(req, store);
    if (!auth) return sendJson(res, 401, { error: 'Sign in to sync your wallpaper log.' });
    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      return sendJson(res, error.status || 400, { error: error.message || 'Could not read the request.' });
    }
    // Merge with the stored log so a stale snapshot from another tab or device cannot erase newer entries.
    const entries = await updateLog(store, auth.account.id, sanitizeEntries(body.entries));
    return sendJson(res, 200, { entries });
  }

  return sendJson(res, 404, { error: 'Not found.' });
}
