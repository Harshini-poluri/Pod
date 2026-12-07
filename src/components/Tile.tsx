import { Hand, MicOff } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { ReactionIcon, Tape, TAPE_COLORS } from './Bits';

// Nobody tapes photos up perfectly straight.
const TILTS = [-1.1, 0.8, -0.5, 1.3, 0.4, -1.4, 1, -0.7];

export interface FloatingReaction {
  key: number;
  tile: string;
  emoji: string;
  /** Horizontal position, percent of tile width. */
  x: number;
}

interface TileProps {
  name: string;
  stream?: MediaStream;
  self?: boolean;
  mic: boolean;
  cam: boolean;
  hand?: boolean;
  speaking?: boolean;
  index: number;
  floats?: FloatingReaction[];
  /** Replaces the handwritten name (the join screen puts the name field here). */
  caption?: ReactNode;
  /** Lets the recorder reach the element to draw it into the combined video. */
  videoRef?: (el: HTMLVideoElement | null) => void;
}

/** A video tile, as a polaroid taped to the page with the name written underneath. */
export default function Tile(props: TileProps) {
  const { name, stream, self, mic, cam, hand, speaking, index, floats = [], caption, videoRef } = props;
  const el = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = el.current;
    if (!v) return;
    if (v.srcObject !== (stream ?? null)) v.srcObject = stream ?? null;
    if (stream) void v.play().catch(() => {});
  }, [stream]);

  return (
    <figure className={`polaroid ${speaking ? 'is-speaking' : ''}`} style={{ '--tilt': `${TILTS[index % TILTS.length]}deg` } as CSSProperties}>
      <Tape color={TAPE_COLORS[index % TAPE_COLORS.length]} tilt={index % 2 ? 4 : -3} />
      <div className="photo">
        {/* Your own tile is mirrored (like a mirror) and muted (no echo); others see you unmirrored. */}
        <video
          ref={(node) => {
            el.current = node;
            videoRef?.(node);
          }}
          autoPlay
          playsInline
          muted={self}
          className={self ? 'mirror' : ''}
          aria-label={`${name}'s video`}
        />
        {!cam && (
          <div className="photo-off">
            <span aria-hidden="true">{(name.trim()[0] ?? '?').toUpperCase()}</span>
          </div>
        )}
        {floats.map((f) => (
          <span key={f.key} className="react-float" style={{ left: `${f.x}%` }} aria-hidden="true">
            <ReactionIcon emoji={f.emoji} size={46} filled />
          </span>
        ))}
        {hand && (
          <span className="hand-badge" role="img" aria-label={`${name} raised a hand`}>
            <Hand size={22} aria-hidden="true" />
          </span>
        )}
      </div>
      <figcaption>
        {caption ?? (
          <span>
            {name}
            {self ? ' (you)' : ''}
          </span>
        )}
        {!mic && <MicOff size={17} role="img" aria-label="muted" style={{ flex: 'none' }} />}
      </figcaption>
    </figure>
  );
}
