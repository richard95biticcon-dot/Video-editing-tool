/** Words behind the person: how the selected title stands, and what it takes to put it there. */
import { findClip, picturesBelow, type Clip, type Project, type Sequence } from '@cutroom/core';
import { Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { create } from 'zustand';
import { cutsFor, useCuttingFor, type CutWay, type CutWith, type ToCut } from '../../ai/behind';
import { ModelSelect, ModelSettings, useEstimate, useModel, type Settings } from '../../kit';
import { clock, money } from '../../lib/format';
import { openCutOut } from '../../local/cutout';
import { useApp } from '../../state/app';
import { run, useProject, useSequence } from '../../state/project';
import { Button, Row } from '../../ui';
import { comeForward, goBehind, standOf } from '../behind';
import { Making } from './MakeForm';
import css from './making.module.css';
import { Group, Part } from './section';

const ABOUT = 'The person or the product below this title is cut out for as long as the title shows, and lies in front of the words.';
const RIGHT = 'What was cut out lies in front of the words, and goes along when you move or trim the title or the picture.';
/** Follow from the title, or are clicked on the picture in a window of their own. */
const NOT_SHOWN = ['from', 'to', 'part', 'seed', 'points'];

/** Kept while the app is open, so that the next title can get the same treatment. */
const useHow = create<CutWith>(() => ({}));

export function BehindGroup({ clip }: { clip: Clip }) {
  const project = useProject((p) => p);
  const seq = useSequence((s) => s);
  const jobs = useCuttingFor(clip.id);
  const stand = useMemo(() => standOf(project, seq, clip.id), [project, seq, clip.id]);
  return (
    <Group id="text.behind" title="Behind the person" words="depth in front of product cut out layer sandwich 3d" about={ABOUT} summary={jobs ? 'Being cut out' : stand?.short}>
      <Part className={css.form}>
        <p className={css.about}>{stand ? (stand.wrong ?? RIGHT) : ABOUT}</p>
        {jobs ? <Cutting jobs={jobs} /> : (!stand || stand.wrong) && <PutThere clip={clip} project={project} seq={seq} action={stand ? (stand.missing ? 'Cut out the rest' : 'Put it right') : 'Put behind the person'} />}
        {stand && !jobs && <Button size="sm" onClick={() => comeForward(clip.id)}>Bring in front again</Button>}
      </Part>
    </Group>
  );
}

function Cutting({ jobs }: { jobs: string[] }) {
  const all = useApp((s) => s.jobs);
  const running = jobs.flatMap((id) => all[id] ?? []).filter((j) => j.status === 'queued' || j.status === 'running');
  return running.map((job) => <Making key={job.id} job={job} />);
}

/** Why nothing can stand in front of the words. */
function obstacle(project: Project, seq: Sequence, clip: Clip): string | undefined {
  const title = findClip(seq, clip.id);
  const below = title ? picturesBelow(project, seq, title) : [];
  if (!below.length) return 'Lay the title over a clip with a person or a product first';
  return below.every((b) => b.clip.kind === 'sequence') ? 'Below it lies another timeline. Open that one, and put the title there' : undefined;
}

function PutThere({ clip, project, seq, action }: { clip: Clip; project: Project; seq: Sequence; action: string }) {
  const chosen = useHow();
  const models = useApp((s) => s.models);
  const why = obstacle(project, seq, clip);
  // A model whose key was taken away since is not used.
  const how = useMemo((): CutWith => Object.fromEntries(Object.entries(chosen).filter(([, { modelId }]) => models?.some((m) => m.id === modelId && m.available))), [chosen, models]);
  const cuts = useMemo(() => (models && !why ? cutsFor(project, seq, clip.id, how) : []), [project, seq, clip.id, how, models, why]);
  const { usd, explain, error } = useEstimate(cuts.map((c) => c.request));
  const ways = [...new Set(cuts.map((c) => c.request.capability as CutWay))];
  const photo = cuts.find((c) => c.of.kind === 'image');
  const reason = why ?? error?.message;
  return (
    <>
      {ways.map((way) => <Way key={way} way={way} chosen={how[way] ?? {}} />)}
      <Button {...(cuts.length ? { variant: 'ai', icon: <Sparkles size={14} /> } : { variant: 'primary' })} block disabled={!!reason} title={explain || undefined} onClick={() => void goBehind(clip.id, how, typeof usd === 'number' ? { approvedUsd: usd } : {})}>
        {action}{cuts.length > 0 && usd !== undefined && <span className={css.price}>{usd === null ? 'price unknown' : usd === 0 ? 'free' : money(usd)}</span>}
      </Button>
      {(reason || cuts.length > 0) && <p className={css.why}>{reason ?? sentence(cuts)}</p>}
      {photo && (
        <div className={css.ideas}>
          <button type="button" title="Free, on this computer" onClick={() => void openCutOut(photo.of.id).then((made) => made && run('set_text_behind', { clipId: clip.id, cutouts: [{ assetId: made.id, of: photo.of.id }] }))}>Choose what stays by hand</button>
        </div>
      )}
    </>
  );
}

/** "Cuts out 0:21 to 0:27 of "Interview"." */
function sentence(cuts: ToCut[]): string {
  const parts = cuts.slice(0, 2).map(({ of, range }) => (range ? `${clock(range.start)} to ${clock(range.end)} of "${of.name}"` : `"${of.name}"`));
  return `Cuts out ${parts.join(' and ')}${cuts.length > 2 ? ` and ${cuts.length - 2} more` : ''}.`;
}

function Way({ way, chosen }: { way: CutWay; chosen: NonNullable<CutWith[CutWay]> }) {
  const model = useModel(way, chosen.modelId ?? null);
  if (!model) return null;
  return (
    <>
      <Row label="Model"><ModelSelect capability={way} value={model.id} onChange={(modelId) => useHow.setState({ [way]: { modelId } })} /></Row>
      <ModelSettings model={model} values={(chosen.params ?? {}) as Settings} omit={NOT_SHOWN} onChange={(params) => useHow.setState({ [way]: { modelId: model.id, params } })} />
    </>
  );
}
