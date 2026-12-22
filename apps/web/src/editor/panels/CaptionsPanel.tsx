import {
  captionCues, captionHeight, captionPreset, captionsCovered, keepSafe, parseSubtitles, safeArea, targetPlatforms, toSrt, toVtt, wordsText, type CaptionStyle, type Project, type Sequence, type Track,
} from '@cutroom/core';
import { Captions, Ellipsis, FileUp } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { endLive, getProject, getSequence, liveEdit, run, runTogether, useProject, useSequence } from '../../state/project';
import { askCopilot } from '../../state/view';
import { Button, ColorField, IconButton, Menu, Row, SliderNumber } from '../../ui';
import css from './captions/captions.module.css';
import { restyle, wordsPerCaption } from './captions/edits';
import { CaptionList } from './captions/CaptionList';
import { captionTrack } from './captions/lines';
import { PresetGrid } from './captions/PresetGrid';
import { Panel, PanelBody, PanelTabs, Section } from './parts';
import { GetTimelineWords } from './transcript/GetTimelineWords';
import { useHeard } from './transcript/heard';

const SAMPLE = ['Two', 'years', 'ago', 'I', 'nearly', 'closed'];
const AT_ONCE = 1000;

/** Where captions have to go to be clear of the buttons that the apps draw. Null when they already are. */
function clearHeight(seq: Sequence, project: Pick<Project, 'kind' | 'ad'>, style: CaptionStyle): number | null {
  const area = safeArea(seq, targetPlatforms(project));
  return captionsCovered(style, seq, area) ? Math.round(keepSafe(style.y, captionHeight(style, seq), area) * 1000) / 1000 : null;
}

/** Replaces the captions with those of a subtitle file. The look stays, or is `preset` when there were none. */
async function importFrom(file: File, preset?: string): Promise<void> {
  const lines = parseSubtitles(await file.text()).filter((c) => c.text.trim() && c.end > c.start);
  if (!lines.length) return void toast('No subtitles were found in that file.', { tone: 'error', detail: 'It needs to be an .srt or .vtt file with times in it.' });
  const done = runTogether('Import subtitles', (o) => {
    for (let i = 0; i < lines.length; i += AT_ONCE) run('write_captions', { lines: lines.slice(i, i + AT_ONCE), replace: i === 0, ...(preset ? { preset } : {}) }, o);
    const y = preset ? clearHeight(getSequence(), getProject(), captionTrack(getSequence())!.captionStyle!) : null;
    if (y !== null) run('set_caption_style', { style: { y } }, o);
  });
  if (done) toast(`${plural(lines.length, 'caption')} imported.`, { tone: 'ok' });
}

function save(kind: 'srt' | 'vtt'): void {
  const seq = getSequence();
  const url = URL.createObjectURL(new Blob([(kind === 'srt' ? toSrt : toVtt)(captionCues(seq))], { type: 'text/plain' }));
  Object.assign(document.createElement('a'), { href: url, download: `${seq.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Captions'}.${kind}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the file window for subtitles. */
function useImport(preset?: string): { open: () => void; input: React.ReactElement } {
  const input = useRef<HTMLInputElement>(null);
  return {
    open: () => input.current?.click(),
    input: <input ref={input} type="file" accept=".srt,.vtt" hidden aria-label="Subtitle file" onChange={(e) => {
      const [file] = e.target.files ?? [];
      e.target.value = '';
      if (file) void importFrom(file, preset);
    }} />,
  };
}

export function CaptionsPanel() {
  const track = useSequence(captionTrack);
  const [tab, setTab] = useState<'list' | 'style'>('list');
  const files = useImport();
  if (!track?.clips.length) return <Begin />;
  const again = () => run('add_captions', { ...(track.captionStyle ? { maxWords: track.captionStyle.maxWords } : {}) });
  return (
    <Panel>
      <PanelTabs label="Captions" value={tab} options={[{ value: 'list', label: 'Captions' }, { value: 'style', label: 'Style' }]} onChange={setTab}>
        <Menu
          align="end"
          trigger={<IconButton size="sm" label="More for captions" icon={<Ellipsis size={15} />} />}
          entries={[
            { label: 'Write them again from the sound', run: again },
            { label: 'Import .srt or .vtt…', run: files.open },
            { label: 'Save as .srt', run: () => save('srt') },
            { label: 'Save as .vtt', run: () => save('vtt') },
            'line',
            { label: 'Ask the copilot to pick out the strong words', tone: 'ai', run: () => askCopilot('Pick out the one or two strongest words in each caption, at most in every second caption, so that they show in the accent colour.') },
            { label: 'Ask the copilot for a translation', tone: 'ai', run: () => askCopilot('Make a copy of this sequence with the captions translated into Spanish. Keep the times.') },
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
  const usual = useProject((p) => p.brand.captionPreset);
  const { assets, missing, loading } = useHeard();
  const [preset, setPreset] = useState<string>(usual || 'punch');
  const files = useImport(preset);
  const write = () => void run('add_captions', { preset });
  return (
    <Panel>
      <PanelBody>
        <Section title="Captions" about="What is said, word by word on the picture. Most people watch without sound.">
          {missing.length ? <GetTimelineWords assets={missing} action="Write captions" onReady={write} />
            : <Button variant="primary" block icon={<Captions size={14} />} disabled={!assets.length || loading} title={assets.length ? undefined : 'Put a video with speech on the timeline first'} onClick={write}>Write captions</Button>}
          {!assets.length && <p className={css.note}>Nobody speaks on the timeline yet. Put a video with speech on it, or import a subtitle file.</p>}
          <Button block variant="ghost" icon={<FileUp size={14} />} onClick={files.open}>Import .srt or .vtt</Button>
          {files.input}
        </Section>
        <Section title="Look"><PresetGrid value={preset} onChange={setPreset} words={SAMPLE} /></Section>
      </PanelBody>
    </Panel>
  );
}

const percent = { min: -45, max: 45, step: 1, digits: 0, unit: '%' } as const;

function Look({ track }: { track: Track }) {
  const seq = useSequence((s) => s);
  const kind = useProject((p) => p.kind);
  const ad = useProject((p) => p.ad);
  const style = track.captionStyle ?? captionPreset('punch');
  /** The number while the slider is held. Laying out hundreds of captions waits until it is let go. */
  const [maxWords, setMaxWords] = useState<number | null>(null);
  const wished = useRef<number | null>(null);
  const words = useMemo(() => {
    const said = track.clips.slice(0, 4).flatMap((c) => wordsText(c.caption!.words).split(' ')).filter(Boolean);
    return said.length >= 4 ? said.slice(0, 8) : SAMPLE;
  }, [track.clips]);
  const change = (fields: Partial<CaptionStyle>) => liveEdit(`captions ${Object.keys(fields).join()}`, [{ name: 'set_caption_style', input: { style: fields } }]);
  const clear = clearHeight(seq, { kind, ad }, style);
  const boxed = style.animation === 'box';
  return (
    <PanelBody>
      <Section title="Look"><PresetGrid value={style.preset} onChange={restyle} words={words} /></Section>
      <Section title="Adjust">
        <Row label="Words at once">
          <SliderNumber label="Words at once" min={1} max={12} step={1} digits={0} value={maxWords ?? style.maxWords} onChange={(n) => setMaxWords((wished.current = n))} onDone={() => {
            if (wished.current !== null && wished.current !== style.maxWords) wordsPerCaption(wished.current);
            setMaxWords((wished.current = null));
          }} />
        </Row>
        <Row label="Size"><SliderNumber label="Caption size" min={24} max={180} step={1} digits={0} value={style.size} onChange={(size) => change({ size })} onDone={endLive} /></Row>
        <Row label="Height" title="Up and down from the middle of the picture"><SliderNumber label="Caption height" {...percent} value={Math.round(style.y * 100)} onChange={(y) => change({ y: y / 100 })} onDone={endLive} /></Row>
        {clear !== null && <p className={css.covered}>The apps draw their buttons there. <Button size="sm" onClick={() => run('set_caption_style', { style: { y: clear } })}>Move clear of them</Button></p>}
        <Row label="Text"><ColorField label="Text colour" value={style.fill} onChange={(fill) => change({ fill })} onDone={endLive} /></Row>
        {style.animation !== 'none' && <Row label={boxed ? 'Word box' : 'Spoken word'}><ColorField label={boxed ? 'Colour of the box behind the spoken word' : 'Colour of the spoken word'} value={boxed ? style.activeBox : style.activeColor} onChange={(color) => change(boxed ? { activeBox: color } : { activeColor: color })} onDone={endLive} /></Row>}
        <p className={css.note}>Click a caption for its own words, times and style in the inspector.</p>
      </Section>
    </PanelBody>
  );
}
