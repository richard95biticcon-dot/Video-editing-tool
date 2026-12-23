/** The versions of its shot that stay with a clip: which one it shows, the others beside it, and what else the library has of it. */
import { alternatesOf, canReplace, type Clip } from '@cutroom/core';
import { ChevronLeft, ChevronRight, Columns2, Plus, X } from 'lucide-react';
import { Thumb } from '../../kit';
import { cx, plural } from '../../lib/format';
import { useApp } from '../../state/app';
import { run, useProject, useSequence } from '../../state/project';
import { addTakes, chooseTake, switchTake } from '../../takes/clip';
import { openTakesOf } from '../../takes/store';
import { canStand, factsOf } from '../../takes/which';
import { Button, IconButton } from '../../ui';
import { assetOf } from './clips';
import { Actions } from './fields';
import css from './inspector.module.css';
import { Part, Section } from './section';

const WORDS = 'takes versions variants alternatives audition take selector other generation again next previous compare side by side keep only this one';

export function TakesSection({ clip }: { clip: Clip }) {
  const assets = useProject((p) => p.assets);
  const shown = useProject((p) => assetOf(p, clip));
  const wide = useSequence((s) => s.width > s.height);
  const models = useApp((s) => s.models);
  // Those that are still being made are seen here as well. Only the timeline leaves them out.
  const kept = (clip.takes ?? []).flatMap((take) => (assets[take.assetId] && assets[take.assetId]!.status !== 'error' ? [{ ...take, file: assets[take.assetId]! }] : []));
  const more = shown ? alternatesOf(assets, shown).filter((a) => canReplace(a, clip.kind === 'audio') && !kept.some(({ file }) => file.id === a.id)) : [];
  if (kept.length < 2 && !more.length) return null;

  const set = (assetIds: string[]) => run('set_takes', { clipId: clip.id, assetIds });
  const ids = kept.length ? kept.map(({ file }) => file.id) : shown ? [shown.id] : [];
  const now = kept.findIndex(({ file }) => file.id === clip.assetId);
  const late = clip.sourceIn - (kept[now]?.at ?? clip.sourceIn);
  const ready = kept.filter(({ file }) => file.status === 'ready').length;
  return (
    <Section id="takes" title="Takes" words={WORDS} open summary={kept.length > 1 ? `${now < 0 ? '' : `${now + 1} of `}${kept.length}` : `${more.length} more in your library`}>
      {kept.length > 1 && (
        <Part words="choose picture">
          <div className={css.takes} data-wide={wide || clip.kind === 'audio' || undefined} data-sound={clip.kind === 'audio' || undefined}>
            {kept.map(({ file, at }, i) => (
              <div key={file.id} data-on={i === now || undefined}>
                <button type="button" aria-pressed={i === now} disabled={file.status !== 'ready'} title={file.name} onClick={() => chooseTake(clip.id, file.id)}>
                  <Thumb asset={file} badge={false} {...(file.kind === 'video' ? { at: Math.min(Math.max(0, at + late), Math.max(0, file.duration - 0.05)) } : {})} />
                  <b>{i + 1}</b>
                </button>
                {i !== now && <IconButton size="sm" label={`Take ${i + 1} off this clip. It stays in your library.`} icon={<X size={11} />} onClick={() => set(ids.filter((id) => id !== file.id))} />}
              </div>
            ))}
          </div>
          {shown && <p className={cx(css.fact, css.takeName)} title={shown.ai?.prompt ?? shown.name}><b>{shown.name}</b><small>{factsOf(shown, models?.find((m) => m.id === shown.ai?.model)?.name)}</small></p>}
        </Part>
      )}
      <Part words="next previous side by side add keep only this one">
        <Actions>
          {kept.length > 1 && (
            <>
              <IconButton size="sm" label="Previous take" shortcut="edit.take-back" disabled={ready < 2} icon={<ChevronLeft size={14} />} onClick={() => switchTake(true)} />
              <IconButton size="sm" label="Next take" shortcut="edit.take-on" disabled={ready < 2} icon={<ChevronRight size={14} />} onClick={() => switchTake()} />
            </>
          )}
          {clip.kind !== 'audio' && canStand(shown) && <Button size="sm" icon={<Columns2 size={13} />} title="Side by side, playing together. The one you keep goes into this clip." onClick={() => openTakesOf(shown, clip.id)}>Side by side</Button>}
          <Button size="sm" icon={<Plus size={13} />} title="Pictures, videos or sounds from the library that stay with this clip as other takes" onClick={() => void addTakes(clip.id)}>Add…</Button>
          {kept.length > 1 && now >= 0 && <Button size="sm" title="The other takes leave this clip. They stay in your library." onClick={() => set([])}>Keep only this one</Button>}
        </Actions>
      </Part>
      {more.length > 0 && (
        <Part words="library more" className={css.takesMore}>
          <p>Your library has {plural(more.length, 'more version', 'more versions')} of this shot.</p>
          <Button size="sm" onClick={() => set([...ids, ...more.slice(0, 24 - ids.length).map((a) => a.id)])}>Keep {more.length > 1 ? 'them' : 'it'} with the clip</Button>
        </Part>
      )}
    </Section>
  );
}
