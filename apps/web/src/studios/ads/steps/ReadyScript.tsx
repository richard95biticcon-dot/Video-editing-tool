import type { BeatRole } from '@cutroom/core/marketing';
import { Check, FileText } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { pickAsset } from '../../../kit';
import { blocksOf } from '../../../lib/docs';
import { plural } from '../../../lib/format';
import { laidOut, typeIn } from '../../../lib/pasted';
import { Button, Dialog, Empty, Select, TextArea } from '../../../ui';
import { draftsOf, readScripts, type ReadyScript as Script } from '../craft/ready';
import { paceOf } from '../craft/script';
import { countWords } from '../craft/wording';
import { BeatBar, TONES } from '../parts/BeatBar';
import { closeReady, readInto, takeScripts, useReady } from '../ready';
import { factsFor, useAd } from '../state';
import css from './ready.module.css';
import { ROLES } from './ScriptMaker';

const EXAMPLE = `Paste your script here.

A table with columns for picture and voice, lines such as

Hook: Is your coffee cold again?
Visual: Close-up of a cup
Text: Cold again?

or only the words that are spoken.`;

/** A script that is finished already: pasted or from a document, taken apart, and looked through before it goes into the studio. */
export function ReadyScript() {
  const { text, name } = useReady();
  const ad = useAd();
  const read = useDeferredValue(text);
  const field = useRef<HTMLTextAreaElement>(null);
  /** By the words of the beat, so that it holds when something else in the text is corrected. */
  const [roles, setRoles] = useState<Record<string, BeatRole>>({});
  const [left, setLeft] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const scripts = useMemo(() => readScripts(blocksOf(read)), [read]);
  const shown = useMemo(() => scripts.map((s): Script => ({ ...s, beats: s.beats.map((b, i) => (i ? { ...b, role: roles[keyOf(b)] ?? b.role } : b)) })), [scripts, roles]);
  const timed = useMemo(() => shown.map((s) => ({ ...s, drafts: draftsOf(s, factsFor(ad), paceOf(ad.voice.speed)) })), [shown, ad]);
  const used = timed.filter((s, i) => !left.includes(titleOf(s, i)));
  const open = timed[at] ?? timed[0];
  const choose = async () => {
    const assetId = await pickAsset({ title: 'Which document is the script in?', about: 'Word, PowerPoint, Excel, PDF or text. It is read on this computer.', kinds: ['document'] });
    if (assetId) await readInto(assetId);
  };
  const [seconds, words] = [used.reduce((sum, s) => sum + s.drafts.reduce((n, b) => n + b.seconds, 0), 0), used.reduce((sum, s) => sum + s.beats.reduce((n, b) => n + countWords(b.vo), 0), 0)];
  return (
    <Dialog
      open onClose={closeReady} width={1080} title="A script you have"
      about="It is taken apart into its beats: what is said, what stands on the screen, what we see. Look it through before it goes into the studio."
      footer={
        <>
          <span className={css.sum}>{used.length > 0 && `${Math.round(seconds)} s, ${plural(words, 'word')}${used.length > 1 ? ` in ${used.length} scripts` : ''}`}</span>
          <Button variant="ghost" onClick={closeReady}>Cancel</Button>
          <Button variant="primary" disabled={!used.length} onClick={() => takeScripts(used, name)}>{timed.length > 1 ? `Use ${plural(used.length, 'script')}` : 'Use this script'}</Button>
        </>
      }
    >
      <div className={css.window}>
        <div className={css.source}>
          <TextArea
            ref={field} autoFocus spellCheck={false} aria-label="The script" placeholder={EXAMPLE} className={css.field} value={text}
            onChange={(e) => useReady.setState({ text: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
            onPaste={(e) => {
              const rich = laidOut(e.clipboardData.getData('text/html'));
              if (rich === null) return;
              e.preventDefault();
              typeIn(e.currentTarget, rich);
            }}
          />
          <Button icon={<FileText size={14} />} onClick={() => void choose()}>Take a document…</Button>
        </div>
        {open ? (
          <div className={css.found}>
            {timed.length > 1 && (
              <ul className={css.several}>
                {timed.map((s, i) => {
                  const title = titleOf(s, i);
                  const on = !left.includes(title);
                  return (
                    <li key={title} data-open={s === open || undefined}>
                      <button type="button" role="checkbox" aria-checked={on} aria-label={`Use "${title}"`} onClick={() => setLeft(on ? [...left, title] : left.filter((t) => t !== title))}>{on && <Check size={12} strokeWidth={3} />}</button>
                      <button type="button" aria-current={s === open || undefined} onClick={() => setAt(i)}>{title}<small>{Math.round(s.drafts.reduce((n, b) => n + b.seconds, 0))} s</small></button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Beats key={at} script={open} onRole={(i, role) => setRoles({ ...roles, [keyOf(open.beats[i]!)]: role })} />
          </div>
        ) : read.trim() ? <Empty icon={<FileText size={24} />} title="No script found in it yet.">{'Paste the words that are spoken, one sentence after the other, or put labels in front of the lines: "Hook:", "VO:", "Visual:", "Text:".'}</Empty>
          : <Empty icon={<FileText size={24} />} title="What it reads">A table with a column for the picture and one for the voice. Lines with labels, or under headings such as Hook, Problem and CTA. Several scripts in one document, and other openings to test. Times, when they are written down.</Empty>}
      </div>
    </Dialog>
  );
}

const keyOf = ({ vo, overlay, visual }: Script['beats'][number]): string => vo || overlay || visual;
const titleOf = ({ title }: Script, i: number): string => title || `Script ${i + 1}`;

function Beats({ script, onRole }: { script: Script & { drafts: ReturnType<typeof draftsOf> }; onRole: (index: number, role: BeatRole) => void }) {
  let at = 0;
  return (
    <>
      <BeatBar beats={script.drafts.map((b, i) => ({ id: String(i), role: b.role, name: b.name, seconds: b.seconds }))} />
      <ol className={css.beats}>
        {script.drafts.map((b, i) => {
          const from = at;
          at += b.seconds;
          const said = script.beats[i]!;
          return (
            <li key={i} data-tone={TONES[b.role]}>
              <div>
                {i ? <Select label={`What beat ${i + 1} is there for`} value={b.role} options={ROLES} onChange={(role) => onRole(i, role as BeatRole)} /> : <b>Hook</b>}
                <time>{from.toFixed(1)}–{at.toFixed(1)} s</time>
              </div>
              <div>
                {b.vo ? <p>{b.vo}</p> : <p className={css.none}>Nobody speaks</p>}
                {b.overlay && <small><b>Text</b>{b.overlay}</small>}
                {b.button && <small><b>Button</b>{b.button}</small>}
                <small data-idea={!said.visual || undefined}><b>{said.visual ? 'Picture' : 'Picture, an idea'}</b>{b.visual}</small>
              </div>
            </li>
          );
        })}
      </ol>
      {script.hooks.length > 0 && (
        <section className={css.hooks}>
          <h3>{plural(script.hooks.length, 'other opening')}</h3>
          <ul>{script.hooks.map((hook) => <li key={hook}>{hook}</li>)}</ul>
          <p>They go to your hooks, to be tested in front of the same script.</p>
        </section>
      )}
    </>
  );
}
