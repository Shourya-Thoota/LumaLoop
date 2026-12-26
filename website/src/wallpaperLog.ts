/** Wallpaper log types, normalization, local storage, and display formatting. */

export type SceneId = 'mountain' | 'desert' | 'ocean';

export type SceneEntry = {
  key: string;
  kind: 'scene';
  scene: SceneId;
  name: string;
  lastUsedAt: number;
};

export type VideoEntry = {
  key: string;
  kind: 'video';
  name: string;
  size: number;
  lastUsedAt: number;
};

export type LogEntry = SceneEntry | VideoEntry;

export type SessionAccount = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  plan: string;
};

export const scenes: { id: SceneId; name: string; className: string }[] = [
  { id: 'mountain', name: 'Mountain dusk', className: 'mountain' },
  { id: 'desert', name: 'Desert light', className: 'desert' },
  { id: 'ocean', name: 'Ocean night', className: 'ocean' },
];

const sceneIds = new Set<string>(scenes.map((item) => item.id));
export const MAX_LOG_ENTRIES = 20;
export const MAX_STORED_VIDEO_BYTES = 150 * 1024 * 1024;
export const LOG_STORAGE_KEY = 'lumaloop-wallpaper-log';

export function sceneName(scene: SceneId) {
  return scenes.find((item) => item.id === scene)?.name ?? 'Sample scene';
}

export function sceneKey(scene: SceneId) {
  return `scene:${scene}`;
}

export function cleanVideoName(name: string) {
  // eslint-disable-next-line no-control-regex
  const cleaned = String(name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 180);
  return cleaned || 'Your video';
}

export function videoKey(name: string, size: number) {
  return `video:${cleanVideoName(name)}:${Math.max(0, Math.round(size))}`;
}

export function normalizeEntries(input: unknown): LogEntry[] {
  if (!Array.isArray(input)) return [];
  const byKey = new Map<string, LogEntry>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const lastUsedAt = Number(item.lastUsedAt);
    if (!Number.isFinite(lastUsedAt) || lastUsedAt <= 0) continue;
    const stamp = Math.round(lastUsedAt);
    if (item.kind === 'scene' && typeof item.scene === 'string' && sceneIds.has(item.scene)) {
      const scene = item.scene as SceneId;
      byKey.set(sceneKey(scene), { key: sceneKey(scene), kind: 'scene', scene, name: sceneName(scene), lastUsedAt: stamp });
    } else if (item.kind === 'video') {
      const name = cleanVideoName(typeof item.name === 'string' ? item.name : '');
      const size = Math.round(Number(item.size));
      if (!Number.isFinite(size) || size <= 0) continue;
      const key = videoKey(name, size);
      byKey.set(key, { key, kind: 'video', name, size, lastUsedAt: stamp });
    }
  }
  return [...byKey.values()].sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, MAX_LOG_ENTRIES);
}

/** Merge logs from this device and the account. The newest use of each wallpaper wins. */
export function mergeEntries(...lists: LogEntry[][]): LogEntry[] {
  const merged = new Map<string, LogEntry>();
  for (const list of lists) {
    for (const entry of list) {
      const current = merged.get(entry.key);
      if (!current || entry.lastUsedAt > current.lastUsedAt) merged.set(entry.key, entry);
    }
  }
  return [...merged.values()].sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, MAX_LOG_ENTRIES);
}

/** Put one entry at the top of the log, replacing any older use of the same wallpaper. */
export function upsertEntry(list: LogEntry[], entry: LogEntry): LogEntry[] {
  const rest = list.filter((item) => item.key !== entry.key);
  return [entry, ...rest].sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, MAX_LOG_ENTRIES);
}

export function entriesEqual(a: LogEntry[], b: LogEntry[]) {
  if (a.length !== b.length) return false;
  return a.every((entry, index) => {
    const other = b[index];
    return Boolean(other) && entry.key === other.key && entry.lastUsedAt === other.lastUsedAt && entry.name === other.name;
  });
}

export function readLocalLog(): LogEntry[] {
  try {
    return normalizeEntries(JSON.parse(localStorage.getItem(LOG_STORAGE_KEY) || '[]'));
  } catch {
    return [];
  }
}

export function writeLocalLog(entries: LogEntry[]) {
  try {
    localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_LOG_ENTRIES)));
  } catch {
    // Storage can be unavailable in private or embedded contexts. The log still works for this visit.
  }
}

export function formatWhen(timestamp: number, now = Date.now()) {
  const diff = Math.max(0, now - timestamp);
  const minute = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;
  if (diff < minute) return 'Just now';
  if (diff < hour) return `${Math.floor(diff / minute)} min ago`;
  if (diff < day) return `${Math.floor(diff / hour)} hr ago`;
  if (diff < 2 * day) return 'Yesterday';
  try {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(timestamp);
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export function formatBytes(bytes: number) {
  const mib = 1024 * 1024;
  if (bytes >= mib * 1024) return `${(bytes / (mib * 1024)).toFixed(1)} GB`;
  if (bytes >= mib) return `${(bytes / mib).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${Math.max(0, Math.round(bytes))} B`;
}
