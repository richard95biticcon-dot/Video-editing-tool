/** What stands on a small moving graphic, in one place. Each piece of it can be changed on the timeline inside. */
import { basisOf, givenBy, readyScene, sceneParts, sceneSeconds, type Clip, type CommandInput, type Sequence } from '@cutroom/core';
import { ExternalLink } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AssetSlot } from '../../kit';
import { endLive, liveEdit, run, useProject, useSequence } from '../../state/project';
import { Button } from '../../ui';
import { Actions, ColorRow, FontRow, plain } from './fields';
import { TooShort, showGraphic } from './Graphic';
import css from './inspector.module.css';
import { Group, Part, Section } from './section';
import { LONG, Write } from './Write';

type Fill = Omit<CommandInput<'fill_scene'>, 'clipId'>;
type Look = NonNullable<Fill['look']>;

/** What can be written on it, and the pictures it shows. */
interface Slots {
  words: { name: string; text: string; max: number; long: boolean; hint?: string | undefined }[];
  pictures: { name: string; assetId: string | null; hint?: string }[];
}

function slotsOf(scene: Sequence): Slots {
  const pieces = [...sceneParts(scene)];
  return {
    words: pieces.flatMap(([name, { clip: { text } }]) => (text ? [{ name, text: text.text, max: 400, long: text.text.length > 24 || text.text.includes('\n') }] : [])),
    pictures: pieces.flatMap(([name, { clip }]) => (clip.assetId ? [{ name, assetId: clip.assetId }] : [])),
  };
}

export function SceneSection({ clip, scene }: { clip: Clip; scene: Sequence }) {
  const project = useProject((p) => p);
  const seq = useSequence((s) => s);
  const ready = readyScene(scene.scene?.id);
  const given = useMemo(() => givenBy(project), [project.brand, project.ad]);
  const basis = useMemo(() => ready && basisOf(project, seq, clip, ready, scene), [project, seq, clip, ready, scene]);
  const slots: Slots = ready && basis ? {
    words: ready.blanks.map(({ name, max, hint }) => ({ name, text: basis.words[name]!, max, long: max > LONG, hint })),
    pictures: ready.pictures.map(({ name, hint }) => ({ name, hint, assetId: basis.pictures[name]?.id ?? null })),
  } : slotsOf(scene);
  const live = (what: string, fill: Fill) => liveEdit(`scene ${clip.id} ${what}`, [{ name: 'fill_scene', input: { clipId: clip.id, ...fill } }]);
  const look = <K extends keyof Look & string>(key: K) => ({ property: plain(basis!.look[key], (value: string) => live(key, { look: { [key]: value } })), neutral: given[key] });
  return (
    <Section id="graphic" title={ready?.name ?? 'Scene'} words="scene graphic words content fill in moving" {...(ready ? { about: ready.about } : {})} open>
      <TooShort clips={[clip]} needs={(c) => sceneSeconds(project, seq, c) ?? 0} />
      {slots.words.map(({ name, ...words }) => <WordsRow key={name} name={name} {...words} onWrite={(text) => live(name, { words: { [name]: text } })} onShow={() => showGraphic(clip.id, name)} />)}
      {slots.pictures.map(({ name, assetId, hint }) => (
        <Part key={name} words={`${name} picture photo image video`} className={css.write}>
          <AssetSlot label={name} hint={hint} kinds={['image', 'video']} needed value={assetId} onChange={(id) => id && run('fill_scene', { clipId: clip.id, pictures: { [name]: id } })} />
        </Part>
      ))}
      {basis && (
        <Group id="scene.look" title="Colours and fonts" words="brand color accent dark light heading">
          <ColorRow label="Accent" {...look('accent')} />
          <ColorRow label="Dark" title="Dark grounds, and what is written on light ones" {...look('dark')} />
          <ColorRow label="Light" title="Light grounds, and what is written on dark ones" {...look('light')} />
          <FontRow label="Large words" words="heading font" {...look('heading')} />
          <FontRow label="Small words" words="body font" {...look('body')} />
        </Group>
      )}
      <Part words="open inside pieces nested timeline move animate">
        <Actions><Button size="sm" icon={<ExternalLink size={13} />} title="Every piece of it can be moved, timed and changed there" onClick={() => run('activate_sequence', { sequenceId: scene.id })}>Open its timeline</Button></Actions>
      </Part>
    </Section>
  );
}

interface WordsRowProps {
  name: string;
  text: string;
  max: number;
  long: boolean;
  hint?: string | undefined;
  onWrite: (text: string) => void;
  onShow: () => void;
}

function WordsRow({ name, text, max, long, hint, onWrite, onShow }: WordsRowProps) {
  // Everything is laid out again with each letter. What was typed stays as it was typed, also where a scene cannot do without it.
  const [typed, setTyped] = useState<string | null>(null);
  // A line that turned into a box while somebody writes on it would lose the caret.
  const [rows] = useState(long ? 2 : undefined);
  const write = (value: string) => {
    setTyped(value);
    onWrite(value);
  };
  const done = () => {
    setTyped(null);
    endLive();
  };
  return <Write label={name} hint={hint} value={typed ?? text} max={max} rows={rows} onChange={write} onDone={done} onShow={onShow} />;
}
