/** Everything about one finished clip that does not need the timeline. */
import {
  allClips, ASPECTS, aspectOf, captionPreset, clipsThatDiffer, clipSource, facesKnown, finishedClips, headlineOf, inSpeakerColor, showArt, wordsText, wordsUnder, wornCaptions, wornHeadline, type CaptionStyle, type Clip, type Sequence, type Track,
} from '@cutroom/core';
import { CLIP_CTAS, getCta } from '@cutroom/core/marketing';
import { Captions, Copy, MoreHorizontal, Paintbrush, RefreshCw, ScanFace, SlidersHorizontal, SquarePen, TextSearch, Trash2, Upload, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { captionTimeline } from '../../ai/actions';
import { filmOfMany, filmsOn } from '../../ai/who';
import { GetTimelineWords } from '../../editor/panels/transcript/GetTimelineWords';
import { useHeard } from '../../editor/panels/transcript/heard';
import { placeText } from '../../editor/panels/transcript/text';
import type { Voice } from '../../editor/panels/transcript/voices';
import { openWho } from '../../editor/who/WhoDialog';
import { CaptionSample, TextSample } from '../../kit';
import { go, projectPath } from '../../lib/router';
import { PostTexts } from '../../posting/PostTexts';
import { ReviewList, useReview } from '../../review';
import { applyCaptionStyle, setHeadline } from '../../shelf';
import { showError, toast } from '../../state/app';
import { endLive, getProject, liveEdit, run, runTogether, useProject, type Edit } from '../../state/project';
import { openExport } from '../../state/view';
import { Button, IconButton, Input, Menu, Popover, Segmented, TextArea, type MenuEntry } from '../../ui';
import { openTimeline } from '../visit';
import { askAgain } from './Again';
import { ClipWords } from './ClipWords';
import { addClosing, closingOf } from './closing';
import { CaptionLooks, handOn, HeadlineLooks, type HeadlineEdit } from './looks';
import { isBare, madeClips, type Made } from './made';
import css from './review.module.css';
import { beginning } from './sampleWords';
import { goTo, setClips, useClips, type Tab } from './state';
import { useMainVoices } from './WhoSpeaks';

export function openInEditor(sequenceId: string): void {
  openTimeline(sequenceId);
  go(projectPath(getProject().id, 'edit'));
}

export function ClipPanel({ seq, made }: { seq: Sequence; made: Made }) {
  const tab = useClips((s) => s.tab);
  const asset = useProject((p) => p.assets[made.moment.assetId]);
  const cut = useProject((p) => p.sequences[made.sequence.built?.clip?.cut ?? '']?.name);
  const { open } = useReview(seq.id);
  const urgent = open.filter((f) => f.severity !== 'tip').length;
  return (
    <aside className={css.panel} aria-label="This clip">
      <header>
        <input aria-label="Name of the clip" value={seq.name} maxLength={200} onChange={(e) => e.target.value.trim() && liveEdit(`name ${seq.id}`, [{ name: 'set_sequence', input: { sequenceId: seq.id, name: e.target.value } }])} onBlur={endLive} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <p>{cut ? `Out of "${cut}", from` : 'From'} {placeText(made.moment.start)}{asset ? ` in ${asset.name.replace(/\.[^.]+$/, '')}` : ''}</p>
        <div>
          <Button size="sm" icon={<SquarePen size={13} />} onClick={() => openInEditor(seq.id)}>Open in the editor</Button>
          <Button size="sm" icon={<Upload size={13} />} onClick={() => openExport([seq.id])}>Export</Button>
          <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={15} />} />} entries={() => entries(seq, made)} />
        </div>
      </header>
      <nav>
        <Segmented<Tab> label="About this clip" value={tab} onChange={(next) => setClips({ tab: next })} options={[{ value: 'look', label: 'Look' }, { value: 'words', label: 'Words', title: 'Correct what is written, or cut words out' }, { value: 'post', label: 'Post text' }, { value: 'check', label: urgent ? `Check (${urgent})` : 'Check' }]} />
      </nav>
      {tab === 'words' ? <ClipWords /> : (
        <div className={css.scroll}>
          {tab === 'look' && <Look seq={seq} made={made} />}
          {tab === 'post' && <Posts seq={seq} />}
          {tab === 'check' && <div className={css.check}><ReviewList sequenceId={seq.id} /></div>}
        </div>
      )}
    </aside>
  );
}

function Posts({ seq }: { seq: Sequence }) {
  const candidates = useProject((p) => p.clip.candidates);
  const sequences = useProject((p) => p.sequences);
  const all = useMemo(() => madeClips(getProject()).map((m) => m.sequence), [candidates, sequences]);
  return <div className={css.posts}><PostTexts seq={seq} all={all} what="clips" /></div>;
}

function entries(seq: Sequence, made: Made): MenuEntry[] {
  const main = made.sequence.id === seq.id;
  return [
    { label: 'Show the moment it came from', icon: <TextSearch size={14} />, run: () => {
      setClips({ chosen: made.moment.id, show: 'open' });
      goTo('moments');
    } },
    main && { label: 'Make again in the style as it is now', icon: <RefreshCw size={14} />, run: () => askAgain(seq.id) },
    { label: 'Duplicate', icon: <Copy size={14} />, run: () => void run('duplicate_sequence', { sequenceId: seq.id }) },
    'line',
    { label: main ? 'Delete the clip' : 'Delete this version', icon: <Trash2 size={14} />, tone: 'danger', run: () => {
      const next = main ? undefined : made.sequence.id;
      if (!run('delete_sequence', { sequenceId: seq.id })) return;
      if (next) openTimeline(next);
      toast(main ? 'The clip was deleted. Its moment is still kept.' : 'The version was deleted.');
    } },
  ];
}

function Look({ seq, made }: { seq: Sequence; made: Made }) {
  const { moment, sequence, versions } = made;
  const [busy, setBusy] = useState(false);
  const project = useProject((p) => p);
  const headline = headlineOf(seq);
  const ending = allClips(seq).find(({ clip }) => clip.text && clip.beat === 'cta')?.clip;
  const closing = closingOf(project, seq);
  const under = closing?.find((c) => c.text);
  const track = seq.tracks.find((t) => t.role === 'captions' && t.clips.length);
  const source = project.assets[moment.assetId];
  const onlySound = isBare(project, made);
  const voices = useMainVoices(source);
  const { missing } = useHeard();
  const write = () => {
    setBusy(true);
    captionTimeline().catch(showError).finally(() => setBusy(false));
  };
  return (
    <>
      <Part title="Headline" side={headline && <IconButton size="sm" label="Take the headline off" icon={<X size={13} />} onClick={() => run('delete_clips', { clipIds: [headline.id] })} />}>
        {headline ? <Headline seq={seq} clip={headline} onlySound={onlySound} /> : <Button size="sm" onClick={() => run('set_headline', { text: moment.headline || moment.title })}>Add a headline</Button>}
      </Part>
      <Part title="Captions">
        {track ? <Spoken seq={seq} track={track} voices={voices} /> : missing.length ? <GetTimelineWords assets={missing} action="Write captions" onReady={write} />
          : <Button size="sm" busy={busy} icon={<Captions size={13} />} onClick={write}>Write captions</Button>}
      </Part>
      {(track || headline) && <OthersToo seq={seq} />}
      {voices.length > 1 && !onlySound && (
        <Part title="Who is on screen">
          <p className={css.hint}>Is somebody shown who does not speak? Say once who is who, and every clip of this recording goes by it.</p>
          <Button size="sm" icon={<ScanFace size={13} />} onClick={() => openWho(filmOfMany(filmsOn(seq)) ?? moment.assetId)}>Who is who</Button>
        </Part>
      )}
      <Part title="Ending" side={(ending || closing) && <IconButton size="sm" label="Take the ending off" icon={<X size={13} />} onClick={() => (closing ? run('delete_clips', { clipIds: closing.map((c) => c.id) }) : run('set_ending', { text: null }))} />}>
        {under ? <Words clip={under} label="Line under the cover" most={70} edit={(text) => ({ name: 'set_text', input: { clipIds: [under.id], text, style: { size: wordsUnder(text, seq) } } })} />
          : closing ? <p className={css.hint}>The cover of your podcast.</p>
          : ending ? <Words clip={ending} label="Ending" edit={(text) => ({ name: 'set_ending', input: { text } })} /> : (
          <ul className={css.endings}>
            {showArt(project) && <li><button type="button" title="The last picture fades to your colour, and the cover comes in" onClick={() => void addClosing()}><b>The cover of the show</b><small>Listen to the whole episode</small></button></li>}
            {CLIP_CTAS.map((id) => getCta(id)!).map((c) => <li key={c.id}><button type="button" title={c.why} onClick={() => run('set_ending', { text: c.onScreen[0]! })}><b>{c.name}</b><small>{c.onScreen[0]}</small></button></li>)}
          </ul>
        )}
      </Part>
      <Part title="Other shapes">
        <div className={css.shapes}>
          {(['9:16', '4:5', '1:1', '16:9'] as const).map((aspect) => {
            const there = [sequence, ...versions].find((s) => aspectOf(s.width, s.height) === aspect);
            return (
              <button key={aspect} type="button" aria-pressed={there?.id === seq.id} data-there={!!there || undefined} title={there ? 'Show it' : `Make a ${aspect} version`} onClick={() => (there ? openTimeline(there.id) : reshape(seq, sequence.name, aspect))}>
                <i style={{ aspectRatio: aspect.replace(':', '/') }} />{aspect}<small>{there ? (there.id === seq.id ? 'This one' : 'Show') : 'Make'}</small>
              </button>
            );
          })}
        </div>
      </Part>
    </>
  );
}

function reshape(seq: Sequence, name: string, aspect: '9:16' | '4:5' | '1:1' | '16:9'): void {
  const { width, height } = ASPECTS[aspect]!;
  const pairs = seq.tracks.some((t) => t.role === 'broll' && t.clips.some((c) => c.linkId && c.crop.left + c.crop.right > 0));
  // Whoever is speaking sits somewhere else in a frame of another shape, and two people may fit into it side by side.
  const { assets, clip: { recipe } } = getProject();
  const people = allClips(seq).some(({ clip, track }) => track.role === 'main' && clip.fit === 'cover' && clip.assetId && facesKnown(assets[clip.assetId]!, [clipSource(clip, seq.fps)]));
  const done = runTogether(`Make a ${aspect} version`, (o) => {
    run('duplicate_sequence', { sequenceId: seq.id, aspect, name: `${name} ${aspect}` }, o);
    if (people) run('auto_reframe', pairs ? { both: recipe.layout === 'split' ? 'always' : true } : {}, o);
  });
  if (done && pairs && !people) toast('The two pictures were cut for the old shape.', { detail: `Check how they sit in ${width} x ${height}, and change their crop in the editor.` });
}

function Part({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return <section className={css.part}><header><h3>{title}</h3>{side}</header>{children}</section>;
}

/** Text on the picture, changed while typing. An empty field changes nothing, because an empty text cannot be shown. */
function Words({ clip, label, edit, lines, most = 200 }: { clip: Clip; label: string; edit: (text: string) => Edit; lines?: number; most?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? clip.text!.text;
  const props = {
    value: text, maxLength: most,
    onFocus: () => setDraft(clip.text!.text),
    onBlur: () => {
      setDraft(null);
      endLive();
    },
  };
  const change = (value: string) => {
    setDraft(value);
    if (value.trim()) liveEdit(`text ${clip.id}`, [edit(value)]);
  };
  return lines ? <TextArea {...props} aria-label={label} rows={lines} onChange={(e) => change(e.target.value)} /> : <Input {...props} aria-label={label} onChange={(e) => change(e.target.value)} />;
}

/** What it looks like now. A click opens everything there is to choose, over this panel, so that the clip beside it stays in view. */
function Sample({ label, sample, children }: { label: string; sample: ReactNode; children: ReactNode }) {
  return (
    <Popover width={400} align="end" trigger={<button type="button" className={css.sample} aria-label={label} title={label}>{sample}<SlidersHorizontal size={14} /></button>}>
      <div className={css.looks}>{children}</div>
    </Popover>
  );
}

function Headline({ seq, clip, onlySound }: { seq: Sequence; clip: Clip; onlySound: boolean }) {
  const project = useProject((p) => p);
  const look = useMemo(() => wornHeadline(project, seq, clip), [project, seq, clip]);
  const change = (input: HeadlineEdit, live?: string) => (live ? liveEdit(`headline ${live}`, [{ name: 'set_headline', input }]) : run('set_headline', input));
  return (
    <>
      <Words clip={clip} label="Headline" lines={2} edit={(text) => ({ name: 'set_headline', input: { text } })} />
      <Sample label="Change how the headline looks" sample={<TextSample style={clip.text!.style} text={beginning(clip.text!.text)} scale={0.22} />}>
        <HeadlineLooks look={look} words={clip.text!.text} y={clip.transform.y} onlySound={onlySound} onChange={change} onSaved={(item) => void setHeadline(item, 'clip')} />
      </Sample>
    </>
  );
}

function Spoken({ seq, track, voices }: { seq: Sequence; track: Track; voices: Voice[] }) {
  const project = useProject((p) => p);
  const now = track.captionStyle ?? captionPreset('punch');
  const style = useMemo(() => (track.captionStyle ? wornCaptions(project, seq, track) : now), [project, seq, track]);
  const bySpeaker = now.speakerColors ?? false;
  const first = bySpeaker ? project.people?.[track.clips[0]?.caption?.speaker ?? ''] : undefined;
  const words = wordsText(track.clips.slice(0, 4).flatMap((c) => c.caption?.words ?? [])).split(' ').slice(0, 10);
  const change = (fields: Partial<CaptionStyle>) => liveEdit(`captions ${Object.keys(fields).join()}`, [{ name: 'set_caption_style', input: { style: fields } }]);
  const reset = () => runTogether('Caption style', (o) => {
    run('set_caption_style', { preset: style.preset }, o);
    run('place_captions', {}, o);
  });
  return (
    <Sample label="Change how the captions look" sample={<CaptionSample style={first ? inSpeakerColor(now, first.color) : now} words={words} scale={0.2} />}>
      <CaptionLooks
        style={style} place={{ y: now.y, free: style.y === captionPreset(style.preset).y, onFree: () => void run('place_captions', {}) }} words={words} onChange={change} onWords={(maxWords) => run('set_caption_style', { style: { maxWords } })}
        onPreset={(preset) => run('set_caption_style', { preset })} onReset={reset} onSaved={(item) => void applyCaptionStyle(item)}
        speakers={{ on: bySpeaker, people: voices, onChange: (on) => void run('color_captions_by_speaker', { on }) }}
      />
    </Sample>
  );
}

/** Hands captions and headline of this clip on to the others. */
function OthersToo({ seq }: { seq: Sequence }) {
  const project = useProject((p) => p);
  const [all, others] = useMemo(() => [finishedClips(project).filter((s) => s.id !== seq.id).length, clipsThatDiffer(project, seq).length], [project.clip, project.sequences, project.assets, project.brand, seq]);
  if (!all) return null;
  return (
    <Part title="The other clips">
      <p className={css.hint}>{others ? `Gives the captions and the headline of this clip to the ${others === 1 ? 'one that looks different' : `${others} that look different`}, and to new ones. Words and cuts stay.` : 'All of them have the same captions and the same kind of headline.'}</p>
      <Button size="sm" icon={<Paintbrush size={13} />} disabled={!others} title={others ? 'Captions and headline: letters, colours, size, place and time' : 'All of them look like this one already'} onClick={() => handOn(seq)}>Use this look for all clips</Button>
    </Part>
  );
}
