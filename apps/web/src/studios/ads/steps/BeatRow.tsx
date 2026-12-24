import { authorIn, closingWords, isSilent, reviewOf, type AdScript, type BeatTime, type ScriptBeat } from '@cutroom/core';
import { getShot, ROLE_CRAFT, SHOTS, type Beat, type BeatRole } from '@cutroom/core/marketing';
import { ArrowDown, ArrowUp, AudioLines, Clock, Copy, MoreHorizontal, OctagonAlert, Plus, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import { memo } from 'react';
import { plural } from '../../../lib/format';
import { endLive, liveEdit, run, useProject } from '../../../state/project';
import { IconButton, Menu, NumberField, Select, Tip, type MenuEntry } from '../../../ui';
import { nameOf, type Concern } from '../craft/check';
import { planOf, ROLE_NAMES, structureOf, timeFor } from '../craft/script';
import { countWords } from '../craft/wording';
import { rewriteBeat } from '../flow';
import { TONES } from '../parts/BeatBar';
import { EditText, typing } from '../parts/EditText';
import { oneStep, setOpen } from '../state';
import css from './script.module.css';

/** What the structure wants from this beat, or else what such a beat does in any ad. */
export function useDirection(script: AdScript, beat: ScriptBeat): Omit<Beat, 'role' | 'share'> {
  const others = useProject((p) => p.ad.structures);
  const beats = structureOf(script.structureId, others)?.beats ?? [];
  const alike = beats.filter((b) => b.role === beat.role && (!beat.name || b.name === beat.name));
  // An ad may have three demos that are called the same.
  const nth = script.beats.filter((b) => b.role === beat.role && b.name === beat.name).indexOf(beat);
  return alike[nth] ?? alike[0] ?? beats.find((b) => b.name === beat.name) ?? beats.find((b) => b.role === beat.role) ?? ROLE_CRAFT[beat.role];
}

/** "In that ad: 3 shots, 14 words." */
export const measured = ({ counted }: Pick<Beat, 'counted'>): string | null => (counted ? `In that ad: ${plural(counted.shots, 'shot')}, ${counted.words ? plural(counted.words, 'word') : 'nobody speaks'}.` : null);

const beatText = (script: AdScript, beat: ScriptBeat, field: 'vo' | 'overlay' | 'button' | 'visual' | 'name') => typing(`${field} ${beat.id}`, (value) => [{ name: 'set_beat', input: { scriptId: script.id, beatId: beat.id, [field]: value } }]);

function addBeat(script: AdScript, role: BeatRole, index: number): void {
  const made = run('edit_beats', { scriptId: script.id, add: { role, name: ROLE_NAMES[role], vo: '', overlay: '', visual: '', shotId: null, seconds: 3, source: 'footage', index } }, oneStep('Add a beat'));
  setOpen({ cardId: made?.output.beats[index]?.id ?? null });
}
const ROLES = (Object.keys(ROLE_NAMES) as BeatRole[]).filter((r) => r !== 'hook');

/** The words on the button of the closing card. Until somebody writes them, they are chosen from the text, the product and the language. */
function ClosingButton({ script, beat }: { script: AdScript; beat: ScriptBeat }) {
  const product = useProject((p) => p.ad.product);
  const brand = useProject((p) => p.brand);
  const { onChange, onDone } = beatText(script, beat, 'button');
  return (
    <Tip label={beat.button === undefined ? 'What the button on the closing card says. This was chosen for you, write what you like' : 'What the button on the closing card says. Leave it empty for no button'}>
      <label className={css.closing}>
        Button
        <input value={beat.button ?? closingWords(beat, script, { product, brand }).button} placeholder="No button" maxLength={40} onChange={(e) => onChange(e.target.value)} onBlur={onDone} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} />
      </label>
    </Tip>
  );
}

/** A customer's words on a card, for as long as the beat. Only a review that the product has can be chosen. */
function ReviewChoice({ script, beat }: { script: AdScript; beat: ScriptBeat }) {
  const { proof } = useProject((p) => p.ad.product);
  const reviews = proof.filter((p) => p.kind === 'testimonial' && p.text.trim());
  if (!reviews.length) return null;
  const options = reviews.map(({ id, text, source }) => ({ value: id, label: [authorIn(source), text].filter(Boolean).join(': '), about: source }));
  return (
    <Tip label="Shows a review on a card. The text above it is then the small line under the name">
      <span><Select className={css.shot!} label="Review on a card" value={reviewOf({ proof }, beat.review)?.id ?? null} placeholder="Review on a card" options={beat.review ? [{ value: '', label: 'No card' }, ...options] : options} onChange={(review) => run('set_beat', { scriptId: script.id, beatId: beat.id, review: review || null })} /></span>
    </Tip>
  );
}

interface BeatRowProps {
  script: AdScript;
  beat: ScriptBeat;
  /** How long it is in the ad, with the hook that stands in front of it. */
  time: BeatTime;
  index: number;
  concerns: Concern[];
  /** Words a second. */
  pace: number;
  open: boolean;
  playing: boolean;
  /** How many hooks of the test take this beat's place. */
  hooks: number;
  /** What other versions cost, in words. Empty when they come from the library. */
  price: string;
}

export const BeatRow = memo(function BeatRow({ script, beat, time, index, concerns, pace, open, playing, hooks, price }: BeatRowProps) {
  const words = countWords(beat.vo);
  // Without a voice, the text on the screen is what takes time.
  const toRead = words ? 0 : countWords(beat.overlay);
  const needs = timeFor(beat, pace);
  const over = !time.recorded && time.vo === beat.vo && (words > 0 || time.overlay === beat.overlay) && needs > time.seconds + 0.3;
  const enough = over && <button type="button" onClick={() => run('set_beat', { scriptId: script.id, beatId: beat.id, seconds: needs })}><Clock size={11} />Give it the time</button>;
  const wanted = useDirection(script, beat);
  const there = !beat.vo && measured(wanted);
  const [worst] = concerns.filter((c) => c.tone !== 'open' || c.title.startsWith('Fill in'));
  const ids = script.beats.map((b) => b.id);
  const move = (by: number) => {
    const order = [...ids];
    order.splice(index + by, 0, order.splice(index, 1)[0]!);
    run('edit_beats', { scriptId: script.id, order }, oneStep('Move a beat'));
  };
  const copy = () => run('edit_beats', { scriptId: script.id, add: { ...planOf(beat), index: index + 1 } }, oneStep('Copy a beat'));
  const entries: MenuEntry[] = [
    { label: 'Move up', icon: <ArrowUp size={14} />, disabled: index === 0, run: () => move(-1) },
    { label: 'Move down', icon: <ArrowDown size={14} />, disabled: index === ids.length - 1, run: () => move(1) },
    { label: 'Add a beat below', icon: <Plus size={14} />, items: ROLES.map((role) => ({ label: ROLE_NAMES[role], run: () => addBeat(script, role, index + 1) })) },
    { label: 'Copy', icon: <Copy size={14} />, run: copy },
    'line',
    { label: 'Delete', icon: <Trash2 size={14} />, tone: 'danger', disabled: ids.length === 1, run: () => run('edit_beats', { scriptId: script.id, remove: [beat.id] }, oneStep('Delete a beat')) },
  ];
  return (
    <li className={css.beat} data-beat={beat.id} data-tone={TONES[beat.role]} data-open={open || undefined} data-playing={playing || undefined} onPointerDown={() => setOpen({ cardId: beat.id })} onFocus={() => setOpen({ cardId: beat.id })}>
      <div className={css.what}>
        <EditText bare single label="Name of the beat" className={css.name} value={beat.name} placeholder={ROLE_NAMES[beat.role]} {...beatText(script, beat, 'name')} />
        {time.recorded
          ? <Tip label="As long as its recording. Take the voice off the line to plan its length yourself."><span className={css.recorded}><AudioLines size={11} />{time.seconds.toFixed(1)} s</span></Tip>
          : <span><NumberField label={`Seconds of ${nameOf(beat)}`} value={time.seconds} min={0.5} max={120} step={0.1} digits={1} unit="s" onChange={(seconds) => liveEdit(`seconds ${beat.id}`, [{ name: 'set_beat', input: { scriptId: script.id, beatId: beat.id, seconds } }])} onDone={endLive} /></span>}
      </div>
      <div className={css.said}>
        <EditText bare label={`${nameOf(beat)}, spoken`} value={beat.vo} placeholder={isSilent(script) ? 'Nobody speaks. Write a line here if somebody should.' : wanted.vo} {...beatText(script, beat, 'vo')} />
        <p className={css.fit} data-over={(words > 0 && over) || undefined}>
          {words > 0 && <span>{plural(words, 'word')}{!time.recorded ? `, ${needs.toFixed(1)} s to say` : time.vo === beat.vo && ', recorded'}</span>}
          {there && <span>{there}</span>}
          {words > 0 && enough}
          {hooks > 0 && <span>{hooks === 1 ? 'The hook of your test takes' : `The ${hooks} hooks of your test take`} this place</span>}
        </p>
        {worst && <p className={css.concern} data-tone={worst.tone}>{worst.tone === 'block' ? <OctagonAlert size={12} /> : <TriangleAlert size={12} />}<span><b>{worst.title}</b> {worst.why}{concerns.length > 1 && ` And ${concerns.length - 1} more.`}</span></p>}
      </div>
      <div className={css.shown}>
        <EditText bare single label={`${nameOf(beat)}, text on screen`} value={beat.overlay} placeholder={wanted.overlay} {...beatText(script, beat, 'overlay')} />
        {toRead > 0 && <p className={css.fit} data-over={over || undefined}><span>{plural(toRead, 'word')}, {needs.toFixed(1)} s to read</span>{enough}</p>}
        {beat.role === 'cta' ? <ClosingButton script={script} beat={beat} /> : beat.role !== 'hook' && <ReviewChoice script={script} beat={beat} />}
      </div>
      <div className={css.seen}>
        <EditText bare label={`${nameOf(beat)}, what we see`} value={beat.visual} placeholder={getShot(beat.shotId ?? '')?.description ?? 'What we see'} {...beatText(script, beat, 'visual')} />
        <Select className={css.shot!} label="Kind of shot" value={beat.shotId} placeholder="Kind of shot" options={SHOTS.map((s) => ({ value: s.id, label: s.name, about: s.description }))} onChange={(shotId) => run('set_beat', { scriptId: script.id, beatId: beat.id, shotId })} />
      </div>
      <div className={css.tools}>
        <Tip label={['Other versions of this beat', price].filter(Boolean).join(', ')}><button type="button" aria-label={`Rewrite ${nameOf(beat)}`} onClick={() => { setOpen({ cardId: beat.id }); void rewriteBeat(script, beat, 'Other versions', ''); }}><Sparkles size={13} /></button></Tip>
        <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={entries} />
      </div>
    </li>
  );
});
