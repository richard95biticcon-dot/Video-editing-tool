import { TRANSITIONS, exactFps, timecode, transitionDef, type TransitionDef } from '@cutroom/core';
import { ArrowRight, ChevronLeft, ChevronRight, Clapperboard, Play, ScissorsLineDashed, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { useModel } from '../../../kit';
import { plural } from '../../../lib/format';
import { withKeys } from '../../../lib/shortcuts';
import { select, setFocus, useSequence } from '../../../state/project';
import { seek, useTransport } from '../../../state/transport';
import { askCopilot } from '../../../state/view';
import { Button, IconButton, Segmented } from '../../../ui';
import { isMedia } from '../../inspector/clips';
import { SliderRow, plain, type Value } from '../../inspector/fields';
import { askNext } from '../../inspector/NextShot';
import { ParamRow } from '../../inspector/Param';
import { openTrim } from '../../trim/store';
import { CutSoundRow } from '../audio/CutSound';
import { LivePicture } from '../LivePicture';
import { Card, Cards, Hint, PanelBody, Section } from '../parts';
import { person, place } from '../samples';
import type { Still } from '../stage';
import { useStill } from '../subject';
import { adjust, allTransitions, choose, clipToSplit, hasType, playCut, removeAll, useAimedCuts, useCurrentCut } from './apply';
import { joined, placesOf, sameCut, transitionOf, type Cut } from './cuts';
import { transitionScene } from './scene';
import { setCuts, useCuts, type Scope } from './store';
import css from './transitions.module.css';

const GROUPS = { Soft: 'Soft', Wipe: 'Wipes', Move: 'Moves', Energy: 'Energy' } as const;
const AI = 'Look at every cut of this video and put a transition only where the idea, the place or the time changes. Leave all other cuts plain. Then tell me in one line per cut what you chose and why.';

export function Transitions() {
  const scope = useCuts((s) => s.scope);
  const cut = useCurrentCut();
  const cuts = useAimedCuts(scope, cut);
  const [before, after] = useCutPictures(scope === 'cut' ? cut : null);
  const total = useSequence(() => allTransitions().length);
  const films = useModel('image-to-video', null);
  return (
    <>
      <div className={css.top}>
        <Aim scope={scope} cut={cut} cuts={cuts} />
        <Segmented
          label="Where it goes" value={scope} onChange={(value: Scope) => setCuts({ scope: value })}
          options={[{ value: 'cut', label: 'This cut' }, { value: 'playhead', label: 'Playhead', title: 'Cuts the clip at the playhead and puts it there' }, { value: 'track', label: 'Every cut', title: 'Every place on the track where two clips touch' }]}
        />
      </div>
      <PanelBody>
        <div className={css.ai}>
          <Button block variant="aiSoft" icon={<Sparkles size={13} />} onClick={() => askCopilot(AI, true)}>Let the AI choose</Button>
          {scope === 'cut' && cut && joined(cut) && isMedia(cut.before!) && films && <Button block variant="aiSoft" icon={<Clapperboard size={13} />} title="A new shot goes from the last picture before this cut to the first one after it" onClick={() => askNext(cut.before!, true)}>Film a shot in between</Button>}
        </div>
        {Object.entries(GROUPS).map(([group, title]) => (
          <Section key={group} title={title} fold={`cuts ${group}`}>
            <Cards>
              {group === 'Soft' && <Card name="Plain cut" about="No transition. Right for most cuts in a short video." on={hasType(cuts, null)} disabled={scope === 'playhead'} onUse={() => !hasType(cuts, null) && choose(scope, cuts, null)}>{() => <Plain before={before} after={after} />}</Card>}
              {TRANSITIONS.filter((t) => t.group === group).map((def) => (
                <Card key={def.id} name={def.name} about={def.about} on={hasType(cuts, def.id)} onUse={() => choose(scope, cuts, def.id)} drag={() => ({ type: 'transition', id: def.id })}>
                  {(active) => <Shown def={def} before={before} after={after} active={active} />}
                </Card>
              ))}
            </Cards>
          </Section>
        ))}
        {total > 0 && <div className={css.all}><span>{plural(total, 'transition')} in this video</span><Button size="sm" onClick={removeAll}>{total === 1 ? 'Remove it' : 'Remove all'}</Button></div>}
      </PanelBody>
      <Settings cuts={cuts} />
      <Hint>Rest on one to see it. Click to use it, click again to take it off, or drag it onto a cut.</Hint>
    </>
  );
}

/** The pictures on both sides of the cut. Drawn ones for two pieces of the same recording, where a change could not be seen. */
function useCutPictures(cut: Cut | null): [Still | null, Still | null] {
  const real = cut && joined(cut) && cut.before!.assetId !== cut.after!.assetId ? cut : null;
  return [useStill(real?.before ?? undefined, 'last', person), useStill(real?.after ?? undefined, 'first', place)];
}

function Shown({ def, before, after, active }: { def: TransitionDef; before: Still | null; after: Still | null; active: boolean }) {
  const shown = useMemo(() => before && after && transitionScene(def, before, after), [def, before, after]);
  return <LivePicture scene={shown && shown.scene} rest={shown?.rest ?? 0} length={shown?.length ?? 0} active={active} />;
}

const DISSOLVE = transitionDef('dissolve')!;
function Plain({ before, after }: { before: Still | null; after: Still | null }) {
  const shown = useMemo(() => before && after && transitionScene(DISSOLVE, before, after), [before, after]);
  return (
    <span className={css.plain}>
      <span><LivePicture scene={shown && shown.scene} rest={0} length={0} active={false} /></span>
      <span><LivePicture scene={shown && shown.scene} rest={shown ? shown.length - 0.05 : 0} length={0} active={false} /></span>
    </span>
  );
}

/** Minutes, seconds and frames, and hours only where there are some. */
const told = (frame: number, fps: number): string => timecode(frame, fps).replace(/^00:/, '');

/** Says which cuts a click will change, and steps from one to the next. */
function Aim({ scope, cut, cuts }: { scope: Scope; cut: Cut | null; cuts: Cut[] }) {
  const fps = useSequence((s) => s.fps);
  if (scope === 'playhead') return <Playhead />;
  if (!cut) return <p className={css.none}>There is no cut yet. Split a clip{withKeys('edit.split')}, or drag a transition onto the start or the end of a clip.</p>;
  if (scope === 'track' || cuts.length > 1) return <p className={css.aim}><b>{plural(cuts.length, 'cut')}</b><span>{scope === 'track' ? `on ${cut.track.name}` : 'in the selection'}</span></p>;
  const places = placesOf(cut.track);
  const index = places.findIndex((other) => sameCut(other, cut));
  const go = (by: number) => () => {
    const next = places[index + by]!;
    if (transitionOf(next)) setFocus({ type: 'transition', clipId: next.clipId, where: next.where });
    else select([next.clipId]);
    setCuts({ stepped: { clipId: next.clipId, where: next.where, at: next.at } });
    seek(next.at);
  };
  const names = cut.before && cut.after ? <>{cut.before.name}<ArrowRight size={11} />{cut.after.name}</> : cut.where === 'start' ? `Start of ${cut.after!.name}` : `End of ${cut.before!.name}`;
  return (
    <div className={css.aim}>
      <span className={css.names}><b title="Minutes, seconds and frames, as below the picture">{told(cut.at, fps)}</b><span>{names}</span></span>
      <IconButton size="sm" label="Trim this cut with both of its pictures" shortcut="edit.trim" icon={<ScissorsLineDashed size={13} />} onClick={() => openTrim(cut)} />
      <IconButton size="sm" label="Play around the cut" icon={<Play size={13} />} onClick={() => playCut(cut)} />
      <IconButton size="sm" label="Cut before" icon={<ChevronLeft size={14} />} disabled={index <= 0} onClick={go(-1)} />
      <IconButton size="sm" label="Next cut" icon={<ChevronRight size={14} />} disabled={index >= places.length - 1} onClick={go(1)} />
    </div>
  );
}

function Playhead() {
  const at = useTransport((s) => s.frame);
  const fps = useSequence((s) => s.fps);
  const clip = useSequence(() => clipToSplit(at));
  return <p className={css.aim}><b>{told(at, fps)}</b><span>{clip ? `Cuts "${clip.name}" there` : 'No clip under the playhead'}</span></p>;
}

/** Length and options of the transitions that are there, as far as they agree, and the sound of the cuts. */
function Settings({ cuts }: { cuts: Cut[] }) {
  const fps = useSequence((s) => exactFps(s.fps));
  if (!cuts.length) return null;
  const used = cuts.flatMap((cut) => transitionOf(cut) ?? []);
  const [first] = used;
  const def = first && used.every((t) => t.type === first.type) ? transitionDef(first.type) : undefined;
  const same = <T,>(values: T[]): T | null => (values.every((v) => v === values[0]) ? values[0]! : null);
  const frames = same(used.map((t) => t.duration));
  return (
    <div className={css.settings}>
      {first && <SliderRow label="Length" min={0.05} max={2} limits={[0.03, 5]} step={0.05} digits={2} unit="s" neutral={def?.seconds} property={plain<number>(frames === null ? null : frames / fps, (seconds) => adjust('length', cuts, { seconds }))} />}
      {def?.params.map((param) => (
        <ParamRow key={param.key} param={param} from={{ property: plain<Value>(same(used.map((t) => t.params[param.key] ?? param.default)), (value) => adjust(param.key, cuts, { params: { [param.key]: value as string | number } })) }} />
      ))}
      <CutSoundRow at={cuts.map((cut) => cut.at)} />
    </div>
  );
}
