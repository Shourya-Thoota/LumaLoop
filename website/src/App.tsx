import { useState } from 'react';
import Simulator from './Simulator';

const github = 'https://github.com/Shourya-Thoota/LumaLoop';
const command = 'bash "Build and Open.command"';

function App() {
  const [copyMessage, setCopyMessage] = useState('');

  async function copyCommand() {
    setCopyMessage('');
    try {
      await navigator.clipboard.writeText(command);
      setCopyMessage('Copied');
    } catch {
      setCopyMessage('Could not copy. Select the command and copy it manually.');
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header" id="top">
        <div className="wrap header-inner">
          <a className="wordmark" href="#top"><span aria-hidden="true">◉</span> LumaLoop</a>
          <nav className="navigation" aria-label="Main navigation">
            <a href="#install">Install</a>
            <a href="#lock-screen">Lock Screen</a>
            <a href="#status">Status &amp; Specs</a>
          </nav>
          <a className="nav-github" href={github}>View on GitHub <span aria-hidden="true">↗</span></a>
        </div>
      </header>

      <main id="main" className="min-w-0">
        <section className="hero wrap" aria-labelledby="hero-heading">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" aria-hidden="true" /> A LITTLE MORE LIFE ON YOUR DESKTOP</p>
            <h1 id="hero-heading">Bring your Mac desktop to life with a video of your own<span className="title-period">.</span></h1>
            <p className="hero-description">A small Swift/AppKit menu-bar app for looping local MP4, MOV, or M4V files behind your desktop icons—muted, across connected displays and Spaces.</p>
            <div className="hero-actions">
              <a className="button button-primary" href={github}>View on GitHub <span aria-hidden="true">↗</span></a>
              <a className="button button-link" href="#install">How to install <span aria-hidden="true">↓</span></a>
            </div>
            <p className="status-line">Early Swift/AppKit prototype <span>·</span> Tested on macOS 27.2.1 <span>·</span> Unsigned <span>·</span> MIT License</p>
          </div>
          <div className="hero-demo">
            <div className="demo-label"><span>GET A FEEL FOR IT</span><span>INTERACTIVE PREVIEW ↓</span></div>
            <Simulator />
            <p className="demo-caption"><span>◉</span> A little preview of life on loop.</p>
          </div>
        </section>

        <div className="spec-strip"><div className="wrap spec-strip-inner"><span>MADE FOR MAC</span><span>YOUR OWN VIDEOS</span><span>MP4 / MOV / M4V</span><span>OPEN SOURCE</span></div></div>

        <section className="capabilities section wrap" aria-labelledby="capabilities-heading">
          <div className="section-intro">
            <p className="section-number">01 <span /> THE APP</p>
            <h2 id="capabilities-heading">Your desktop.<br /><em>Your kind of motion.</em></h2>
            <p>Pick a favorite clip and let it become the backdrop to your day. LumaLoop keeps the controls right where you need them.</p>
          </div>
          <div className="feature-list">
            <article className="feature-item"><span className="feature-index">01</span><div><h3>Make a video your wallpaper</h3><p>Loop a local MP4, MOV, or M4V behind your desktop icons, with the audio muted.</p></div><span className="feature-glyph" aria-hidden="true">↻</span></article>
            <article className="feature-item"><span className="feature-index">02</span><div><h3>More room to move</h3><p>Playback runs on connected displays and across macOS desktop Spaces.</p></div><span className="feature-glyph" aria-hidden="true">↗</span></article>
            <article className="feature-item"><span className="feature-index">03</span><div><h3>Right in the menu bar</h3><p>Choose a video, pause or resume, and quit from the ◉ menu.</p></div><span className="feature-glyph" aria-hidden="true">◉</span></article>
            <article className="feature-item"><span className="feature-index">04</span><div><h3>An experimental lock screen</h3><p>Try a video on macOS 26 and 27 through an Apple aerial slot, with backup and restore.</p><a href="#lock-screen">Read the caveats <span aria-hidden="true">↗</span></a></div><span className="feature-glyph" aria-hidden="true">⌁</span></article>
          </div>
        </section>

        <section className="install-section section" id="install" aria-labelledby="install-heading">
          <div className="wrap install-grid">
            <div className="section-intro install-intro">
              <p className="section-number">02 <span /> BUILD &amp; INSTALL</p>
              <h2 id="install-heading">A few steps.<br /><em>Then, make it yours.</em></h2>
              <p>Build LumaLoop on your Mac using the files in the repository. Apple’s Swift toolchain is required.</p>
              <a className="inline-link" href={github}>Open the repository <span aria-hidden="true">↗</span></a>
            </div>
            <div className="install-content">
              <ol className="steps">
                <li><span className="step-number">01</span><div><h3>Get the files</h3><p>On GitHub, choose <strong>Code → Download ZIP</strong> and unzip it, or clone <a href={github}>{github}</a>.</p></div></li>
                <li><span className="step-number">02</span><div><h3>Open Terminal</h3><p>Type <code>cd </code> with a trailing space. Drag the extracted folder into Terminal, then press Return.</p></div></li>
                <li><span className="step-number">03</span><div><h3>Build and open</h3><p>Run this command:</p><div className="command"><code>{command}</code><button type="button" onClick={copyCommand} aria-label="Copy build command">{copyMessage === 'Copied' ? 'Copied' : 'Copy'}</button></div><p className="copy-message" aria-live="polite">{copyMessage}</p></div></li>
                <li><span className="step-number">04</span><div><h3>Choose your video</h3><p>If prompted, install Apple’s Command Line Tools and run the command again. Pick a local video, then use ◉ to control playback.</p></div></li>
              </ol>
              <div className="install-note"><span aria-hidden="true">↳</span><p>The script compiles <strong>Live Wallpaper.app</strong> into <code>~/Applications</code>. Keep your video at its original path and keep the app running. Add it to macOS Login Items if you want it to start automatically.</p></div>
            </div>
          </div>
        </section>

        <section className="lock-section section wrap" id="lock-screen" aria-labelledby="lock-heading">
          <div className="lock-heading">
            <p className="section-number">03 <span /> EXPERIMENTAL</p>
            <h2 id="lock-heading">A little motion<br /><em>on the lock screen.</em></h2>
            <p>On macOS 26 and 27, LumaLoop can try using your video in a downloaded Apple aerial slot. This feature is experimental and still needs on-device verification.</p>
            <span className="version-label">FOR macOS 26 &amp; 27</span>
          </div>
          <div className="lock-details">
            <h3>How it works</h3>
            <ol className="lock-steps">
              <li>In <strong>System Settings → Wallpaper</strong>, download and select an Apple aerial.</li>
              <li>Choose <strong>Set Lock Screen Video…</strong> from the ◉ menu.</li>
              <li>Pick your video, then the matching downloaded UUID <code>.mov</code> aerial. Use Quick Look to identify it.</li>
              <li>Let LumaLoop back up the original aerial and replace the file.</li>
              <li>Lock your Mac with <strong>Control–Command–Q</strong> to check it.</li>
            </ol>
            <div className="caveat"><strong>Before you try it</strong><p>This relies on undocumented macOS wallpaper behavior and restarts wallpaper processes. Your screen saver or system wallpaper may also change, and a macOS update can break the method. On macOS 27, AVFoundation exports HEVC, but temporal-layer compatibility is not guaranteed. Clips may freeze or show black. After unlocking, test a second lock with LumaLoop still running.</p></div>
            <div className="recovery"><strong>Need to undo it?</strong><p>Choose <strong>Restore Lock Screen Video</strong> from ◉. The original backup is kept at <code>~/Library/Application Support/Live Wallpaper/Lock Screen Backups</code>. Restore before choosing another aerial and keep the backup until restoration succeeds. If macOS removes or replaces an aerial, restoration may need manual attention.</p></div>
          </div>
        </section>

        <section className="status-section section" id="status" aria-labelledby="status-heading">
          <div className="wrap status-grid">
            <div><p className="section-number">04 <span /> GOOD TO KNOW</p><h2 id="status-heading">The details,<br /><em>up front.</em></h2></div>
            <div className="status-list">
              <article><span>01 / RESOURCE USE</span><h3>Motion takes a little power.</h3><p>Background video decoding uses memory and power; usage depends on your clip and Mac. LumaLoop does not automatically pause when the desktop is covered or when your Mac is on battery. Check Activity Monitor’s Memory and Energy tabs, or pause or quit from ◉.</p></article>
              <article><span>02 / PROJECT STATUS</span><h3>Small, open, and early.</h3><p>LumaLoop is an early Swift/AppKit prototype, not signed or notarized by Apple. Desktop playback and menu controls were tested on macOS 27.2.1. The updated lock-screen build and restoration still await on-device verification.</p></article>
            </div>
          </div>
        </section>

        <section className="closing wrap"><div><p className="section-number">OPEN SOURCE, MADE FOR MAC</p><h2>Make your desktop<br /><em>feel like yours.</em></h2></div><a className="button button-primary" href={github}>Explore LumaLoop on GitHub <span aria-hidden="true">↗</span></a></section>
      </main>

      <footer className="site-footer"><div className="wrap footer-main"><div><a className="wordmark" href="#top"><span aria-hidden="true">◉</span> LumaLoop</a><p>A little life for your desktop.</p></div><div className="footer-links"><a href={github}>GitHub ↗</a><a href={`${github}/blob/main/LICENSE`}>MIT License ↗</a><a href="#top">Back to top ↑</a></div></div><div className="wrap footer-bottom"><p>Copyright © 2026 Vibhav Thoota · MIT License</p><p>Lock-screen video preparation adapts <a href="https://github.com/vlzuiev/animated">Animated by Vladyslav Zuiev</a>, used under the MIT License.</p></div></footer>
    </>
  );
}

export default App;
