/** Captions: the words of one, and the style of one or of all of them. */
import { CAPTION_ANIMATIONS, CAPTION_PRESETS, brandedCaptions, captionPreset, clipEnd, colorsSpoken, exactFps, findClip, shadeOn, wordsText, type CaptionAnimation, type CaptionStyle, type Clip } from '@cutroom/core';
import { LayoutTemplate, Merge, Scissors } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { CaptionSample } from '../../kit';
import { SaveThis } from '../../shelf';
import { endLive, getSequence, liveEdit, run, useProject, useSequence, type Edit } from '../../state/project';
import { seek, useTransport } from '../../state/transport';
import { Button, NumberField, Popover, Segmented, TextArea } from '../../ui';
import { Actions, ColorRow, Line, SelectRow, SliderRow, plain, useSource, type Bind, type Value } from './fields';
import css from './inspector.module.css';
import { Group, Part, Section } from './section';
import { StyleRows, readStyle } from './TextStyle';
import { WordTimes } from './WordTimes';

export function CaptionSection({ clips }: { clips: Clip[] }) {
  const [clip] = clips;
  if (!clip || clips.length > 1) return null;
  return (
    <Section id="caption" title="Caption" words="words text subtitle" open>
      <Wording clip={clip} />
      <Spoken clip={clip} />
      <WordTimes key={clip.id} clip={clip} />
    </Section>
  );
}

function Wording({ clip }: { clip: Clip }) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = wordsText(clip.caption!.words);
  const write = (next: string) => {
    setDraft(next);
    if (next.trim()) liveEdit(`caption words ${clip.id}`, [{ name: 'edit_caption', input: { clipId: clip.id, text: next } }]);
  };
  const next = useSequence((seq) => findClip(seq, clip.id)?.track.clips.find((c) => c.start >= clipEnd(clip))?.id);
  const inside = useTransport((s) => s.frame > clip.start && s.frame < clipEnd(clip));
  return (
    <Part words="text wording join split" className={css.words}>
      <TextArea
        aria-label="Words of this caption" value={draft ?? text} onChange={(e) => write(e.target.value)} onFocus={() => setDraft(text)}
        onBlur={() => {
          setDraft(null);
          endLive();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          e.stopPropagation();
        }}
      />
      <Actions>
        <Button size="sm" icon={<Merge size={13} />} disabled={!next} title={next ? 'Makes one caption of this one and the next' : 'This is the last caption'} onClick={() => next && run('merge_captions', { clipIds: [clip.id, next] })}>Join with next</Button>
        <Button size="sm" icon={<Scissors size={13} />} disabled={!inside} title={inside ? 'Makes two captions out of this one' : 'Put the playhead inside this caption first'} onClick={() => run('split_clip', { at: useTransport.getState().frame / exactFps(getSequence().fps), clipIds: [clip.id] })}>Split at playhead</Button>
      </Actions>
    </Part>
  );
}

/** What the words of the inspector stand on. Dark accents are shown a little lighter on it. */
const PANEL = '#16181c';

/** The words with their times. A click picks one out in the colour below them, the time underneath jumps to it. */
function Spoken({ clip }: { clip: Clip }) {
  const { words, style } = clip.caption!;
  const shared = useSequence((seq) => findClip(seq, clip.id)?.track.captionStyle?.accent) ?? captionPreset('punch').accent;
  const accent = style.accent ?? shared;
  const paint = (color: string) => liveEdit(`caption accent ${clip.id}`, [{ name: 'set_caption_style', input: { ...(style.accent ? { clipIds: [clip.id] } : {}), style: { accent: color } } }]);
  const fps = useSequence((s) => exactFps(s.fps));
  const now = useTransport((s) => words.findLastIndex((w) => clip.start + w.start * fps <= s.frame + 0.5));
  const flip = (i: number) => run('edit_caption', { clipId: clip.id, emphasize: words.flatMap((w, j) => ((j === i) !== !!w.emphasis ? [j] : [])) });
  return (
    <>
      <Part words="emphasis accent highlight times" className={css.spoken}>
        {words.map((word, i) => {
          const at = clip.start / fps + word.start;
          const what = word.emphasis ? 'Click to give it the colour of the others again' : 'Click to pick this word out in colour';
          return (
            <span key={i} data-now={i === now || undefined}>
              <button type="button" aria-pressed={!!word.emphasis} data-unsure={word.unsure} style={{ '--picked': shadeOn(accent, PANEL) } as CSSProperties} title={word.unsure ? `The transcriber was not sure about this word. ${what}.` : what} onClick={() => flip(i)}>{word.text}</button>
              <button type="button" title="Go there" onClick={() => seek(Math.ceil(at * fps))}>{at.toFixed(2)}</button>
            </span>
          );
        })}
      </Part>
      <ColorRow property={plain(accent, paint)} label="Picked out" words="emphasis accent highlight colour" title={`Click a word above to give it this colour${style.accent ? '' : '. All captions share it'}`} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

type Style = Partial<CaptionStyle>;
const patch = (key: string, value: Value): Style => key.split('.').reduceRight<unknown>((inner, part) => ({ [part]: inner }), value) as Style;

export function CaptionStyleSection({ clips }: { clips: Clip[] }) {
  const [own, setOwn] = useState(false);
  const track = useSequence((seq) => findClip(seq, clips[0]!.id)?.track);
  const shared = useMemo(() => track?.captionStyle ?? captionPreset('punch'), [track?.captionStyle]);
  const ids = clips.map((c) => c.id);
  const mine = clips.some((c) => Object.keys(c.caption!.style).length > 0);
  const which = own ? { clipIds: ids } : {};
  const edit = (style: Style): Edit => ({ name: 'set_caption_style', input: { ...which, style } as Extract<Edit, { name: 'set_caption_style' }>['input'] });
  const read = (key: string): Value => {
    const values = own ? clips.map((c) => readStyle({ ...shared, ...c.caption!.style }, key)) : [readStyle(shared, key)];
    return values.every((v) => v === values[0]) ? (values[0] ?? null) : null;
  };
  const bind = ((key: string) => ({ property: plain<Value>(read(key), (value) => liveEdit(`caption style ${key} ${own ? ids.join() : ''}`, [edit(patch(key, value))])) })) as Bind;
  return (
    <Section
      id="captionStyle" title="Caption style" words="font look preset" summary={CAPTION_PRESETS.find((p) => p.id === shared.preset)?.name} changed={mine}
      onReset={() => run('set_caption_style', { clipIds: ids, reset: true })}
    >
      <Part className={css.words} words="scope preset look">
        <Segmented label="What changes" value={own ? 'own' : 'all'} options={[{ value: 'all', label: 'All captions' }, { value: 'own', label: clips.length > 1 ? `These ${clips.length}` : 'Only this one' }]} onChange={(v) => setOwn(v === 'own')} />
        <Actions>
          <Presets onPick={(preset) => run('set_caption_style', { ...which, preset })} />
          <SaveThis kind="caption" />
        </Actions>
        {!own && mine && <p className={css.note}>{clips.length > 1 ? 'Some of these have' : 'This caption has'} a style of {clips.length > 1 ? 'their' : 'its'} own, which wins over this one.</p>}
      </Part>
      <StyleRows bind={bind} />
      <Group id="caption.spoken" title="The spoken word" words="animation karaoke active highlight">
        <SelectRow {...bind<string>('animation')} label="Effect" words="animation" options={CAPTION_ANIMATIONS.map((a) => ({ value: a.id as string, label: a.name }))} />
        <SpokenColors bind={bind} />
      </Group>
      <Group id="caption.layout" title="Lines and place" words="position words per caption height">
        {!own && <WordsAtOnce style={shared} />}
        <SliderRow {...bind<number>('maxLines')} label="Lines" min={1} max={4} step={1} />
        <SliderRow {...bind<number>('y')} label="Height" words="vertical position" title="Distance from the middle of the frame, down is positive" min={-0.5} max={0.5} scale={100} unit="%" />
        <SliderRow {...bind<number>('width')} label="Wrap at" words="width" min={0.1} max={1} scale={100} unit="%" />
      </Group>
    </Section>
  );
}

function SpokenColors({ bind }: { bind: Bind }) {
  const { value: animation } = useSource<CaptionAnimation>(bind('animation'));
  if (animation && !colorsSpoken(animation)) return null;
  return (
    <>
      <ColorRow {...bind<string>('activeColor')} label="Colour" words="active spoken" />
      {animation === 'box' && <ColorRow {...bind<string>('activeBox')} label="Box" words="active spoken" />}
    </>
  );
}

/** How many words show together decides where captions begin and end, so changing it lays them out anew. */
function WordsAtOnce({ style }: { style: CaptionStyle }) {
  const [count, setCount] = useState<number | null>(null);
  const changed = count !== null && count !== style.maxWords;
  return (
    <Line label="Words at once" words="per caption maximum">
      <NumberField label="Words at once" value={count ?? style.maxWords} min={1} max={12} step={1} onChange={(n) => setCount(Math.round(n))} />
      <Button size="sm" disabled={!changed} title="Puts the same words on other pages. What you changed about single words stays." onClick={() => {
        if (run('set_caption_style', { style: { maxWords: count! } })) setCount(null);
      }}>Lay out again</Button>
    </Line>
  );
}

function Presets({ onPick }: { onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState('');
  const brand = useProject((p) => p.brand);
  return (
    <Popover open={open} onOpenChange={setOpen} side="left" width={348} trigger={<Button size="sm" icon={<LayoutTemplate size={13} />}>Styles</Button>}>
      <div className={css.presets}>
        {CAPTION_PRESETS.map(({ id, name, use }) => ({ id, name, use, style: brandedCaptions(id, brand) })).map(({ id, name, use, style }) => (
          <button
            key={id}
            type="button"
            title={use}
            onPointerEnter={() => setOver(id)}
            onPointerLeave={() => setOver('')}
            onClick={() => {
              onPick(id);
              setOpen(false);
            }}
          >
            <span><CaptionSample style={style} scale={Math.min(0.19, 16 / style.size)} playing={over === id} /></span>
            {name}
          </button>
        ))}
      </div>
    </Popover>
  );
}
