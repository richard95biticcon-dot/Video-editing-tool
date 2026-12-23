/** A selected transition and a selected marker. */
import { TRANSITIONS, clipEnd, exactFps, findClip, transitionDef, type Clip, type CommandInput, type Marker, type Transition } from '@cutroom/core';
import { ArrowRightLeft, ChevronLeft, ChevronRight, Flag, Trash2 } from 'lucide-react';
import { clock } from '../../lib/format';
import { endLive, liveEdit, run, runEdits, setFocus, useSequence } from '../../state/project';
import { currentFrame, play, seek } from '../../state/transport';
import { Button, IconButton, Input } from '../../ui';
import { CutSoundRow } from '../panels/audio/CutSound';
import { ChoiceRow, ColorRow, Line, SelectRow, SliderRow, plain, type Value } from './fields';
import { BezierPlot, EasingPicker } from './Easing';
import { HeadBar, Name, type Finding } from './Head';
import css from './inspector.module.css';
import { MARKER_KINDS, PLAIN_KINDS, type PlainKind } from './marks';
import { StandsStill } from './NextShot';
import { NoteHead, NotePanel } from './Notes';
import { ParamRow } from './Param';
import { Part, Section } from './section';

type Where = 'start' | 'end';
const settled = (): void => {};

const transitionOf = (clip: Clip | undefined, where: Where): Transition | undefined => (where === 'start' ? clip?.transitionIn : clip?.transitionOut);

/** The clip a transition belongs to, the one before it when they touch, and the transition itself. */
function useCut(clipId: string, where: Where) {
  const clip = useSequence((s) => findClip(s, clipId)?.clip);
  const trackId = useSequence((s) => findClip(s, clipId)?.track.id);
  const before = useSequence((s) => {
    const found = findClip(s, clipId);
    const previous = found && where === 'start' ? found.track.clips[found.index - 1] : undefined;
    return previous && clipEnd(previous) === found!.clip.start ? previous : undefined;
  });
  return { clip, trackId, before, transition: transitionOf(clip, where) };
}

const cutAt = (clip: Clip, where: Where): number => (where === 'start' ? clip.start : clipEnd(clip));

export function CutHead({ clipId, where, ...finding }: { clipId: string; where: Where } & Finding) {
  const { clip, before, transition } = useCut(clipId, where);
  const fps = useSequence((s) => exactFps(s.fps));
  if (!clip || !transition) return null;
  const watch = () => {
    seek(Math.max(0, cutAt(clip, where) - Math.round(transition.duration / 2 + fps * 0.5)));
    play();
  };
  return (
    <HeadBar
      {...finding} picture={<ArrowRightLeft size={16} />} title={<strong>{clip.kind === 'audio' ? 'Blend' : (transitionDef(transition.type)?.name ?? 'Transition')}</strong>}
      meta={<span title={before ? `${before.name} to ${clip.name}` : undefined}>{before ? `${before.name} to ${clip.name}` : where === 'start' ? `Start of ${clip.name}` : `End of ${clip.name}`}</span>}
    >
      <Button size="sm" variant="ghost" onClick={watch}>Play it</Button>
      <IconButton size="sm" label="Remove the transition" shortcut="edit.delete" icon={<Trash2 size={13} />} onClick={() => run('set_transition', { clipIds: [clipId], type: null, where })} />
    </HeadBar>
  );
}

const KINDS = (['Soft', 'Wipe', 'Move', 'Energy'] as const).flatMap((group) => TRANSITIONS.filter((t) => t.group === group).map((t) => ({ value: t.id, label: t.name, about: t.about, group })));
const PLACES = [{ value: 'end' as const, label: 'Before', title: 'Ends at the cut' }, { value: 'center' as const, label: 'Centred', title: 'Half before the cut, half after it' }, { value: 'start' as const, label: 'After', title: 'Starts at the cut' }];

export function CutPanel({ clipId, where }: { clipId: string; where: Where }) {
  const { clip, trackId, before, transition } = useCut(clipId, where);
  const fps = useSequence((s) => exactFps(s.fps));
  if (!clip || !transition) return null;
  const { type, duration, align, params } = transition;
  const def = transitionDef(type);
  const curve = transition.ease ?? 'inOut';
  const edit = (fields: Partial<CommandInput<'set_transition'>>) => ({ name: 'set_transition' as const, input: { clipIds: [clipId], type, where, ...fields } });
  const change = (key: string, fields: Partial<CommandInput<'set_transition'>>) => liveEdit(`transition ${clipId} ${where} ${key}`, [edit(fields)]);
  const everywhere = () => run('set_transition', { trackId: trackId!, type, seconds: duration / fps, align, ease: curve, params });
  // One sound goes over into the next. There is no other way, and no curve to choose.
  const sound = clip.kind === 'audio';
  return (
    <Section id="cut" title={sound ? 'Blend' : 'Transition'} words="dissolve wipe cut crossfade" open>
      {!sound && <SelectRow label="Type" words="kind effect" options={KINDS} property={plain<string>(type, (next) => runEdits('Transition', [edit({ type: next as Transition['type'] })]), settled)} />}
      <SliderRow label="Length" words="duration seconds" min={0.05} max={2} limits={[0.03, 5]} step={0.05} digits={2} unit="s" neutral={def?.seconds} property={plain<number>(duration / fps, (seconds) => change('length', { seconds }))} />
      {before && <ChoiceRow label="Place" words="align cut centre start end" options={PLACES} property={plain<Transition['align']>(align, (next) => runEdits('Transition', [edit({ align: next })]), settled)} />}
      {def?.params.map((param) => <ParamRow key={param.key} param={param} from={{ property: plain<Value>(params[param.key] ?? param.default, (value) => change(param.key, { params: { [param.key]: value as string | number | boolean } })) }} />)}
      {!sound && before && <StandsStill clip={clip} />}
      {!sound && <CutSoundRow at={[cutAt(clip, where)]} />}
      {!sound && <Part words="easing curve speed ease" className={css.slot}>
        <EasingPicker label="How it runs" value={curve} onChange={(ease) => runEdits('Easing', [edit({ ease })])} />
        {typeof curve !== 'string' && <BezierPlot value={curve} write={(ease) => [edit({ ease })]} />}
      </Part>}
      <Part words="use on every cut all">
        <div className={css.actions}><Button size="sm" title={`Puts the same ${sound ? 'blend' : 'transition'} on every place of this track where two clips touch`} onClick={everywhere}>Use on every cut of this track</Button></div>
      </Part>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

function useMarker(id: string): Marker | undefined {
  return useSequence((s) => s.markers.find((m) => m.id === id));
}

export function MarkerHead({ id, ...finding }: { id: string } & Finding) {
  const marker = useMarker(id);
  const fps = useSequence((s) => exactFps(s.fps));
  const markers = useSequence((s) => s.markers);
  if (!marker) return null;
  if (marker.feedback) return <NoteHead note={marker} {...finding} />;
  const step = (by: number) => () => {
    const sorted = [...markers].sort((a, b) => a.at - b.at);
    const next = sorted[sorted.findIndex((m) => m.id === id) + by];
    if (!next) return;
    seek(next.at);
    setFocus({ type: 'marker', id: next.id });
  };
  const first = markers.every((m) => m.at >= marker.at);
  const last = markers.every((m) => m.at <= marker.at);
  return (
    <HeadBar {...finding} picture={<Flag size={16} fill="currentColor" color={marker.color} />} title={<Name value={marker.name} label="Name of the marker" placeholder="Name this marker" onChange={(name) => run('set_marker', { markerId: id, name })} />} meta={<span>{MARKER_KINDS[marker.kind]} at {clock(marker.at / fps)}</span>}>
      <IconButton size="sm" label="Marker before" icon={<ChevronLeft size={14} />} disabled={first} onClick={step(-1)} />
      <IconButton size="sm" label="Next marker" icon={<ChevronRight size={14} />} disabled={last} onClick={step(1)} />
      <IconButton size="sm" label="Delete the marker" shortcut="edit.delete" icon={<Trash2 size={13} />} onClick={() => run('remove_markers', { markerIds: [id] })} />
    </HeadBar>
  );
}

export function MarkerPanel({ id }: { id: string }) {
  const marker = useMarker(id);
  const fps = useSequence((s) => exactFps(s.fps));
  if (!marker) return null;
  if (marker.feedback) return <NotePanel note={marker} />;
  const change = (key: string, fields: Omit<CommandInput<'set_marker'>, 'markerId'>) => liveEdit(`marker ${id} ${key}`, [{ name: 'set_marker', input: { markerId: id, ...fields } }]);
  return (
    <Section id="marker" title="Marker" words="note chapter" open>
      <Line label="Name" words="note text">
        <Input aria-label="What it says" className={css.wideInput} value={marker.name} placeholder="What happens here" onChange={(e) => change('name', { name: e.target.value })} onBlur={endLive} onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }} />
      </Line>
      <ChoiceRow label="Kind" words="type note chapter beat to do" options={PLAIN_KINDS} property={plain<PlainKind>(marker.kind as PlainKind, (kind) => run('set_marker', { markerId: id, kind }), settled)} />
      <ColorRow label="Colour" property={plain<string>(marker.color, (color) => change('color', { color }))} alpha={false} />
      <SliderRow label="Length" words="duration range" title="0 marks a single moment" min={0} max={10} limits={[0, 3600]} step={0.1} digits={1} unit="s" neutral={0} property={plain<number>(marker.duration / fps, (duration) => change('length', { duration }))} />
      <Part words="move to playhead go">
        <div className={css.actions}>
          <Button size="sm" onClick={() => seek(marker.at)}>Go there</Button>
          <Button size="sm" title="Moves the marker to where the playhead is" onClick={() => run('set_marker', { markerId: id, at: currentFrame() / fps })}>Move to the playhead</Button>
        </div>
      </Part>
    </Section>
  );
}
