import { Pipette, X } from 'lucide-react';
import { Slider as RSlider } from 'radix-ui';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { cx } from '../lib/format';
import { countFrom, evaluate } from './evaluate';
import { Popover, Tip } from './overlay';
import css from './inputs.module.css';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Label on the left, control on the right. Double-clicking the label resets the value. */
export function Row({ label, title, changed, onReset, children }: { label: string; title?: string; changed?: boolean; onReset?: () => void; children: ReactNode }) {
  return (
    <div className={cx(css.row, changed && css.changed)}>
      <span className={css.label} title={title ?? (onReset ? `${label} (double-click to reset)` : label)} onDoubleClick={onReset}>
        {label}
      </span>
      <div className={css.control}>{children}</div>
    </div>
  );
}

export interface NumberFieldProps {
  value: number | null;
  onChange: (value: number) => void;
  /** Called when a drag or typing ends, to close the undo step. */
  onDone?: () => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  digits?: number;
  unit?: string;
  prefix?: ReactNode;
  /** Shown value = stored value x scale; 100 turns 0..1 into percent. */
  scale?: number;
  fixed?: boolean;
  /** Stands in a line of text, and shows its frame only when somebody is at it. */
  inline?: boolean;
  disabled?: boolean;
  /** Shown when several clips disagree. */
  placeholder?: string;
}

/** Type, use the arrow keys, or drag sideways. Shift is ten times faster, Alt ten times finer. Simple sums like 1080/2 work. */
export function NumberField({ value, onChange, onDone, label, min = -Infinity, max = Infinity, step = 1, digits, unit, prefix, scale = 1, fixed, inline, disabled, placeholder = '–' }: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const places = digits ?? Math.max(0, Math.min(4, -Math.floor(Math.log10(step * scale) + 1e-9)));
  const shown = value === null ? '' : String(Number((value * scale).toFixed(places)));

  const emit = (next: number) => onChange(clamp(Math.round(next / step) * step, min, max));
  const commit = () => {
    if (draft === null) return;
    // The text is rounded. Leaving it alone must not round the value too.
    const parsed = draft === shown ? null : evaluate(draft);
    if (parsed !== null) onChange(clamp(parsed / scale, min, max));
    setDraft(null);
    onDone?.();
  };

  const drag = (e: ReactPointerEvent) => {
    if (disabled || document.activeElement === input.current || e.button !== 0) return;
    e.preventDefault();
    const x = e.clientX;
    let moved = false;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x;
      if (value === null || (!moved && Math.abs(dx) < 3)) return;
      moved = true;
      emit(value + dx * step * (ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1));
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      if (moved) onDone?.();
      else {
        input.current?.focus();
        input.current?.select();
      }
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  return (
    <div className={cx(css.number, fixed && css.fixed, inline && css.inline)}>
      {prefix && <span className={css.prefix} onPointerDown={drag}>{prefix}</span>}
      <input
        ref={input}
        aria-label={label}
        inputMode="decimal"
        value={draft ?? shown}
        style={inline ? { width: `${Math.max(3, (draft ?? shown).length) + 1.2}ch` } : undefined}
        placeholder={value === null ? placeholder : ''}
        disabled={disabled}
        onPointerDown={drag}
        onFocus={() => setDraft(shown)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') {
            setDraft(null);
            // Blur after the reset has rendered, so the old text is not committed.
            requestAnimationFrame(() => input.current?.blur());
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const from = countFrom(value, draft, scale);
            if (from !== null) {
              const next = clamp(from + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1), min, max);
              onChange(next);
              setDraft(String(Number((next * scale).toFixed(places))));
            }
          }
          e.stopPropagation();
        }}
      />
      {unit && <span className={css.unit}>{unit}</span>}
    </div>
  );
}

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  onDone?: () => void;
  label: string;
  disabled?: boolean;
}

/** The keys a slider moves with. All others, such as undo and play, go on to the app: a slider keeps the focus after a drag. */
const keepOwnKeys = (e: ReactKeyboardEvent): void => {
  if (/^(Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation();
};

/** Fills from zero when the range crosses it, so a neutral setting looks neutral. */
export function Slider({ value, min, max, step = 0.01, onChange, onDone, label, disabled }: SliderProps) {
  const at = (v: number) => ((clamp(v, min, max) - min) / (max - min)) * 100;
  const zero = at(min < 0 && max > 0 ? 0 : min);
  const here = at(value);
  return (
    <RSlider.Root className={css.slider} value={[clamp(value, min, max)]} min={min} max={max} step={step} disabled={disabled} onValueChange={([v]) => v !== undefined && onChange(v)} onValueCommit={onDone} onKeyDown={keepOwnKeys}>
      <RSlider.Track className={css.track}>
        <span className={css.fill} style={{ left: `${Math.min(zero, here)}%`, width: `${Math.abs(here - zero)}%` }} />
      </RSlider.Track>
      <RSlider.Thumb className={css.thumb} aria-label={label} />
    </RSlider.Root>
  );
}

export interface EndsProps {
  value: readonly [from: number, to: number];
  min: number;
  max: number;
  step?: number;
  onChange: (value: [from: number, to: number]) => void;
  /** Called when a drag or a key press is over. */
  onDone?: () => void;
  /** What the two ends are called, and how a value is read out. */
  labels: readonly [string, string];
  say?: (value: number) => string;
  /** What the stretch is marked on: a strip of film, for one. */
  children: ReactNode;
}

/** The two ends of a stretch. What lies outside of it is dimmed. */
export function Ends({ value, min, max, step = 1, onChange, onDone, labels, say = String, children }: EndsProps) {
  return (
    <RSlider.Root className={css.ends} value={[...value]} min={min} max={max} step={step} minStepsBetweenThumbs={1} onValueChange={([from, to]) => onChange([from!, to!])} onValueCommit={onDone} onKeyDown={keepOwnKeys}>
      {children}
      <RSlider.Track className={css.stretch}><RSlider.Range className={css.marked} /></RSlider.Track>
      {labels.map((label, i) => <RSlider.Thumb key={label} className={css.end} data-end={i ? 'to' : 'from'} aria-label={label} aria-valuetext={say(value[i]!)} />)}
    </RSlider.Root>
  );
}

/** The usual inspector control: a slider with its number beside it. */
export function SliderNumber({ scale = 1, unit, digits, prefix: _prefix, value, ...rest }: Omit<SliderProps, 'value'> & Pick<NumberFieldProps, 'scale' | 'unit' | 'digits' | 'prefix'> & { value: number | null }) {
  return (
    <>
      <Slider value={value ?? rest.min} {...rest} />
      <NumberField value={value} scale={scale} fixed {...rest} {...(unit ? { unit } : {})} {...(digits === undefined ? {} : { digits })} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Colour

const toHex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

function hexToHsv(hex: string): { h: number; s: number; v: number; a: number } {
  const [r, g, b, a] = [1, 3, 5, 7].map((i) => (hex.length > i ? parseInt(hex.slice(i, i + 2), 16) / 255 : 1)) as [number, number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: max ? d / max : 0, v: max, a };
}

function hsvToHex({ h, s, v, a }: { h: number; s: number; v: number; a: number }): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${toHex2(f(5) * 255)}${toHex2(f(3) * 255)}${toHex2(f(1) * 255)}${a < 1 ? toHex2(a * 255) : ''}`;
}

export interface ColorFieldProps {
  value: string;
  onChange: (hex: string) => void;
  onDone?: () => void;
  label: string;
  /** Offered as one-click swatches, e.g. the brand colours. */
  swatches?: string[];
  alpha?: boolean;
}

export function ColorField({ value, onChange, onDone, label, swatches = [], alpha = true }: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const text = (draft ?? '').trim().replace(/^#?/, '#');
    const full = /^#[0-9a-f]{3}$/i.test(text) ? `#${[...text.slice(1)].map((c) => c + c).join('')}` : text;
    if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(full)) {
      onChange(full.toLowerCase());
      onDone?.();
    }
    setDraft(null);
  };
  return (
    <div className={css.colorField}>
      <Popover trigger={<button type="button" className={css.swatch} style={{ '--c': value } as CSSProperties} aria-label={`${label}: ${value}`} />} side="left">
        <Picker value={value} onChange={onChange} {...(onDone ? { onDone } : {})} swatches={swatches} alpha={alpha} />
      </Popover>
      <input className={css.hex} value={draft ?? value} aria-label={`${label} as a hex code`} spellCheck={false} onFocus={(e) => { setDraft(value); e.target.select(); }} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} />
    </div>
  );
}

function Picker({ value, onChange, onDone, swatches, alpha }: Omit<ColorFieldProps, 'label'>) {
  // Hue is lost in greys, so the picker keeps its own copy and only follows outside changes.
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const mine = useRef(value);
  useEffect(() => {
    if (value !== mine.current) setHsv(hexToHsv(value));
    mine.current = value;
  }, [value]);
  const change = (patch: Partial<typeof hsv>) => {
    const next = { ...hsv, ...patch };
    setHsv(next);
    mine.current = hsvToHex(next);
    onChange(mine.current);
  };
  const track = (move: (x: number, y: number) => void) => (e: ReactPointerEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const box = target.getBoundingClientRect();
    target.setPointerCapture(e.pointerId);
    const at = (ev: { clientX: number; clientY: number }) => move(clamp((ev.clientX - box.left) / box.width, 0, 1), clamp((ev.clientY - box.top) / box.height, 0, 1));
    at(e);
    const up = () => {
      target.removeEventListener('pointermove', at);
      target.removeEventListener('pointerup', up);
      onDone?.();
    };
    target.addEventListener('pointermove', at);
    target.addEventListener('pointerup', up);
  };
  const solid = hsvToHex({ ...hsv, a: 1 });
  const dropper = (window as unknown as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper;
  return (
    <div className={css.picker} style={{ '--h': hsv.h, '--c': solid } as CSSProperties}>
      <div className={css.sv} onPointerDown={track((s, y) => change({ s, v: 1 - y }))}>
        <i style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: solid }} />
      </div>
      <div className={cx(css.strip, css.hue)} onPointerDown={track((x) => change({ h: x * 359.9 }))}>
        <i style={{ left: `${(hsv.h / 360) * 100}%` }} />
      </div>
      {alpha && (
        <div className={cx(css.strip, css.alpha)} onPointerDown={track((a) => change({ a }))}>
          <i style={{ left: `${hsv.a * 100}%` }} />
        </div>
      )}
      <div className={css.swatches}>
        {[...new Set([...(swatches ?? []), '#ffffff', '#000000'])].map((c) => (
          <button key={c} type="button" className={css.swatch} style={{ '--c': c } as CSSProperties} aria-label={c} onClick={() => { setHsv(hexToHsv(c)); mine.current = c; onChange(c); onDone?.(); }} />
        ))}
        {dropper && (
          <Tip label="Pick a colour from the screen">
            <button
              type="button"
              className={cx(css.dropper)}
              aria-label="Pick a colour from the screen"
              onClick={() => void new dropper().open().then(({ sRGBHex }) => { setHsv(hexToHsv(sRGBHex)); mine.current = sRGBHex; onChange(sRGBHex); onDone?.(); }, () => {})}
            >
              <Pipette size={15} />
            </button>
          </Tip>
        )}
      </div>
    </div>
  );
}

/** A list of short texts: Enter or a comma adds, Backspace on an empty line takes the last one back. */
export function Chips({ values, onChange, label, placeholder, id }: { values: string[]; onChange: (values: string[]) => void; label: string; placeholder?: string; id?: string }) {
  const [draft, setDraft] = useState('');
  const add = (text: string) => {
    const next = text.split(/[\n;]+/).map((t) => t.trim()).filter((t) => t && !values.includes(t));
    if (next.length) onChange([...values, ...next]);
    setDraft('');
  };
  return (
    <div className={css.chips}>
      {values.map((v, i) => (
        <span key={v} className={css.chip}>
          {v}
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((_, j) => j !== i))}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        aria-label={label}
        placeholder={values.length ? '' : placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => add(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (!text.includes('\n')) return;
          e.preventDefault();
          add(text);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(draft);
          } else if (e.key === 'Backspace' && !draft && values.length) onChange(values.slice(0, -1));
          e.stopPropagation();
        }}
      />
    </div>
  );
}
