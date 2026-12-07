import { Hand, LogOut, Mic, MicOff, Sparkles, Video, VideoOff, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Go, ThemeProps } from '../App';
import { CopyLink, JarIcon, Logo, ReactionIcon, ThemeToggle } from '../components/Bits';
import EffectsPanel from '../components/EffectsPanel';
import Tile, { type FloatingReaction } from '../components/Tile';
import { useSpeaking } from '../lib/audio';
import { confetti } from '../lib/confetti';
import { randomTopic, REACTIONS } from '../lib/content';
import { Mesh, type MeshStatus } from '../lib/mesh';
import { downloadBlob, PodRecorder } from '../lib/recorder';
import type { Media } from './RoomFlow';

interface Peer {
  id: string;
  name: string;
  stream?: MediaStream;
  /** Bumped whenever a track arrives so hooks notice the same stream object changed. */
  rev: number;
  mic: boolean;
  cam: boolean;
  hand: boolean;
  rec: boolean;
}

const newPeer = (id: string, name: string): Peer => ({ id, name, rev: 0, mic: true, cam: true, hand: false, rec: false });
const ALLOWED_REACTIONS: readonly string[] = REACTIONS.map((r) => r.emoji);
const SELF = 'self';
let floatSeq = 0;

interface Props extends ThemeProps {
  room: string;
  name: string;
  media: Media;
  go: Go;
}

export default function Room({ room, name, media, go, ...theme }: Props) {
  const { pipe, mic, setMic, cam, setCam, settings, setSettings, fxStatus } = media;

  const [status, setStatus] = useState<MeshStatus>('connecting');
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [hand, setHand] = useState(false);
  const [rec, setRec] = useState(false);
  const [floats, setFloats] = useState<FloatingReaction[]>([]);
  const [topic, setTopic] = useState<{ text: string; by: string } | null>(null);
  const [toast, setToast] = useState('');
  const [fxOpen, setFxOpen] = useState(false);

  const mesh = useRef<Mesh | null>(null);
  const recorder = useRef<PodRecorder | null>(null);
  const videos = useRef(new Map<string, HTMLVideoElement>());
  const toastTimer = useRef(0);
  const fxButton = useRef<HTMLButtonElement>(null);

  // Latest values for callbacks that are created once (mesh handlers, recorder).
  const mine = useRef({ mic, cam, hand, rec });
  mine.current = { mic, cam, hand, rec };
  // Peers live in a ref that is updated synchronously (state mirrors it for
  // rendering), so a message arriving right after someone joins, before React
  // has re-rendered, still finds them.
  const peersRef = useRef(peers);
  const updatePeers = useCallback((fn: (p: Record<string, Peer>) => Record<string, Peer>) => {
    peersRef.current = fn(peersRef.current);
    setPeers(peersRef.current);
  }, []);

  const say = useCallback((text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 4000);
  }, []);

  const addFloat = useCallback((tile: string, emoji: string) => {
    const key = ++floatSeq;
    setFloats((f) => [...f.slice(-24), { key, tile, emoji, x: 12 + Math.random() * 70 }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.key !== key)), 2400);
  }, []);

  // ---- connect to the room ----
  useEffect(() => {
    const m = new Mesh(room, name, pipe.stream, {
      onStatus: setStatus,
      onWelcome: (_id, list) => updatePeers(() => Object.fromEntries(list.map((p) => [p.id, newPeer(p.id, p.name)]))),
      onJoined: (id, peerName) => {
        updatePeers((p) => ({ ...p, [id]: newPeer(id, peerName) }));
        // Catch the newcomer up on where things stand.
        m.send({ k: 'state', ...mine.current }, id);
        confetti();
        say(`${peerName} just pulled up 💖`);
      },
      onLeft: (id) => {
        const gone = peersRef.current[id];
        if (gone) say(`${gone.name} headed out. Catch them later!`);
        videos.current.delete(id);
        updatePeers(({ [id]: _removed, ...rest }) => rest);
      },
      onStream: (id, stream) => updatePeers((p) => (p[id] ? { ...p, [id]: { ...p[id], stream, rev: p[id].rev + 1 } } : p)),
      onMessage: (from, d) => {
        const peer = peersRef.current[from];
        if (!peer) return;
        if (d.k === 'state') {
          const next = { mic: d.mic === true, cam: d.cam === true, hand: d.hand === true, rec: d.rec === true };
          if (next.hand && !peer.hand) say(`${peer.name} raised a hand ✋`);
          if (next.rec && !peer.rec) {
            confetti();
            say(`${peer.name} hit record. We're on air!`);
          }
          updatePeers((p) => (p[from] ? { ...p, [from]: { ...p[from], ...next } } : p));
        } else if (d.k === 'react' && typeof d.e === 'string' && ALLOWED_REACTIONS.includes(d.e)) {
          addFloat(from, d.e);
        } else if (d.k === 'topic' && typeof d.text === 'string') {
          setTopic({ text: d.text.slice(0, 200), by: peer.name });
        }
      },
    });
    mesh.current = m;
    m.connect();
    return () => {
      m.close();
      mesh.current = null;
    };
  }, [room, name, pipe, say, addFloat, updatePeers]);

  // Tell the room whenever my own state changes (and once on arrival).
  useEffect(() => {
    if (status === 'open') mesh.current?.send({ k: 'state', mic, cam, hand, rec });
  }, [status, mic, cam, hand, rec]);

  // ---- tiles ----
  const peerList = Object.values(peers);
  const tiles = [
    { id: SELF, name, stream: pipe.stream as MediaStream | undefined, mic, cam, hand, self: true },
    ...peerList.map((p) => ({ ...p, self: false })),
  ];
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;
  const speaking = useSpeaking(tiles);

  const n = tiles.length;
  const cols = n === 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const onAir = rec || peerList.some((p) => p.rec);

  // ---- recording ----
  const saveRecording = useCallback(
    async (r: PodRecorder) => {
      const blob = await r.stop();
      if (blob.size > 0) downloadBlob(blob, `the-pod-${room}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`);
    },
    [room],
  );

  const toggleRec = async () => {
    if (recorder.current) {
      const r = recorder.current;
      recorder.current = null;
      setRec(false);
      await saveRecording(r);
      say('That was gold. Your recording is in your downloads.');
      return;
    }
    try {
      recorder.current = new PodRecorder(
        () => tilesRef.current.map((t) => ({ video: videos.current.get(t.id) ?? null, name: t.name, camOn: t.cam })),
        () => tilesRef.current.flatMap((t) => (t.stream ? [t.stream] : [])),
      );
      setRec(true);
      confetti();
      say("You're on air! Everyone can see you're recording.");
    } catch (err) {
      console.warn('[pod] recording unavailable', err);
      say("Recording's being shy in this browser. Try Chrome or Edge?");
    }
  };

  // If the room connection drops mid-recording, save what we have right away
  // rather than risk losing it to a reload.
  useEffect(() => {
    if ((status === 'closed' || status === 'full') && recorder.current) {
      const r = recorder.current;
      recorder.current = null;
      setRec(false);
      void saveRecording(r);
    }
  }, [status, saveRecording]);

  // Leaving mid-recording still saves what was captured.
  useEffect(
    () => () => {
      if (recorder.current) void saveRecording(recorder.current);
      clearTimeout(toastTimer.current);
    },
    [saveRecording],
  );

  // ---- controls ----
  const react = (emoji: string) => {
    addFloat(SELF, emoji);
    mesh.current?.send({ k: 'react', e: emoji });
  };

  const pullTopic = () => {
    const text = randomTopic(topic?.text);
    setTopic({ text, by: 'you' });
    mesh.current?.send({ k: 'topic', text });
  };

  const closeFx = useCallback(() => {
    setFxOpen(false);
    fxButton.current?.focus();
  }, []);

  useEffect(() => {
    if (!fxOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeFx();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [fxOpen, closeFx]);

  if (status === 'full' || status === 'closed') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-6 px-6 text-center">
        <Logo className="text-4xl" />
        <div role="alert">
          <h1 className="text-5xl">{status === 'full' ? "This pod's packed! Every seat is taken." : 'Oops, we lost the room for a sec.'}</h1>
        </div>
        <p className="text-ink-soft">
          {status === 'full' ? 'Ask the girlies to start a second room, or try again in a bit.' : 'Your wifi might be napping. Want to hop back in?'}
        </p>
        <div className="flex gap-3">
          {status === 'closed' && (
            <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
              Hop back in
            </button>
          )}
          <button type="button" className="btn" onClick={() => go('/')}>
            Back home
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-4">
          <Logo className="text-3xl" />
          <h1 className="hand text-2xl text-ink-soft">{room}</h1>
          {onAir && (
            <span className="on-air" role="status">
              <i aria-hidden="true" />
              On air
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <CopyLink room={room} />
          <ThemeToggle {...theme} />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-4 pt-5 sm:px-10">
        {topic && (
          <div className="slip pop-in z-10 mx-auto mb-7 flex w-full max-w-xl items-start gap-3" role="status">
            <span className="mt-1.5">
              <JarIcon size={26} />
            </span>
            <div className="flex-1">
              <p className="hand text-[1.7rem]">{topic.text}</p>
              <p className="mt-1 text-sm font-bold" style={{ color: '#6B4A70' }}>
                pulled from the topic jar by {topic.by}
              </p>
            </div>
            <button type="button" className="btn btn-paper btn-icon !min-h-9 !w-9" aria-label="Put the topic back" onClick={() => setTopic(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="tiles" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
          {tiles.map((t, i) => (
            <Tile
              key={t.id}
              name={t.name}
              stream={t.stream}
              self={t.self}
              mic={t.mic}
              cam={t.cam}
              hand={t.hand}
              speaking={speaking.has(t.id) && t.mic}
              index={i}
              floats={floats.filter((f) => f.tile === t.id)}
              videoRef={(el) => {
                if (el) videos.current.set(t.id, el);
              }}
            />
          ))}
        </div>

        {n === 1 && (
          <p className="hand mt-6 text-center text-2xl text-ink-soft" role="status">
            {status === 'connecting' ? 'Saving you a seat...' : 'Saving seats for your girlies. Send the link to the group chat!'}
          </p>
        )}
      </main>

      <div aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center px-4">
        {toast && <p className="washi pop-in">{toast}</p>}
      </div>

      <footer className="px-4 pb-5 pt-1">
        <div className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-3" role="group" aria-label="Call controls">
          <button
            type="button"
            className={`btn btn-icon ${mic ? '' : 'btn-off'}`}
            disabled={!pipe.hasMic}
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
            disabled={!pipe.hasCam}
            aria-label="Camera"
            aria-pressed={cam}
            title={cam ? 'Turn camera off' : 'Turn camera on'}
            onClick={() => setCam(!cam)}
          >
            {cam ? <Video size={21} aria-hidden="true" /> : <VideoOff size={21} aria-hidden="true" />}
          </button>
          <button
            ref={fxButton}
            type="button"
            className="btn btn-icon"
            aria-label="Effects: backgrounds, emoji covers and glow-up"
            aria-expanded={fxOpen}
            title="Get cute"
            onClick={() => setFxOpen((o) => !o)}
          >
            <Sparkles size={21} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Raise hand"
            aria-pressed={hand}
            title={hand ? 'Lower hand' : 'Raise hand'}
            onClick={() => setHand(!hand)}
          >
            <Hand size={21} aria-hidden="true" />
          </button>

          <div className="flex gap-1.5 sm:mx-4" role="group" aria-label="Reactions">
            {REACTIONS.map((r) => (
              <button key={r.emoji} type="button" className="btn btn-icon" aria-label={`Send ${r.label} reaction`} title={r.label} onClick={() => react(r.emoji)}>
                <ReactionIcon emoji={r.emoji} />
              </button>
            ))}
          </div>

          <button type="button" className="btn" onClick={pullTopic}>
            <JarIcon size={20} />
            Topic jar
          </button>
          <button type="button" className={`btn ${rec ? 'btn-off' : ''}`} onClick={toggleRec}>
            <span aria-hidden="true" className="inline-block h-3 w-3 rounded-full" style={{ background: rec ? '#FF4F9A' : '#D81B6A' }} />
            {rec ? 'Stop recording' : 'Go on air'}
          </button>
          <button type="button" className="btn btn-off" onClick={() => go('/', { bye: true })}>
            <LogOut size={19} aria-hidden="true" />
            Catch you later
          </button>
        </div>
      </footer>

      {fxOpen && (
        <aside role="dialog" aria-labelledby="room-fx-title" className="sheet pop-in absolute bottom-24 right-4 top-20 z-30 flex w-[min(390px,calc(100vw-2rem))] flex-col p-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="room-fx-title" className="text-3xl">
              Get cute
            </h2>
            <button type="button" className="btn btn-icon" aria-label="Close effects" autoFocus onClick={closeFx}>
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-2">
            <EffectsPanel pipe={pipe} settings={settings} onChange={setSettings} status={fxStatus} />
          </div>
        </aside>
      )}
    </div>
  );
}
