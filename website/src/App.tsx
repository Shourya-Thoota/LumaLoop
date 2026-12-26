import { type CSSProperties, useEffect, useLayoutEffect, useState } from 'react';
import { LogoMark } from './Logo';
import Simulator from './Simulator';

const github = 'https://github.com/Shourya-Thoota/LumaLoop';
const command = 'bash "Build and Open.command"';

type Theme = 'light' | 'dark';

function getInitialTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function revealDelay(ms: number) {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

/** Reveals marked sections as they scroll into view. Reduced motion leaves them static. */
function useScrollReveal() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const targets = Array.from(document.querySelectorAll('[data-reveal]'));
    if (!targets.length || motionQuery.matches || typeof IntersectionObserver === 'undefined') return;

    root.classList.add('reveal-ready');

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    targets.forEach((target) => observer.observe(target));

    function onFocusIn(event: FocusEvent) {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest('[data-reveal]:not(.is-revealed)');
      if (!target || !targets.includes(target)) return;
      target.classList.add('is-revealed');
      observer.unobserve(target);
    }

    function onMotionChange(event: MediaQueryListEvent) {
      if (!event.matches) return;
      observer.disconnect();
      targets.forEach((target) => target.classList.add('is-revealed'));
      root.classList.remove('reveal-ready');
    }

    document.addEventListener('focusin', onFocusIn);
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', onFocusIn);
      motionQuery.removeEventListener('change', onMotionChange);
      root.classList.remove('reveal-ready');
    };
  }, []);
}

function ArrowRight() {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8h10M9.25 4.25 13 8l-3.75 3.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowUpRight() {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4.5 11.5 11.5 4.5M5.75 4.5h5.75v5.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ArrowDown() {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3.25v9.5M4.25 9 8 12.75 11.75 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg className="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="4.1" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 2.9v2.3M12 18.8v2.3M2.9 12h2.3M18.8 12h2.3M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8 8.6 8.6 0 1 0 20.2 14.6Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function MenuGlyph() {
  return <span className="menu-glyph" aria-hidden="true"><LogoMark size={15} /></span>;
}

function LockIcon() {
  return (
    <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  useScrollReveal();
  const copyMessage = copyState === 'copied'
    ? 'Copied'
    : copyState === 'error'
      ? 'Could not copy. Select the command and copy it manually.'
      : '';
  const nextTheme = theme === 'light' ? 'dark' : 'light';

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    const background = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (background) {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
    }
    try {
      localStorage.setItem('lumaloop-theme', theme);
    } catch {
      // Storage can be unavailable in private or embedded contexts.
    }
  }, [theme]);

  async function copyCommand() {
    setCopyState('idle');
    try {
      await navigator.clipboard.writeText(command);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  }

  return (
    <div className="page-shell" id="top">
      <a className="skip-link" href="#main">Skip to content</a>

      <header className="site-header">
        <div className="wrap header-inner">
          <a className="brand" href="#top" aria-label="LumaLoop, back to top">
            <LogoMark size={34} className="brand-mark" />
            <span className="brand-name">LumaLoop</span>
          </a>
          <nav className="nav-links" aria-label="Main navigation">
            <a href="#app">The app</a>
            <a href="#install">Install</a>
            <a href="#lock-screen">Lock screen</a>
            <a href="#status">Status</a>
          </nav>
          <div className="header-actions">
            <button
              type="button"
              className="theme-toggle"
              onClick={() => setTheme(nextTheme)}
              aria-label={`Switch to ${nextTheme} mode`}
              title={`Switch to ${nextTheme} mode`}
            >
              {theme === 'light' ? <MoonIcon /> : <SunIcon />}
            </button>
            <a className="nav-cta" href={github}>
              <span>GitHub</span>
              <ArrowUpRight />
            </a>
          </div>
        </div>
      </header>

      <main id="main" className="min-w-0" tabIndex={-1}>
        <section className="hero" aria-labelledby="hero-heading">
          <div className="hero-aurora" aria-hidden="true">
            <span className="hero-glow hero-glow--one" />
            <span className="hero-glow hero-glow--two" />
            <span className="hero-glow hero-glow--three" />
            <span className="hero-grid" />
          </div>
          <div className="wrap">
            <div className="hero-intro">
              <div className="hero-copy">
                <a className="preview-chip" href="#lock-screen">
                  <span className="chip-tag"><i className="live-dot" aria-hidden="true" />Preview</span>
                  <span>Experimental lock screen</span>
                  <ArrowRight />
                </a>

                <h1 id="hero-heading">
                  Bring your desktop to life
                  <span className="hero-title-grad">with a video of your own.</span>
                </h1>

                <div className="hero-actions">
                  <a className="button button-primary" href={github}>
                    <span>View on GitHub</span>
                    <ArrowUpRight />
                  </a>
                  <a className="button button-secondary" href="#install">
                    <span>How to install</span>
                    <ArrowDown />
                  </a>
                </div>
              </div>

              <div className="hero-aside">
                <p className="hero-description">
                  A small Swift/AppKit menu-bar app for looping local MP4, MOV, or M4V files behind your desktop icons — muted, across connected displays and Spaces.
                </p>
                <p className="status-line">
                  Early Swift/AppKit prototype <span aria-hidden="true">·</span> Tested on macOS 27.2.1 <span aria-hidden="true">·</span> Unsigned <span aria-hidden="true">·</span> MIT License
                </p>
              </div>
            </div>

            <div className="demo-stage">
              <div className="demo-dock">
                <span className="demo-dock-lead"><span className="live-dot" aria-hidden="true" />Interactive preview</span>
                <span className="demo-dock-hint">Use the <MenuGlyph /> menu to pause, change the scene, or try your own video. Your wallpaper log below lets you switch back anytime.</span>
                <span className="demo-dock-pill">Simulated preview</span>
              </div>
              <Simulator />
            </div>
          </div>
        </section>

        <div className="spec-strip" role="group" aria-label="LumaLoop at a glance">
          <div className="wrap">
            <div className="spec-strip-inner">
              <span><i className="spec-dot" aria-hidden="true" />Made for macOS</span>
              <span><i className="spec-dot" aria-hidden="true" />MP4 / MOV / M4V</span>
              <span><i className="spec-dot" aria-hidden="true" />Displays &amp; Spaces</span>
              <span><i className="spec-dot" aria-hidden="true" />Open source · MIT</span>
            </div>
          </div>
        </div>

        <section className="section capabilities" id="app" aria-labelledby="capabilities-heading">
          <div className="wrap">
            <header className="section-head" data-reveal>
              <p className="eyebrow"><span className="eyebrow-num">01</span>The app</p>
              <div className="section-head-row">
                <h2 id="capabilities-heading" className="section-title">Your desktop.<br /><span className="title-accent">Your kind of motion.</span></h2>
                <p className="section-lead">
                  Pick a favorite clip and let it become the backdrop to your day. LumaLoop keeps the controls right where you need them.
                </p>
              </div>
            </header>

            <div className="feature-grid">
              <article className="feature-card feature-card--wide feature-card--wallpaper" data-reveal>
                <div className="feature-copy">
                  <span className="feature-index">01</span>
                  <h3>Make a video your wallpaper</h3>
                  <p>Loop a local MP4, MOV, or M4V behind your desktop icons, with the audio muted.</p>
                </div>
                <div className="wallpaper-visual" aria-hidden="true">
                  <div className="wallpaper-mini">
                    <span className="wallpaper-sun" />
                    <span className="wallpaper-ridge wallpaper-ridge--back" />
                    <span className="wallpaper-ridge wallpaper-ridge--front" />
                    <span className="wallpaper-badge"><i />Looping · Muted</span>
                  </div>
                </div>
              </article>

              <article className="feature-card feature-card--motion" data-reveal style={revealDelay(90)}>
                <div className="feature-copy">
                  <span className="feature-index">02</span>
                  <h3>More room to move</h3>
                  <p>Playback runs on connected displays and across macOS desktop Spaces.</p>
                </div>
                <div className="displays-visual" aria-hidden="true">
                  <span className="display-screen display-screen--one" />
                  <span className="display-screen display-screen--two" />
                  <span className="display-space-tag">Display 1 <i /> Display 2</span>
                </div>
              </article>

              <article className="feature-card feature-card--menu" data-reveal>
                <div className="feature-copy">
                  <span className="feature-index">03</span>
                  <h3>Right in the menu bar</h3>
                  <p>Choose a video, pause or resume, and quit from the <MenuGlyph /> menu.</p>
                </div>
                <div className="menu-visual" aria-hidden="true">
                  <span className="menu-visual-mark"><LogoMark size={22} /></span>
                  <span className="menu-visual-item">Pause Wallpaper</span>
                  <span className="menu-visual-key">Ⅱ</span>
                </div>
              </article>

              <article className="feature-card feature-card--wide feature-card--lock" data-reveal style={revealDelay(90)}>
                <div className="feature-copy">
                  <span className="feature-index">04</span>
                  <span className="feature-tag">Experimental</span>
                  <h3>An experimental lock screen</h3>
                  <p>Try a video on macOS 26 and 27 through an Apple aerial slot, with backup and restore.</p>
                  <a className="text-link" href="#lock-screen">Read the caveats <ArrowRight /></a>
                </div>
                <div className="lock-visual" aria-hidden="true">
                  <div className="lock-mini">
                    <span className="lock-mini-lock"><LockIcon /></span>
                    <span className="lock-mini-time">9:41</span>
                    <span className="lock-mini-caption">Lock screen preview</span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="section install-section" id="install" aria-labelledby="install-heading">
          <div className="wrap">
            <div className="install-panel">
              <div className="install-intro" data-reveal>
                <p className="eyebrow"><span className="eyebrow-num">02</span>Build &amp; install</p>
                <h2 id="install-heading" className="section-title">A few steps.<br /><span className="title-accent">Then, make it yours.</span></h2>
                <p className="section-lead">
                  Build LumaLoop on your Mac using the files in the repository. Apple’s Swift toolchain is required.
                </p>
                <a className="text-link" href={github}>
                  Open the repository <ArrowUpRight />
                </a>
              </div>

              <div className="install-content">
                <ol className="steps">
                  <li data-reveal>
                    <span className="step-number">01</span>
                    <div>
                      <h3>Get the files</h3>
                      <p>On GitHub, choose <strong>Code → Download ZIP</strong> and unzip it, or clone <a href={github}>{github}</a>.</p>
                    </div>
                  </li>
                  <li data-reveal style={revealDelay(70)}>
                    <span className="step-number">02</span>
                    <div>
                      <h3>Open Terminal</h3>
                      <p>Type <code>{'cd '}</code> with a trailing space. Drag the extracted folder into Terminal, then press Return.</p>
                    </div>
                  </li>
                  <li data-reveal style={revealDelay(140)}>
                    <span className="step-number">03</span>
                    <div>
                      <h3>Build and open</h3>
                      <p>Run this command:</p>
                      <div className="command">
                        <div className="command-bar" aria-hidden="true">
                          <span className="command-dots"><i /><i /><i /></span>
                          <span className="command-title">Terminal</span>
                        </div>
                        <div className="command-row">
                          <div className="command-line">
                            <span className="command-prompt" aria-hidden="true">$</span>
                            <code>{command}</code>
                          </div>
                          <button type="button" onClick={copyCommand} aria-label="Copy build command">
                            {copyState === 'copied' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>
                      <p className="copy-message" aria-live="polite">{copyMessage}</p>
                    </div>
                  </li>
                  <li data-reveal style={revealDelay(210)}>
                    <span className="step-number">04</span>
                    <div>
                      <h3>Choose your video</h3>
                      <p>If prompted, install Apple’s Command Line Tools and run the command again. Pick a local video, then use <MenuGlyph /> to control playback.</p>
                    </div>
                  </li>
                </ol>
                <div className="install-note" data-reveal style={revealDelay(80)}>
                  <span aria-hidden="true">↳</span>
                  <p>The script compiles <strong>Live Wallpaper.app</strong> into <code>~/Applications</code>. Keep your video at its original path and keep the app running. Add it to macOS Login Items if you want it to start automatically.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section lock-section" id="lock-screen" aria-labelledby="lock-heading">
          <div className="wrap lock-grid">
            <div className="lock-intro" data-reveal>
              <p className="eyebrow"><span className="eyebrow-num">03</span>Experimental</p>
              <h2 id="lock-heading" className="section-title">A little motion<br /><span className="title-accent">on the lock screen.</span></h2>
              <p className="section-lead">
                On macOS 26 and 27, LumaLoop can try using your video in a downloaded Apple aerial slot. This feature is experimental and still needs on-device verification.
              </p>
              <span className="version-pill"><span className="pulse-dot" aria-hidden="true" />For macOS 26 &amp; 27</span>
            </div>

            <div className="lock-panel" data-reveal style={revealDelay(110)}>
              <div className="lock-how">
                <h3>How it works</h3>
                <ol className="lock-steps">
                  <li>In <strong>System Settings → Wallpaper</strong>, download and select an Apple aerial.</li>
                  <li>Choose <strong>Set Lock Screen Video…</strong> from the <MenuGlyph /> menu.</li>
                  <li>Pick your video, then the matching downloaded UUID <code>.mov</code> aerial. Use Quick Look to identify it.</li>
                  <li>Let LumaLoop back up the original aerial and replace the file.</li>
                  <li>Lock your Mac with <strong>Control–Command–Q</strong> to check it.</li>
                </ol>
              </div>
              <div className="lock-notes">
                <div className="note-card note-card--warning">
                  <strong>Before you try it</strong>
                  <p>This relies on undocumented macOS wallpaper behavior and restarts wallpaper processes. Your screen saver or system wallpaper may also change, and a macOS update can break the method. On macOS 27, AVFoundation exports HEVC, but temporal-layer compatibility is not guaranteed. Clips may freeze or show black. After unlocking, test a second lock with LumaLoop still running.</p>
                </div>
                <div className="note-card note-card--cool">
                  <strong>Need to undo it?</strong>
                  <p>Choose <strong>Restore Lock Screen Video</strong> from <MenuGlyph />. The original backup is kept at <code>~/Library/Application Support/Live Wallpaper/Lock Screen Backups</code>. Restore before choosing another aerial and keep the backup until restoration succeeds. If macOS removes or replaces an aerial, restoration may need manual attention.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section status-section" id="status" aria-labelledby="status-heading">
          <div className="wrap">
            <div className="status-panel">
              <div data-reveal>
                <p className="eyebrow"><span className="eyebrow-num">04</span>Good to know</p>
                <h2 id="status-heading" className="section-title">The details,<br /><span className="title-accent">up front.</span></h2>
              </div>
              <div className="status-list">
                <article data-reveal>
                  <span className="status-label">01 / Resource use</span>
                  <h3>Motion takes a little power.</h3>
                  <p>Background video decoding uses memory and power; usage depends on your clip and Mac. LumaLoop does not automatically pause when the desktop is covered or when your Mac is on battery. Check Activity Monitor’s Memory and Energy tabs, or pause or quit from <MenuGlyph />.</p>
                </article>
                <article data-reveal style={revealDelay(100)}>
                  <span className="status-label">02 / Project status</span>
                  <h3>Small, open, and early.</h3>
                  <p>LumaLoop is an early Swift/AppKit prototype, not signed or notarized by Apple. Desktop playback and menu controls were tested on macOS 27.2.1. The updated lock-screen build and restoration still await on-device verification.</p>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section className="closing" aria-labelledby="closing-heading">
          <div className="wrap">
            <div className="closing-inner" data-reveal>
              <h2 id="closing-heading" className="section-title">Make your desktop<br /><span className="title-accent">feel like yours.</span></h2>
              <div className="closing-copy">
                <p>Open source under the MIT License. Made for the Mac menu bar.</p>
                <a className="button button-primary" href={github}>
                  <span>Explore LumaLoop on GitHub</span>
                  <ArrowUpRight />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-main" data-reveal>
            <div className="footer-brand">
              <a className="brand" href="#top" aria-label="LumaLoop, back to top">
                <LogoMark size={34} className="brand-mark" />
                <span className="brand-name">LumaLoop</span>
              </a>
              <p>A little life for your desktop.</p>
              <p className="footer-made">Made by Vibhav Thoota</p>
            </div>
            <nav className="footer-col" aria-label="Footer navigation">
              <span className="footer-heading">Explore</span>
              <a href="#app">The app</a>
              <a href="#install">Install</a>
              <a href="#lock-screen">Lock screen</a>
              <a href="#status">Status</a>
            </nav>
            <div className="footer-col">
              <span className="footer-heading">Project</span>
              <a href={github}>GitHub <ArrowUpRight /></a>
              <a href={`${github}/blob/main/LICENSE`}>MIT License <ArrowUpRight /></a>
              <a href="#top">Back to top ↑</a>
            </div>
          </div>
          <div className="footer-bottom">
            <p>Copyright © 2026 Vibhav Thoota · MIT License</p>
            <p>Lock-screen video preparation adapts <a href="https://github.com/vlzuiev/animated">Animated by Vladyslav Zuiev</a>, used under the MIT License.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
