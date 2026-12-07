// Small shared pieces: tape, hand-drawn doodles, icons, theme toggle, copy link.

import { Check, Flame, Heart, Laugh, Link2, Moon, PartyPopper, Sun } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import type { ThemeProps } from '../App';

export const TAPE_COLORS = ['#FFB3D1', '#C7A6FF', '#FFE27A', '#A9D8FF'];

/** A strip of washi tape holding something to the page. Decorative. */
export function Tape({ color = '#C7A6FF', tilt = -3, style }: { color?: string; tilt?: number; style?: CSSProperties }) {
  return <span aria-hidden="true" className="tape" style={{ '--tape': color, '--tape-tilt': `${tilt}deg`, ...style } as CSSProperties} />;
}

/** A wobbly marker underline. */
export function Scribble({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 300 16" preserveAspectRatio="none" className={className} fill="none" stroke="#FF4F9A" strokeWidth="5" strokeLinecap="round">
      <path d="M3 10C38 3 66 14 108 8s78-5 118 0 52-2 71 1" />
      <path d="M40 14c50-4 120-3 190 0" strokeWidth="3" opacity=".7" />
    </svg>
  );
}

/** Hand-drawn arrow, pointing down and to the left. */
export function ArrowDoodle({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 90 60" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M84 8C62 2 30 12 13 46" />
      <path d="M9 27l4 20 18-9" />
    </svg>
  );
}

const iconProps = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function JarIcon({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} {...iconProps}>
      <rect x="7" y="2.5" width="10" height="3.5" rx="1" />
      <path d="M6.500 9.500c0-2 1-3.500 1.500-3.500h8c.5 0 1.500 1.500 1.500 3.500V18a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3z" />
      <path d="M10 12.500h4.500M10 16h3" />
    </svg>
  );
}

/**
 * Reactions travel between browsers as their emoji, but are drawn as icons so
 * they match the rest of the page. `filled` is the sticker version that floats
 * over a video.
 */
export function ReactionIcon({ emoji, size = 22, filled = false }: { emoji: string; size?: number; filled?: boolean }) {
  // Outline icons take the button's text colour; the floating stickers are always plum-on-colour.
  const common = { size, 'aria-hidden': true, strokeWidth: 2, ...(filled ? { color: '#3B1F3F' } : {}) } as const;
  switch (emoji) {
    case '💖':
      return <Heart {...common} fill={filled ? '#FF4F9A' : 'none'} />;
    case '👏':
      return <PartyPopper {...common} fill={filled ? '#C7A6FF' : 'none'} />;
    case '😂':
      return <Laugh {...common} fill={filled ? '#FFE27A' : 'none'} />;
    default:
      return <Flame {...common} fill={filled ? '#FF8A5C' : 'none'} />;
  }
}

export function ThemeToggle({ dark, toggleDark }: ThemeProps) {
  return (
    <button
      type="button"
      className="btn btn-icon"
      onClick={toggleDark}
      aria-pressed={dark}
      aria-label="Night-in mode"
      title={dark ? 'Switch to day mode' : 'Switch to night-in mode'}
    >
      {dark ? <Sun size={21} aria-hidden="true" /> : <Moon size={21} aria-hidden="true" />}
    </button>
  );
}

export function CopyLink({ room }: { room: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const link = `${location.origin}/r/${room}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard can be blocked; a prompt still lets them copy by hand.
      window.prompt('Copy this link for the group chat:', link);
    }
  };
  return (
    <button type="button" className="btn" onClick={copy}>
      {copied ? <Check size={19} aria-hidden="true" /> : <Link2 size={19} aria-hidden="true" />}
      <span aria-live="polite">{copied ? 'Copied! Go spam the chat' : 'Send to the group chat'}</span>
    </button>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return <span className={`logo ${className}`}>the pod</span>;
}
