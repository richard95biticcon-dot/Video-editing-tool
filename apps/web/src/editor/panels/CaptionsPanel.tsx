import {
  areaFor, captionChoice, captionPlace, captionPreset, captionsCovered, captionsInTheWay, colorsSpoken, parseSubtitles, speakersTake, subtitleCues, toSrt, toVtt, wordsText, wornCaptions, type CaptionStyle, type Project, type Sequence, type ShelfItemOf, type Track,
} from '@cutroom/core';
import { Captions, Ellipsis, FileDown, FileUp, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { plural } from '../../lib/format';
import { applyCaptionStyle, captionsIn, useShelf, wearsCaptions, YourCaptions } from '../../shelf';
import { toast } from '../../state/app';
import { activeSequence, endLive, getProject, getSequence, liveEdit, run, runTogether, undo, useProject, useProjectStore, useSequence, type RunOptions } from '../../state/project';
import { Button, ColorField, IconButton, Menu, Row, SliderNumber } from '../../ui';
import { openWording } from '../../wording/store';
import { openDub } from '../dub/work';
import { addCaption, useNewCaption } from './captions/add';
import css from './captions/captions.module.css';
import { CaptionList } from './captions/CaptionList';
import { BySpeaker, GoesBySpeaker } from './captions/BySpeaker';
import { openGoOver } from './captions/GoOver';
import { captionTrack } from './captions/lines';
import { PresetGrid } from './captions/PresetGrid';
import { Panel, PanelBody, PanelTabs, Section } from './parts';
import { GetTimelineWords } from './transcript/GetTimelineWords';
import { useHeard } from './transcript/heard';

const SAMPLE = ['Two', 'years', 'ago', 'I', 'nearly', 'closed'];
const AT_ONCE = 1000;

/** What is wrong with the place where captions stand, if anything. */
function badPlace(project: Project, seq: Sequence, track: Track): string | null {
  if (captionsCovered(track.captionStyle!, seq, areaFor(project, seq))) return 'The apps draw their buttons there.';
  const covers = captionsInTheWay(project, seq, track);
  return covers > 0.15 && captionsInTheWay(project, seq, track, captionPlace(project, seq, track)) < covers - 0.1 ? 'They lie on a face or on other words.' : null;
}

/** Replaces the captions with those of a subtitle file. The look stays, or is `preset` when there were none, or a saved one. */
async function importFrom(file: File, preset?: string, own?: ShelfItemOf<'caption'>): Promise<void> {
  const lines = parseSubtitles(await file.text()).filter((c) => c.text.trim() && c.end > c.start);
  if (!lines.length) return void toast('No subtitles were found in that file.', { tone: 'error', detail: 'It needs to be an .srt or .vtt file with times in it.' });
  const write = (o: RunOptions) => {
    for (let i = 0; i < lines.length; i += AT_ONCE) run('write_captions', { lines: lines.slice(i, i + AT_ONCE), replace: i === 0, ...(preset ? { preset } : {}) }, o);
  };
  const done = own ? await captionsIn(own, 'Import subtitles', write) : runTogether('Import subtitles', write);
  if (done) toast(`${plural(lines.length, 'caption')} imported.`, { tone: 'ok' });
}

/** What is said on the timeline as a file for players, in whole lines. */
export function save(kind: 'srt' | 'vtt'): void {
  const seq = getSequence();
  const url = URL.createObjectURL(new Blob([(kind === 'srt' ? toSrt : toVtt)(subtitleCues(getProject(), seq, useProjectStore.getState().transcripts))], { type: 'text/plain' }));
  Object.assign(document.createElement('a'), { href: url, download: `${seq.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Captions'}.${kind}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the file window for subtitles. */
function useImport(preset?: string, own?: ShelfItemOf<'caption'>): { open: () => void; input: React.ReactElement } {
  const input = useRef<HTMLInputElement>(null);
  return {
    open: () => input.current?.click(),
    input: <input ref={input} type="file" accept=".srt,.vtt" hidden aria-label="Subtitle file" onChange={(e) => {
      const [file] = e.target.files ?? [];
      e.target.value = '';
      if (file) void importFrom(file, preset, own);
    }} />,
  };
}

export function CaptionsPanel() {
  const track = useSequence(captionTrack);
  const [tab, setTab] = useState<'list' | 'style'>('list');
  const files = useImport();
  const waiting = useNewCaption((s) => s.id);
  useEffect(() => { if (waiting) setTab('list'); }, [waiting]);
  if (!track?.clips.length) return <Begin />;
  const again = () => run('add_captions', { ...(track.captionStyle ? { maxWords: track.captionStyle.maxWords } : {}) });
  const usual = () => {
    if (run('set_usual_captions', { where: ['clips', 'ads', 'brand'], fromTimeline: true })) toast('New captions get this look.', { tone: 'ok', detail: 'In both studios, and wherever captions are added in this project. Other timelines keep theirs.', action: { label: 'Undo', run: undo } });
  };
  const emoji = track.clips.filter((c) => c.caption?.words.some((w) => w.emoji)).length;
  const addEmoji = () => {
    const made = run('add_caption_emoji', {})?.output.emoji;
    if (made?.length) toast(`${plural(made.length, 'caption')} got an emoji.`, { tone: 'ok', detail: 'Open a caption in the list to choose another one, or none.', action: { label: 'Undo', run: undo } });
  };
  const strong = track.clips.filter((c) => c.caption?.words.some((w) => w.emphasis)).length;
  const pickOut = () => {
    const made = run('pick_out_words', {})?.output.picked;
    if (made?.length) toast(`Something stands out in ${plural(made.length, 'more caption', 'more captions')}.`, { tone: 'ok', detail: 'Numbers, prices, names and strong words. Click a word of a caption in the Inspector to change it.', action: { label: 'Undo', run: undo } });
  };
  return (
    <Panel>
      <PanelTabs label="Captions" value={tab} options={[{ value: 'list', label: 'Captions' }, { value: 'style', label: 'Style' }]} onChange={setTab}>
        <Menu
          align="end"
          trigger={<IconButton size="sm" label="More for captions" icon={<Ellipsis size={15} />} />}
          entries={[
            { label: 'Find and replace words…', shortcut: 'app.wording', run: () => openWording() },
            { label: 'Write them again from the sound', run: again },
            { label: 'Import .srt or .vtt…', run: files.open },
            { label: 'Make this the look of new captions', run: usual },
            { label: 'Save as .srt', run: () => save('srt') },
            { label: 'Save as .vtt', run: () => save('vtt') },
            'line',
            { label: 'Go over them with Claude…', tone: 'ai', run: openGoOver },
            { label: 'Translate them…', tone: 'ai', run: () => openDub({ captionsOnly: true }) },
            'line',
            { label: strong ? 'Pick out more strong words' : 'Pick out strong words', run: pickOut },
            { label: 'Let no word stand out', disabled: !strong, why: 'No word stands out.', run: () => void run('pick_out_words', { clear: true }) },
            { label: emoji ? 'Add more emoji' : 'Add emoji', run: addEmoji },
            { label: 'Take the emoji away', disabled: !emoji, why: 'No caption has an emoji.', run: () => void run('add_caption_emoji', { clear: true }) },
            'line',
            { label: 'Delete all captions', tone: 'danger', run: () => void run('delete_clips', { clipIds: track.clips.map((c) => c.id), ripple: 'none' }) },
          ]}
        />
      </PanelTabs>
      {files.input}
      {tab === 'list' ? <CaptionList track={track} /> : <Look track={track} />}
    </Panel>
  );
}

/** Before there are any: a look to start with, and one button. */
function Begin() {
  const usual = useProject((p) => captionChoice(p, activeSequence(p)));
  const { assets, missing, loading } = useHeard();
  /** Null is the usual look. */
  const [preset, setPreset] = useState<string | null>(null);
  const yours = useShelf('caption');
  const [ownId, setOwnId] = useState<string | null>(null);
  const own = yours?.find((item) => item.id === ownId);
  const files = useImport(preset ?? undefined, own);
  const write = () => {
    if (own) void captionsIn(own, 'Add captions', (o, { preset: base, maxWords }) => void run('add_captions', { preset: base, maxWords }, o));
    else run('add_captions', preset ? { preset } : {});
  };
  const choose = (id: string | null, item: string | null) => { setPreset(id); setOwnId(item); };
  const usually = !own && !preset;
  return (
    <Panel>
      <PanelBody>
        <Section title="Captions" about="What is said, word by word on the picture. Most people watch without sound.">
          {missing.length ? <GetTimelineWords assets={missing} action="Write captions" files={false} onReady={write} />
            : <Button variant="primary" block icon={<Captions size={14} />} disabled={!assets.length || loading} title={assets.length ? undefined : 'Put a video with speech on the timeline first'} onClick={write}>Write captions</Button>}
          {!assets.length && <p className={css.note}>Nobody speaks on the timeline yet. Put a video with speech on it, or import a subtitle file.</p>}
          <Button block variant="ghost" icon={<FileUp size={14} />} onClick={files.open}>Import .srt or .vtt</Button>
          <Button block variant="ghost" icon={<Plus size={14} />} title="One caption at the playhead, with your own words" onClick={() => void addCaption(undefined, { preset: preset ?? undefined, own })}>Write one by hand</Button>
          {assets.length > 0 && !missing.length && !loading && <Button block variant="ghost" icon={<FileDown size={14} />} title="What is said, in whole lines, to go beside the video. Nothing is written into the picture" onClick={() => save('srt')}>Save only an .srt file</Button>}
          {files.input}
        </Section>
        <YourCaptions words={SAMPLE} wears={own?.content ?? undefined} use="Click to have the captions written in it." onUse={(item) => choose(null, item.id === ownId ? null : item.id)} />
        <Section title={yours?.length ? 'Ready-made' : 'Look'}><PresetGrid value={own ? null : (preset ?? (usual.captionStyle ? null : usual.captionPreset))} onChange={(id) => choose(id, null)} words={SAMPLE} {...(usual.captionStyle ? { own: { style: usual.captionStyle, on: usually, onPick: () => choose(null, null) } } : {})} /></Section>
      </PanelBody>
    </Panel>
  );
}

const percent = { min: -45, max: 45, step: 1, digits: 0, unit: '%' } as const;

function Look({ track }: { track: Track }) {
  const seq = useSequence((s) => s);
  const project = useProject((p) => p);
  const style = track.captionStyle ?? captionPreset('punch');
  const yours = useShelf('caption');
  /** The number while the slider is held. Laying out hundreds of captions waits until it is let go. */
  const [maxWords, setMaxWords] = useState<number | null>(null);
  const wished = useRef<number | null>(null);
  const words = useMemo(() => {
    const said = track.clips.slice(0, 4).flatMap((c) => wordsText(c.caption!.words).split(' ')).filter(Boolean);
    return said.length >= 4 ? said.slice(0, 8) : SAMPLE;
  }, [track.clips]);
  const change = (fields: Partial<CaptionStyle>) => liveEdit(`captions ${Object.keys(fields).join()}`, [{ name: 'set_caption_style', input: { style: fields } }]);
  const wrong = useMemo(() => badPlace(project, seq, track), [project, seq, track]);
  const boxed = style.animation === 'box';
  // Captions that nobody is known to say keep the colours of the style.
  const taken = style.speakerColors && track.clips.every((c) => c.caption?.speaker) ? speakersTake(style) : null;
  // Where the app put them on this timeline is no part of a style.
  const worn = useMemo(() => (track.captionStyle ? wornCaptions(project, seq, track) : undefined), [project, seq, track]);
  return (
    <>
      <PanelBody>
        <YourCaptions words={words} wears={worn} use="Click to use it for all captions." empty="Set captions the way you like them once, save the style here, and every other project has it too." onUse={(item) => void applyCaptionStyle(item)} />
        <Section title="Ready-made"><PresetGrid value={yours?.some((item) => wearsCaptions(worn, item.content!)) ? null : style.preset} onChange={(preset) => run('set_caption_style', { preset })} words={words} /></Section>
        <Section title="Adjust">
          <Row label="Words at once">
            <SliderNumber label="Words at once" min={1} max={12} step={1} digits={0} value={maxWords ?? style.maxWords} onChange={(n) => setMaxWords((wished.current = n))} onDone={() => {
              if (wished.current !== null && wished.current !== style.maxWords) run('set_caption_style', { style: { maxWords: wished.current } });
              setMaxWords((wished.current = null));
            }} />
          </Row>
          <Row label="Size"><SliderNumber label="Caption size" min={24} max={180} step={1} digits={0} value={style.size} onChange={(size) => change({ size })} onDone={endLive} /></Row>
          <Row label="Height" title="Up and down from the middle of the picture"><SliderNumber label="Caption height" {...percent} value={Math.round(style.y * 100)} onChange={(y) => change({ y: y / 100 })} onDone={endLive} /></Row>
          <Row label="Text">{taken?.has('fill') ? <GoesBySpeaker /> : <ColorField label="Text colour" value={style.fill} onChange={(fill) => change({ fill })} onDone={endLive} />}</Row>
          {colorsSpoken(style.animation) && <Row label={boxed ? 'Word box' : 'Spoken word'}>{taken?.has('activeColor') ? <GoesBySpeaker /> : <ColorField label={boxed ? 'Colour of the box behind the spoken word' : 'Colour of the spoken word'} value={boxed ? style.activeBox : style.activeColor} onChange={(color) => change(boxed ? { activeBox: color } : { activeColor: color })} onDone={endLive} />}</Row>}
          <BySpeaker track={track} />
          <p className={css.note}>Click a caption for its own words, times and style in the inspector.</p>
        </Section>
      </PanelBody>
      {/* At the lower edge, because the fields must not move away under the pointer when it comes. */}
      {wrong && <p className={css.covered} role="status">{wrong} <Button size="sm" onClick={() => run('place_captions', {})}>Put them in the clear</Button></p>}
    </>
  );
}
