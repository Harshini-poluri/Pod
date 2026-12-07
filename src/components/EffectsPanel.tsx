import { Upload } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { PRESETS, presetCanvas, thumbnail, uploadToCanvas } from '../lib/backgrounds';
import { FACE_EMOJI } from '../lib/content';
import type { EffectSettings, EffectsPipeline, FxStatus } from '../lib/effects';

/**
 * Arrow keys move between options and select them, as a radio group promises.
 * Paired with tabIndex on each option so the group is a single Tab stop.
 */
function onRadioKeys(e: KeyboardEvent<HTMLDivElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const at = radios.indexOf(document.activeElement as HTMLButtonElement);
  if (at < 0) return;
  e.preventDefault();
  const next = radios[(at + step + radios.length) % radios.length];
  next.focus();
  next.click();
}

const tab = (checked: boolean) => (checked ? 0 : -1);

interface Props {
  pipe: EffectsPipeline;
  settings: EffectSettings;
  onChange: (next: EffectSettings) => void;
  status: FxStatus;
}

export default function EffectsPanel({ pipe, settings, onChange, status }: Props) {
  const thumbs = useMemo(() => PRESETS.map((p) => ({ ...p, url: thumbnail(presetCanvas(p.id)!) })), []);
  const [uploadThumb, setUploadThumb] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const file = useRef<HTMLInputElement>(null);

  const setBg = (bg: string) => onChange({ ...settings, bg });

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setUploadError('');
    try {
      if (!f.type.startsWith('image/')) throw new Error('not an image');
      const canvas = await uploadToCanvas(f);
      pipe.setUpload(canvas);
      setUploadThumb(thumbnail(canvas));
      setBg('upload');
    } catch {
      setUploadError("That file didn't want to be a background. Try a JPG or PNG?");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="min-h-5 text-sm font-bold text-ink-soft" role="status">
        {status === 'loading' && 'Warming up the glam...'}
        {status === 'error' && "Effects are being shy on this device. You're still cute without them."}
      </p>

      <section>
        <h3 className="hand-title mb-2" id="fx-bg">
          Background
        </h3>
        <div role="radiogroup" aria-labelledby="fx-bg" onKeyDown={onRadioKeys} className="grid grid-cols-3 gap-3">
          <button type="button" role="radio" aria-checked={settings.bg === 'none'} tabIndex={tab(settings.bg === 'none')} className="swatch" onClick={() => setBg('none')}>
            None
          </button>
          <button type="button" role="radio" aria-checked={settings.bg === 'blur'} tabIndex={tab(settings.bg === 'blur')} className="swatch" onClick={() => setBg('blur')}>
            Blur
          </button>
          {thumbs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={settings.bg === t.id} tabIndex={tab(settings.bg === t.id)}
              aria-label={t.label}
              title={t.label}
              className="swatch"
              style={{ backgroundImage: `url(${t.url})` }}
              onClick={() => setBg(t.id)}
            />
          ))}
          {uploadThumb && (
            <button
              type="button"
              role="radio"
              aria-checked={settings.bg === 'upload'} tabIndex={tab(settings.bg === 'upload')}
              aria-label="Your uploaded background"
              title="Your upload"
              className="swatch"
              style={{ backgroundImage: `url(${uploadThumb})` }}
              onClick={() => setBg('upload')}
            />
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn mt-4" onClick={() => file.current?.click()}>
          <Upload size={18} aria-hidden="true" />
          Upload your own
        </button>
        {uploadError && (
          <p role="alert" className="mt-2 text-sm font-bold text-accent">
            {uploadError}
          </p>
        )}
      </section>

      <section>
        <h3 className="hand-title mb-2" id="fx-emoji">
          Emoji face cover
        </h3>
        <div role="radiogroup" aria-labelledby="fx-emoji" onKeyDown={onRadioKeys} className="sticker-sheet grid grid-cols-5 gap-2">
          <button
            type="button"
            role="radio"
            aria-checked={settings.emoji === null} tabIndex={tab(settings.emoji === null)}
            className="emoji-pick hand !text-base"
            onClick={() => onChange({ ...settings, emoji: null })}
          >
            none
          </button>
          {FACE_EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={settings.emoji === e} tabIndex={tab(settings.emoji === e)}
              aria-label={`Cover face with ${e}`}
              className="emoji-pick"
              onClick={() => onChange({ ...settings, emoji: e })}
            >
              {e}
            </button>
          ))}
        </div>
      </section>

      <section className="flex items-center justify-between gap-4">
        <div>
          <h3 className="hand-title" id="fx-glow">
            Glow-up
          </h3>
          <p className="text-sm text-ink-soft">A little smoothing and a warm tint, just on you.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.glow}
          aria-labelledby="fx-glow"
          className="switch"
          onClick={() => onChange({ ...settings, glow: !settings.glow })}
        />
      </section>
    </div>
  );
}
