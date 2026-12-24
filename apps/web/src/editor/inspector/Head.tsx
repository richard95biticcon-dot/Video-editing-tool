/** The top of the panel: what is selected, its name, and what can be done with it as a whole. */
import { SHAPE_NAMES, exactFps, findClip, isMadeByAi, type Clip } from '@cutroom/core';
import type { BeatRole } from '@cutroom/core/marketing';
import { AudioLines, Blend, Captions, Clapperboard, Eye, EyeOff, Image, MessageSquareText, MoreHorizontal, Palette, Search, Shapes, SquareStack, Type, Video, X, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Thumb } from '../../kit';
import { plural } from '../../lib/format';
import { activeSequence, beforeLive, endLive, liveEdit, run, useProject, useSequence } from '../../state/project';
import { askCopilot, useView } from '../../state/view';
import { IconButton, Input, Menu, NumberField, Tag, type MenuEntry } from '../../ui';
import type { Meant } from '../pairs';
import { KIND_NAMES, assetOf } from './clips';
import css from './head.module.css';
import { endTogether, lengthEdits, lengthOf } from './lasting';
import { foldAll, openSection } from './section';
import { Waiting } from './Waiting';

const ICONS: Record<Clip['kind'], LucideIcon> = { video: Video, image: Image, audio: AudioLines, text: Type, shape: Shapes, solid: Palette, adjustment: Blend, caption: Captions, sequence: Clapperboard, card: MessageSquareText };

const BEATS: Record<BeatRole, string> = {
  hook: 'Hook', problem: 'Problem', agitate: 'What it costs', turn: 'Turn', mechanism: 'How it works', demo: 'Demo', benefit: 'Benefit', proof: 'Proof', objection: 'Objection', comparison: 'Comparison', story: 'Story', offer: 'Offer', cta: 'Call to action',
};

export interface Finding {
  /** What is being looked for. Null while the search is closed. */
  query: string | null;
  onQuery: (query: string | null) => void;
}

/** One layout for clips, cuts, markers and the sequence. */
export function HeadBar({ picture, title, meta, query, onQuery, children }: { picture: ReactNode; title: ReactNode; meta: ReactNode; children?: ReactNode } & Partial<Finding>) {
  const searching = query !== null && query !== undefined;
  return (
    <>
      <header className={css.head}>
        <span className={css.picture}>{picture}</span>
        <div className={css.what}>
          {title}
          <div className={css.meta}>{meta}</div>
        </div>
        {onQuery && <IconButton size="sm" label="Find a setting" icon={<Search size={14} />} on={searching} onClick={() => onQuery(searching ? null : '')} />}
        {children}
      </header>
      {searching && (
        <div className={css.find}>
          <Input
            autoFocus aria-label="Find a setting" placeholder="Find a setting: blur, fade, saturation…" value={query} onChange={(e) => onQuery!(e.target.value)} onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') onQuery!(null);
            }}
          />
          <IconButton size="sm" label="Close the search" icon={<X size={14} />} onClick={() => onQuery!(null)} />
        </div>
      )}
    </>
  );
}

/** A name that turns into a field when it is clicked. */
export function Name({ value, label, placeholder, onChange }: { value: string; label: string; placeholder?: string; onChange: (name: string) => void }) {
  return (
    <input
      key={value} className={css.name} aria-label={label} title={value} placeholder={placeholder} defaultValue={value} maxLength={200} spellCheck={false}
      onBlur={(e) => {
        const name = e.target.value.trim();
        if (name && name !== value) onChange(name);
        else e.target.value = value;
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') e.currentTarget.value = value;
        if (e.key === 'Escape' || e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

export function ClipHead({ clips, heard, ...finding }: Meant & Finding) {
  const [clip] = clips;
  const ids = [...new Set([...clips, ...heard.flat()])].map((c) => c.id);
  const on = clips.some((c) => c.enabled);
  const sound = clips.every((c) => c.kind === 'audio');
  const beats = useProject((p) => p.kind === 'ad') || clips.some((c) => c.beat);
  const more = (): MenuEntry[] => [
    { label: 'Part of the story', items: beatEntries(clips) },
    'line',
    { label: 'Open every section', run: () => foldAll(true) },
    { label: 'Fold every section', run: () => foldAll(false) },
    'line',
    { label: clips.length > 1 ? 'Ask the AI about these clips' : 'Ask the AI about this clip', tone: 'ai', run: () => askCopilot('') },
  ];
  return (
    <>
      <HeadBar {...finding} {...(clips.length > 1 ? severalOf(clips) : { picture: <Picture clip={clip!} />, title: <Title clip={clip!} />, meta: <Facts clip={clip!} sound={heard[0]!.some((c) => c !== clip)} beats={beats} /> })}>
        <IconButton size="sm" shortcut="edit.enable" label={on ? (sound ? 'Silence it without removing it' : 'Hide it without removing it') : 'Turn it on again'} icon={on ? <Eye size={14} /> : <EyeOff size={14} />} on={!on} onClick={() => run('set_clip', { clipIds: ids, enabled: !on })} />
        <Menu align="end" entries={more} trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} />
      </HeadBar>
      {clips.length === 1 && <Waiting key={clip!.id} clip={clip!} />}
    </>
  );
}

/** One number for everything that is selected. */
function Length({ clips }: { clips: Clip[] }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const frames = lengthOf(clips);
  const title = clips.length < 2 ? 'How long it is there. Type another length.' : endTogether(clips) ? 'They end together. Type how long the longest of them is there.' : 'Type how long each of them is there.';
  const change = (seconds: number) => {
    const key = `length ${clips.map((c) => c.id).join()}`;
    // One of them may have stopped at its neighbour a moment ago. They are still meant to end together.
    const project = beforeLive(key);
    liveEdit(key, lengthEdits(project, clips.flatMap((c) => findClip(activeSequence(project), c.id)?.clip ?? []), seconds, useView.getState().rippleTrim));
  };
  return (
    <span className={css.length} title={title}>
      <NumberField inline value={frames === null ? null : frames / fps} min={0.02} max={36_000} step={0.1} digits={2} unit="s" label="Length" onChange={change} onDone={endLive} />
    </span>
  );
}

function severalOf(clips: Clip[]) {
  const counts = new Map<Clip['kind'], number>();
  for (const { kind } of clips) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return {
    picture: <SquareStack size={16} />, title: <strong>{plural(clips.length, 'clip')}</strong>,
    meta: <><span>{counts.size === 1 ? `${KIND_NAMES[clips[0]!.kind]}. Changes go to all of them.` : [...counts].map(([kind, n]) => plural(n, KIND_NAMES[kind].toLowerCase())).join(', ')}</span><Length clips={clips} /></>,
  };
}

const beatEntries = (clips: Clip[]): MenuEntry[] => {
  const set = (beat: BeatRole | null) => void run('set_clip', { clipIds: clips.map((c) => c.id), beat });
  const all = (beat: BeatRole | undefined) => clips.every((c) => c.beat === beat);
  return [{ label: 'None', checked: all(undefined), run: () => set(null) }, 'line', ...(Object.keys(BEATS) as BeatRole[]).map((beat): MenuEntry => ({ label: BEATS[beat], checked: all(beat), run: () => set(beat) }))];
};

function Picture({ clip }: { clip: Clip }) {
  const asset = useProject((p) => assetOf(p, clip));
  const Icon = ICONS[clip.kind];
  return asset ? <Thumb asset={asset} at={clip.sourceIn} badge={false} scrub={false} /> : <Icon size={16} />;
}

/** Titles and captions are known by what they say. */
function Title({ clip }: { clip: Clip }) {
  const nested = useProject((p) => (clip.sequenceId ? p.sequences[clip.sequenceId]?.name : undefined));
  if (clip.text) return <strong>{clip.text.text.replace(/\*/g, '').replace(/\s*\n\s*/g, ' ')}</strong>;
  if (clip.caption) return <strong>{clip.caption.words.map((w) => w.text).join(' ')}</strong>;
  return <Name value={nested ?? clip.name} label="Name of the clip" onChange={(name) => (clip.sequenceId ? run('set_sequence', { sequenceId: clip.sequenceId, name }) : run('set_clip', { clipIds: [clip.id], name }))} />;
}

/** `sound`: it lies beside the picture, and belongs to what is selected. */
function Facts({ clip, sound, beats }: { clip: Clip; sound: boolean; beats: boolean }) {
  const track = useSequence((s) => findClip(s, clip.id)?.track.name);
  const made = useProject((p) => {
    const asset = assetOf(p, clip);
    return !!asset && isMadeByAi(asset);
  });
  const scene = useProject((p) => !!p.sequences[clip.sequenceId ?? '']?.scene);
  return (
    <>
      {(made || clip.origin === 'ai') && (made ? <button type="button" className={css.made} title="The AI made this. Click to see how." onClick={() => openSection('ai', true)}><Tag tone="ai">AI</Tag></button> : <Tag tone="ai" title="The AI put this here">AI</Tag>)}
      <span title={`On ${track}`}>{clip.shape ? SHAPE_NAMES[clip.shape.shape] : scene ? 'Scene' : KIND_NAMES[clip.kind]}{sound && ' and sound'}</span>
      <Length clips={[clip]} />
      {!beats && !sound && <span>on {track}</span>}
      {beats && <Menu entries={() => beatEntries([clip])} trigger={<button type="button" className={css.beat} title="What this clip does in the story">{clip.beat ? BEATS[clip.beat] : 'Story part'}</button>} />}
    </>
  );
}
