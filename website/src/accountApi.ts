/** Account API. All requests go to this site's own server. */
import type { LogEntry, SessionAccount } from './wallpaperLog';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.');
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: unknown }) | null;
  if (!response.ok) {
    const message = data && typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.';
    throw new ApiError(response.status, message);
  }
  return data as T;
}

export const accountApi = {
  session: () => request<{ signedIn: boolean; account: SessionAccount | null }>('/api/auth/session'),
  startSignIn: () => request<{ state: string; authUrl: string }>('/api/auth/start', { method: 'POST', body: '{}' }),
  // POST so the server's same-origin check applies and the state stays out of URLs and logs.
  pollSignIn: (state: string) =>
    request<{ status: 'pending' | 'complete'; account?: SessionAccount }>('/api/auth/poll', { method: 'POST', body: JSON.stringify({ state }) }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST', body: '{}' }),
  loadLog: () => request<{ entries: unknown }>('/api/wallpapers'),
  saveLog: (entries: LogEntry[]) => request<{ entries: unknown }>('/api/wallpapers', { method: 'PUT', body: JSON.stringify({ entries }) }),
};
