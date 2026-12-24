import { readingSeconds, type AdHook } from '@cutroom/core';
import { getAngle } from '@cutroom/core/marketing';
import { Eye, Frame, Lightbulb, OctagonAlert, Plus, Replace, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { ClaudeButton, Thumb, useClaudePrice } from '../../../kit';
import { openSettings } from '../../../state/app';
import { run, useProject, useProjectStore } from '../../../state/project';
import { Button, IconButton, Segmented, Spinner, Switch, Tip } from '../../../ui';
import type { Direction, HookDraft } from '../craft/hooks';
import { matchFootage, sourceOf } from '../craft/match';
import { patternOf } from '../craft/patterns';
import { familyName, leadingShape } from '../craft/plan';
import { hookCondition, PARTS, scoreHook, type HookScore } from '../craft/score';
import { paceOf } from '../craft/script';
import { countWords, lower, secondsToSay } from '../craft/wording';
import { addProposals, dropProposal, takeProposal, useProposals, varyHook, varyPrice } from '../flow';
import { cardOfHook, givePicture, onlyRead, usableAsset } from '../media/card';
import { hookDraft } from '../media/draft';
import { ShotPicker, Trouble } from '../media/ShotPicker';
import { canSpeak, speak } from '../media/speech';
import { VoiceChoice, VoiceTake } from '../media/VoiceTake';
import { Screen } from '../parts/Screen';
import { angleOf, contextFor, hookNumber, scoreIn, setOpen, useAd, useClaude, useDoing, useOpen } from '../state';
import { DIRECTIONS } from '../writer/hooks';
import { Score, scoreTone } from './HookRow';
import css from './hooks.module.css';

const useLook = create(() => ({ zones: false, aloud: true }));

/** Everything about one hook: how it looks and sounds, why it scores what it scores, and how to take it further. */
export function HookPanel({ hook }: { hook: AdHook }) {
  const ad = useAd();
  const tab = useOpen((s) => s.tab);
  const aspect = useProject(leadingShape);
  const score = scoreIn(ad, hook);
  const issues = score.issues.length;
  return (
    <aside className={css.panel} aria-label={`Hook ${hookNumber(ad, hook.id)}`}>
      <Phone hook={hook} score={score} />
      <Segmented label="About this hook" className={css.tabs} value={tab} onChange={(t) => setOpen({ tab: t })} options={[
        { value: 'score', label: issues ? `Score · ${issues}` : 'Score', title: issues ? 'Why it scores this, and what a platform might object to' : 'Why it scores this' },
        { value: 'vary', label: 'Vary' }, { value: 'picture', label: 'Picture' }, { value: 'voice', label: 'Voice' },
      ]} />
      <div key={hook.id} className={css.tabBody}>
        {tab === 'score' && <ScoreTab hook={hook} score={score} />}
        {tab === 'vary' && <VaryTab hook={hook} />}
        {tab === 'picture' && <ShotPicker card={cardOfHook(ad, hook)} aspect={aspect} />}
        {tab === 'voice' && (onlyRead(ad) ? <VoiceTake card={cardOfHook(ad, hook, true)} /> : <><VoiceChoice /><VoiceTake card={cardOfHook(ad, hook)} /></>)}
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The first seconds, on a phone

function Phone({ hook, score }: { hook: AdHook; score: HookScore }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { zones, aloud } = useLook();
  const { ad, assets, brand } = project;
  const card = cardOfHook(ad, hook);
  const read = onlyRead(ad);
  const angle = angleOf(ad, hook.angleId);
  const picture = usableAsset(assets, hook.assetId);
  const stand = useMemo(() => (picture ? null : (matchFootage({ role: 'hook', visual: hook.visual, vo: hook.verbal, shotId: hook.shotId, seconds: 3 }, { assets, ad: { product: ad.product } }, transcripts)[0] ?? null)), [picture, assets, ad.product, transcripts, hook.visual, hook.verbal, hook.shotId]);
  const shown = useDeferredValue(hook);
  const aspect = leadingShape(project);
  const draft = useMemo(() => hookDraft(project, transcripts, shown, stand && { assetId: stand.asset.id, sourceIn: stand.sourceIn }, aspect, read), [shown, stand, aspect, read, assets, brand, ad.voice, ad.platforms, ad.captionPreset, ad.captionStyle, transcripts]);
  const pace = paceOf(ad.voice.speed);
  const words = countWords(hook.verbal);
  const silent = !read && !hook.voAssetId && canSpeak();
  const hush = useRef(() => {});
  useEffect(() => () => hush.current(), []);
  const playing = (on: boolean) => {
    hush.current();
    if (on && silent && useLook.getState().aloud) hush.current = speak(hook.verbal, ad.voice.speed);
  };
  return (
    <div className={css.top}>
      <div className={css.phone}>
        <Screen draft={draft} subject={hook.id} zones={zones} onPlaying={playing} />
      </div>
      <div className={css.facts}>
        <div className={css.headline}>
          <Score score={score} large />
          <div><b>{hookNumber(ad, hook.id)}</b><small>{score.by === 'claude' ? 'by Claude' : 'by rules'}</small></div>
        </div>
        <label className={css.inTest}><Switch label="In the test" checked={hook.picked} onChange={(picked) => run('set_hook', { hookId: hook.id, picked })} />In the test</label>
        <dl>
          <dt>{read ? 'Read in' : 'Said in'}</dt><dd data-long={words > 14 || undefined}>{(read ? readingSeconds(hook.verbal) : secondsToSay(hook.verbal, pace)).toFixed(1)} s, {words} words</dd>
          <dt>Opens as</dt><dd>{familyName(hook)}</dd>
          {angle && <><dt>Argues</dt><dd title={angle.title}>{angle.title}</dd></>}
          {!picture && !stand && hook.visual && <><dt>Shows</dt><dd className={css.shows} title={hook.visual}>{hook.visual}</dd></>}
        </dl>
        <Trouble card={card} small />
        {stand && (
          <div className={css.stand}>
            <Thumb asset={stand.asset} at={stand.sourceIn} badge={false} className={css.standThumb} />
            <p>Stand-in from your library. <button type="button" onClick={() => givePicture(card, stand.asset.id, stand.sourceIn, sourceOf(stand.asset))}>Use it</button></p>
          </div>
        )}
        {!picture && !stand && !card.jobId && <button type="button" className={css.need} onClick={() => setOpen({ tab: 'picture' })}><Plus size={13} />Opening shot</button>}
        <div className={css.looks}>
          <IconButton size="sm" on={zones} label="Show what the apps cover" icon={<Frame size={14} />} onClick={() => useLook.setState({ zones: !zones })} />
          {silent && <IconButton size="sm" on={aloud} label={aloud ? 'This computer reads the line when you play it' : 'Read the line aloud when playing'} icon={aloud ? <Volume2 size={14} /> : <VolumeX size={14} />} onClick={() => { hush.current(); useLook.setState({ aloud: !aloud }); }} />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Why this score

function ScoreTab({ hook, score }: { hook: AdHook; score: HookScore }) {
  const ad = useAd();
  const angle = angleOf(ad, hook.angleId);
  const pattern = patternOf(hook.patternId);
  const condition = hookCondition(hook, contextFor(ad, angle).facts);
  const claude = useClaude();
  const price = useClaudePrice(() => varyPrice(hook));
  const long = score.fix?.part === 'spoken';
  return (
    <div className={css.why}>
      <p className={css.reason}>{score.reason}</p>
      <ul className={css.parts}>
        {score.parts.map((p, i) => {
          const share = p.points / p.max;
          return (
            <li key={p.id} data-tone={scoreTone(share * 100)}>
              <Tip label={PARTS[i]!.about} side="left"><span>{PARTS[i]!.label}</span></Tip>
              <i><i style={{ width: `${share * 100}%` }} /></i>
              <em>{p.points}<small>/{p.max}</small></em>
              {score.by === 'app' && <p>It {p.note}.</p>}
            </li>
          );
        })}
      </ul>
      {score.fix && <p className={css.fix}><Lightbulb size={14} /><span><b>Would help most: </b>{score.fix.text} <button type="button" onClick={() => { setOpen({ tab: 'vary' }); void varyHook(hook, long ? 'shorter' : 'sharper'); }}>Show {long ? 'shorter' : 'sharper'} ones</button>{claude && ` (${price})`}</span></p>}
      {score.issues.map((issue) => (
        <div key={`${issue.where} ${issue.index} ${issue.ruleId}`} className={css.problem} data-block={issue.severity === 'block' || undefined}>
          {issue.severity === 'block' ? <OctagonAlert size={14} /> : <TriangleAlert size={14} />}
          <div><b>{issue.severity === 'block' ? 'Likely to be rejected' : 'Needs proof'}: "{issue.match}"</b><p>{issue.why}</p><p>{issue.fix}</p></div>
        </div>
      ))}
      {condition && <div className={css.only}><Eye size={14} /><p><b>{{ shot: 'Has to be filmed for real.', person: 'Has to come from somebody who lived it.', business: 'Has to be true for your business.' }[condition.by]}</b> {condition.text}</p></div>}
      {pattern ? (
        <div className={css.pattern}>
          <h3>{pattern.name}</h3>
          <p>{pattern.why}</p>
          <p><b>Not when</b> {lower(pattern.avoidWhen)}</p>
          {angle && !pattern.angles.includes(angle.patternId) && getAngle(angle.patternId) && <p>It rarely opens "{angle.title}", so the next line has to build the bridge.</p>}
        </div>
      ) : <p className={css.quiet}>Written without a pattern from the library. In a test it counts as a kind of its own.</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Variations

function VaryTab({ hook }: { hook: AdHook }) {
  const ad = useAd();
  const claude = useClaude();
  const working = useDoing((s) => s.vary);
  const found = useProposals((s) => s[hook.id]);
  const [wish, setWish] = useState('');
  const price = useClaudePrice(() => varyPrice(hook));
  const context = contextFor(ad, angleOf(ad, hook.angleId));
  const scored = useMemo(() => (found?.drafts ?? []).map((draft) => ({ draft, score: scoreHook(draft, context) })), [found, context]);
  return (
    <div className={css.vary}>
      <div className={css.directions}>
        {(Object.keys(DIRECTIONS) as Direction[]).map((d) => <button key={d} type="button" disabled={!!working} onClick={() => void varyHook(hook, d)}><b>{DIRECTIONS[d].name}</b><small>{DIRECTIONS[d].about}</small></button>)}
      </div>
      {claude && <p className={css.quiet}>Claude writes five each time, for {price}.</p>}
      {claude ? (
        <form className={css.wish} onSubmit={(e) => { e.preventDefault(); if (wish.trim()) void varyHook(hook, null, wish); }}>
          <input value={wish} aria-label="How it should change" placeholder="Make it about Sunday mornings" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <ClaudeButton type="submit" cost={() => varyPrice(hook)} busy={!!working} disabled={!wish.trim()}>Ask</ClaudeButton>
        </form>
      ) : <p className={css.quiet}>These come from the library. Claude also takes wishes such as "make it about Sunday mornings". <button type="button" onClick={() => openSettings('keys')}>Add a key</button></p>}
      {working?.about === hook.id && <p className={css.working}><Spinner size={12} /><span>{working.label}</span><button type="button" onClick={working.stop}>Stop</button></p>}
      {scored.length > 0 && <header><h3>{found!.title}</h3>{scored.length > 1 && <button type="button" onClick={() => addProposals(hook, found!.drafts)}>Add all {scored.length}</button>}</header>}
      {scored.map(({ draft, score }) => <Proposal key={`${draft.verbal} ${draft.onScreen}`} hook={hook} draft={draft} score={score} />)}
      {found && !scored.length && !working && <p className={css.quiet}>{found.title}: nothing left here. Try another direction{claude ? ', or say what you want' : ''}.</p>}
    </div>
  );
}

function Proposal({ hook, draft, score }: { hook: AdHook; draft: HookDraft; score: HookScore }) {
  return (
    <article className={css.proposal}>
      <Score score={score} />
      <div>
        <b>{draft.verbal}</b>
        <p>{[draft.onScreen && `"${draft.onScreen}"`, familyName(draft), `${secondsToSay(draft.verbal).toFixed(1)} s`].filter(Boolean).join(' · ')}</p>
        {score.issues[0] && <p className={css.issue} data-block={score.issues[0].severity === 'block' || undefined}><TriangleAlert size={12} /><span>"{score.issues[0].match}" {score.issues[0].why}</span></p>}
        <div>
          <Button size="sm" icon={<Plus size={13} />} onClick={() => addProposals(hook, [draft])}>Add</Button>
          <Button size="sm" variant="ghost" icon={<Replace size={13} />} onClick={() => takeProposal(hook, draft)}>Use instead</Button>
        </div>
      </div>
      <IconButton size="sm" label="Not this one" icon={<X size={13} />} onClick={() => dropProposal(hook.id, draft)} />
    </article>
  );
}
