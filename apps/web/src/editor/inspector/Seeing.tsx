/** What needs a look at every frame: following something in the picture, hiding faces and holding a shaky shot still. */
import { ALONG, STEADY_ZOOM, bestLook, clipEnd, clipSource, clockTime, exactFps, hiddenBetween, isFollowed, unmeasured, type Appearance, type Clip, type Job } from '@cutroom/core';
import { Check, Crosshair, ScanFace, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { follow, followRest, footageUnder, hideFaces, lastSeen, lostWords, peopleIn, steady, type Followed, type Use } from '../../ai/seeing';
import { plural } from '../../lib/format';
import { facePictures } from '../../local';
import { showError, toast, useApp } from '../../state/app';
import { getProject, getSequence, liveEdit, run, runEdits, undo, useSequence } from '../../state/project';
import { cancelJob, runTask } from '../../state/tasks';
import { currentFrame, seek } from '../../state/transport';
import { Button, IconButton, Input, Progress } from '../../ui';
import { endMark, startMark, useMark } from '../preview/mark';
import { localFrame } from '../properties';
import { ChoiceRow, Line, SelectRow, SliderRow, ToggleRow, plain } from './fields';
import css from './inspector.module.css';
import making from './making.module.css';
import { active } from './remake';
import { Group, Part, Section } from './section';
import own from './seeing.module.css';
import { useWork } from './work';

const percent = { scale: 100, unit: '%' };
const still = (): void => {};
const keyOf = (clips: Clip[]): string => clips.map((c) => c.id).join();

export function SeeingSection({ clips }: { clips: Clip[] }) {
  const footage = clips.every((c) => (c.kind === 'video' || c.kind === 'image') && c.assetId);
  const films = footage && clips.every((c) => c.kind === 'video');
  const clip = clips.length === 1 ? clips[0]! : null;
  const over = useSequence(() => !footage || (clip !== null && footageUnder(clip.start, clip.id) !== null));
  // A picture over a video is most likely a sticker or a logo.
  const sticks = over && !films;
  return (
    <Section id="seeing" title="Follow and steady" words="track tracking motion" about="Looks at every frame in this browser. Free, and nothing is uploaded" summary={films && clips.every((c) => c.steady?.enabled) ? 'Steadied' : undefined}>
      {sticks && <Pins key={`pin ${keyOf(clips)}`} clips={clips} open />}
      {footage && clip && <Things key={clip.id} clip={clip} open={!sticks} />}
      {over && !sticks && <Pins key={`pin ${keyOf(clips)}`} clips={clips} />}
      {footage && <Faces key={clips.map((c) => `faces ${c.id} ${c.assetId}`).join()} clips={clips} />}
      {films && <Steady clips={clips} />}
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Work that takes a while

const looksAt = (job: Job, clips: Clip[]): boolean => job.provider === 'local' && job.kind === 'analyze' && active(job) && clips.some((c) => c.assetId === job.assetId);

/** How far the look at the film is. This browser does one at a time. */
function Looking({ clips, ai }: { clips: Clip[]; ai?: boolean }) {
  const job = useApp((s) => Object.values(s.jobs).find((j) => looksAt(j, clips)));
  const progress = job?.status === 'running' ? job.progress : 0;
  return (
    <Part className={own.looking}>
      <p><span>{job?.status === 'queued' ? 'Waiting for its turn' : (job?.message ?? 'Looking at the film')}</span>{!!progress && <b>{Math.round(progress * 100)}%</b>}</p>
      <Progress value={progress} {...(ai ? { tone: 'ai' as const } : {})} />
      {job && <div><Button size="sm" onClick={() => void cancelJob(job.id).catch(showError)}>Cancel</Button></div>}
    </Part>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Following

/** Says what came of it, and offers what to do next. */
function tell(what: string, done: Followed, again?: () => void): void {
  const covered = done.lost.find((l) => l.why === 'covered' && l.back === undefined);
  const [odd] = done.unsure;
  const go = (at: number) => seek(Math.round(at * exactFps(getSequence().fps)));
  toast(`${what} from ${clockTime(done.from)} to ${clockTime(done.to)}.`, {
    tone: odd === undefined ? 'ok' : 'info', life: 12000, detail: lostWords(done),
    action: covered && again ? { label: 'Mark it again there', run: () => { go(covered.at); again(); } }
      : odd !== undefined ? { label: 'Look there', run: () => go(odd) }
      : { label: 'Undo', run: undo },
  });
}

/** Something that follows already: goes to where it begins, goes on from here, and ends it. */
function Follower({ name, from, to, onGoOn, end, onEnd }: { name: string; from: number; to: number; onGoOn: () => void; end: string; onEnd: () => void }) {
  const fps = useSequence((s) => exactFps(s.fps));
  return (
    <div>
      <button type="button" title="Go to where it begins" onClick={() => seek(from)}><span>{name}</span><small>{clockTime(from / fps)} to {clockTime(to / fps)}</small></button>
      <IconButton size="sm" label="Mark it again at the playhead, and go on from there" icon={<Crosshair size={13} />} onClick={onGoOn} />
      <IconButton size="sm" label={end} icon={<X size={13} />} onClick={onEnd} />
    </div>
  );
}

type Ways = 'both' | 'on' | 'back';
const WAYS = [
  { value: 'both' as const, label: 'All of it', title: 'From this moment to both ends of the clip' }, { value: 'back' as const, label: 'Before', title: 'From this moment back to the start of the clip' },
  { value: 'on' as const, label: 'After', title: 'From this moment on to the end of the clip' },
];

type Does = 'blur' | 'pixels' | 'solid' | 'mask' | 'title';
const DOES: { value: Does; label: string; about: string }[] = [
  { value: 'blur', label: 'Blur it', about: 'A number plate, a screen, a name.' },
  { value: 'pixels', label: 'Pixelate it', about: 'The same with coarse squares.' },
  { value: 'solid', label: 'Cover it', about: 'With a colour. Nothing shines through.' },
  { value: 'mask', label: 'Show only this', about: 'A mask that goes along. The rest becomes see-through.' },
  { value: 'title', label: 'Put a title on it', about: 'A label that stays with it.' },
];
const DONE: Record<Does, string> = { blur: 'Blurred', pixels: 'Pixelated', solid: 'Covered', mask: 'Shown alone', title: 'The title follows it' };
const SHAPES = [{ value: 'box' as const, label: 'Box' }, { value: 'oval' as const, label: 'Oval' }];

/** What was chosen last, for the next thing. */
const useWish = create<{ does: Does; shape: 'oval' | 'box'; words: string }>(() => ({ does: 'blur', shape: 'box', words: '' }));
const wish = useWish.setState;

/** Asks for a box in the picture. Once there is one, its settings and the button that follows what is in it take the place of the first button. */
function Marking({ by, clips, action, about, why, begin, work, more, film = true, children }: {
  by: string; clips: Clip[]; action: string; about: string; why?: string | undefined; begin: () => void; more: boolean; film?: boolean;
  work: (ways: { back: boolean; on: boolean }) => Promise<boolean>; children: ReactNode;
}) {
  const marked = useMark((s) => s.by === by && s.mark !== null);
  const again = useMark((s) => s.goOn !== undefined);
  const [ways, setWays] = useState<Ways>('both');
  const [busy, start] = useWork(`follow ${by}`);
  const last = useRef<HTMLDivElement>(null);
  // The form is longer than the button it replaces, and what starts it is at its end.
  useEffect(() => void last.current?.scrollIntoView({ block: 'nearest' }), [marked]);
  if (busy) return <Looking clips={clips} />;
  if (!marked) {
    return (
      <Part words={about} className={making.form}>
        <p className={making.about}>{about}</p>
        <Button variant={more ? 'secondary' : 'primary'} block icon={<Crosshair size={14} />} onClick={begin}>{more ? 'Mark something else' : 'Mark it in the picture'}</Button>
      </Part>
    );
  }
  // The box stays where it is when nothing came of it, so that it can be put right.
  const go = () => start(async () => {
    if (await work({ back: ways !== 'on', on: ways !== 'back' })) endMark();
  });
  return (
    <>
      <Part><p className={making.about}>{again ? 'Put the box around it at a moment where it can be seen well. What was found before stays wherever it is not found now.' : 'Put the box around it, at a moment where it can be seen well.'}</p></Part>
      {!again && children}
      {film && <ChoiceRow label="Follow it" words="direction forwards backwards" options={WAYS} property={plain<Ways>(ways, setWays, still)} />}
      <Part className={making.form}>
        <div ref={last} className={own.go}>
          <Button variant="primary" disabled={!!why && !again} onClick={go}>{action}</Button>
          <Button onClick={endMark}>Cancel</Button>
        </div>
        {why && !again && <p className={making.why}>{why}</p>}
      </Part>
    </>
  );
}

function Things({ clip, open }: { clip: Clip; open: boolean }) {
  const { does, shape, words } = useWish();
  const film = clip.kind === 'video';
  const spots = clip.effects.filter((e) => e.type === 'spot').map((e) => ({ id: e.id, name: DONE[e.params.style as Does] ?? 'Hidden', ...hiddenBetween(clip, e.id) }));
  const fps = useSequence((s) => exactFps(s.fps));
  const [busy, start] = useWork(`follow ${clip.id}`);
  const marking = useMark((s) => s.by === clip.id && s.mark !== null);
  const rest = marking || busy ? undefined : spots.find((s) => s.before || s.after);
  const masked = clip.mask.shape !== 'none' && isFollowed(clip.keyframes['mask.x'] ?? clip.keyframes['mask.y']);
  const count = spots.length + Number(masked);
  const goOn = (what: string) => startMark(clip.id, { goOn: what, ...(what === 'mask' ? {} : { box: lastSeen(clip.id, what, currentFrame()) }) });

  const followOn = (id: string) => start(async () => {
    const done = await followRest(clip.id, id);
    if (done) tell('It goes on', done, () => goOn(id));
  });

  const work = async (ways: { back: boolean; on: boolean }): Promise<boolean> => {
    const { mark, goOn: more } = useMark.getState();
    const style = does === 'pixels' || does === 'solid' ? does : 'blur';
    const use: Use = more === 'mask' || (!more && does === 'mask') ? { for: 'mask', goOn: more === 'mask', ...(more ? {} : { shape: shape === 'oval' ? 'ellipse' : 'rect' }) }
      : more ? { for: 'hide', effectId: more }
      : does === 'title' ? { for: 'title', text: words.trim() }
      : { for: 'hide', style, shape };
    const done = mark && (await follow(mark, use, ways));
    if (!done) return false;
    if (film) tell(more ? 'It goes on' : DONE[does], done, use.for === 'title' ? undefined : () => goOn(done.effectId ?? 'mask'));
    return true;
  };

  return (
    <Group id="seeing.follow" title="Follow something" words="object blur censor pixelate licence license number plate logo hide mask label" open={open} summary={count ? plural(count, 'thing') : undefined}>
      {count > 0 && (
        <Part words="blur mask" className={css.list}>
          {spots.map(({ id, name, from, to }) => (
            <Follower key={id} name={name} from={clip.start + from} to={clip.start + to} onGoOn={() => goOn(id)} end="Show it again" onEnd={() => run('remove_effects', { clipIds: [clip.id], effectId: id })} />
          ))}
          {masked && <Follower name="Mask" from={clip.start} to={clipEnd(clip)} onGoOn={() => goOn('mask')} end="Take the mask away" onEnd={() => run('set_clip', { clipIds: [clip.id], mask: { shape: 'none' } })} />}
        </Part>
      )}
      {rest && (
        <Part className={making.form}>
          <p className={making.why}>The clip is longer now than when this was followed. It does not go along {[rest.before && `before ${clockTime((clip.start + rest.from) / fps)}`, rest.after && `after ${clockTime((clip.start + rest.to) / fps)}`].filter(Boolean).join(' and ')}.</p>
          <Button block onClick={() => followOn(rest.id)}>Follow the rest</Button>
        </Part>
      )}
      <Marking
        by={clip.id} clips={[clip]} film={film} more={count > 0} action={film ? 'Follow it' : 'Do it'} begin={() => startMark(clip.id)} work={work} why={does === 'title' && !words.trim() ? 'Write what the title says first.' : undefined}
        about={film ? 'Draw a box around something in the picture. The blur, mask or title you choose then goes along with it.' : 'Draw a box around something in the picture, to blur or cover it or to show nothing else.'}
      >
        <SelectRow label="Then" words="do with it" options={film ? DOES : DOES.filter((d) => d.value !== 'title')} property={plain<Does>(does, (v) => wish({ does: v }), still)} />
        {does === 'title'
          ? <Line label="Words"><Input aria-label="What the title says" className={css.wideInput} value={words} placeholder="Our founder, Mia" onChange={(e) => wish({ words: e.target.value })} /></Line>
          : <ChoiceRow label="Shape" options={SHAPES} property={plain<'oval' | 'box'>(shape, (v) => wish({ shape: v }), still)} />}
      </Marking>
    </Group>
  );
}

/** Titles, stickers and pictures that stick to something in the footage below them. */
function Pins({ clips, open = false }: { clips: Clip[]; open?: boolean }) {
  const by = `pin ${keyOf(clips)}`;
  const [size, setSize] = useState(clips.every((c) => c.kind !== 'text'));
  const [turn, setTurn] = useState(false);
  const pinned = clips.filter((c) => ALONG.some((path) => isFollowed(c.keyframes[path])));

  const begin = (goOn?: string) => {
    const [clip] = clips;
    const under = footageUnder(clip!.start + localFrame(clip!), clip!.id);
    if (under) startMark(under.id, { by, goOn });
    else toast('There is no video under it here.', { detail: 'Move the playhead to a moment where it lies over a video.' });
  };
  const work = async (ways: { back: boolean; on: boolean }): Promise<boolean> => {
    const { mark, goOn } = useMark.getState();
    const done = mark && (await follow(mark, { for: 'pin', clipIds: clips.map((c) => c.id), size, turn, goOn: goOn !== undefined }, ways));
    if (done) tell(clips.length > 1 ? 'They stay on it' : 'It stays on it', done, () => begin('pin'));
    return !!done;
  };
  const letGo = () => runEdits('Let go', pinned.flatMap((c) => ALONG.map((path) => ({ name: 'remove_keyframes' as const, input: { clipId: c.id, path, hold: localFrame(c) / exactFps(getSequence().fps) } }))));

  return (
    <Group id="seeing.pin" title="Stick it to something" words="pin attach follow object sticker label" open={open} summary={pinned.length ? 'Stuck' : undefined}>
      {pinned.length > 0 && (
        <Part words="let go" className={css.list}>
          <Follower name="Goes along" from={Math.min(...pinned.map((c) => c.start))} to={Math.max(...pinned.map(clipEnd))} onGoOn={() => begin('pin')} end="Let go. It stays where it is now" onEnd={letGo} />
        </Part>
      )}
      <Marking
        by={by} clips={clips} more={pinned.length > 0} action="Follow it" begin={() => begin()} work={work}
        about={pinned.length ? 'Moving it moves its whole path, so it stays with what it follows.' : 'Put it where it belongs, then draw a box around something in the video below. It goes along with that.'}
      >
        <ToggleRow label="Grow with it" words="size scale" title="Gets larger when the thing comes closer" property={plain<boolean>(size, setSize, still)} />
        <ToggleRow label="Turn with it" words="rotate rotation" property={plain<boolean>(turn, setTurn, still)} />
      </Marking>
    </Group>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Faces

type Style = 'blur' | 'pixels' | 'solid';
const STYLES = [{ value: 'blur' as const, label: 'Blur' }, { value: 'pixels' as const, label: 'Pixels' }, { value: 'solid' as const, label: 'Cover' }];
const HIDDEN: Record<Style, string> = { blur: 'blurred', pixels: 'pixelated', solid: 'covered' };

function Faces({ clips }: { clips: Clip[] }) {
  const [style, setStyle] = useState<Style>('blur');
  const [strength, setStrength] = useState(0.6);
  const [found, setFound] = useState<{ person: Appearance; url: string }[] | null>(null);
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [busy, start] = useWork(`faces ${keyOf(clips)}`);
  useEffect(() => () => found?.forEach(({ url }) => URL.revokeObjectURL(url)), [found]);

  const nobody = () => toast('No face was found here.', { detail: 'Faces that are small, turned away or half covered are missed. "Follow something" hides them too.' });
  const look = () => start(async () => {
    const [clip] = clips;
    const people = await peopleIn(clip!.id);
    const asset = getProject().assets[clip!.assetId!];
    if (!people.length || !asset) return nobody();
    const { done } = runTask({ title: `Pictures of the faces in ${asset.name}`, kind: 'analyze', assetId: asset.id }, (work) => facePictures(asset, people.map(bestLook), work));
    const pictures = await done;
    setLeft(new Set());
    setFound(people.map((person, i) => ({ person, url: URL.createObjectURL(pictures[i]!) })));
  });
  const hide = () => start(async () => {
    const options = { group: `faces ${Date.now()}`, groupTitle: 'Hide faces' };
    let count = 0;
    for (const { id } of clips) {
      const done = await hideFaces(id, { style, strength, ...(found ? { people: found.filter((_, i) => !left.has(i)).map((f) => f.person) } : {}) }, { run: options });
      if (!done) return;
      count += done.people;
    }
    if (!count) return nobody();
    setFound(null);
    toast(`${plural(count, 'face')} ${count === 1 ? 'is' : 'are'} ${HIDDEN[style]}.`, { tone: 'ai', life: 12000, detail: 'Watch it once from start to end. A face that is turned away or very small can be missed.', action: { label: 'Undo', run: undo } });
  });
  const flip = (i: number) => setLeft((before) => {
    const next = new Set(before);
    if (!next.delete(i)) next.add(i);
    return next;
  });
  const chosen = found ? found.length - left.size : null;

  return (
    <Group id="seeing.faces" title="Hide faces" words="blur anonymise anonymize privacy censor pixelate people" summary={busy ? 'Working' : 'Free'}>
      <Part><p className={making.about}>Finds the faces in this browser and keeps them hidden wherever they go.</p></Part>
      {busy ? <Looking clips={clips} ai /> : (
        <>
          <ChoiceRow label="How" words="style blur pixelate cover" options={STYLES} property={plain<Style>(style, setStyle, still)} />
          {style !== 'solid' && <SliderRow label="Strength" words="amount" min={0} max={1} {...percent} neutral={0.6} property={plain<number>(strength, setStrength, still)} />}
          {found && (
            <Part words="choose" className={own.faces}>
              {found.map(({ url }, i) => (
                <button key={url} type="button" aria-pressed={!left.has(i)} aria-label={`Face ${i + 1}, ${left.has(i) ? 'stays visible' : 'will be hidden'}`} title={left.has(i) ? 'Stays visible' : 'Will be hidden'} onClick={() => flip(i)}>
                  <img src={url} alt="" />
                  <i><Check size={11} strokeWidth={3} /></i>
                </button>
              ))}
            </Part>
          )}
          <Part className={making.form}>
            <Button variant="ai" block icon={<ScanFace size={14} />} disabled={chosen === 0} onClick={hide}>{chosen === null ? 'Hide every face' : chosen === 0 ? 'Nobody is chosen' : `Hide ${plural(chosen, 'face')}`}</Button>
            {found ? <Button variant="ghost" onClick={() => setFound(null)}>Back to every face</Button> : clips.length === 1 && <Button variant="ghost" onClick={look}>Choose who</Button>}
          </Part>
        </>
      )}
    </Group>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Shake

function Steady({ clips }: { clips: Clip[] }) {
  const clipIds = clips.map((c) => c.id);
  const fps = useSequence((s) => s.fps);
  const [wanted, want] = useState(0.5);
  const [busy, start] = useWork(`steady ${keyOf(clips)}`);
  const done = clips.every((c) => c.steady && c.steady.assetId === c.assetId);
  const missing = done && clips.some((c) => unmeasured(c.steady!.shake, clipSource(c, fps)));
  const strengths = new Set(clips.map((c) => c.steady?.strength ?? wanted));
  const [on, closer] = [done && clips.every((c) => c.steady!.enabled), Math.max(...clips.map((c) => c.steady?.zoom ?? 1)) - 1];
  const strength = done ? (strengths.size === 1 ? [...strengths][0]! : null) : wanted;
  const go = () => start(() => steady(clipIds, strength ?? wanted));
  const shown = `Shown ${Math.round(closer * 100)}% closer, so that no edge shows.`;
  return (
    <Group
      id="seeing.steady" title="Steady the shot" words="stabilise stabilize shake shaky warp hand held smooth" summary={on ? `${Math.round(closer * 100)}% closer` : done ? 'Off' : 'Free'}
      changed={clips.some((c) => c.steady)} onReset={() => run('set_steady', { clipIds, remove: true })}
    >
      {!done && <Part><p className={making.about}>Takes the shake out of a hand-held shot. Every frame is moved a little, and the picture comes closer so that no edge shows.</p></Part>}
      <SliderRow
        label="Strength" words="amount smooth" min={0} max={1} {...percent} neutral={0.5}
        property={plain<number>(strength, done ? (v) => liveEdit('steady', [{ name: 'set_steady', input: { clipIds, strength: v } }]) : want, ...(done ? [] : [still]))}
      />
      {busy ? <Looking clips={clips} /> : done ? (
        <>
          <ToggleRow label="On" property={plain<boolean>(on, (enabled) => run('set_steady', { clipIds, enabled }), still)} />
          <Part><p className={css.note}>{closer > STEADY_ZOOM - 1.002 ? `${shown} That is as far as it goes.` : shown}</p></Part>
          {missing && <Part className={making.form}><p className={making.why}>The clip shows more of the film than was measured.</p><Button block onClick={go}>Measure the rest</Button></Part>}
        </>
      ) : <Part className={making.form}><Button variant="primary" block onClick={go}>Steady it</Button></Part>}
    </Group>
  );
}
