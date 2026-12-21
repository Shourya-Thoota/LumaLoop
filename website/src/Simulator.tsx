import { useEffect, useRef, useState } from 'react';
import './simulator.css';

const scenes = [
  { name: 'Mountain dusk', className: 'mountain' },
  { name: 'Desert light', className: 'desert' },
  { name: 'Ocean night', className: 'ocean' },
] as const;

type View = 'desktop' | 'lock' | 'quit';

/** An interactive illustration of the app, not an actual macOS session. */
export default function Simulator() {
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [view, setView] = useState<View>('desktop');
  const [notice, setNotice] = useState('Open the ◉ menu to try the demo.');
  const scene = scenes[sceneIndex];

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

  function chooseScene() {
    const next = (sceneIndex + 1) % scenes.length;
    setSceneIndex(next);
    setNotice(`Sample scene: ${scenes[next].name}.`);
    closeMenu();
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
    setPaused(false);
    setNotice('Demo restarted. Open the ◉ menu to try it.');
    requestAnimationFrame(() => menuToggleRef.current?.focus({ preventScroll: true }));
  }

  return (
    <div className="simulator" role="region" aria-label="Interactive LumaLoop simulator">
      <div className={`simulator-screen scene-${scene.className}${paused ? ' is-paused' : ''}${view === 'quit' ? ' is-quit' : ''}`}>
        {view !== 'quit' && (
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
                <button ref={menuToggleRef} className="simulator-menu-toggle" type="button" aria-haspopup="menu" aria-expanded={menuOpen} aria-controls="lumaloop-simulator-menu" aria-label={menuOpen ? 'Close LumaLoop demo menu' : 'Open LumaLoop demo menu'} onClick={() => setMenuOpen(!menuOpen)} onKeyDown={(event) => {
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
                <button type="button" role="menuitem" onClick={chooseScene}><span>Choose Video…</span><span className="simulator-shortcut">Next scene ↻</span></button>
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
            <div className="simulator-screen-caption"><span>{scene.name}</span><span>{paused ? 'PAUSED' : 'PLAYING'} <span aria-hidden="true">●</span></span></div>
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
  );
}
