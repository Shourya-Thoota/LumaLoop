import { useId } from 'react';

/** The LumaLoop mark: a light core circling on an orbit, on a deep indigo tile. */
export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const tile = `ll-tile-${uid}`;
  const orbit = `ll-orbit-${uid}`;
  const core = `ll-core-${uid}`;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', flex: '0 0 auto' }}
    >
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#221a5c" />
          <stop offset=".55" stopColor="#120f2d" />
          <stop offset="1" stopColor="#090a12" />
        </linearGradient>
        <linearGradient id={orbit} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b7cff" />
          <stop offset=".5" stopColor="#ff5c8a" />
          <stop offset="1" stopColor="#ffb454" />
        </linearGradient>
        <radialGradient id={core} cx=".35" cy=".3" r=".85">
          <stop offset="0" stopColor="#fff8ea" />
          <stop offset=".5" stopColor="#ffd28c" />
          <stop offset="1" stopColor="#ff7a6b" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill={`url(#${tile})`} />
      <rect x=".75" y=".75" width="62.5" height="62.5" rx="16.25" stroke="rgba(255,255,255,.16)" strokeWidth="1.5" />
      <g transform="rotate(-24 32 32)">
        <ellipse cx="32" cy="32" rx="20.5" ry="12" stroke={`url(#${orbit})`} strokeWidth="4.6" />
        <circle cx="32" cy="32" r="7" fill={`url(#${core})`} />
        <circle cx="50.6" cy="32" r="3.3" fill="#ffd9a0" />
      </g>
    </svg>
  );
}

/** The VibhavGPT partner mark used on sign-in controls. */
export function VibhavGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" style={{ display: 'block', flex: '0 0 auto' }}>
      <path d="M3.5 5.5 12 20l8.5-14.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="5.2" r="2.2" fill="currentColor" />
    </svg>
  );
}
