/** Titles: the words, ready-made looks, and the style of the letters. */
import { DEFAULT_TEXT_STYLE, TITLE_PRESETS, type Clip, type TextStyle } from '@cutroom/core';
import { Asterisk, LayoutTemplate } from 'lucide-react';
import { useMemo, useRef, useState, type ComponentProps } from 'react';
import { TextSample } from '../../kit';
import { SaveThis } from '../../shelf';
import { endLive, liveEdit, run } from '../../state/project';
import { Button, Popover, TextArea } from '../../ui';
import { setProperty, useProperty } from '../properties';
import { Actions, SliderRow, type Bind } from './fields';
import { BehindGroup } from './Behind';
import css from './inspector.module.css';
import { Part, Section } from './section';
import { StyleRows, defaultStyle } from './TextStyle';
import { FollowedStyle } from './TitleStyle';
import { inReadingOrder, toggleAccent } from './words';

export function TextSection({ clips }: { clips: Clip[] }) {
  const bind = ((key: string) => ({ clips, path: `text.style.${key}`, neutral: defaultStyle(key) })) as Bind;
  return (
    <Section id="text" title="Text" words="title font words" open summary={clips.length === 1 ? clips[0]!.text!.style.font : undefined}>
      <FollowedStyle clips={clips} />
      <Words clips={clips} />
      <StyleRows bind={bind}>
        <SliderRow clips={clips} path="text.width" label="Wrap at" words="width line break" title="How wide the text may get before it breaks into a new line" min={0.05} max={1} neutral={0.86} scale={100} unit="%" />
      </StyleRows>
      {clips.length === 1 && <BehindGroup clip={clips[0]!} />}
    </Section>
  );
}

/** So many titles get a field each. More of them are only changed together. */
const MOST = 12;

/** The titles among clips of several kinds, such as the lines of an ending that stand on a colour. */
export function GroupText({ clips }: { clips: Clip[] }) {
  if (clips.length > MOST) return null;
  return (
    <Section id="text" title="Text" words="title words" open>
      <Part words="content wording" className={css.words}><EachText clips={clips} /></Part>
    </Section>
  );
}

/** What titles say, as something to type into. It may be empty for a moment, which a title cannot be. */
function useTyping(clips: Clip[]) {
  const { value } = useProperty<string>(clips, 'text.text');
  const [draft, setDraft] = useState<string | null>(null);
  const ids = clips.map((c) => c.id);
  const write = (text: string) => {
    setDraft(text);
    if (text.trim()) liveEdit(`words ${ids.join()}`, [setProperty(ids, 'text.text', text)]);
  };
  const field: ComponentProps<typeof TextArea> = {
    value: draft ?? value ?? '',
    placeholder: value === null ? 'These titles say different things' : 'Your text',
    onChange: (e) => write(e.target.value),
    onFocus: () => setDraft(value ?? ''),
    onBlur: () => {
      setDraft(null);
      endLive();
    },
    onKeyDown: (e) => {
      if (e.key === 'Escape') e.currentTarget.blur();
      e.stopPropagation();
    },
  };
  return { value, write, field };
}

const EachText = ({ clips }: { clips: Clip[] }) => inReadingOrder(clips).map((clip, i) => <OneText key={clip.id} clip={clip} label={clips.length > 1 ? `Text ${i + 1} of ${clips.length}` : 'Text'} />);

function OneText({ clip, label }: { clip: Clip; label: string }) {
  const { field } = useTyping([clip]);
  return <TextArea {...field} aria-label={label} className={css.each} />;
}

function Words({ clips }: { clips: Clip[] }) {
  const { value, write, field } = useTyping(clips);
  const area = useRef<HTMLTextAreaElement>(null);
  const ids = clips.map((c) => c.id);
  // Settled when they are selected: while one of them is typed, two may say the same for a moment.
  const apart = useMemo(() => clips.length <= MOST && new Set(clips.map((c) => c.text!.text)).size > 1, [ids.join()]);
  const accent = () => {
    const box = area.current!;
    const next = toggleAccent(box.value, box.selectionStart, box.selectionEnd);
    write(next.text);
    endLive();
    box.focus();
    requestAnimationFrame(() => box.setSelectionRange(next.from, next.to));
  };
  return (
    <Part words="content wording accent asterisk preset style look" className={css.words}>
      {apart ? <EachText clips={clips} /> : <TextArea ref={area} aria-label="Text" {...field} />}
      <Actions>
        <Button size="sm" icon={<Asterisk size={13} />} title="Colours the selected words, or the word at the caret. The same as writing *words* between asterisks." disabled={apart || value === null} onMouseDown={(e) => e.preventDefault()} onClick={accent}>Accent</Button>
        <Presets ids={ids} />
        <SaveThis kind="title" />
      </Actions>
    </Part>
  );
}

const styleOf = (style: Partial<TextStyle>): TextStyle => ({ ...DEFAULT_TEXT_STYLE, ...style });

function Presets({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} side="left" width={348} trigger={<Button size="sm" icon={<LayoutTemplate size={13} />}>Styles</Button>}>
      <div className={css.presets}>
        {TITLE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={`${preset.name}, ${preset.group.toLowerCase()}`}
            onClick={() => {
              run('set_text', { clipIds: ids, preset: preset.id });
              setOpen(false);
            }}
          >
            <span><TextSample style={styleOf(preset.style)} text={preset.sample} scale={Math.min(0.16, 15 / (preset.style.size ?? 84))} /></span>
            {preset.name}
          </button>
        ))}
      </div>
    </Popover>
  );
}
