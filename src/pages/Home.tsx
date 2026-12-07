import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import type { Go, ThemeProps } from '../App';
import { ArrowDoodle, Logo, Scribble, Tape, ThemeToggle } from '../components/Bits';
import { presetCanvas, thumbnail } from '../lib/backgrounds';
import { cuteRoomName, parseRoomInput } from '../lib/content';

// The pile of photos on the home page shows the real backgrounds you can pick.
const PILE = [
  { bg: 'bedroom', note: 'sunday spill sesh', tilt: -6, tape: '#FFB3D1', pos: 'left-0 top-2 w-[56%]' },
  { bg: 'diner', note: 'ep. 4, the diner one', tilt: 5, tape: '#A9D8FF', pos: 'right-0 top-[8.5rem] w-[54%]' },
  { bg: 'sunset', note: 'golden hour gossip', tilt: -2, tape: '#C7A6FF', pos: 'left-[2%] top-[15.5rem] w-[52%]' },
];

export default function Home({ go, bye, ...theme }: { go: Go; bye: boolean } & ThemeProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const photos = useMemo(() => PILE.map((p) => ({ ...p, url: thumbnail(presetCanvas(p.bg)!) })), []);

  const join = (e: FormEvent) => {
    e.preventDefault();
    const room = parseRoomInput(code);
    if (room) go(`/r/${room}`);
    else setError("That doesn't look like a room name. Try pasting the whole link?");
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-6 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Logo className="text-4xl" />
        <ThemeToggle {...theme} />
      </header>

      <main className="grid flex-1 items-center gap-x-10 gap-y-14 pb-16 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          {bye && (
            <p role="status" className="washi pop-in mb-8 inline-block">
              Catch you later!
            </p>
          )}
          <h1 className="text-[clamp(3.4rem,9vw,6.75rem)] leading-[0.92]">
            Pull up,
            <br />
            girlies.
          </h1>
          <Scribble className="mt-1 h-4 w-[min(22rem,80%)]" />
          <p className="hand mt-5 text-[2.1rem]">Your podcast room is ready.</p>
          <p className="mt-3 max-w-md text-lg text-ink-soft">
            Cute backgrounds, emoji face covers, and a topic jar for when the convo stalls.
          </p>

          <div className="mt-9 flex items-start gap-3">
            <button type="button" className="btn btn-primary btn-big" onClick={() => go(`/r/${cuteRoomName()}`)}>
              Start the pod
            </button>
            <div aria-hidden="true" className="hand -mt-7 flex items-start text-xl text-ink-soft max-sm:hidden">
              <ArrowDoodle className="mt-5 h-12 w-16" />
              <span className="-ml-1 rotate-[-4deg]">makes you a room</span>
            </div>
          </div>

          <form onSubmit={join} className="note mt-12 w-full max-w-sm" noValidate>
            <Tape color="#FFB3D1" tilt={-4} />
            <label htmlFor="room-code" className="hand block text-[1.45rem]">
              Got an invite? Drop the room name
            </label>
            <div className="mt-2 flex items-end gap-3">
              <input
                id="room-code"
                className="note-input"
                placeholder="pink-latte-club"
                value={code}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'room-code-error' : undefined}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError('');
                }}
              />
              <button type="submit" className="btn btn-paper">
                Pull up
              </button>
            </div>
            {error && (
              <p id="room-code-error" role="alert" className="mt-3 text-sm font-bold">
                {error}
              </p>
            )}
          </form>
        </div>

        <div aria-hidden="true" className="relative mx-auto h-[31rem] w-full max-w-md max-lg:hidden">
          {photos.map((p, i) => (
            <figure key={p.bg} className={`polaroid drop absolute ${p.pos}`} style={{ '--tilt': `${p.tilt}deg`, '--delay': `${0.12 + i * 0.14}s` } as CSSProperties}>
              <Tape color={p.tape} tilt={i % 2 ? 5 : -4} />
              <div className="photo">
                <img src={p.url} alt="" className="h-full w-full object-cover" />
              </div>
              <figcaption>{p.note}</figcaption>
            </figure>
          ))}
        </div>
      </main>
    </div>
  );
}
