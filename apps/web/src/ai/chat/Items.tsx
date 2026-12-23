import { findClip, LESSON_LENGTH } from '@cutroom/core';
import { Check, ChevronRight, CircleAlert, CircleSlash, KeyRound, Redo2, RotateCcw, Sparkles, Undo2, X } from 'lucide-react';
import { memo, useState } from 'react';
import { openBrandKit } from '../../brandkit';
import { refuses, useHolds } from '../../brandkit/lessons';
import { Thumb } from '../../kit';
import { cx, money, plural } from '../../lib/format';
import { currentRoute, go, projectPath } from '../../lib/router';
import { openSettings, showError } from '../../state/app';
import { getProject, getSequence, redo, run, select, undo, useProject, useProjectStore } from '../../state/project';
import { seek, seekSeconds } from '../../state/transport';
import { showInLibrary } from '../../state/view';
import { Button, Dialog, Spinner, TextArea } from '../../ui';
import { answerLesson, answerPlan, answerQuestion, newChat, resume, type Item } from '../agent/chat';
import css from './chat.module.css';
import { Words } from './Words';

type Of<T extends Item['type']> = Extract<Item, { type: T }>;

/** Steps that follow each other are one list; everything else stands alone. */
export function grouped(items: Item[]): (Item | Of<'step'>[])[] {
  const out: (Item | Of<'step'>[])[] = [];
  for (const item of items) {
    const last = out.at(-1);
    if (item.type !== 'step') out.push(item);
    else if (Array.isArray(last)) last.push(item);
    else out.push([item]);
  }
  return out;
}

export const ItemView = memo(function ItemView({ item, last }: { item: Exclude<Item, { type: 'step' }>; last: boolean }) {
  switch (item.type) {
    case 'person': return <Person item={item} />;
    case 'text': return <Words text={item.text} />;
    case 'note': return <p className={css.note}>{item.text}</p>;
    case 'price': return <Price item={item} />;
    case 'address': return <Address item={item} />;
    case 'consent': return <Consent item={item} />;
    case 'plan': return <PlanCard item={item} />;
    case 'lesson': return <Lesson item={item} />;
    case 'trouble': return <Trouble item={item} last={last} />;
    case 'pause': return last ? <Pause cut={item.cut} /> : null;
    case 'changes': return <Changes group={item.group} />;
  }
});

function Person({ item: { text, assetIds, waiting } }: { item: Of<'person'> }) {
  const assets = useProject((p) => p.assets);
  return (
    <div className={css.person} data-waiting={waiting}>
      {assetIds.length > 0 && (
        <div className={css.files}>
          {assetIds.map((id) => (
            <button key={id} type="button" title={assets[id]?.name ?? 'No longer in the project'} onClick={() => assets[id] && showInLibrary(id)}><Thumb asset={assets[id]} badge={false} scrub={false} /></button>
          ))}
        </div>
      )}
      {text && <p>{text}</p>}
      {waiting && <small>Read as soon as this step is done</small>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What it did

/** Goes to where a step happened, as far as that still exists. */
function visit({ sequenceId, clipIds, at }: Of<'step'>): void {
  const project = getProject();
  if (sequenceId && sequenceId !== project.activeSequenceId && project.sequences[sequenceId]) run('activate_sequence', { sequenceId });
  const route = currentRoute();
  if (route.page === 'project' && route.mode !== 'edit') go(projectPath(project.id, 'edit'));
  const clips = (clipIds ?? []).flatMap((id) => findClip(getSequence(), id)?.clip ?? []);
  if (clips.length) select(clips.map((clip) => clip.id));
  if (at !== undefined) seekSeconds(at);
  else if (clips.length) seek(Math.min(...clips.map((clip) => clip.start)));
}

const MARKS = {
  waiting: <span className={css.dot} />, busy: <Spinner size={11} />, ok: <Check size={12} />, failed: <CircleAlert size={12} />, stopped: <CircleSlash size={12} />,
};

const Step = memo(function Step({ step, onPicture }: { step: Of<'step'>; onPicture: (url: string) => void }) {
  const { title, state, problem, clipIds, at, pictures } = step;
  const leads = state === 'ok' && (clipIds?.length || at !== undefined);
  return (
    <li data-state={state}>
      <button type="button" disabled={!leads} onClick={() => visit(step)} title={leads ? 'Show me' : undefined}>
        {MARKS[state]}
        <span>{title}</span>
      </button>
      {problem && <p>{problem}</p>}
      {pictures && (
        <div className={css.shots}>
          {pictures.map((url) => <button key={url} type="button" aria-label="Enlarge" onClick={() => onPicture(url)}><img src={url} alt="" /></button>)}
        </div>
      )}
    </li>
  );
});

const SHOWN = 5;

export const Steps = memo(
  function Steps({ steps }: { steps: Of<'step'>[] }) {
    const [all, setAll] = useState(false);
    const [picture, setPicture] = useState<string | null>(null);
    const early = steps.length > SHOWN + 1 ? steps.length - SHOWN : 0;
    return (
      <>
        <ul className={css.steps}>
          {early > 0 && (
            <li>
              <button type="button" onClick={() => setAll(!all)} aria-expanded={all}>
                <ChevronRight size={12} style={all ? { transform: 'rotate(90deg)' } : undefined} />
                <span>{all ? 'Hide earlier steps' : `${early} earlier steps`}</span>
              </button>
            </li>
          )}
          {steps.slice(all ? 0 : early).map((step) => <Step key={step.id} step={step} onPicture={setPicture} />)}
        </ul>
        {picture && (
          <Dialog open onClose={() => setPicture(null)} title="What the copilot looked at" width={980}>
            <img className={css.sheet} src={picture} alt="Frames of the video" />
          </Dialog>
        )}
      </>
    );
  },
  (a, b) => a.steps.length === b.steps.length && a.steps.every((step, i) => step === b.steps[i]),
);

// ---------------------------------------------------------------------------------------------------------------------
// What it needs from the person

function PlanCard({ item: { plan: { title, steps, cost }, answer } }: { item: Of<'plan'> }) {
  const open = answer === 'open';
  return (
    <section className={css.card} data-tone={open ? 'ai' : undefined} aria-label="Plan">
      <h4>{title}</h4>
      <ol className={css.plan}>{steps.map((step, i) => <li key={i}><Words text={step} /></li>)}</ol>
      {cost && <p className={css.hint}>{cost}</p>}
      {open ? (
        <>
          <div className={css.actions}>
            <Button variant="ai" icon={<Sparkles size={13} />} onClick={() => answerPlan(true)}>Go ahead</Button>
            <Button onClick={() => answerPlan(false)}>Not now</Button>
          </div>
          <p className={css.hint}>Or write what should be different.</p>
        </>
      ) : <p className={css.settled}>{answer === 'yes' ? <Check size={12} /> : <X size={12} />}<span>{answer === 'yes' ? 'You agreed' : answer === 'changed' ? 'You asked for changes' : 'Not done'}</span></p>}
    </section>
  );
}

function Price({ item: { id, title, lines, before, answer } }: { item: Of<'price'> }) {
  const total = lines.reduce((sum, line) => sum + (line.usd ?? 0), 0);
  const unknown = lines.some((line) => line.usd === null);
  const sum = unknown ? (total ? `at least ${money(total)}` : 'price unknown') : money(total);
  if (answer !== 'open') {
    return (
      <p className={css.settled}>
        {answer === 'yes' ? <Check size={12} /> : <X size={12} />}
        <span>{title}</span> <b>{answer === 'yes' ? sum : 'not made'}</b>
      </p>
    );
  }
  return (
    <section className={css.card} data-tone="ai" aria-label="Approve a price">
      <h4>{title}</h4>
      <ul className={css.lines}>
        {lines.map((line, i) => (
          <li key={i}>
            <span>{line.name}<small>{line.explain}</small></span>
            <b>{line.usd === null ? 'unknown' : money(line.usd)}</b>
          </li>
        ))}
      </ul>
      {unknown && <p className={css.hint}>The vendor does not publish a price for this. It is billed to your own account there.</p>}
      {before !== undefined && <p className={css.hint}>Smaller things for {money(before)} were made before this without asking.</p>}
      <div className={css.actions}>
        <Button variant="ai" icon={<Sparkles size={13} />} onClick={() => answerQuestion(id, true)}>{unknown ? 'Make it' : `Spend ${money(total)}`}</Button>
        <Button onClick={() => answerQuestion(id, false)}>Not now</Button>
      </div>
    </section>
  );
}

/** Only whoever sits here knows whether the person in a picture agreed. */
function Consent({ item: { id, assetId, name, answer } }: { item: Of<'consent'> }) {
  const picture = useProject((p) => p.assets[assetId]);
  if (answer !== 'open') return <div className={css.settled}>{answer === 'yes' ? <Check size={12} /> : <X size={12} />}<span>{answer === 'yes' ? 'Agreed to be shown' : 'Not to be shown'}: {name}</span></div>;
  return (
    <section className={css.card} data-tone="ai" aria-label="Has this person agreed">
      <h4>Has this person agreed?</h4>
      <div className={css.who}>
        {picture && <Thumb asset={picture} badge={false} scrub={false} className={css.face} />}
        <p className={css.hint}>"{name}" shows somebody who exists. With AI they would do or say something they never did. Say yes only if it is you, or an adult who agreed to it. Your answer is noted with the picture.</p>
      </div>
      <div className={css.actions}>
        <Button variant="ai" onClick={() => answerQuestion(id, true)}>Yes, they agreed</Button>
        <Button onClick={() => answerQuestion(id, false)}>No</Button>
      </div>
    </section>
  );
}
/** An address says to whoever runs it that somebody has opened it, and can carry words along. So nobody but the person decides about a new one. */
function Address({ item: { id, addresses, answer } }: { item: Of<'address'> }) {
  const list = <ul className={css.addresses}>{addresses.map((address) => <li key={address}>{address}</li>)}</ul>;
  if (answer !== 'open') return <div className={css.settled}>{answer === 'yes' ? <Check size={12} /> : <X size={12} />}<span>{answer === 'yes' ? 'Opened' : 'Not opened'}</span>{list}</div>;
  return (
    <section className={css.card} data-tone="ai" aria-label="Open an address">
      <h4>Open {addresses.length > 1 ? 'these addresses' : 'this address'}?</h4>
      {list}
      <p className={css.hint}>You have not named {addresses.length > 1 ? 'them' : 'it'}. Say no if you do not know the site, or if something of yours stands in the address.</p>
      <div className={css.actions}>
        <Button variant="ai" onClick={() => answerQuestion(id, true)}>Open {addresses.length > 1 ? 'them' : 'it'}</Button>
        <Button onClick={() => answerQuestion(id, false)}>No</Button>
      </div>
    </section>
  );
}

/** The person has the last word, also about the words. */
function Lesson({ item: { id, rule, said, instead, answer } }: { item: Of<'lesson'> }) {
  const client = useProjectStore((s) => s.client?.name);
  const brand = useProject((p) => p.brand.name);
  const holds = useHolds(rule);
  const [text, setText] = useState(rule);
  const [busy, setBusy] = useState(false);
  const decide = (words: string | null) => {
    setBusy(true);
    answerLesson(id, words).catch(showError).finally(() => setBusy(false));
  };
  if (answer !== 'open') {
    return (
      <div className={css.lesson}>
        {answer === 'yes' ? <Check size={12} /> : <X size={12} />}
        <p>{answer === 'no' ? 'Not remembered' : holds ? 'Remembered' : 'Remembered, and changed or removed since'}: {rule}</p>
        {answer === 'yes' && (
          <div>
            <Button size="sm" onClick={() => openBrandKit('learned')}>See all</Button>
            {holds && <Button size="sm" variant="ghost" busy={busy} onClick={() => decide(null)}>Take it back</Button>}
          </div>
        )}
      </div>
    );
  }
  const refused = refuses(text, instead);
  return (
    <section className={css.card} data-tone="ai" aria-label="Remember this for the brand">
      <h4>Remember this for {client || brand || 'this brand'}?</h4>
      <TextArea rows={1} value={text} maxLength={LESSON_LENGTH} aria-label="What to remember" onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))} />
      <p className={css.hint}>{instead ? `Takes the place of "${instead}". ` : ''}You wrote "{said}".</p>
      <div className={css.actions}>
        <Button variant="ai" icon={<Sparkles size={13} />} busy={busy} disabled={refused !== null} title={refused ?? undefined} onClick={() => decide(text)}>Remember it</Button>
        <Button disabled={busy} onClick={() => decide(null)}>No</Button>
      </div>
      <p className={css.hint}>{client ? `The AI then keeps to it in every project for ${client}.` : 'The AI then keeps to it in this project, and in others that start with this brand kit once you save it.'} The list is in the brand kit.</p>
    </section>
  );
}

function Trouble({ item: { code, message, hint }, last }: { item: Of<'trouble'>; last: boolean }) {
  return (
    <section className={css.card} data-tone="danger" role="alert">
      <h4><CircleAlert size={14} /> {message}</h4>
      {hint && <p>{hint}</p>}
      {last && (
        <div className={css.actions}>
          {code === 'no_key' && <Button size="sm" variant="primary" icon={<KeyRound size={13} />} onClick={() => openSettings('keys')}>Add a key</Button>}
          {code === 'budget' && <Button size="sm" variant="primary" onClick={() => openSettings('spend')}>Change the limit</Button>}
          {code === 'too_long' ? <Button size="sm" variant="primary" onClick={newChat}>New chat</Button> : code !== 'refused' && <Button size="sm" icon={<RotateCcw size={13} />} onClick={resume}>Try again</Button>}
        </div>
      )}
    </section>
  );
}

const Pause = ({ cut }: { cut: boolean | undefined }) => (
  <section className={css.card}>
    <h4>{cut ? 'I was interrupted before I was done. What I did so far is kept. Should I go on?' : 'That was a long stretch of work. Should I go on?'}</h4>
    <div className={css.actions}><Button size="sm" variant="ai" onClick={resume}>Keep going</Button></div>
  </section>
);

/** One reply is one step in the undo history, so taking it back is one click while it is the newest. */
function Changes({ group }: { group: string }) {
  const done = useProjectStore((s) => s.history.past.find((entry) => entry.group === group));
  const newest = useProjectStore((s) => s.history.past.at(-1)?.group === group);
  const undone = useProjectStore((s) => s.history.future[0]?.group === group);
  if (!done && !undone) return null;
  return (
    <p className={cx(css.settled, css.changes)}>
      <Sparkles size={12} />
      <span>{done ? plural(done.count, 'change') : 'Taken back'}</span>
      {newest && <button type="button" onClick={undo}><Undo2 size={12} /> Undo</button>}
      {undone && <button type="button" onClick={redo}><Redo2 size={12} /> Redo</button>}
    </p>
  );
}
