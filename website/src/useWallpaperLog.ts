import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, accountApi } from './accountApi';
import {
  entriesEqual,
  mergeEntries,
  normalizeEntries,
  readLocalLog,
  sceneKey,
  sceneName,
  upsertEntry,
  videoKey,
  writeLocalLog,
  cleanVideoName,
  MAX_STORED_VIDEO_BYTES,
  type LogEntry,
  type SceneId,
  type SessionAccount,
  type VideoEntry,
} from './wallpaperLog';
import { deleteVideoBlob, deleteVideoBlobsExcept, listVideoKeys, readVideoBlob, storeVideoBlob } from './videoStorage';

export type AuthStatus = 'checking' | 'signed-out' | 'waiting' | 'signed-in' | 'unavailable';
export type SyncState = 'local' | 'saving' | 'synced' | 'error';

export type WallpaperLog = {
  entries: LogEntry[];
  availableKeys: Set<string>;
  storageReady: boolean;
  authStatus: AuthStatus;
  account: SessionAccount | null;
  authError: string;
  syncState: SyncState;
  syncNote: string;
  signIn(): void;
  cancelSignIn(): void;
  signOut(): void;
  ensureScene(scene: SceneId): void;
  recordScene(scene: SceneId, at?: number): void;
  recordVideo(file: { name: string; size: number }, at?: number): void;
  storeVideo(key: string, file: File): void;
  getVideo(key: string): Promise<Blob | null>;
  hasVideo(key: string): boolean;
};

const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000;
const SIGN_IN_POLL_MS = 1400;

/** Keeps the wallpaper log on this device, and syncs it to an optional VibhavGPT account. */
export function useWallpaperLog(): WallpaperLog {
  const [entries, setEntries] = useState<LogEntry[]>(readLocalLog);
  const [availableKeys, setAvailableKeys] = useState<Set<string>>(() => new Set());
  const [storageReady, setStorageReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [account, setAccountState] = useState<SessionAccount | null>(null);
  const [authError, setAuthError] = useState('');
  const [syncState, setSyncState] = useState<SyncState>('local');
  const [syncNote, setSyncNote] = useState('');

  const entriesRef = useRef(entries);
  const accountRef = useRef<SessionAccount | null>(null);
  const authStatusRef = useRef<AuthStatus>('checking');
  const mountedRef = useRef(true);
  const syncTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const signInRunRef = useRef(0);
  const popupRef = useRef<Window | null>(null);

  const setAuth = useCallback((status: AuthStatus, nextAccount: SessionAccount | null) => {
    authStatusRef.current = status;
    accountRef.current = nextAccount;
    if (mountedRef.current) {
      setAuthStatus(status);
      setAccountState(nextAccount);
    }
  }, []);

  const commitEntries = useCallback((next: LogEntry[]) => {
    entriesRef.current = next;
    writeLocalLog(next);
    if (mountedRef.current) setEntries(next);
  }, []);

  const pruneDroppedVideos = useCallback((previous: LogEntry[], next: LogEntry[]) => {
    const dropped = previous.some((entry) => entry.kind === 'video' && !next.some((item) => item.key === entry.key));
    if (!dropped) return;
    const keep = new Set(next.filter((entry): entry is VideoEntry => entry.kind === 'video').map((entry) => entry.key));
    setAvailableKeys((current) => new Set([...current].filter((key) => keep.has(key))));
    void deleteVideoBlobsExcept(keep);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const closePopup = useCallback(() => {
    const popup = popupRef.current;
    popupRef.current = null;
    if (popup && !popup.closed) {
      try {
        popup.close();
      } catch {
        // A cross-origin window can refuse to close. The visitor can close it.
      }
    }
  }, []);

  const handleSyncError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        setAuth('signed-out', null);
        if (mountedRef.current) {
          setAuthError('Your VibhavGPT session ended. Sign in again to keep syncing.');
          setSyncState('local');
          setSyncNote('');
        }
        return;
      }
      if (mountedRef.current) {
        setSyncState('error');
        setSyncNote('Could not reach your account. Your log is still saved on this device.');
      }
    },
    [setAuth],
  );

  const pushEntries = useCallback(async () => {
    if (!accountRef.current) return;
    try {
      const saved = normalizeEntries((await accountApi.saveLog(entriesRef.current)).entries);
      const merged = mergeEntries(entriesRef.current, saved);
      if (!entriesEqual(merged, entriesRef.current)) {
        const previous = entriesRef.current;
        commitEntries(merged);
        pruneDroppedVideos(previous, merged);
      }
      if (mountedRef.current) {
        setSyncState('synced');
        setSyncNote('');
      }
    } catch (error) {
      handleSyncError(error);
    }
  }, [commitEntries, handleSyncError, pruneDroppedVideos]);

  const pushSoon = useCallback(() => {
    if (!accountRef.current) return;
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    if (mountedRef.current) {
      setSyncState('saving');
      setSyncNote('');
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void pushEntries();
    }, 500);
  }, [pushEntries]);

  /** Merge this device's log with the account's log, and push anything the account is missing. */
  const syncWithAccount = useCallback(
    async (forcePush = false) => {
      if (!accountRef.current) return;
      if (mountedRef.current) {
        setSyncState('saving');
        setSyncNote('');
      }
      try {
        const remote = normalizeEntries((await accountApi.loadLog()).entries);
        const merged = mergeEntries(entriesRef.current, remote);
        if (!entriesEqual(merged, entriesRef.current)) {
          const previous = entriesRef.current;
          commitEntries(merged);
          pruneDroppedVideos(previous, merged);
        }
        if (forcePush || !entriesEqual(merged, remote)) {
          // The server can merge in entries from another device during a save, so keep what it returns.
          const saved = normalizeEntries((await accountApi.saveLog(entriesRef.current)).entries);
          const finalEntries = mergeEntries(entriesRef.current, saved);
          if (!entriesEqual(finalEntries, entriesRef.current)) {
            const previous = entriesRef.current;
            commitEntries(finalEntries);
            pruneDroppedVideos(previous, finalEntries);
          }
        }
        if (mountedRef.current) {
          setSyncState('synced');
          setSyncNote('');
        }
      } catch (error) {
        handleSyncError(error);
      }
    },
    [commitEntries, handleSyncError, pruneDroppedVideos],
  );

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    (async () => {
      // Check which custom videos are saved in this browser, and drop files no longer in the log.
      const stored = new Set(await listVideoKeys());
      if (cancelled) return;
      setAvailableKeys(stored);
      setStorageReady(true);
      const keep = new Set(entriesRef.current.filter((entry): entry is VideoEntry => entry.kind === 'video').map((entry) => entry.key));
      void deleteVideoBlobsExcept(keep);
      try {
        const session = await accountApi.session();
        if (cancelled) return;
        if (session.signedIn && session.account) {
          setAuth('signed-in', session.account);
          await syncWithAccount();
        } else {
          setAuth('signed-out', null);
          if (mountedRef.current) setSyncState('local');
        }
      } catch {
        if (cancelled) return;
        setAuth('unavailable', null);
        if (mountedRef.current) setSyncState('local');
      }
    })();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      stopPolling();
      signInRunRef.current += 1;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [setAuth, stopPolling, syncWithAccount]);

  const recordScene = useCallback(
    (scene: SceneId, at = Date.now()) => {
      const entry: LogEntry = { key: sceneKey(scene), kind: 'scene', scene, name: sceneName(scene), lastUsedAt: at };
      const previous = entriesRef.current;
      const next = upsertEntry(previous, entry);
      commitEntries(next);
      pruneDroppedVideos(previous, next);
      pushSoon();
    },
    [commitEntries, pruneDroppedVideos, pushSoon],
  );

  const ensureScene = useCallback(
    (scene: SceneId) => {
      // The opening scene joins the log on the first visit; later visits keep its original time.
      if (entriesRef.current.some((entry) => entry.key === sceneKey(scene))) return;
      recordScene(scene);
    },
    [recordScene],
  );

  const recordVideo = useCallback(
    (file: { name: string; size: number }, at = Date.now()) => {
      const name = cleanVideoName(file.name);
      const size = Math.round(file.size);
      if (!Number.isFinite(size) || size <= 0) return;
      const key = videoKey(name, size);
      const entry: VideoEntry = { key, kind: 'video', name, size, lastUsedAt: at };
      const previous = entriesRef.current;
      const next = upsertEntry(previous, entry);
      commitEntries(next);
      pruneDroppedVideos(previous, next);
      pushSoon();
    },
    [commitEntries, pruneDroppedVideos, pushSoon],
  );

  const storeVideo = useCallback((key: string, file: File) => {
    if (file.size > MAX_STORED_VIDEO_BYTES) return;
    void storeVideoBlob(key, file).then((stored) => {
      if (!stored) return;
      const stillInLog = entriesRef.current.some((entry) => entry.kind === 'video' && entry.key === key);
      if (!stillInLog) {
        void deleteVideoBlob(key);
        return;
      }
      if (mountedRef.current) setAvailableKeys((current) => new Set(current).add(key));
    });
  }, []);

  const getVideo = useCallback(async (key: string) => {
    const blob = await readVideoBlob(key);
    if (!blob && mountedRef.current) {
      setAvailableKeys((current) => {
        if (!current.has(key)) return current;
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
    return blob;
  }, []);

  const hasVideo = useCallback((key: string) => availableKeys.has(key), [availableKeys]);

  const cancelSignIn = useCallback(() => {
    signInRunRef.current += 1;
    stopPolling();
    closePopup();
    if (authStatusRef.current === 'waiting') {
      setAuth('signed-out', null);
      setAuthError('');
    }
  }, [closePopup, setAuth, stopPolling]);

  const signIn = useCallback(() => {
    if (authStatusRef.current === 'waiting' || authStatusRef.current === 'signed-in') return;
    setAuthError('');
    let popup: Window | null = null;
    try {
      popup = window.open('', 'lumaloop-signin', 'popup=yes,width=520,height=760');
    } catch {
      popup = null;
    }
    if (!popup) {
      setAuthError('Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.');
      return;
    }
    popupRef.current = popup;
    try {
      popup.document.title = 'Sign in with VibhavGPT';
      popup.document.body.style.cssText = 'margin:0;display:grid;place-items:center;min-height:100vh;font:15px system-ui,sans-serif;color:#0c0e16;background:#f4f5fa';
      popup.document.body.textContent = 'Opening VibhavGPT sign-in…';
    } catch {
      // The window may already be cross-origin.
    }
    const run = ++signInRunRef.current;
    setAuth('waiting', null);
    void (async () => {
      const endSignIn = (message: string) => {
        stopPolling();
        closePopup();
        setAuth('signed-out', null);
        setAuthError(message);
      };
      try {
        const { state, authUrl } = await accountApi.startSignIn();
        if (run !== signInRunRef.current) return;
        if (popup!.closed) {
          endSignIn('The sign-in window closed before VibhavGPT opened. Try again.');
          return;
        }
        popup!.location.href = authUrl;
        const startedAt = Date.now();
        let failures = 0;
        const check = async () => {
          if (run !== signInRunRef.current) return;
          if (Date.now() - startedAt > SIGN_IN_TIMEOUT_MS) {
            endSignIn('Sign-in timed out. Try again.');
            return;
          }
          // Check for consent once more even if the popup just closed, so a sign-in that finished is kept.
          const popupClosed = !popupRef.current || popupRef.current.closed;
          try {
            const result = await accountApi.pollSignIn(state);
            failures = 0;
            if (run !== signInRunRef.current) return;
            if (result.status === 'complete' && result.account) {
              stopPolling();
              closePopup();
              setAuth('signed-in', result.account);
              setAuthError('');
              await syncWithAccount(true);
              return;
            }
            if (popupClosed) {
              endSignIn('The sign-in window closed before you finished. Try again.');
              return;
            }
          } catch (error) {
            if (error instanceof ApiError && (error.status === 404 || error.status === 410)) {
              endSignIn('The sign-in link expired. Try again.');
              return;
            }
            if (error instanceof ApiError && error.status === 400) {
              endSignIn(error.message || 'Sign-in failed. Try again.');
              return;
            }
            if (popupClosed) {
              endSignIn('The sign-in window closed before you finished. Try again.');
              return;
            }
            failures += 1;
            if (failures >= 5) {
              endSignIn('Could not reach the sign-in service. Try again.');
              return;
            }
          }
          if (run === signInRunRef.current) {
            pollTimerRef.current = window.setTimeout(() => {
              void check();
            }, SIGN_IN_POLL_MS);
          }
        };
        pollTimerRef.current = window.setTimeout(() => {
          void check();
        }, 900);
      } catch (error) {
        if (run !== signInRunRef.current) return;
        endSignIn(error instanceof Error && error.message ? error.message : 'Could not start VibhavGPT sign-in. Try again.');
      }
    })();
  }, [closePopup, setAuth, stopPolling, syncWithAccount]);

  const signOut = useCallback(() => {
    signInRunRef.current += 1;
    stopPolling();
    closePopup();
    if (mountedRef.current) setAuthError('');
    void (async () => {
      try {
        await accountApi.logout();
      } catch {
        // Keep the signed-in card visible so the visitor knows the session may still be active.
        if (mountedRef.current) setAuthError('Could not sign out. Check your connection and try again.');
        return;
      }
      setAuth('signed-out', null);
      if (mountedRef.current) {
        setSyncState('local');
        setSyncNote('');
      }
    })();
  }, [closePopup, setAuth, stopPolling]);

  return {
    entries,
    availableKeys,
    storageReady,
    authStatus,
    account,
    authError,
    syncState,
    syncNote,
    signIn,
    cancelSignIn,
    signOut,
    ensureScene,
    recordScene,
    recordVideo,
    storeVideo,
    getVideo,
    hasVideo,
  };
}
