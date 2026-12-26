import { useEffect, useRef, useState } from 'react';
import WallpaperLogPanel from './WallpaperLogPanel';
import { useWallpaperLog } from './useWallpaperLog';
import { MAX_STORED_VIDEO_BYTES, sceneKey, scenes, videoKey, type LogEntry } from './wallpaperLog';
import './simulator.css';

type View = 'desktop' | 'lock' | 'quit';

type CustomVideo = { name: string; size: number; url: string; key: string };

const videoExtensions = /\.(mp4|m4v|mov)$/i;
const videoTypes = new Set(['video/mp4', 'video/x-m4v', 'video/quicktime']);
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const maxSavedMb = Math.round(MAX_STORED_VIDEO_BYTES / (1024 * 1024));

function isSupportedVideo(file: File) {
  return videoTypes.has(file.type) || videoExtensions.test(file.name);
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(reducedMotionQuery).matches;
}

/** An interactive illustration of the app, not an actual macOS session. */
export default function Simulator() {
  const log = useWallpaperLog();
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pendingEntryRef = useRef<{ key: string; name: string } | null>(null);
  const applySeqRef = useRef(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [view, setView] = useState<View>('desktop');
  const [notice, setNotice] = useState('Open the ◉ menu to try the demo.');
  const [customVideo, setCustomVideo] = useState<CustomVideo | null>(null);
  const [currentKey, setCurrentKey] = useState<string | null>(() => sceneKey(scenes[0].id));
  const [applyingKey, setApplyingKey] = useState<string | null>(null);
  const scene = scenes[sceneIndex];
  const { ensureScene, recordScene, recordVideo, storeVideo, getVideo, hasVideo } = log;

  // The opening sample scene joins the log on the first visit, without resetting its time on later visits.
  useEffect(() => {
    ensureScene(scenes[0].id);
  }, [ensureScene]);

  // If the visitor turns on reduced motion while their video is showing, pause it.
  useEffect(() => {
    if (!customVideo || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(reducedMotionQuery);
    const onChange = () => {
      if (!query.matches) return;
      setPaused(true);
      setNotice('Your video is paused because reduced motion is on. Choose Resume Wallpaper to play it.');
    };
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, [customVideo]);

  // The object URL points at the visitor's local file; release it when it is replaced or the simulator unmounts.
  useEffect(() => {
    if (!customVideo) return;
    return () => URL.revokeObjectURL(customVideo.url);
  }, [customVideo]);

  // Keep the video element in step with the Pause/Resume state. Muting is set on the element itself
  // because React does not reliably reflect the muted attribute, and browsers only autoplay muted video.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    if (paused) {
      video.pause();
    } else {
      video.play()?.catch((error: unknown) => {
        // Decode failures are handled by onVideoError, and AbortError only means the play was interrupted
        // (paused, replaced, or removed). Anything else is a refusal, such as a power-saving mode; show it honestly.
        if (video.error || (error instanceof DOMException && error.name === 'AbortError')) return;
        if (videoRef.current === video && video.paused) {
          setPaused(true);
          setNotice('Your browser did not start playback. Choose Resume Wallpaper to try again.');
        }
      });
    }
  }, [paused, customVideo, view]);

  function closeMenu(restoreFocus = true) {
    setMenuOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => menuToggleRef.current?.focus({ preventScroll: true }));
    }
  }

  useEffect(() => {
    if (!menuOpen) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !menuToggleRef.current?.contains(target)) {
        closeMenu();
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
      }
    }

    function onFocusOut(event: FocusEvent) {
      const next = event.relatedTarget as Node | null;
      if (next && (menuRef.current?.contains(next) || menuToggleRef.current?.contains(next))) return;
      closeMenu(false);
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, [menuOpen]);

  function moveMenuFocus(direction: 1 | -1) {
    const buttons = Array.from(menuRef.current?.querySelectorAll('button') ?? []);
    if (!buttons.length) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = current === -1 ? (direction === 1 ? 0 : buttons.length - 1) : (current + direction + buttons.length) % buttons.length;
    buttons[next].focus();
  }

  function activateScene(index: number, message: string) {
    applySeqRef.current += 1;
    setApplyingKey(null);
    pendingEntryRef.current = null;
    setCustomVideo(null);
    setSceneIndex(index);
    setPaused(false);
    setView('desktop');
    setCurrentKey(sceneKey(scenes[index].id));
    recordScene(scenes[index].id);
    setNotice(message);
  }

  function chooseScene() {
    // From a custom video, return to the current sample scene first; after that, cycle through the samples.
    const next = customVideo ? sceneIndex : (sceneIndex + 1) % scenes.length;
    activateScene(next, `Sample scene: ${scenes[next].name}.`);
    closeMenu();
  }

  function backToSamples() {
    activateScene(sceneIndex, `Back to the sample scenes: ${scene.name}.`);
    closeMenu();
  }

  function chooseOwnVideo() {
    // A fresh choice is not a replay of a missing entry, so drop any pending entry from an earlier cancelled picker.
    pendingEntryRef.current = null;
    // Opening the picker here keeps it tied to the click or key press, which browsers require.
    fileInputRef.current?.click();
    closeMenu();
  }

  function loadOwnVideo(file: File | undefined) {
    const pending = pendingEntryRef.current;
    pendingEntryRef.current = null;
    if (!file) return;
    if (!isSupportedVideo(file)) {
      setNotice(`“${file.name}” is not an MP4, MOV, or M4V video. Choose a different file.`);
      return;
    }
    const key = videoKey(file.name, file.size);
    const tooLarge = file.size > MAX_STORED_VIDEO_BYTES;
    const startPaused = prefersReducedMotion();
    applySeqRef.current += 1;
    setApplyingKey(null);
    setCustomVideo({ name: file.name, size: file.size, url: URL.createObjectURL(file), key });
    setPaused(startPaused);
    setView((current) => (current === 'quit' ? 'desktop' : current));
    setCurrentKey(key);
    if (!tooLarge) {
      storeVideo(key, file);
      recordVideo({ name: file.name, size: file.size });
    }
    const tooLargeNote = ` It is larger than ${maxSavedMb} MB, so it cannot be saved in the wallpaper log.`;
    setNotice(
      startPaused
        ? `“${file.name}” is paused because reduced motion is on. Choose Resume Wallpaper to play it.${tooLarge ? tooLargeNote : ''}`
        : tooLarge
          ? `Playing “${file.name}” muted on a loop.${tooLargeNote}`
          : pending && pending.key !== key
            ? `Playing “${file.name}” muted on a loop. That file is different from “${pending.name}”, so it was added as a new wallpaper.`
            : `Playing “${file.name}” muted on a loop. It stays on this device.`,
    );
  }

  /** Bring back a wallpaper from the log. Sample scenes switch at once; saved videos play from this browser. */
  async function applyEntry(entry: LogEntry) {
    if (entry.kind === 'scene') {
      const index = scenes.findIndex((item) => item.id === entry.scene);
      if (index < 0) return;
      if (!customVideo && sceneIndex === index && view === 'desktop' && !paused) {
        setNotice(`“${entry.name}” is already on screen.`);
        return;
      }
      activateScene(index, `Back to “${entry.name}”.`);
      return;
    }
    if (customVideo?.key === entry.key && view !== 'quit') {
      setNotice(`“${entry.name}” is already on screen.`);
      return;
    }
    if (!hasVideo(entry.key)) {
      // The picker must open from this click or key press, so ask for the file before any waiting.
      pendingEntryRef.current = { key: entry.key, name: entry.name };
      setNotice(`Choose “${entry.name}” to play it again. It is not saved on this device.`);
      fileInputRef.current?.click();
      return;
    }
    const seq = ++applySeqRef.current;
    setApplyingKey(entry.key);
    setNotice(`Opening “${entry.name}”…`);
    const blob = await getVideo(entry.key);
    if (seq !== applySeqRef.current) return;
    setApplyingKey(null);
    if (!blob) {
      setNotice(`“${entry.name}” is not saved on this device. Select it to choose the file.`);
      return;
    }
    const startPaused = prefersReducedMotion();
    setCustomVideo({ name: entry.name, size: entry.size, url: URL.createObjectURL(blob), key: entry.key });
    setPaused(startPaused);
    setView('desktop');
    setCurrentKey(entry.key);
    recordVideo({ name: entry.name, size: entry.size });
    setNotice(
      startPaused
        ? `“${entry.name}” is paused because reduced motion is on. Choose Resume Wallpaper to play it.`
        : `Playing “${entry.name}” muted on a loop. It stays on this device.`,
    );
  }

  function onVideoError() {
    applySeqRef.current += 1;
    setApplyingKey(null);
    setCustomVideo(null);
    setPaused(false);
    setCurrentKey(sceneKey(scene.id));
    recordScene(scene.id);
    setNotice('This browser cannot play that video. Try an H.264 MP4. Showing the sample scenes again.');
  }

  function togglePlayback() {
    setPaused(!paused);
    setNotice(paused ? 'Wallpaper playback resumed.' : 'Wallpaper playback paused.');
    closeMenu();
  }

  function showLockPreview() {
    setView('lock');
    setNotice('Lock-screen preview. The real feature is experimental.');
    closeMenu();
  }

  function restoreDesktop() {
    setView('desktop');
    setNotice('Desktop preview restored.');
    closeMenu();
  }

  function quitDemo() {
    setView('quit');
    setNotice('Demo stopped.');
    setMenuOpen(false);
    requestAnimationFrame(() => restartRef.current?.focus());
  }

  function restartDemo() {
    setView('desktop');
    setPaused(Boolean(customVideo) && prefersReducedMotion());
    setNotice('Demo restarted. Open the ◉ menu to try it.');
    requestAnimationFrame(() => menuToggleRef.current?.focus({ preventScroll: true }));
  }

  return (
    <div className="simulator-stack">
      <div className="simulator" role="region" aria-label="Interactive LumaLoop simulator">
        <input
          ref={fileInputRef}
          className="simulator-file-input"
          type="file"
          accept=".mp4,.m4v,.mov,video/mp4,video/x-m4v,video/quicktime"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            loadOwnVideo(event.currentTarget.files?.[0]);
            // Clear the value so choosing the same file again still triggers a change.
            event.currentTarget.value = '';
          }}
        />
        <div className={`simulator-screen scene-${scene.className}${paused ? ' is-paused' : ''}${customVideo ? ' has-video' : ''}`}>
          {view !== 'quit' && customVideo && (
            <video
              key={customVideo.url}
              ref={videoRef}
              className="simulator-video"
              src={customVideo.url}
              muted
              loop
              playsInline
              preload="auto"
              disablePictureInPicture
              disableRemotePlayback
              aria-hidden="true"
              tabIndex={-1}
              onError={onVideoError}
            />
          )}
          {view !== 'quit' && !customVideo && (
            <div className="simulator-art" aria-hidden="true">
              <div className="simulator-sun" />
              <div className="simulator-haze" />
              <div className="simulator-mountain simulator-mountain-back" />
              <div className="simulator-mountain simulator-mountain-front" />
              <div className="simulator-water" />
              <div className="simulator-shimmer" />
            </div>
          )}
          {view !== 'quit' && (
            <>
              <div className="simulator-bar">
                <span className="simulator-bar-title"><span aria-hidden="true">●</span> &nbsp;Finder</span>
                <div className="simulator-bar-right">
                  <span className="simulator-bar-hint">LumaLoop</span>
                  <button ref={menuToggleRef} className="simulator-menu-toggle" type="button" aria-haspopup="menu" aria-expanded={menuOpen} aria-controls={menuOpen ? 'lumaloop-simulator-menu' : undefined} aria-label={menuOpen ? 'Close LumaLoop demo menu' : 'Open LumaLoop demo menu'} onClick={() => setMenuOpen(!menuOpen)} onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                      event.preventDefault();
                      const direction = event.key === 'ArrowDown' ? 1 : -1;
                      if (menuOpen) moveMenuFocus(direction);
                      else {
                        setMenuOpen(true);
                        requestAnimationFrame(() => moveMenuFocus(direction));
                      }
                    }
                  }}>◉</button>
                </div>
              </div>
              {menuOpen && (
                <div ref={menuRef} className="simulator-menu" id="lumaloop-simulator-menu" role="menu" aria-label="LumaLoop demo controls" onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    moveMenuFocus(event.key === 'ArrowDown' ? 1 : -1);
                  }
                }}>
                  <p className="simulator-menu-label" aria-hidden="true">LUMALOOP DEMO</p>
                  <button type="button" role="menuitem" onClick={chooseScene}><span>Choose Video…</span><span className="simulator-shortcut">{customVideo ? 'Samples ↻' : 'Next scene ↻'}</span></button>
                  <button type="button" role="menuitem" onClick={chooseOwnVideo}><span>{customVideo ? 'Try Another Video…' : 'Try Your Own Video…'}</span><span className="simulator-shortcut">MP4 · MOV</span></button>
                  {customVideo && <button type="button" role="menuitem" onClick={backToSamples}><span>Back to Sample Scenes</span><span className="simulator-shortcut">↶</span></button>}
                  <button type="button" role="menuitem" onClick={togglePlayback}><span>{paused ? 'Resume Wallpaper' : 'Pause Wallpaper'}</span><span className="simulator-shortcut">{paused ? '▶' : 'Ⅱ'}</span></button>
                  <div className="simulator-menu-rule" role="separator" />
                  <button type="button" role="menuitem" onClick={showLockPreview}><span>Set Lock Screen Video…</span><span className="simulator-shortcut">↗</span></button>
                  <button type="button" role="menuitem" onClick={restoreDesktop}><span>Restore Lock Screen Video</span><span className="simulator-shortcut">↶</span></button>
                  <div className="simulator-menu-rule" role="separator" />
                  <button type="button" role="menuitem" onClick={quitDemo}><span>Quit Live Wallpaper</span><span className="simulator-shortcut">×</span></button>
                </div>
              )}
              {view === 'lock' ? (
                <div className="simulator-lock" role="group" aria-label="Illustrated lock-screen preview">
                  <svg className="simulator-lock-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="5" y="10.5" width="14" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  <span className="simulator-clock">9:41</span>
                  <span>LOCK SCREEN PREVIEW</span>
                </div>
              ) : (
                <><div className="simulator-desktop-label"><span className="simulator-desktop-rule" /><span>YOUR DESKTOP,<br />IN MOTION.</span></div><div className="simulator-desktop-icons" aria-hidden="true"><span><i />Projects</span><span><i />Videos</span></div></>
              )}
              <div className="simulator-screen-caption"><span title={customVideo?.name}>{customVideo ? customVideo.name : scene.name}</span><span>{paused ? 'PAUSED' : 'PLAYING'} <span aria-hidden="true">●</span></span></div>
            </>
          )}
          {view === 'quit' && (
            <div className="simulator-off">
              <span className="simulator-off-mark" aria-hidden="true">◉</span>
              <p>Wallpaper stopped.</p>
              <button ref={restartRef} type="button" onClick={restartDemo}>
                Relaunch LumaLoop
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M4.5 11.5 11.5 4.5M5.75 4.5h5.75v5.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          )}
        </div>
        <div className="simulator-foot"><span>SIMULATED EXPERIENCE · NOT A SCREENSHOT</span><span aria-live="polite">{notice}</span></div>
      </div>
      <WallpaperLogPanel
        entries={log.entries}
        currentKey={view === 'quit' ? null : currentKey}
        availableKeys={log.availableKeys}
        storageReady={log.storageReady}
        applyingKey={applyingKey}
        authStatus={log.authStatus}
        account={log.account}
        authError={log.authError}
        syncState={log.syncState}
        syncNote={log.syncNote}
        onSignIn={log.signIn}
        onCancelSignIn={log.cancelSignIn}
        onSignOut={log.signOut}
        onApply={applyEntry}
      />
    </div>
  );
}
