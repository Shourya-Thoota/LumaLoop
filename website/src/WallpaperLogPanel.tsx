import { VibhavGlyph } from './Logo';
import { formatBytes, formatWhen, type LogEntry, type SessionAccount } from './wallpaperLog';
import type { AuthStatus, SyncState } from './useWallpaperLog';

type Props = {
  entries: LogEntry[];
  currentKey: string | null;
  availableKeys: Set<string>;
  storageReady: boolean;
  applyingKey: string | null;
  authStatus: AuthStatus;
  account: SessionAccount | null;
  authError: string;
  syncState: SyncState;
  syncNote: string;
  onSignIn: () => void;
  onCancelSignIn: () => void;
  onSignOut: () => void;
  onApply: (entry: LogEntry) => void;
};

function PlayGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path d="M5.2 3.4v9.2L12.4 8 5.2 3.4Z" fill="currentColor" />
    </svg>
  );
}

function AccountArea({
  authStatus,
  account,
  authError,
  syncState,
  syncNote,
  onSignIn,
  onCancelSignIn,
  onSignOut,
}: Pick<Props, 'authStatus' | 'account' | 'authError' | 'syncState' | 'syncNote' | 'onSignIn' | 'onCancelSignIn' | 'onSignOut'>) {
  if (authStatus === 'checking') {
    return (
      <div className="log-account-card">
        <p className="log-account-note" role="status">Checking your VibhavGPT session…</p>
      </div>
    );
  }

  if (authStatus === 'unavailable') {
    return (
      <div className="log-account-card">
        <p className="log-account-note">
          Optional account sync is not available on this copy of the site. Your log still saves on this device.
        </p>
      </div>
    );
  }

  if (authStatus === 'waiting') {
    return (
      <div className="log-account-card is-waiting">
        <p className="log-account-note is-strong" role="status">Finish signing in in the new tab. This page updates by itself.</p>
        <p className="log-account-hint">VibhavGPT may mention Shuttle. That is the sign-in service LumaLoop uses.</p>
        <button type="button" className="log-text-btn" onClick={onCancelSignIn}>Cancel sign-in</button>
      </div>
    );
  }

  if (authStatus === 'signed-in' && account) {
    const initial = (account.name || account.email || 'V').trim().charAt(0).toUpperCase();
    const syncLabel =
      syncState === 'saving'
        ? 'Saving to your account…'
        : syncState === 'error'
          ? syncNote || 'Saved on this device only.'
          : syncState === 'synced'
            ? 'Log saved to your VibhavGPT account.'
            : 'Signed in. Your log is saved on this device.';
    return (
      <div className="log-account-card is-signed-in">
        <div className="log-account-row">
          {account.avatarUrl ? (
            <img className="log-avatar" src={account.avatarUrl} alt="" width="38" height="38" referrerPolicy="no-referrer" />
          ) : (
            <span className="log-avatar log-avatar--initial" aria-hidden="true">{initial}</span>
          )}
          <span className="log-account-id">
            <strong>{account.name || 'VibhavGPT member'}</strong>
            <small>{account.email || 'Signed in with VibhavGPT'}</small>
          </span>
          <button type="button" className="log-text-btn" onClick={onSignOut}>Sign out</button>
        </div>
        <p className={`log-sync log-sync--${syncState}`} role="status">{syncLabel}</p>
        {authError && <p className="log-error" role="alert">{authError}</p>}
      </div>
    );
  }

  return (
    <div className="log-account-card">
      <button type="button" className="vibhav-btn" onClick={onSignIn}>
        <VibhavGlyph />
        <span>Sign in with VibhavGPT</span>
      </button>
      <p className="log-account-note">
        Optional. Saves this log to your account, so you can switch back on any device. Your video files never leave this device.
      </p>
      {authError && <p className="log-error" role="alert">{authError}</p>}
    </div>
  );
}

/** The wallpaper history under the simulator. Signed in or not, every entry can be played again. */
export default function WallpaperLogPanel(props: Props) {
  const { entries, currentKey, availableKeys, storageReady, applyingKey, onApply } = props;
  return (
    <section className="log-panel" aria-labelledby="wallpaper-log-heading">
      <div className="log-head">
        <div className="log-title">
          <p className="log-eyebrow"><span className="log-eyebrow-dot" aria-hidden="true" />Wallpaper log</p>
          <h2 id="wallpaper-log-heading">Switch back anytime.</h2>
          <p className="log-sub">Your 20 most recent wallpapers are saved here. Pick any of them to bring it back.</p>
        </div>
        <div className="log-side">
          <AccountArea {...props} />
        </div>
      </div>

      {entries.length === 0 ? (
        <p className="log-empty">Try a sample scene or your own video, and it will show up here. The 20 most recent wallpapers are kept.</p>
      ) : (
        <ol className="log-list" aria-label="Wallpaper history, newest first">
          {entries.map((entry) => {
            const isCurrent = entry.key === currentKey;
            const applying = applyingKey === entry.key;
            const missing = entry.kind === 'video' && storageReady && !availableKeys.has(entry.key);
            const label = applying
              ? `Opening ${entry.name}`
              : isCurrent
                ? `${entry.name}, showing now`
                : missing
                  ? `Play ${entry.name} again. The file is not on this device; you will be asked to choose it.`
                  : `Switch back to ${entry.name}`;
            const kindLabel = entry.kind === 'scene' ? 'Sample scene' : `Your video · ${formatBytes(entry.size)}`;
            return (
              <li key={entry.key}>
                <button
                  type="button"
                  className={`log-entry${isCurrent ? ' is-current' : ''}${missing ? ' is-missing' : ''}`}
                  onClick={() => onApply(entry)}
                  aria-label={label}
                  aria-current={isCurrent ? 'true' : undefined}
                  disabled={applying}
                >
                  <span
                    className={`log-thumb ${entry.kind === 'scene' ? `log-thumb--${entry.scene}` : 'log-thumb--video'}`}
                    aria-hidden="true"
                  >
                    {entry.kind === 'video' && <PlayGlyph />}
                  </span>
                  <span className="log-entry-body">
                    <span className="log-entry-name" title={entry.name}>{entry.name}</span>
                    <span className="log-entry-meta">
                      {kindLabel} · <time dateTime={new Date(entry.lastUsedAt).toISOString()}>{formatWhen(entry.lastUsedAt)}</time>
                    </span>
                  </span>
                  <span className="log-badges" aria-hidden="true">
                    {isCurrent && <span className="log-badge log-badge--now"><i />Now</span>}
                    {applying && <span className="log-badge log-badge--loading">Opening…</span>}
                    {missing && !applying && <span className="log-badge log-badge--missing">File needed</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
