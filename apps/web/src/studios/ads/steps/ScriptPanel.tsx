import { beatTimes, isSilent, totalSeconds, type AdHook, type AdScript, type BeatTime, type ScriptBeat } from '@cutroom/core';
import { Check, Frame, OctagonAlert, TriangleAlert } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { ClaudeButton, useClaudePrice } from '../../../kit';
import { openSettings } from '../../../state/app';
import { useProject, useProjectStore } from '../../../state/project';
import { Button, IconButton, Segmented, Select, Spinner, Tag } from '../../../ui';
import { nameOf, type Concern } from '../craft/check';
import { leadingShape } from '../craft/plan';
import { endings, paceOf, timeFor } from '../craft/script';
import { rewriteBeat, takeVersion, useVersions, versionsPrice } from '../flow';
import { adDraft, type Draft } from '../media/draft';
import { speak } from '../media/speech';
import { Screen } from '../parts/Screen';
import { angleOf, contextFor, goTo, hookNumber, pickedHooks, setOpen, useAd, useClaude, useDoing } from '../state';
import { measured, useDirection } from './BeatRow';
import css from './script.module.css';

/** Which hook stands in front in the previews: the first of the test until somebody chooses. Null: the script's own opening. */
export const useFront = create<{ hookId?: string | null; zones: boolean }>(() => ({ zones: false }));
export const frontHook = (hooks: AdHook[], hookId: string | null | undefined): AdHook | null => (hookId === null ? null : (hooks.find((h) => h.id === hookId && h.picked) ?? hooks.find((h) => h.picked) ?? null));

/** How long each line of a script is in the ad, with the hook that stands in front. */
export function useTimes(script: AdScript | null): BeatTime[] {
  const ad = useAd();
  const assets = useProject((p) => p.assets);
  const hookId = useFront((s) => s.hookId);
  return useMemo(() => (script ? beatTimes(ad, assets, script, frontHook(ad.hooks, hookId)) : []), [ad, assets, script, hookId]);
}

/** The whole ad as it would be built now, with one of the hooks in front. */
export function useAdDraft(script: AdScript, hook: AdHook | null): Draft | null {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { ad, assets, brand } = project;
  const shownScript = useDeferredValue(script);
  const shownHook = useDeferredValue(hook);
  const aspect = leadingShape(project);
  return useMemo(() => adDraft(project, transcripts, shownScript, shownHook, aspect), [shownScript, shownHook, aspect, assets, brand, ad.product, ad.voice, ad.musicAssetId, ad.platforms, ad.captionPreset, ad.captionStyle, transcripts]);
}

/** That ad on a phone. Lines without a recording are read by the computer as their beat begins. */
export function AdPhone({ draft, script, hook, from, times, onTime }: { draft: Draft | null; script: AdScript; hook: AdHook | null; from: number; times: BeatTime[]; onTime?: (seconds: number) => void }) {
  const ad = useAd();
  const { zones } = useFront();
  const reading = useRef({ on: false, last: '', hush: () => {} });
  const quiet = () => {
    reading.current.hush();
    reading.current = { on: false, last: '', hush: () => {} };
  };
  useEffect(() => quiet, []);
  const time = (seconds: number) => {
    onTime?.(seconds);
    const beat = reading.current.on ? times.find((t) => seconds >= t.start && seconds < t.start + t.seconds) : undefined;
    if (!beat || beat.id === reading.current.last) return;
    reading.current.last = beat.id;
    if (!beat.voAssetId) reading.current.hush = speak(beat.vo, ad.voice.speed);
  };
  const playing = (on: boolean) => {
    quiet();
    reading.current.on = on;
  };
  return <Screen draft={draft} subject={`${script.id}-${hook?.id ?? ''}`} from={from} zones={zones} bar onTime={time} onPlaying={playing} />;
}

/** The hook to show in front, and what the apps cover. `own` offers the opening the script was written with. */
export function PhoneTools({ seconds, hook, own, onHook }: { seconds: number; hook: AdHook | null; own?: boolean; onHook: (hookId: string | null) => void }) {
  const ad = useAd();
  const { zones } = useFront();
  const hooks = pickedHooks(ad);
  return (
    <div className={css.front}>
      {hooks.length > 0 && <Select label="Hook in front" value={hook?.id ?? 'own'} options={[...(own ? [{ value: 'own', label: "The script's own opening" }] : []), ...hooks.map((h) => ({ value: h.id, label: `${hookNumber(ad, h.id)} ${h.verbal}` }))]} onChange={(v) => onHook(v === 'own' ? null : v)} />}
      <span>{seconds.toFixed(1)} s</span>
      <IconButton size="sm" on={zones} label="Show what the apps cover" icon={<Frame size={14} />} onClick={() => useFront.setState({ zones: !zones })} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

export function ScriptPanel({ script, beat, concerns, times, onTime }: { script: AdScript; beat: ScriptBeat; concerns: Concern[]; times: BeatTime[]; onTime: (seconds: number) => void }) {
  const ad = useAd();
  const hook = frontHook(ad.hooks, useFront((s) => s.hookId));
  const draft = useAdDraft(script, hook);
  const [tab, setTab] = useState<'beat' | 'check'>('beat');
  return (
    <aside className={css.panel}>
      <div className={css.phone}><AdPhone draft={draft} script={script} hook={hook} from={times.find((t) => t.id === beat.id)?.start ?? 0} times={times} onTime={onTime} /></div>
      <PhoneTools own seconds={totalSeconds(times)} hook={hook} onHook={(hookId) => useFront.setState({ hookId })} />
      <Segmented label="Beat or check" className={css.tabs} value={tab} onChange={setTab} options={[{ value: 'beat', label: nameOf(beat) }, { value: 'check', label: concerns.length ? `Check ${concerns.length}` : 'Check' }]} />
      <div className={css.tabBody}>
        {tab === 'beat' ? <BeatHelp key={beat.id} script={script} beat={beat} /> : <Checks script={script} concerns={concerns} />}
      </div>
    </aside>
  );
}

const CHANGES = [
  { name: 'Other versions', wish: '' },
  { name: 'Shorter', wish: 'Make it shorter: half the words, same point.' },
  { name: 'More concrete', wish: 'Make it more concrete: a thing, a number from the facts, or a moment, instead of a general word.' },
  { name: 'The way people talk', wish: 'Make it sound like somebody talking to a friend. Contractions, short sentences, no advertising words.' },
];

/** What this beat is for, and other ways to say it. */
function BeatHelp({ script, beat }: { script: AdScript; beat: ScriptBeat }) {
  const ad = useAd();
  const claude = useClaude();
  const working = useDoing((s) => s.beat);
  const found = useVersions((s) => s[beat.id]);
  const [wish, setWish] = useState('');
  const price = useClaudePrice(() => versionsPrice(script, beat));
  const { facts, awareness } = contextFor(ad, angleOf(ad, script.angleId));
  const pace = paceOf(ad.voice.speed);
  const wanted = useDirection(script, beat);
  const there = measured(wanted);
  const silent = isSilent(script);
  const asks = useMemo(() => (beat.role === 'cta' ? endings(facts, awareness, silent).filter((e) => (silent ? e.overlay !== beat.overlay : e.vo !== beat.vo)).slice(0, 8) : []), [beat.role, beat.vo, beat.overlay, facts, awareness, silent]);
  const rewrite = (title: string, ask: string) => void rewriteBeat(script, beat, title, ask);
  return (
    <div className={css.help}>
      <div className={css.goal}><p><b>Its job</b>{wanted.goal}</p>{!silent && <p><b>Say</b>{wanted.vo}</p>}<p><b>{silent ? 'Write' : 'Show'}</b>{wanted.overlay}</p></div>
      {there && <p className={css.quiet}>{there}</p>}
      {beat.role === 'hook' && <p className={css.quiet}>{pickedHooks(ad).length ? 'In the ads, the hooks of your test stand here one after the other.' : 'Pick hooks for the test, and each of them gets this place once.'} <button type="button" onClick={() => goTo('hooks')}>Go to the hooks</button></p>}
      <div className={css.ways}>
        {claude
          ? CHANGES.map((c) => <Button key={c.name} size="sm" variant="aiSoft" disabled={!!working} onClick={() => rewrite(c.name, c.wish)}>{c.name}</Button>)
          : <Button size="sm" onClick={() => rewrite('From the library', '')}>Other versions from the library</Button>}
      </div>
      {claude && <p className={css.quiet}>Claude writes four each time, for {price}.</p>}
      {claude ? (
        <form className={css.ask} onSubmit={(e) => { e.preventDefault(); if (wish.trim()) rewrite(wish.trim(), `The person asks: ${wish.trim()}`); }}>
          <input value={wish} aria-label="How this beat should change" placeholder="Mention the weight" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <ClaudeButton type="submit" cost={() => versionsPrice(script, beat)} disabled={!wish.trim() || !!working}>Ask</ClaudeButton>
        </form>
      ) : <p className={css.quiet}>With a Claude key you can also ask for changes in your own words. <button type="button" onClick={() => openSettings('keys')}>Add a key</button></p>}
      {working?.about === beat.id && <p className={css.working}><Spinner size={12} /><span>{working.label}</span><button type="button" onClick={working.stop}>Stop</button></p>}
      {found && <h3>{found.title}</h3>}
      {found?.list.map((v) => <VersionCard key={`${v.vo} ${v.overlay}`} vo={v.vo} overlay={v.overlay} silent={silent} note={v.visual} seconds={timeFor(v, pace)} now={v.vo === beat.vo && v.overlay === beat.overlay} onUse={() => takeVersion(script, beat, v)} />)}
      {found && !found.list.length && !working && <p className={css.quiet}>The library has no other version that your facts can carry. Add more about the product, or write it yourself.</p>}
      {asks.length > 0 && <h3>Other ways to ask</h3>}
      {asks.map((e) => <VersionCard key={e.id} title={e.name} vo={e.vo} overlay={e.overlay} silent={silent} note={e.why} sure={e.sure} seconds={timeFor(e, pace)} onUse={() => takeVersion(script, beat, { vo: e.vo, overlay: e.overlay, visual: '', shotId: null })} />)}
    </div>
  );
}

function VersionCard({ title, vo, overlay, silent, note, sure = true, seconds, now = false, onUse }: { title?: string; vo: string; overlay: string; silent: boolean; note: string; sure?: boolean; seconds: number; now?: boolean; onUse: () => void }) {
  return (
    <article className={css.version}>
      {title && <header><b>{title}</b>{!sure && <Tag tone="warn" title="It describes an offer, a page or terms you may not have">Only if true</Tag>}</header>}
      <p>{silent ? overlay : vo || 'No voice, only the text on screen.'}</p>
      <small>{[!silent && overlay && `"${overlay}"`, `${seconds.toFixed(1)} s${vo ? '' : ' to read'}`].filter(Boolean).join(' · ')}</small>
      {note && <small>{note}</small>}
      <Button size="sm" disabled={now} icon={now ? <Check size={13} /> : undefined} onClick={onUse}>{now ? 'In use' : 'Use it'}</Button>
    </article>
  );
}

function Checks({ script, concerns }: { script: AdScript; concerns: Concern[] }) {
  if (!concerns.length) return <p className={css.fine}><Check size={14} />Nothing to object to. No figure without a source, no rule of the chosen platforms broken, and every line fits its time.</p>;
  return (
    <ul className={css.concerns}>
      {concerns.map((c, i) => {
        const beat = script.beats.find((b) => b.id === c.beatId);
        return (
          <li key={i} data-tone={c.tone}>
            {c.tone === 'block' ? <OctagonAlert size={14} /> : <TriangleAlert size={14} />}
            <button type="button" onClick={() => setOpen({ cardId: c.beatId })}>
              <b>{c.title}</b>
              <small>{beat && nameOf(beat)}, {c.field === 'vo' ? 'voice' : 'text on screen'}{c.tone === 'block' && ', likely to be rejected'}</small>
              <span>{c.why} {c.fix}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
