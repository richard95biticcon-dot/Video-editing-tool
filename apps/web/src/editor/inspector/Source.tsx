/** The file behind a clip: what it is, which part is used, and what it may be used for. */
import { exactFps, momentIn, roundOf, sourceSpan, type Asset, type Clip, type MediaRights } from '@cutroom/core';
import { Columns2, ExternalLink, FolderSearch, MessageSquareQuote, Plus, Replace } from 'lucide-react';
import { useState } from 'react';
import { bytes, clock } from '../../lib/format';
import { endLive, liveEdit, run, useProject, useSequence } from '../../state/project';
import { showInLibrary } from '../../state/view';
import { addTakes } from '../../takes/clip';
import { takesKnown } from '../../takes/entries';
import { openTakesOf } from '../../takes/store';
import { canStand } from '../../takes/which';
import { Button, IconButton, Input } from '../../ui';
import { askLine } from '../paper/LineDialog';
import { isSpoken } from '../paper/swap';
import { askReplacement } from '../replace';
import { assetOf } from './clips';
import { Actions, Line, SliderRow, ToggleRow, plain } from './fields';
import css from './inspector.module.css';
import { Group, Part, Section } from './section';

export function SourceSection({ clip }: { clip: Clip }) {
  const asset = useProject((p) => assetOf(p, clip));
  const nested = useProject((p) => (clip.sequenceId ? p.sequences[clip.sequenceId] : undefined));
  if (nested) {
    return (
      <Section id="source" title="Source" words="nested sequence compound open" summary={nested.name}>
        <Part words="open nested sequence"><Button size="sm" icon={<ExternalLink size={13} />} onClick={() => run('activate_sequence', { sequenceId: nested.id })}>Open "{nested.name}"</Button></Part>
      </Section>
    );
  }
  if (!asset) return null;
  const facts = [asset.width > 0 && `${asset.width} × ${asset.height}`, asset.kind === 'video' && asset.fps > 0 && `${Number(asset.fps.toFixed(2))} fps`, asset.duration > 0 && clock(asset.duration), asset.sizeBytes > 0 && bytes(asset.sizeBytes)].filter(Boolean).join(' · ');
  return (
    <Section id="source" title="Source" words="file media rights" summary={facts}>
      <File clip={clip} asset={asset} facts={facts} />
      {asset.kind !== 'image' && clip.speed > 0 && <Range clip={clip} asset={asset} />}
      <Rights asset={asset} />
    </Section>
  );
}

function File({ clip, asset, facts }: { clip: Clip; asset: Asset; facts: string }) {
  const takes = clip.kind === 'audio' ? 0 : takesKnown(asset, clip);
  const project = useProject((p) => p);
  const spoken = useSequence((seq) => isSpoken(project, seq, [clip.id]));
  return (
    <>
      <Line label="File" words="name size fps resolution">
        <span className={css.fact} title={asset.name}>{asset.name}</span>
        <IconButton size="sm" label="Show it in the library" icon={<FolderSearch size={13} />} onClick={() => showInLibrary(asset.id)} />
      </Line>
      <Line label="Format" words="size fps resolution length"><span className={css.fact} title={facts}>{facts}</span></Line>
      <Part words="replace swap media relink compare takes versions side by side">
        <Actions>
          <Button size="sm" icon={<Replace size={13} />} title="Puts other media in this place and keeps everything else" onClick={() => void askReplacement([clip.id])}>Replace…</Button>
          {spoken && <Button size="sm" icon={<MessageSquareQuote size={13} />} title="Another line from the recordings, at its own length and with its captions" onClick={() => askLine([clip.id])}>Another line…</Button>}
          {clip.kind !== 'audio' && canStand(asset) && <Button size="sm" icon={<Columns2 size={13} />} title="Side by side, playing together. The one you keep goes into this clip." onClick={() => openTakesOf(asset, clip.id)}>{takes > 1 ? `Compare ${takes} takes` : 'Compare with…'}</Button>}
          {!clip.takes && <Button size="sm" icon={<Plus size={13} />} title="Other versions of this shot that stay with the clip. One key goes from one to the next." onClick={() => void addTakes(clip.id)}>Add a take…</Button>}
        </Actions>
      </Part>
    </>
  );
}

/** Which part of the file plays. The clip keeps its place and its length. */
function Range({ clip, asset }: { clip: Clip; asset: Asset }) {
  const fps = useSequence((s) => exactFps(s.fps));
  const round = roundOf(asset, clip)?.round;
  const latest = Math.max(0, round ? round - 1 / fps : asset.duration - sourceSpan(clip, fps));
  const sourceIn = momentIn(asset, clip.sourceIn, clip);
  // Each step of a drag is worked out from where the clip stood when it began.
  const [from, setFrom] = useState<number | null>(null);
  const start = from ?? sourceIn;
  const set = (value: number) => {
    setFrom(start);
    liveEdit(`source ${clip.id}`, [{ name: 'slip_clip', input: { clipId: clip.id, by: value - start } }]);
  };
  const done = () => {
    endLive();
    setFrom(null);
  };
  return <SliderRow label="Plays from" words="source in slip start offset" title="Shows another part of the file without moving the clip (slip)" min={0} max={latest} step={1 / fps} digits={2} unit="s" disabled={latest < 1 / fps} property={plain<number>(sourceIn, set, done)} />;
}

const FIELDS: { key: keyof MediaRights; label: string; example: string; words?: string }[] = [
  { key: 'source', label: 'Comes from', example: 'Our own shoot, Pexels, a creator' }, { key: 'author', label: 'Made by', example: 'Name', words: 'author creator' }, { key: 'license', label: 'Licence', example: 'Bought, free, agreed by mail', words: 'license' },
  { key: 'limits', label: 'Limits', example: 'Not on TV, TikTok only' }, { key: 'expires', label: 'Use until', example: '', words: 'expires date' },
];

function Rights({ asset }: { asset: Asset }) {
  const { rights } = asset;
  const set = (key: keyof MediaRights, value: string) => {
    const next = { source: '', ...rights, [key]: value || undefined };
    if (value === (rights?.[key] ?? '')) return;
    run('set_asset', { assetIds: [asset.id], rights: Object.values(next).some(Boolean) ? { ...next, source: next.source ?? '' } : null });
  };
  return (
    <Group id="source.rights" title="Rights" words="licence license author limits expires usage" about="Where it comes from and what it may be used for. The check before an export reads this." summary={rights?.limits ?? rights?.license ?? rights?.source}>
      {FIELDS.map(({ key, label, example, words }) => (
        <Line key={key} label={label} words={words}>
          <Input
            key={rights?.[key] ?? ''} aria-label={label} type={key === 'expires' ? 'date' : 'text'} placeholder={example} defaultValue={rights?.[key] ?? ''} className={css.wideInput} onBlur={(e) => set(key, e.target.value.trim())} onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </Line>
      ))}
      <ToggleRow label="AI person" words="synthetic person disclose avatar" title="Shows a person who does not exist or did not do this. Several platforms want that said." property={plain<boolean>(!!asset.syntheticPerson, (syntheticPerson) => run('set_asset', { assetIds: [asset.id], syntheticPerson }), () => {})} />
    </Group>
  );
}
