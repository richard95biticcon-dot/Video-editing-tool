/** Everything about one finished clip that does not need the timeline. */
import { allClips, ASPECTS, aspectOf, captionPreset, clipSource, exactFps, facesKnown, seamAt, seams, sequenceDuration, wordsText, type Clip, type Sequence } from '@cutroom/core';
import { CLIP_CTAS, getCta } from '@cutroom/core/marketing';
import { Captions, Copy, MoreHorizontal, RefreshCw, ScanFace, SquarePen, TextSearch, Trash2, Upload, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { captionTimeline } from '../../ai/actions';
import { PresetGrid } from '../../editor/panels/captions/PresetGrid';
import { GetTimelineWords } from '../../editor/panels/transcript/GetTimelineWords';
import { useHeard } from '../../editor/panels/transcript/heard';
import { placeText } from '../../editor/panels/transcript/text';
import { openWho } from '../../editor/who/WhoDialog';
import { CaptionSample } from '../../kit';
import { go, projectPath } from '../../lib/router';
import { ReviewList, useReview } from '../../review';
import { showError, toast } from '../../state/app';
import { endLive, getProject, liveEdit, run, runTogether, useProject } from '../../state/project';
import { openExport } from '../../state/view';
import { Button, IconButton, Input, Menu, Popover, Segmented, TextArea, type MenuEntry } from '../../ui';
import type { Made } from './made';
import { PostTexts } from './PostTexts';
import { makeAgain } from './produce';
import css from './review.module.css';
import { goTo, setClips } from './state';
import { useMainVoices } from './WhoSpeaks';

export function openInEditor(sequenceId: string): void {
  run('activate_sequence', { sequenceId });
  go(projectPath(getProject().id, 'edit'));
}

type Tab = 'look' | 'post' | 'check';

export function ClipPanel({ seq, made }: { seq: Sequence; made: Made }) {
  const [tab, setTab] = useState<Tab>('look');
  const asset = useProject((p) => p.assets[made.moment.assetId]);
  const { open } = useReview(seq.id);
  const urgent = open.filter((f) => f.severity !== 'tip').length;
  return (
    <aside className={css.panel} aria-label="This clip">
      <header>
        <input aria-label="Name of the clip" value={seq.name} maxLength={200} onChange={(e) => e.target.value.trim() && liveEdit(`name ${seq.id}`, [{ name: 'set_sequence', input: { sequenceId: seq.id, name: e.target.value } }])} onBlur={endLive} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <p>From {placeText(made.moment.start)}{asset ? ` in ${asset.name.replace(/\.[^.]+$/, '')}` : ''}</p>
        <div>
          <Button size="sm" icon={<SquarePen size={13} />} onClick={() => openInEditor(seq.id)}>Open in the editor</Button>
          <Button size="sm" icon={<Upload size={13} />} onClick={() => openExport([seq.id])}>Export</Button>
          <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={15} />} />} entries={() => entries(seq, made)} />
        </div>
      </header>
      <nav>
        <Segmented<Tab> label="About this clip" value={tab} onChange={setTab} options={[{ value: 'look', label: 'Look' }, { value: 'post', label: 'Post text' }, { value: 'check', label: urgent ? `Check (${urgent})` : 'Check' }]} />
      </nav>
      <div className={css.scroll}>
        {tab === 'look' && <Look seq={seq} made={made} />}
        {tab === 'post' && <PostTexts seq={seq} />}
        {tab === 'check' && <div className={css.check}><ReviewList sequenceId={seq.id} /></div>}
      </div>
    </aside>
  );
}

function entries(seq: Sequence, made: Made): MenuEntry[] {
  const main = made.sequence.id === seq.id;
  return [
    { label: 'Show the moment it came from', icon: <TextSearch size={14} />, run: () => {
      setClips({ chosen: made.moment.id, show: 'open' });
      goTo('moments');
    } },
    main && { label: 'Make again in the style as it is now', icon: <RefreshCw size={14} />, run: () => {
      if (makeAgain(made.moment)) toast('The clip was made again.', { tone: 'ok', detail: 'Changes that were made on its timeline are gone. Undo brings them back.' });
    } },
    { label: 'Duplicate', icon: <Copy size={14} />, run: () => void run('duplicate_sequence', { sequenceId: seq.id }) },
    'line',
    { label: main ? 'Delete the clip' : 'Delete this version', icon: <Trash2 size={14} />, tone: 'danger', run: () => {
      const next = main ? undefined : made.sequence.id;
      if (!run('delete_sequence', { sequenceId: seq.id })) return;
      if (next) run('activate_sequence', { sequenceId: next });
      toast(main ? 'The clip was deleted. Its moment is still kept.' : 'The version was deleted.');
    } },
  ];
}

/** Text put there by its job: the headline at the start, or what to do at the end. */
const textFor = (seq: Sequence, beat: 'hook' | 'cta'): Clip | undefined => allClips(seq).find(({ clip }) => clip.kind === 'text' && clip.beat === beat)?.clip;

/** The height of the headline for the words at the end, unless one picture fills the frame there and two at the start, or the other way round. Then they find a place of their own. */
function likeHeadline(seq: Sequence, headline: Clip | undefined): { y?: number } {
  const lines = seams(getProject(), seq, seq);
  const [end, duration] = [sequenceDuration(seq), 2.6 * exactFps(seq.fps)];
  const same = headline && !headline.keyframes['transform.y'] && seamAt(lines, headline) === seamAt(lines, { start: end - duration, duration });
  return same ? { y: headline.transform.y } : {};
}

function Look({ seq, made: { moment, sequence, versions } }: { seq: Sequence; made: Made }) {
  const [busy, setBusy] = useState(false);
  const headline = textFor(seq, 'hook');
  const ending = textFor(seq, 'cta');
  const track = seq.tracks.find((t) => t.role === 'captions' && t.clips.length);
  const style = track?.captionStyle ?? captionPreset('punch');
  const words = wordsText(track?.clips.slice(0, 4).flatMap((c) => c.caption?.words ?? []) ?? []).split(' ').slice(0, 10);
  const seconds = sequenceDuration(seq) / exactFps(seq.fps);
  // There is nothing else to look at while a recording that is only sound plays.
  const source = useProject((p) => p.assets[moment.assetId]);
  const onlySound = source?.kind === 'audio';
  const several = useMainVoices(source).length > 1 && !onlySound;
  const { missing } = useHeard();
  const add = (text: string, beat: 'hook' | 'cta') => run('add_text', { text, beat, preset: 'native', style: { size: beat === 'hook' ? 62 : 54 }, ...(beat === 'hook' ? { at: 0, duration: onlySound ? seconds : Math.min(4, seconds) } : { at: Math.max(0, seconds - 2.6), duration: Math.min(2.6, seconds), ...likeHeadline(seq, headline) }) });
  const write = () => {
    setBusy(true);
    captionTimeline().catch(showError).finally(() => setBusy(false));
  };
  return (
    <>
      <Part title="Headline" side={headline && <IconButton size="sm" label="Take the headline off" icon={<X size={13} />} onClick={() => run('delete_clips', { clipIds: [headline.id] })} />}>
        {headline ? <Words clip={headline} label="Headline" /> : <Button size="sm" onClick={() => add(moment.headline || moment.title, 'hook')}>Add a headline</Button>}
      </Part>
      <Part title="Captions">
        {track ? (
          <Popover width={420} align="end" trigger={<button type="button" className={css.sample} aria-label="Change the caption style"><CaptionSample style={style} words={words} scale={0.2} /></button>}>
            <PresetGrid value={style.preset} words={words} onChange={(preset) => run('set_caption_style', { preset })} />
          </Popover>
        ) : missing.length ? <GetTimelineWords assets={missing} action="Write captions" onReady={write} />
          : <Button size="sm" busy={busy} icon={<Captions size={13} />} onClick={write}>Write captions</Button>}
      </Part>
      {several && (
        <Part title="Who is on screen">
          <p className={css.hint}>Is somebody shown who does not speak? Say once who is who, and every clip of this recording goes by it.</p>
          <Button size="sm" icon={<ScanFace size={13} />} onClick={() => openWho(moment.assetId)}>Who is who</Button>
        </Part>
      )}
      <Part title="Ending" side={ending && <IconButton size="sm" label="Take the ending off" icon={<X size={13} />} onClick={() => run('delete_clips', { clipIds: [ending.id] })} />}>
        {ending ? <Words clip={ending} label="Ending" /> : (
          <ul className={css.endings}>
            {CLIP_CTAS.map((id) => getCta(id)!).map((c) => <li key={c.id}><button type="button" title={c.why} onClick={() => add(c.onScreen[0]!, 'cta')}><b>{c.name}</b><small>{c.onScreen[0]}</small></button></li>)}
          </ul>
        )}
      </Part>
      <Part title="Other shapes">
        <div className={css.shapes}>
          {(['9:16', '4:5', '1:1', '16:9'] as const).map((aspect) => {
            const there = [sequence, ...versions].find((s) => aspectOf(s.width, s.height) === aspect);
            return (
              <button key={aspect} type="button" aria-pressed={there?.id === seq.id} data-there={!!there || undefined} title={there ? 'Show it' : `Make a ${aspect} version`} onClick={() => (there ? run('activate_sequence', { sequenceId: there.id }) : reshape(seq, sequence.name, aspect))}>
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
function Words({ clip, label }: { clip: Clip; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? clip.text!.text;
  const props = {
    'aria-label': label, value: text, maxLength: 200,
    onFocus: () => setDraft(clip.text!.text),
    onBlur: () => {
      setDraft(null);
      endLive();
    },
  };
  const change = (value: string) => {
    setDraft(value);
    if (value.trim()) liveEdit(`text ${clip.id}`, [{ name: 'set_text', input: { clipIds: [clip.id], text: value } }]);
  };
  return label === 'Ending' ? <Input {...props} onChange={(e) => change(e.target.value)} /> : <TextArea {...props} rows={2} onChange={(e) => change(e.target.value)} />;
}
