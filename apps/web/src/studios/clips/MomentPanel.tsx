import { headlineOf, listenerFirst, movedSince, type Asset, type ClipCandidate, type Range, type Sequence, type TranscriptWord } from '@cutroom/core';
import { CLIP_CRITERIA } from '@cutroom/core/marketing';
import { Check, ChevronLeft, ChevronRight, CircleAlert, CopyPlus, Ellipsis, Merge, Pause, Play, RefreshCw, ScanFace, Scissors, Sparkles, StepForward, Trash2, TriangleAlert, Undo2, WandSparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useWho } from '../../ai/who';
import { placeText } from '../../editor/panels/transcript/text';
import { ClaudeButton } from '../../kit';
import { cx, list, plural } from '../../lib/format';
import { endCoalescing, endLive, liveEdit, run, useProject } from '../../state/project';
import { Button, IconButton, Input, Menu, Segmented, Tip, type ButtonProps } from '../../ui';
import { openTimeline } from '../visit';
import { askAgain } from './Again';
import { endOf, goneOf, playedOf, secondsIn, useCutOf, type CutView } from './cuts';
import { decide, duplicate, following, join, openOn, remove, setEdge, split } from './edits';
import { findMoments, searchCost, useSearch } from './find';
import { openingsFrom } from './finder';
import { ideasPrice, otherHeadlines, otherOpenings, useIdeas } from './ideas';
import css from './moment.module.css';
import { useClaude } from './MomentList';
import { linesIn, rangesOf, stepEdge, stretchOf, wholeLines, type Line } from './moments';
import { playStage, seekStage, toggleStage, useStage } from './playback';
import { useProducing } from './produce';
import { RunningWords, SourcePlayer } from './SourcePlayer';
import { goTo } from './state';
import { Strip } from './Strip';

interface Props {
  asset: Asset;
  moment: ClipCandidate;
  words: TranscriptWord[];
  lines: Line[];
}

/** The finished clip of a moment, while there is one. */
const useClip = ({ sequenceId }: ClipCandidate): Sequence | undefined => useProject((p) => p.sequences[sequenceId ?? '']);

export function MomentPanel({ asset, moment, words, lines }: Props) {
  const cut = useCutOf(asset);
  const ranges = useMemo(() => playedOf(moment, cut), [moment, cut]);
  const listener = useListener(asset, moment, words);
  const clip = useClip(moment);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    seekStage(ranges[0]!.start);
    box.current!.scrollTop = 0;
  }, [moment.id]);
  return (
    <section ref={box} className={css.moment} aria-label={moment.title}>
      <Head key={`name ${moment.id}`} moment={moment} lines={lines} />
      {clip && <AlreadyMade moment={moment} sequenceId={clip.id} />}
      <div className={css.screen}><SourcePlayer asset={asset} ranges={ranges} /></div>
      {lines.length > 0 && <RunningWords lines={lines} words={words} />}
      <Strip key={`strip ${moment.id}`} asset={asset} moment={moment} words={words} lines={lines} />
      <Transport moment={moment} ranges={ranges} />
      {cut && <CutOut moment={moment} cut={cut} />}
      {lines.length > 0 ? <Ends moment={moment} words={words} lines={lines} listener={listener} /> : <Here moment={moment} />}
      <div className={css.details}>
        <div>
          <HeadlineEditor moment={moment} lines={lines} />
          {(lines.length > 0 || moment.opening) && <OpeningEditor moment={moment} lines={lines} />}
        </div>
        <Judgement moment={moment} lines={lines} listener={listener} />
      </div>
    </section>
  );
}

function Head({ moment, lines }: { moment: ClipCandidate; lines: Line[] }) {
  const { id, title, status } = moment;
  const next = following(moment);
  const made = status === 'made';
  return (
    <header className={css.head}>
      <input
        className={css.title}
        value={title}
        aria-label="Name of this moment"
        onChange={(e) => run('set_candidate', { candidateId: id, title: e.target.value.slice(0, 200) }, { coalesce: `title ${id}` })}
        onBlur={endCoalescing}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()}
      />
      {!made && (
        <>
          <Tip label={status === 'rejected' ? 'Take it back' : 'Not this one'} shortcut="moments.reject">
            <Button variant="ghost" icon={status === 'rejected' ? <Undo2 size={14} /> : <X size={14} />} onClick={() => decide(id, 'rejected')}>{status === 'rejected' ? 'Take back' : 'Reject'}</Button>
          </Tip>
          <Tip label={status === 'kept' ? 'Kept. Press again to undo' : 'Make a clip of it'} shortcut="moments.keep">
            <Button className={cx(css.keep, status === 'kept' && css.kept)} aria-pressed={status === 'kept'} icon={<Check size={14} />} onClick={() => decide(id, 'kept')}>{status === 'kept' ? 'Kept' : 'Keep'}</Button>
          </Tip>
        </>
      )}
      <Menu
        align="end"
        trigger={<IconButton label="More" icon={<Ellipsis size={16} />} />}
        entries={() => [
          { label: 'Split at the voice', icon: <Scissors size={14} />, disabled: made, run: () => split(id, useStage.getState().time, lines) },
          { label: next ? `Join with "${next.title.slice(0, 40)}"` : 'Join with the next moment', icon: <Merge size={14} />, disabled: made || !next, run: () => join(id, lines) },
          { label: 'Copy, to try another opening', icon: <CopyPlus size={14} />, run: () => duplicate(id) },
          'line',
          { label: 'Remove from the list', icon: <Trash2 size={14} />, tone: 'danger', disabled: made, run: () => remove(id) },
        ]}
      />
    </header>
  );
}

/** Trimming on after having seen the clip is normal work, so everything here stays open. */
function AlreadyMade({ moment, sequenceId }: { moment: ClipCandidate; sequenceId: string }) {
  const moved = useProject((p) => movedSince(p, moment));
  const now = useProducing((s) => s.now);
  const show = () => {
    openTimeline(sequenceId);
    goTo('review');
  };
  return (
    <div className={css.made} data-old={moved || undefined}>
      <p>{moved ? <CircleAlert size={13} /> : <Check size={13} />} {moved ? 'Already a clip. What is marked here now is not in it yet.' : moved === false ? 'Already a clip, cut as it is marked here.' : 'Already a clip. Another start or end is in it once it is made again.'}</p>
      <Button size="sm" onClick={show}>Show the clip</Button>
      <Tip label="Cuts it anew from what is marked here, in the style as it is now. Another headline and corrected words are in it without this. Asks first when there is work of yours on its timeline.">
        <Button size="sm" variant={moved ? 'primary' : 'secondary'} busy={!!now} icon={<RefreshCw size={12} />} onClick={() => askAgain(sequenceId)}>{now?.doing ?? 'Make again'}</Button>
      </Tip>
    </div>
  );
}

/** What is missing of a moment on the finished cut that clips are taken from. */
function CutOut({ moment, cut }: { moment: ClipCandidate; cut: CutView }) {
  const gone = goneOf(moment, cut);
  if (!gone) return null;
  return (
    <p className={css.gone}>
      <Scissors size={13} /> {gone.mostly ? `Most of this was cut out of "${cut.seq.name}", so its clip shows the recording itself.` : `${plural(Math.round(gone.seconds), 'second')} of this ${Math.round(gone.seconds) === 1 ? 'was' : 'were'} cut out of "${cut.seq.name}" and ${Math.round(gone.seconds) === 1 ? 'stays' : 'stay'} out.`}
    </p>
  );
}

function Transport({ moment, ranges }: { moment: ClipCandidate; ranges: Range[] }) {
  const playing = useStage((s) => s.playing);
  const { minSeconds, maxSeconds } = useProject((p) => p.clip.recipe);
  const seconds = secondsIn(ranges);
  const odd = seconds > maxSeconds * 1.02 ? `Longer than the ${maxSeconds} seconds you asked for.` : seconds < minSeconds * 0.98 ? `Shorter than the ${minSeconds} seconds you asked for.` : '';
  return (
    <div className={css.transport}>
      <IconButton label={playing ? 'Pause' : 'Play the moment'} shortcut="edit.play" variant="secondary" icon={playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />} onClick={() => toggleStage(ranges)} />
      <Tip label="Play the last four seconds"><Button variant="ghost" icon={<StepForward size={14} />} onClick={() => playStage(endOf(ranges, 4))}>Hear the end</Button></Tip>
      <span className={css.push} />
      <span className={css.times}>{placeText(moment.start)} to {placeText(moment.end)}</span>
      <Tip label={odd || 'Before pauses and filler words are cut out'}><b className={css.length} data-odd={odd ? true : undefined}>{seconds.toFixed(1)} s</b></Tip>
    </div>
  );
}

/** Sets the ends by ear, where there are no lines to go by. */
function Here({ moment: { id } }: { moment: ClipCandidate }) {
  const set = (edge: 'start' | 'end') => () => setEdge(id, edge, useStage.getState().time, []);
  return (
    <div className={css.here}>
      <p>Play it, and set both ends where you hear them.</p>
      <Tip label="Starts at the place that is playing" shortcut="moments.start"><Button size="sm" onClick={set('start')}>Start here</Button></Tip>
      <Tip label="Ends at the place that is playing" shortcut="moments.end"><Button size="sm" onClick={set('end')}>End here</Button></Tip>
    </div>
  );
}

interface Listener {
  short: string;
  all: string;
}

/** Whose face goes with the first words when it is not that of whoever says them. The marks go by the words alone. A finished cut has its own cameras for that. */
function useListener(asset: Asset, moment: ClipCandidate, words: TranscriptWord[]): Listener | null {
  const who = useWho(asset.id);
  const onCut = !!useCutOf(asset);
  const { start, end } = rangesOf(moment)[0]!;
  return useMemo(() => {
    const first = onCut ? null : listenerFirst(who, words, { start, end });
    if (!first) return null;
    const seen = `${list(first.seen)} ${first.seen.length > 1 ? 'are' : 'is'}`;
    return { short: `${seen} seen`, all: `${seen} in the picture for the first ${(first.until - start).toFixed(1)} s, while ${first.speaks} speaks. Start later, or lay another picture over it in the timeline.` };
  }, [who, onCut, words, start, end]);
}

/** The first and last line, as far as they are in the clip, and buttons to take in or give up one more. */
function Ends({ moment, words, lines, listener }: { moment: ClipCandidate; words: TranscriptWord[]; lines: Line[]; listener: Listener | null }) {
  const inside = linesIn(lines, moment);
  if (!inside) return null;
  const row = (edge: 'start' | 'end') => {
    const at = edge === 'start' ? inside.from : inside.to;
    const line = lines[at]!;
    const [heard, cut] = [true, false].map((wanted) => words
      .filter((w) => w.start > line.start - 0.01 && w.end < line.end + 0.01 && ((w.start + w.end) / 2 >= moment.start && (w.start + w.end) / 2 <= moment.end) === wanted).map((w) => w.text.trim()).join(' '));
    const outer = cut || lines[edge === 'start' ? at - 1 : at + 1]?.text;
    const move = (direction: 1 | -1) => setEdge(moment.id, edge, stepEdge(wholeLines(lines), edge, moment[edge], direction), lines);
    return (
      <div className={css.end} data-edge={edge}>
        <small>{edge === 'start' ? 'Starts with' : 'Ends with'}</small>
        <p>
          {edge === 'start' && outer && <span title="Said just before. Not in the clip.">{outer} </span>}
          <b>{heard}</b>
          {edge === 'end' && outer && <span title="Said just after. Not in the clip."> {outer}</span>}
        </p>
        <span>
          {edge === 'start' && listener && !moment.opening && <Tip label={listener.all}><em className={css.listener}><ScanFace size={13} /> {listener.short}</em></Tip>}
          <IconButton size="sm" label={edge === 'start' ? 'Start one sentence earlier' : 'End one sentence earlier'} icon={<ChevronLeft size={14} />} onClick={() => move(-1)} />
          <IconButton size="sm" label={edge === 'start' ? 'Start one sentence later' : 'End one sentence later'} icon={<ChevronRight size={14} />} onClick={() => move(1)} />
        </span>
      </div>
    );
  };
  return <div className={css.ends}>{row('start')}{row('end')}</div>;
}

const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className={css.section}>
    <header><h3>{title}</h3>{action}</header>
    {children}
  </section>
);

/** The button that asks for more: Claude with a key, for the price on it, the words themselves without. */
function IdeasButton({ cost, children, ...rest }: Pick<ButtonProps, 'variant' | 'busy' | 'disabled' | 'onClick' | 'children'> & { cost: () => number }) {
  return useClaude() ? <ClaudeButton size="sm" variant="aiSoft" cost={cost} {...rest}>{children}</ClaudeButton> : <Button size="sm" icon={<WandSparkles size={12} />} {...rest}>{children}</Button>;
}

function HeadlineEditor({ moment, lines }: { moment: ClipCandidate; lines: Line[] }) {
  const { id, headline } = moment;
  const ideas = useIdeas((s) => s.headlines[id]);
  const busy = useIdeas((s) => !!s.busy[`headlines ${id}`]);
  const count = headline.trim().split(/\s+/).filter(Boolean).length;
  const clip = useClip(moment);
  const shown = clip && headlineOf(clip)?.text?.text === headline;
  return (
    <Section title="Headline on screen" action={lines.length > 0 && <IdeasButton busy={busy} cost={() => ideasPrice('headlines', moment, lines)} onClick={() => void otherHeadlines(moment, lines)}>{ideas?.length ? 'Five more' : 'Five others'}</IdeasButton>}>
      <Input value={headline} placeholder="Who is talking, or what is at stake" aria-label="Headline on screen" maxLength={120} onChange={(e) => liveEdit(`headline ${id}`, [{ name: 'set_candidate', input: { candidateId: id, headline: e.target.value } }])} onBlur={endLive} />
      <small className={css.note} data-odd={count > 9 || undefined}>{count > 9 ? `${count} words. Nine or fewer can be read in two seconds.` : `Shown for the first seconds. ${shown ? 'The finished clip changes with it.' : 'It tells a stranger what this is about.'}`}</small>
      {ideas && (
        <ul className={css.ideas}>
          {ideas.map((idea) => (
            <li key={idea.text}><button type="button" aria-pressed={idea.text === headline} onClick={() => run('set_candidate', { candidateId: id, headline: idea.text.slice(0, 120) })}><span>{idea.text}</span><small>{idea.way}</small></button></li>
          ))}
          {!ideas.length && <li className={css.note}>Nothing else in this moment is short enough for a headline.</li>}
        </ul>
      )}
    </Section>
  );
}

function OpeningEditor({ moment, lines }: { moment: ClipCandidate; lines: Line[] }) {
  const { id, opening } = moment;
  const ideas = useIdeas((s) => s.openings[id]);
  const busy = useIdeas((s) => !!s.busy[`openings ${id}`]);
  const claude = useClaude();
  const [choosing, setChoosing] = useState(false);
  const inside = stretchOf(lines, moment);
  const local = useMemo(() => (inside ? openingsFrom(lines, inside, 3).map((line) => ({ line, why: '' })) : []), [lines, inside?.from, inside?.to]);
  const list = ideas ?? local;
  const spoken = opening && (lines.find((l) => Math.abs(l.start - opening.start) < 0.05)?.text ?? 'Your own choice of words');
  const open = choosing || !!opening;
  return (
    <Section title="Opening" action={open && claude ? <IdeasButton busy={busy} cost={() => ideasPrice('openings', moment, lines)} onClick={() => void otherOpenings(moment, lines)}>Let Claude choose</IdeasButton> : undefined}>
      <Segmented
        label="Opening"
        value={open ? 'teaser' : 'plain'}
        onChange={(value) => {
          setChoosing(value === 'teaser');
          if (value === 'plain' && opening) openOn(id, null);
          else if (value === 'teaser' && !opening && list[0]) openOn(id, list[0].line);
        }}
        options={[{ value: 'plain', label: 'From its first line' }, { value: 'teaser', label: 'Teaser first', title: 'Teaser first, also called a cold open', disabled: !list.length }]}
      />
      {open && (
        <>
          {spoken && <p className={css.teaser}>Plays first: "{spoken}"</p>}
          <ul className={css.ideas}>
            {list.map(({ line, why }) => (
              <li key={line.start}><button type="button" aria-pressed={opening?.start === line.start} onClick={() => openOn(id, line)}><span>{line.text}</span>{why && <small>{why}</small>}</button></li>
            ))}
            {!list.length && <li className={css.note}>The first line is already the strongest.</li>}
          </ul>
          <small className={css.note}>You can also select any words in the transcript and open on them.</small>
        </>
      )}
      {!open && <small className={css.note}>A strong line from later, played first, makes people wait for the rest.</small>}
    </Section>
  );
}

/** How many others are looked for that work like this one. */
const ALIKE = 4;

function Judgement({ moment, lines, listener }: { moment: ClipCandidate; lines: Line[]; listener: Listener | null }) {
  const { score, scores, why, origin, assetId } = moment;
  const warnings = [...moment.warnings, ...(listener ? [listener.all] : [])];
  const claude = useClaude();
  const searching = useSearch((s) => s.now !== null);
  const parts = CLIP_CRITERIA.filter((c) => scores[c.id] !== undefined);
  return (
    <Section
      title={origin === 'ai' ? 'What Claude thinks' : parts.length ? 'How it scores' : 'About it'}
      action={lines.length > 0 && <IdeasButton variant="ghost" busy={searching} cost={() => searchCost(lines, ALIKE)} onClick={() => void findMoments(assetId, { by: claude ? 'claude' : 'local', like: moment, count: ALIKE })}>More like this</IdeasButton>}
    >
      <div className={css.verdict} data-ai={origin === 'ai' || undefined}>
        {score > 0 && <b>{score}</b>}
        <p>{why}</p>
      </div>
      {warnings.length > 0 && <ul className={css.warnings} aria-label={plural(warnings.length, 'thing to check', 'things to check')}>{warnings.map((w) => <li key={w}><TriangleAlert size={12} /> {w}</li>)}</ul>}
      {parts.length > 0 && (
        <dl className={css.parts} data-ai={origin === 'ai' || undefined}>
          {parts.map((c) => {
            const mark = scores[c.id]!;
            return (
              <Tip key={c.id} side="left" label={`${c.question} ${mark >= 5 ? c.high : c.low}`}>
                <div>
                  <dt>{c.name}</dt>
                  <dd><i style={{ width: `${mark * 10}%` }} /></dd>
                  <dd>{Math.round(mark)}</dd>
                </div>
              </Tip>
            );
          })}
        </dl>
      )}
      {origin !== 'ai' && parts.length > 0 && <small className={css.note}>Estimated from wording, pauses and loudness. Whether it is interesting is for you to judge.</small>}
    </Section>
  );
}
