import type { AdAngle } from '@cutroom/core';
import { getAngle, type Angle, type Awareness } from '@cutroom/core/marketing';
import { ArrowRight, Check, CircleDashed, Clapperboard, Info, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { ClaudeButton } from '../../../kit';
import { cx, plural } from '../../../lib/format';
import { openSettings } from '../../../state/app';
import { run } from '../../../state/project';
import { Button, IconButton, Popover, Select, Spinner, Tag, Tip } from '../../../ui';
import { fitAngle, fitAngles, premiseFor, STAGES, type AngleFit, type CheckedNeed } from '../craft/angles';
import { FAMILY_NAMES } from '../craft/patterns';
import { upper } from '../craft/wording';
import { anglesPrice, hooksPrice, pickFit, thinkOfAngles, writeMoreHooks } from '../flow';
import { EditText, typing } from '../parts/EditText';
import { StageDots, StageScale } from '../parts/Stage';
import { factsFor, goTo, goToField, oneStep, setOpen, useAd, useClaude, useDoing } from '../state';
import css from './angles.module.css';

/** More than this and every one of them gets too few ads to be judged. */
const MOST = 5;

/**
 * Which group each angle stands in while this step is open. It is settled when the angle is first seen, so that cards stay where they are
 * when one is chosen or taken out: `here` is the place of the suggestion it was picked from. The next time they are sorted again.
 */
function usePlaces(angles: AdAngle[], suggested: (patternId: string) => boolean): Map<string, 'picked' | 'aside' | 'here'> {
  const [places] = useState(() => new Map<string, 'picked' | 'aside' | 'here'>(angles.map((a) => [a.id, a.picked ? 'picked' : 'aside'])));
  for (const a of angles) {
    if (places.has(a.id)) continue;
    const taken = angles.some((b) => b !== a && b.patternId === a.patternId);
    places.set(a.id, !a.picked ? 'aside' : suggested(a.patternId) && !taken ? 'here' : 'picked');
  }
  return places;
}

export function AnglesStep() {
  const ad = useAd();
  const { product, angles } = ad;
  const facts = factsFor(ad);
  const fits = useMemo(() => fitAngles(facts, product), [facts, product]);
  const places = usePlaces(angles, (id) => fits.some((f) => f.pattern.id === id));
  const [top, aside, here] = (['picked', 'aside', 'here'] as const).map((place) => angles.filter((a) => places.get(a.id) === place)) as [AdAngle[], AdAngle[], AdAngle[]];
  const chosen = new Map(here.map((a) => [a.patternId, a]));
  const own = new Set([...top, ...aside].map((a) => a.patternId));
  const open = fits.filter((f) => !own.has(f.pattern.id));
  const ready = open.filter((f) => f.ready);
  const waiting = open.filter((f) => !f.ready);
  const picked = angles.filter((a) => a.picked).length;
  const full = picked >= MOST;
  return (
    <div className={css.page}>
      <Audience />
      {top.length > 0 && (
        <Group title="Picked" about={full ? 'Five is plenty. Each one needs its own hooks, and its own share of the budget.' : 'Each angle gets its own hooks. One or two make a better first test than five.'}>
          {top.map((a) => <OwnCard key={a.id} angle={a} full={full} />)}
        </Group>
      )}
      {aside.length > 0 && (
        <Group title="Set aside" about="Ideas from Claude, and angles you had picked before.">
          {aside.map((a) => <OwnCard key={a.id} angle={a} full={full} />)}
        </Group>
      )}
      {ready.length > 0 && (
        <Group title={product.name ? 'What you can argue today' : 'Ways to argue'} about="Sorted by how well they suit these people, the proof you have, and how often they win a first test.">
          {ready.map((f, i) => {
            const angle = chosen.get(f.pattern.id);
            return angle ? <OwnCard key={f.pattern.id} angle={angle} full={full} /> : <FitCard key={f.pattern.id} fit={f} best={i === 0 && !picked} full={full} />;
          })}
        </Group>
      )}
      {waiting.length > 0 && (
        <section className={css.waiting}>
          <header><h2>Not yet</h2><p>These would be empty claims with what is known today. Add what is missing, and they move up.</p></header>
          <ul>{waiting.map((f) => <WaitingRow key={f.pattern.id} fit={f} angle={chosen.get(f.pattern.id)} full={full} />)}</ul>
        </section>
      )}
    </div>
  );
}

function Group({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <section className={css.group}>
      <header><h2>{title}</h2><p>{about}</p></header>
      <div>{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Who the ads talk to

function Audience() {
  const { product } = useAd();
  const [person] = product.audiences;
  const claude = useClaude();
  const thinking = useDoing((s) => s.angles);
  const [wish, setWish] = useState('');
  const stage = person?.awareness ?? 'problem';
  /** The first group is the one everything is written for, so choosing another puts it first. */
  const choose = (id: string) => run('set_product', { audiences: [...product.audiences.filter((a) => a.id === id), ...product.audiences.filter((a) => a.id !== id)] });
  const think = () => void thinkOfAngles(wish).then((done) => done && setWish(''));
  return (
    <div className={css.who}>
      <div>
        <h2>Who are you talking to?</h2>
        {product.audiences.length > 1
          ? <Select label="Who the ads are for" value={person!.id} options={product.audiences.map((a) => ({ value: a.id, label: a.name || 'Unnamed group' }))} onChange={choose} />
          : <p>{person?.name ? upper(person.name) : 'Everyone who needs one.'} <button type="button" onClick={() => goToField('people')}>{person ? 'Change' : 'Describe them'}</button></p>}
      </div>
      <StageScale value={stage} onChange={(awareness) => run('set_product', { audiences: person ? product.audiences.map((a, i) => (i ? a : { ...a, awareness })) : [{ name: '', pains: [], desires: [], language: [], awareness }] })} />
      <div className={css.think}>
        <h2>Looking for something else?</h2>
        {claude ? (
          <form onSubmit={(e) => { e.preventDefault(); think(); }}>
            <input value={wish} placeholder="Something about the weight" aria-label="What you are looking for" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            {thinking ? <Button icon={<Spinner size={12} />} onClick={thinking.stop}>Stop</Button> : <ClaudeButton type="submit" cost={anglesPrice}>Think of more</ClaudeButton>}
          </form>
        ) : <p>Claude can find arguments that are not on this list, from your reviews and facts. <button type="button" onClick={() => openSettings('keys')}>Add a key</button></p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Cards

function OwnCard({ angle, full }: { angle: AdAngle; full: boolean }) {
  const ad = useAd();
  const claude = useClaude();
  const pattern = getAngle(angle.patternId);
  const facts = factsFor(ad, angle);
  const fit = useMemo(() => pattern && fitAngle(pattern, facts, ad.product, angle.awareness), [pattern, facts, ad.product, angle.awareness]);
  const hooks = ad.hooks.filter((h) => h.angleId === angle.id).length;
  const busy = useDoing((s) => !!s.hooks);
  const write = { size: 'sm', disabled: busy, onClick: () => { setOpen({ angleId: angle.id }); goTo('hooks'); void writeMoreHooks({ angleId: angle.id }); } } as const;
  const edit = (field: 'title' | 'premise') => typing(`${field} ${angle.id}`, (value) => [{ name: 'set_angle', input: { angleId: angle.id, [field]: value } }]);
  return (
    <article className={css.card} data-picked={angle.picked || undefined}>
      <header>
        <EditText bare single label="Name of the angle" className={css.title} value={angle.title} {...edit('title')} />
        {angle.origin === 'ai' && <Tag tone="ai">AI</Tag>}
        <Picked angle={angle} full={full} />
      </header>
      <EditText bare label="The argument" className={css.premise} value={angle.premise} placeholder="What a buyer would tell a friend" {...edit('premise')} />
      {fit && <Needs fit={fit} />}
      {!fit && angle.proof && <p className={css.reason}>Stands on: {angle.proof}</p>}
      <footer>
        <Select className={css.stagePick!} label="How much these people know" value={angle.awareness} options={STAGES.map((s) => ({ value: s.id, label: s.name, about: s.about }))} onChange={(awareness) => run('set_angle', { angleId: angle.id, awareness: awareness as Awareness })} />
        <span className={css.push} />
        {!angle.picked && <IconButton size="sm" label="Delete" icon={<Trash2 size={13} />} onClick={() => run('remove_ideas', { ids: [angle.id] })} />}
        {pattern && <About pattern={pattern} />}
        {angle.picked && (hooks
          ? <Button size="sm" variant="ghost" onClick={() => { setOpen({ angleId: angle.id }); goTo('hooks'); }}>{plural(hooks, 'hook')}<ArrowRight size={13} /></Button>
          : claude ? <ClaudeButton variant="aiSoft" cost={() => hooksPrice({ angleId: angle.id })} {...write}>Write hooks</ClaudeButton> : <Button {...write}>Write hooks</Button>)}
      </footer>
    </article>
  );
}

function FitCard({ fit, best, full }: { fit: AngleFit; best: boolean; full: boolean }) {
  const { pattern } = fit;
  const ad = useAd();
  return (
    <article className={css.card}>
      <header>
        <h3>{pattern.name}</h3>
        {best && <Tip label="Suits these people, and you have what it needs"><span><Tag tone="accent">Start here</Tag></span></Tip>}
        <PickButton on={false} disabled={full} name={pattern.name} onClick={() => pickFit(fit)} />
      </header>
      <p className={css.premise}>{premiseFor(pattern.id, factsFor(ad))}</p>
      {ad.product.name && <Needs fit={fit} />}
      <footer>
        <StageDots value={fit.stage} />
        <span className={css.push} />
        <About pattern={pattern} />
      </footer>
    </article>
  );
}

const Picked = ({ angle, full }: { angle: AdAngle; full: boolean }) => <PickButton on={angle.picked} disabled={full && !angle.picked} name={angle.title} onClick={() => run('set_angle', { angleId: angle.id, picked: !angle.picked })} />;

function PickButton({ on, disabled, name, onClick }: { on: boolean; disabled: boolean; name: string; onClick: () => void }) {
  return (
    <Tip label={disabled ? 'Five are picked. Take one out first.' : on ? 'Take it out' : 'Use this angle'}>
      <button type="button" className={css.pick} aria-pressed={on} aria-label={`Use "${name}"`} aria-disabled={disabled || undefined} onClick={() => !disabled && onClick()}>{on ? <Check size={14} strokeWidth={3} /> : <Plus size={14} />}</button>
    </Tip>
  );
}

function Needs({ fit }: { fit: AngleFit }) {
  return (
    <div className={css.needs}>
      <p className={cx(css.reason, !fit.ready && css.lacking)}>{fit.reason}</p>
      {[...fit.must, ...fit.helps].filter((n) => !n.has).slice(0, 2).map((n) => <Missing key={n.id} need={n} must={fit.must.includes(n)} />)}
      {fit.film && <p className={css.film}><Clapperboard size={12} />{fit.film}</p>}
    </div>
  );
}

const Missing = ({ need, must }: { need: CheckedNeed; must: boolean }) => (
  <button type="button" className={css.missing} onClick={() => goToField(need.field)}><CircleDashed size={12} /><span>{must ? 'Needs' : 'Stronger with'} {need.ask}</span></button>
);

function WaitingRow({ fit, angle, full }: { fit: AngleFit; angle?: AdAngle; full: boolean }) {
  const missing = fit.must.filter((n) => !n.has);
  return (
    <li>
      <strong>{fit.pattern.name}</strong>
      <span>{fit.pattern.idea}</span>
      <div>{missing.map((n) => <Missing key={n.id} need={n} must />)}</div>
      <About pattern={fit.pattern} />
      {angle
        ? <Picked angle={angle} full={full} />
        : <Tip label={full ? 'Five are picked. Take one out first.' : 'Use it anyway. The hooks will have gaps to fill in.'}><button type="button" className={css.anyway} aria-disabled={full || undefined} onClick={() => !full && pickFit(fit, oneStep('Pick an angle'))}>Use anyway</button></Tip>}
    </li>
  );
}

/** The craft behind an angle, for those who want to know. */
function About({ pattern }: { pattern: Angle }) {
  return (
    <Popover align="end" width={360} trigger={<IconButton size="sm" label="About this angle" icon={<Info size={14} />} />}>
      <div className={css.about}>
        <h3>{pattern.name}</h3>
        <p>{pattern.idea}</p>
        <dl>
          <dt>Reach for it when</dt><dd>{pattern.when}</dd>
          <dt>Feelings it works with</dt><dd>{pattern.emotions.join(', ')}</dd>
          <dt>Believable with</dt><dd>{pattern.proof.join('; ')}</dd>
          <dt>Opens best with</dt><dd>{pattern.hookFamilies.map((f) => FAMILY_NAMES[f].toLowerCase()).join(', ')}</dd>
          <dt>Ask yourself</dt><dd>{pattern.questions.join(' ')}</dd>
        </dl>
        <blockquote>{pattern.example}</blockquote>
      </div>
    </Popover>
  );
}
