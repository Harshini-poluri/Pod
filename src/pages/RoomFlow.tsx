// Owns the camera/effects pipeline for one room visit, so the look you pick
// on the join screen is exactly what you walk into the room with.

import { Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { Go, ThemeProps } from '../App';
import { CopyLink, Logo, Scribble, Tape, ThemeToggle } from '../components/Bits';
import EffectsPanel from '../components/EffectsPanel';
import Tile from '../components/Tile';
import { DEFAULT_EFFECTS, EffectsPipeline, friendlyMediaError, type EffectSettings, type FxStatus } from '../lib/effects';
import Room from './Room';

export interface Media {
  pipe: EffectsPipeline;
  settings: EffectSettings;
  setSettings: (s: EffectSettings) => void;
  fxStatus: FxStatus;
  mic: boolean;
  setMic: (on: boolean) => void;
  cam: boolean;
  setCam: (on: boolean) => void;
}

const savedName = () => {
  try {
    return localStorage.getItem('pod:name') ?? '';
  } catch {
    return '';
  }
};

export default function RoomFlow({ room, go, ...theme }: { room: string; go: Go } & ThemeProps) {
  const [pipe, setPipe] = useState<EffectsPipeline | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [settings, setSettings] = useState(DEFAULT_EFFECTS);
  const [fxStatus, setFxStatus] = useState<FxStatus>('idle');
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [name, setName] = useState(savedName);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let mine: EffectsPipeline | null = null;
    setError('');
    EffectsPipeline.create().then(
      (p) => {
        if (cancelled) return p.destroy();
        mine = p;
        p.onStatus(setFxStatus);
        setMic(p.hasMic);
        setCam(p.hasCam);
        setPipe(p);
      },
      (err) => !cancelled && setError(friendlyMediaError(err)),
    );
    return () => {
      cancelled = true;
      mine?.destroy();
      setPipe(null);
    };
  }, [attempt]);

  useEffect(() => pipe?.setSettings(settings), [pipe, settings]);
  useEffect(() => pipe?.setMic(mic), [pipe, mic]);
  useEffect(() => pipe?.setCam(cam), [pipe, cam]);

  const displayName = name.trim() || 'Mystery bestie';

  if (pipe && joined) {
    const media: Media = { pipe, settings, setSettings, fxStatus, mic, setMic, cam, setCam };
    return <Room room={room} name={displayName} media={media} go={go} {...theme} />;
  }

  const join = (e: FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem('pod:name', name.trim());
    } catch {
      /* fine, we just won't remember it */
    }
    setJoined(true);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-3 py-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            go('/');
          }}
          aria-label="the pod, back to home"
        >
          <Logo className="text-4xl" />
        </a>
        <div className="flex items-center gap-3">
          <CopyLink room={room} />
          <ThemeToggle {...theme} />
        </div>
      </header>

      <main className="grid flex-1 items-start gap-x-14 gap-y-12 pb-14 lg:grid-cols-[1.15fr_1fr]">
        <form onSubmit={join} className="flex flex-col gap-8">
          <div>
            <h1 className="text-[clamp(2.3rem,4.6vw,3.5rem)]">Get cute, then join</h1>
            <p className="hand mt-2 text-2xl text-ink-soft">room: {room}</p>
          </div>

          {pipe ? (
            <Tile
              name={displayName}
              stream={pipe.stream}
              self
              mic={mic}
              cam={cam}
              index={0}
              caption={
                // Your name goes where you'd write on a polaroid.
                <>
                  <label htmlFor="name" className="sr-only">
                    Your name
                  </label>
                  <input
                    id="name"
                    className="caption-input"
                    maxLength={24}
                    placeholder="write your name here"
                    autoComplete="nickname"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </>
              }
            />
          ) : (
            <figure className="polaroid" style={{ '--tilt': '-1.1deg' } as CSSProperties}>
              <Tape color="#FFB3D1" />
              <div className="photo grid place-items-center p-6 text-center" style={{ color: '#FFEAF3' }}>
                {error ? (
                  <div role="alert" className="flex flex-col items-center gap-4">
                    <p className="hand text-3xl">{error}</p>
                    <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>
                      Try again
                    </button>
                  </div>
                ) : (
                  <p role="status" className="hand text-3xl">
                    Saving you a seat...
                  </p>
                )}
              </div>
              <figcaption aria-hidden="true">&nbsp;</figcaption>
            </figure>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={`btn btn-icon ${mic ? '' : 'btn-off'}`}
              disabled={!pipe?.hasMic}
              aria-label="Microphone"
              aria-pressed={mic}
              title={mic ? 'Mute mic' : 'Unmute mic'}
              onClick={() => setMic(!mic)}
            >
              {mic ? <Mic size={21} aria-hidden="true" /> : <MicOff size={21} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className={`btn btn-icon ${cam ? '' : 'btn-off'}`}
              disabled={!pipe?.hasCam}
              aria-label="Camera"
              aria-pressed={cam}
              title={cam ? 'Turn camera off' : 'Turn camera on'}
              onClick={() => setCam(!cam)}
            >
              {cam ? <Video size={21} aria-hidden="true" /> : <VideoOff size={21} aria-hidden="true" />}
            </button>
            <button type="submit" className="btn btn-primary btn-big ml-auto" disabled={!pipe}>
              Join the pod
            </button>
          </div>
        </form>

        <section aria-labelledby="fx-title" className="lg:pt-2">
          <h2 id="fx-title" className="text-3xl">
            Pick your look
          </h2>
          <Scribble className="mb-3 mt-1 h-3 w-44" />
          {pipe ? (
            <EffectsPanel pipe={pipe} settings={settings} onChange={setSettings} status={fxStatus} />
          ) : (
            <p className="hand text-2xl text-ink-soft">Looks unlock once your camera says hi.</p>
          )}
        </section>
      </main>
    </div>
  );
}
