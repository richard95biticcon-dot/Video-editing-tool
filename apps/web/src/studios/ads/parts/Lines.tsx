import { Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { sameLine } from '../craft/wording';
import { useCursor } from './EditText';
import css from './parts.module.css';

interface LinesProps {
  values: string[];
  /** Called on every key. */
  onChange: (values: string[]) => void;
  onDone: () => void;
  label: string;
  /** Shown in the empty line at the end, the first one that is not there yet. */
  examples: string[];
  max?: number;
  focus?: boolean;
  onFocused?: () => void;
}

/**
 * A list of short facts, one per line. Enter adds one, Backspace in an empty line takes it away, and pasting several
 * lines makes several entries. There is always an empty line at the end to type in.
 */
export function Lines({ values, onChange, onDone, label, examples, max = 30, focus = false, onFocused = () => {} }: LinesProps) {
  const box = useRef<HTMLUListElement>(null);
  const first = useCursor<HTMLInputElement>(focus, onFocused);
  const [draft, setDraft] = useState('');
  const cursor = (at: number) => requestAnimationFrame(() => box.current?.querySelectorAll('input')[at]?.focus());
  const set = (at: number, text: string) => onChange(values.map((v, i) => (i === at ? text : v)));
  const drop = (at: number) => {
    onChange(values.filter((_, i) => i !== at));
    onDone();
  };
  const add = (texts: string[]) => {
    const fresh = texts.map((t) => t.replace(/^[-•*\d.)\s]+(?=\D)/, '').trim()).filter((t) => t && !values.includes(t));
    if (fresh.length) onChange([...values, ...fresh].slice(0, max));
    setDraft('');
    onDone();
  };
  return (
    <ul className={css.lines} ref={box}>
      {values.map((value, i) => (
        <li key={i}>
          <input
            ref={i === 0 ? first : undefined}
            value={value}
            aria-label={`${label}, ${i + 1}`}
            onChange={(e) => set(i, e.target.value)}
            onBlur={() => (value.trim() ? onDone() : drop(i))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') cursor(i + 1);
              else if (e.key === 'Backspace' && !value) {
                e.preventDefault();
                drop(i);
                cursor(Math.max(0, i - 1));
              }
              e.stopPropagation();
            }}
          />
          <button type="button" aria-label={`Remove "${value}"`} onClick={() => drop(i)}><X size={12} /></button>
        </li>
      ))}
      {values.length < max && (
        <li className={css.newLine}>
          <Plus size={12} />
          <input
            ref={values.length ? undefined : first}
            value={draft}
            aria-label={values.length ? `${label}: add another` : label}
            placeholder={examples.find((e) => !values.some((v) => sameLine(v) === sameLine(e))) ?? 'Add another'}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => add([draft])}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text');
              if (!text.trim().includes('\n')) return;
              e.preventDefault();
              add(text.split('\n'));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add([draft]);
                cursor(values.length + 1);
              } else if (e.key === 'Backspace' && !draft && values.length) {
                e.preventDefault();
                cursor(values.length - 1);
              }
              e.stopPropagation();
            }}
          />
        </li>
      )}
    </ul>
  );
}
