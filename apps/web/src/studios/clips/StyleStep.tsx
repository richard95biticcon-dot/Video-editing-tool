import { captionPreset, captionsFor, clipsThatDiffer, clipsWithOtherMusic, givenBy, headlineOf, type Asset, type CaptionStyle, type ClipCandidate, type ClipRecipe, type CommandInput, type Sequence } from '@cutroom/core';
import { getPlacement } from '@cutroom/core/marketing';
import { ChevronLeft, ChevronRight, CircleAlert, Palette, ScanFace } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AssetSlot } from '../../kit';
import { cx, plural } from '../../lib/format';
import { listen } from '../../lib/shortcuts';
import { setHeadline, setUsualCaptions } from '../../shelf';
import { useApp } from '../../state/app';
import { endLive, getProject, liveEdit, run, useProject, useProjectStore } from '../../state/project';
import { Button, ColorField, Empty, IconButton, Progress, Segmented, SliderNumber, Switch, Tip } from '../../ui';
import { MusicChoice } from '../MusicChoice';
import { AppButtons, APPS, type AppId } from './AppButtons';
import { CameraPart, lookForCamera } from './CameraPart';
import { BrandLine, CaptionLooks, handOn, handOnMusic, HeadlineLooks, type HeadlineEdit } from './looks';
import { playedOf, secondsIn, usedBy, useCut } from './cuts';
import { findPeople, lookAt, makeClips, shortfalls, useProducing, withoutCamera, withoutPeople, type Preview } from './produce';
import { Screen, ScreenBar, toggleScreen } from './Screen';
import { goTo, setClips, useClips } from './state';
import css from './style.module.css';
import { useMainVoices, WhoRow } from './WhoSpeaks';

const set = (recipe: Partial<ClipRecipe>): void => void run('set_clip_settings', { recipe });

const SHAPES: { value: ClipRecipe['aspect']; label: string; about: string }[] = [
  { value: '9:16', label: 'Vertical', about: 'TikTok, Reels, Shorts' }, { value: '4:5', label: 'Portrait', about: 'Facebook, LinkedIn' },
  { value: '1:1', label: 'Square', about: 'Feeds' }, { value: '16:9', label: 'Wide', about: 'YouTube, X' },
];
const LAYOUTS: { value: ClipRecipe['layout']; label: string; about: string }[] = [
  { value: 'follow', label: 'Follow', about: 'Fills the frame and moves with whoever is speaking' },
  { value: 'fill', label: 'Fill', about: 'Fills the frame from the middle of the picture' },
  { value: 'split', label: 'Split', about: 'Two people, one above the other. Whoever the camera shows alone fills the frame' },
  { value: 'screen', label: 'Screen', about: 'For streams, tutorials and calls: the small camera picture large, with the screen beside it' },
  { value: 'blur', label: 'Blur', about: 'The whole picture, on a blurred copy of itself' },
  { value: 'letterbox', label: 'Bars', about: 'The whole picture, on black' },
];

export function StyleStep() {
  const candidates = useProject((p) => p.clip.candidates);
  // Without a moment that waits for its clip, those that have one show what the style looks like, and before that the best suggestion.
  const list = useMemo(() => [candidates.filter((c) => c.status === 'kept'), candidates.filter((c) => c.status === 'made'), candidates.filter((c) => c.status === 'suggested').slice(0, 1)].find((l) => l.length) ?? [], [candidates]);
  const [chosen, setChosen] = useState<string | null>(null);
  const moment = list.find((c) => c.id === chosen) ?? list[0];
  const asset = useProject((p) => (moment ? p.assets[moment.assetId] : undefined));
  if (!moment || !asset) {
    return <Empty icon={<Palette size={24} strokeWidth={1.6} />} title="Keep a moment first." actions={<Button variant="primary" onClick={() => goTo('moments')}>To the moments</Button>}>The style is shown on one of your own moments, so you see what you get.</Empty>;
  }
  const step = (by: 1 | -1) => setChosen(list[(list.indexOf(moment) + by + list.length) % list.length]!.id);
  return <Styled asset={asset} moment={moment} moments={list} onStep={step} />;
}

interface StyledProps {
  asset: Asset;
  moment: ClipCandidate;
  moments: ClipCandidate[];
}

/** The settings on the left, and what they make of one moment on the right. */
function Styled({ onStep, ...props }: StyledProps & { onStep: (by: 1 | -1) => void }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { moment, moments } = props;
  // Rebuilt from scratch on every change of the recipe, a moment later when a slider is being dragged.
  const { clip, assets, brand, fixes } = useDeferredValue(project);
  const cut = useCut();
  const shown = useMemo(() => lookAt(project, transcripts, moment.id), [clip.recipe, moment, cut, assets, brand, fixes, transcripts]);
  return (
    <div className={css.style}>
      <div className={css.recipe}>
        <Recipe {...props} seen={shown.look?.project.sequences[shown.look.sequenceId]} />
        <Differing />
      </div>
      <Stage moment={moment} shown={shown} place={moments.indexOf(moment) + 1} of={moments.length} onStep={onStep} />
    </div>
  );
}

/** Finished clips do not follow the style by themselves, because somebody may have changed one on purpose. Its place is outside of the fields, which would move under the pointer otherwise. */
function Differing() {
  const project = useProject((p) => p);
  const others = useMemo(() => clipsThatDiffer(project).length, [project.clip, project.brand, project.sequences, project.assets]);
  if (!others) return null;
  return (
    <p className={css.differing} role="status">
      {plural(others, 'finished clip has', 'finished clips have')} other captions or another headline.
      <Button size="sm" title="Captions and headline only. Words and cuts stay as they are, and undo takes it back." onClick={() => handOn()}>Give {others === 1 ? 'it' : 'them'} this look</Button>
    </p>
  );
}

function Recipe({ asset, moment, moments, seen }: StyledProps & { seen: Sequence | undefined }) {
  const recipe = useProject((p) => p.clip.recipe);
  const brand = useProject((p) => p.brand);
  const { aspect, layout, both = true, captions, speakerColors = false, headline, headlineLook = {}, removeSilences, silenceSeconds, removeFillers, punchIns, smoothJumps = false, progressBar, pace = 1 } = recipe;
  const words = useMemo(() => moment.hookLine.split(/\s+/).filter(Boolean).slice(0, 10), [moment.hookLine]);
  const style = useMemo(() => captionsFor(recipe, brand), [recipe, brand]);
  const voices = useMainVoices(asset);
  const usualY = captionPreset(style.preset).y;
  const cut = useCut();
  const bare = useProject((p) => usedBy(p, moments).bare);
  const onlySound = bare === moments.length;
  const choose = (next: ClipRecipe['layout']) => {
    set({ layout: next });
    if (withoutCamera(getProject(), moments).length) void lookForCamera(moments);
  };
  const ready = (preset: string) => run('set_usual_captions', { where: ['clips'], preset });
  const restyle = (change: Partial<CaptionStyle>) => ({ where: ['clips'], style: change }) satisfies CommandInput<'set_usual_captions'>;
  const headlines = (change: HeadlineEdit) => ({ recipe: { headlineLook: change } }) satisfies CommandInput<'set_clip_settings'>;
  return (
    <section aria-label="Recipe for every clip">
      <Part title="Shape">
        <div className={css.tiles} role="radiogroup" aria-label="Shape">
          {SHAPES.map((s) => (
            <button key={s.value} type="button" role="radio" aria-checked={s.value === aspect} onClick={() => set({ aspect: s.value })}>
              <i style={{ aspectRatio: s.value.replace(':', '/') }} data-wide={s.value === '16:9' || undefined} />
              <b>{s.label}</b><small>{s.about}</small>
            </button>
          ))}
        </div>
      </Part>
      {bare > 0 && <SoundPicture recipe={recipe} all={onlySound} />}
      {!onlySound && (
        <Part title="Framing">
          <div className={css.tiles} role="radiogroup" aria-label="Framing">
            {LAYOUTS.map((l) => (
              <button key={l.value} type="button" role="radio" aria-checked={l.value === layout} title={l.about} onClick={() => choose(l.value)}><Framing layout={l.value} /><b>{l.label}</b></button>
            ))}
          </div>
          <p className={css.note}>{LAYOUTS.find((l) => l.value === layout)!.about}.</p>
          {layout === 'follow' && (
            <label className={css.choice} title="While two people talk at once or take quick turns, each of them gets half of the frame">
              Show both while they talk to each other<Switch label="Show both while they talk to each other" checked={both} onChange={(value) => set({ both: value })} />
            </label>
          )}
          {layout === 'screen' ? <CameraPart asset={asset} moment={moment} moments={moments} recipe={recipe} /> : <People moments={moments} />}
          {(layout === 'follow' || layout === 'split') && <WhoRow asset={asset} />}
        </Part>
      )}
      <Part title="Your brand"><BrandLine /></Part>
      <Part title="Captions" on={captions} onToggle={(value) => set({ captions: value })}>
        {captions && (
          <CaptionLooks
            usual style={style} words={words.length > 2 ? words : ['this', 'is', 'how', 'it', 'looks']}
            onChange={(change) => liveEdit(`captions ${Object.keys(change).join()}`, [{ name: 'set_usual_captions', input: restyle(change) }])} onWords={(maxWords) => run('set_usual_captions', restyle({ maxWords }))}
            place={{ y: seen?.tracks.find((t) => t.captionStyle)?.captionStyle?.y ?? style.y, free: style.y === usualY, onFree: () => void run('set_usual_captions', restyle({ y: usualY })) }} onPreset={ready} onReset={() => ready(style.preset)} onSaved={(item) => void setUsualCaptions(item, 'clips')}
            speakers={{ on: speakerColors, people: voices, onChange: (value) => set({ speakerColors: value }) }}
          />
        )}
      </Part>
      <Part title="Headline" on={headline} onToggle={(value) => set({ headline: value })} about="What the clip is about, at the top. Every moment has words of its own.">
        {headline && (
          <HeadlineLooks
            look={headlineLook} words={moment.headline || moment.title} y={(seen && headlineOf(seen)?.transform.y) ?? headlineLook.y ?? -0.29} onlySound={onlySound}
            onChange={(change, live) => (live ? liveEdit(`headline ${live}`, [{ name: 'set_clip_settings', input: headlines(change) }]) : run('set_clip_settings', headlines(change)))} onSaved={(item) => void setHeadline(item, 'clips')}
          />
        )}
      </Part>
      <Part title="Music" about="Quietly under the voice, from the start of every clip to its end.">
        <div className={css.music}><MusicChoice use="clip" value={recipe.musicAssetId ?? null} seconds={Math.max(...moments.map((m) => secondsIn(playedOf(m, cut?.assetId === m.assetId ? cut : null))))} onChange={(musicAssetId) => set({ musicAssetId })} /></div>
        <MusicOfOthers />
      </Part>
      <Part title="Cut out long pauses" on={removeSilences} onToggle={(value) => set({ removeSilences: value })} about="Laughs and cheers stay.">
        {removeSilences && (
          <div className={css.slider}>
            <span>Longer than</span>
            <SliderNumber label="Pauses longer than" min={0.2} max={2} step={0.1} digits={1} unit="s" value={silenceSeconds} onChange={(value) => liveEdit('silence', [{ name: 'set_clip_settings', input: { recipe: { silenceSeconds: value } } }])} onDone={endLive} />
          </div>
        )}
      </Part>
      <Part title="Cut out filler words" on={removeFillers} onToggle={(value) => set({ removeFillers: value })} about="Um, uh, er, and the like." />
      {!onlySound && <Part title="Punch in on strong lines" on={punchIns} onToggle={(value) => set({ punchIns: value })} about="Small zooms from sentence to sentence, so a single camera feels like two." />}
      {!onlySound && <Part title="Smooth the jumps" on={smoothJumps} onToggle={(value) => set({ smoothJumps: value })} about="Where something was cut out and no zoom covers it, whoever talks glides across." />}
      <Part title="Pace" about={pace === 1 ? 'As fast as it was recorded. Talk can run 3 to 12% faster without sounding hurried.' : `${Math.round(Math.abs(pace - 1) * 100)}% ${pace > 1 ? 'faster' : 'slower'} than it was recorded. Voices keep their pitch.`}>
        <div className={css.slider}>
          <span>Speed</span>
          <SliderNumber label="Pace" min={0.8} max={1.5} step={0.05} digits={2} unit="×" value={pace} onChange={(value) => liveEdit('pace', [{ name: 'set_clip_settings', input: { recipe: { pace: value } } }])} onDone={endLive} />
        </div>
      </Part>
      <Part title="Progress bar" on={progressBar} onToggle={(value) => set({ progressBar: value })} about="A thin line along the bottom that fills up." />
    </section>
  );
}

/** Finished clips keep the music they have until somebody says otherwise. */
function MusicOfOthers() {
  const project = useProject((p) => p);
  const others = useMemo(() => clipsWithOtherMusic(project).length, [project.clip, project.sequences]);
  if (!others) return null;
  const [on, them] = [project.clip.recipe.musicAssetId, others === 1 ? 'it' : 'them'];
  return (
    <p className={css.others} role="status">
      {on ? `${plural(others, 'finished clip plays', 'finished clips play')} without it.` : `${plural(others, 'finished clip has', 'finished clips have')} music.`}
      <Button size="sm" title="Clips with music of your own keep that" onClick={handOnMusic}>{on ? `Put it under ${them} too` : `Take it off ${them} too`}</Button>
    </p>
  );
}

/** What people look at while they listen to a recording that has no picture. */
function SoundPicture({ recipe: { backdropAssetId = null, backdropColor, wave = true }, all }: { recipe: ClipRecipe; all: boolean }) {
  const brand = useProject((p) => p.brand);
  const ad = useProject((p) => p.ad);
  const picture = useProject((p) => p.assets[backdropAssetId ?? '']);
  const color = backdropColor ?? givenBy({ brand, ad }).ground;
  return (
    <>
      <Part title="Background" about={`${all ? 'There is only sound here' : 'Some of these moments are only sound'}. Show a colour, or a picture such as the cover of your podcast.`}>
        <AssetSlot label="Picture" hint="A cover is shown whole, a photo fills the frame" kinds={['image']} value={backdropAssetId} onChange={(id) => set({ backdropAssetId: id })} />
        {(!picture || picture.hasAlpha) && <ColorField label="Background colour" value={color} alpha={false} swatches={brand.colors} onChange={(hex) => liveEdit('backdrop', [{ name: 'set_clip_settings', input: { recipe: { backdropColor: hex } } }])} onDone={endLive} />}
      </Part>
      <Part title="Sound wave" on={wave} onToggle={(value) => set({ wave: value })} about="Bars that move with the voice." />
    </>
  );
}

function Part({ title, on, onToggle, about, children }: { title: string; on?: boolean; onToggle?: (on: boolean) => void; about?: string; children?: ReactNode }) {
  const wanted = useClips((s) => s.part === title);
  const here = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!wanted) return;
    here.current?.scrollIntoView({ block: 'start' });
    setClips({ part: null });
  }, [wanted]);
  return (
    <section ref={here} className={css.part}>
      {onToggle ? <label><h3>{title}</h3><Switch label={title} checked={!!on} onChange={onToggle} /></label> : <header><h3>{title}</h3></header>}
      {about && <p className={css.note}>{about}</p>}
      {children}
    </section>
  );
}

/** A wide picture with two people, framed the way each layout does it. */
function Framing({ layout }: { layout: ClipRecipe['layout'] }) {
  const person = (x: number, y: number, r: number, on = false) => (
    <g className={on ? css.speaker : css.person}><circle cx={x} cy={y} r={r} /><path d={`M${x - r * 2} ${y + r * 4}a${r * 2} ${r * 2.4} 0 0 1 ${r * 4} 0z`} /></g>
  );
  return (
    <svg viewBox="0 0 27 48" aria-hidden>
      {layout === 'follow' && <>{person(13.5, 20, 6, true)}<path className={css.aim} d="M3 11V7h4M24 11V7h-4M3 37v4h4M24 37v4h-4" /></>}
      {layout === 'fill' && <>{person(2, 21, 5.4)}{person(25, 21, 5.4)}</>}
      {layout === 'split' && <>{person(13.5, 8, 4, true)}{person(13.5, 32, 4)}<path className={css.line} d="M0 24h27" /></>}
      {layout === 'blur' && <><g opacity=".3">{person(-2, 6, 7)}{person(29, 6, 7)}<path className={css.person} d="M0 48V38q13-10 27 0v10z" /></g><rect className={css.sheet} x="0" y="16.4" width="27" height="15.2" />{person(8.5, 22, 1.9)}{person(18.5, 22, 1.9)}</>}
      {layout === 'screen' && <><circle className={css.speaker} cx="13.5" cy="8" r="4" /><path className={css.speaker} d="M5.5 19.2a8 8.4 0 0 1 16 0z" /><path className={css.line} d="M0 19.2h27" /><path className={css.lines} d="M4 25h13M4 30h19M4 35h9M4 40h16" /></>}
      {layout === 'letterbox' && <><rect className={css.sheet} x="0" y="16.4" width="27" height="15.2" />{person(8.5, 22, 1.9)}{person(18.5, 22, 1.9)}</>}
    </svg>
  );
}

function People({ moments }: { moments: ClipCandidate[] }) {
  const missing = useProject((p) => withoutPeople(p, moments).map((f) => f.assetId).join(' '));
  const job = useApp((s) => Object.values(s.jobs).find((j) => j.assetId && missing.split(' ').includes(j.assetId) && j.kind === 'analyze' && (j.status === 'running' || j.status === 'queued') && j.provider === 'local'));
  const [busy, setBusy] = useState(false);
  if (!missing) return null;
  return (
    <div className={css.people}>
      <ScanFace size={15} />
      <p>{job ? (job.message ?? 'Looking for people in the picture') : 'This needs to know where people are in the picture. It runs on this computer and is free.'}</p>
      {job ? <Progress value={job.progress} tone="ai" /> : (
        <Button size="sm" busy={busy} onClick={() => {
          setBusy(true);
          void findPeople(withoutPeople(getProject(), moments)).catch(() => {}).finally(() => setBusy(false));
        }}>Find people</Button>
      )}
    </div>
  );
}

const PLACEMENTS: Record<AppId, string> = { tiktok: 'tiktok-spark', instagram: 'ig-reels', youtube: 'yt-shorts' };

/** What each app makes of this length, from the ranges that tend to work there. */
function lengthNote(seconds: number): { text: string; odd: boolean } {
  const judged = APPS.map(({ id, name }) => {
    const { sweetSpot: [from, to], maxSeconds } = getPlacement(PLACEMENTS[id])!;
    return { name, from, to, fits: seconds >= from - 1 && seconds <= to + 1, tooLong: maxSeconds !== null && seconds > maxSeconds };
  });
  const bad = judged.find((j) => j.tooLong);
  if (bad) return { text: `Too long for ${bad.name}.`, odd: true };
  const good = judged.filter((j) => j.fits).map((j) => j.name);
  if (good.length === judged.length) return { text: 'A good length for TikTok, Reels and Shorts.', odd: false };
  if (good.length) return { text: `A good length for ${good.join(' and ')}. ${judged.filter((j) => !j.fits).map((j) => `${j.name} works best at ${j.from} to ${j.to} seconds`).join(', ')}.`, odd: false };
  return { text: seconds < judged[0]!.from ? `Short. ${judged[0]!.from} seconds and more tends to do better.` : `Long. Up to ${Math.max(...judged.map((j) => j.to))} seconds tends to do better.`, odd: true };
}

function Stage({ moment, shown: { look, seconds, notes }, place, of, onStep }: { moment: ClipCandidate; shown: Preview; place: number; of: number; onStep: (by: 1 | -1) => void }) {
  const project = useProject((p) => p);
  const [app, setApp] = useState<AppId | 'none'>('tiktok');
  const tall = project.clip.recipe.aspect === '9:16';
  const length = lengthNote(seconds);
  const before = moment.end - moment.start + (moment.opening ? moment.opening.end - moment.opening.start : 0);
  useEffect(() => listen([{ id: 'edit.play', run: toggleScreen }]), []);

  return (
    <section className={css.stage} aria-label="Preview">
      <header>
        <IconButton label="Previous moment" icon={<ChevronLeft size={15} />} disabled={of < 2} onClick={() => onStep(-1)} />
        <div><h2 title={moment.title}>{moment.title}</h2>{of > 1 && <small>{place} of {of}</small>}</div>
        <IconButton label="Next moment" icon={<ChevronRight size={15} />} disabled={of < 2} onClick={() => onStep(1)} />
      </header>
      {look ? (
        <>
          <Screen look={look} project={project} round={tall}>{tall && app !== 'none' && <AppButtons app={app} text={(moment.headline || moment.hookLine).replaceAll('*', '')} />}</Screen>
          <ScreenBar look={look} project={project} />
        </>
      ) : <Empty icon={<CircleAlert size={22} />} title="This moment cannot be made into a clip.">{notes[0]}</Empty>}
      <footer>
        {tall && <Segmented<AppId | 'none'> label="Show the buttons of" value={app} onChange={setApp} options={[...APPS.map((a) => ({ value: a.id, label: a.name })), { value: 'none', label: 'No buttons' }]} />}
        <p>
          <b>{seconds.toFixed(1)} s</b>{before - seconds > 0.4 && <Tip label="Pauses and filler words cut out"><span>, {(before - seconds).toFixed(1)} s tighter</span></Tip>}. <span className={cx(length.odd && css.odd)}>{length.text}</span>
        </p>
        {look && shortfalls(notes).map((note) => <p key={note} className={css.odd}>{note}</p>)}
      </footer>
    </section>
  );
}

/** The one button that turns kept moments into clips. While it works, it says what it is doing. */
export function MakeClips({ count, quiet }: { count: number; quiet?: boolean }) {
  const now = useProducing((s) => s.now);
  const ids = useProject((p) => p.clip.candidates.filter((c) => c.status === 'kept').map((c) => c.id).join(' '));
  return (
    <span className={css.make}>
      {now && <Button variant="ghost" onClick={now.stop}>Stop</Button>}
      <Button variant={quiet ? 'secondary' : 'primary'} busy={!!now} disabled={!count} title={count ? undefined : 'Keep at least one moment first'} onClick={() => void makeClips(ids.split(' ').filter(Boolean))}>{now?.doing ?? (count ? `Make ${plural(count, 'clip')}` : 'Make clips')}</Button>
    </span>
  );
}
