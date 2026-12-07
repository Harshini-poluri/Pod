import { useEffect, useState } from 'react';

let ctx: AudioContext | null = null;

/** One shared AudioContext for speaker detection and the recording mix. */
export function audioCtx(): AudioContext {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const SPEAK_LEVEL = 0.035;
const HOLD_MS = 500;

/**
 * Returns the ids of whoever is talking right now, for the pulsing ring.
 * Polls at ~7Hz and only re-renders when the set of speakers changes.
 */
export function useSpeaking(entries: { id: string; stream?: MediaStream }[]): ReadonlySet<string> {
  const [speaking, setSpeaking] = useState<ReadonlySet<string>>(new Set());
  // Rebuild the analysers only when a stream's audio actually changes.
  const signature = entries
    .map((e) => `${e.id}:${e.stream?.getAudioTracks().map((t) => t.id).join(',') ?? ''}`)
    .join('|');

  useEffect(() => {
    const ac = audioCtx();
    const taps = entries
      .filter((e) => e.stream && e.stream.getAudioTracks().length > 0)
      .map((e) => {
        const source = ac.createMediaStreamSource(e.stream!);
        const analyser = ac.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        return { id: e.id, source, analyser, last: 0 };
      });
    const buf = new Uint8Array(512);
    let current = '';

    const timer = window.setInterval(() => {
      const now = performance.now();
      const on: string[] = [];
      for (const tap of taps) {
        tap.analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const x = (buf[i] - 128) / 128;
          sum += x * x;
        }
        if (Math.sqrt(sum / buf.length) > SPEAK_LEVEL) tap.last = now;
        if (now - tap.last < HOLD_MS) on.push(tap.id);
      }
      const key = on.join('|');
      if (key !== current) {
        current = key;
        setSpeaking(new Set(on));
      }
    }, 140);

    return () => {
      clearInterval(timer);
      for (const tap of taps) tap.source.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return speaking;
}
