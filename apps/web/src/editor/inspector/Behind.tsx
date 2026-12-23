/** Words behind the person: how the selected title stands, and what it takes to put it there. */
import { clicksText, clipSource, exactFps, findClip, picturesBelow, picturesClicked, type Clip, type Project, type Sequence } from '@cutroom/core';
import { Sparkles } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { create } from 'zustand';
import { cutsFor, useCuttingFor, type CutWay, type CutWith, type ToCut } from '../../ai/behind';
import { takesClicks } from '../../ai/generate';
import { ModelSelect, ModelSettings, useEstimate, type Settings } from '../../kit';
import { clock, money } from '../../lib/format';
import { openCutOut } from '../../local/cutout';
import { useApp } from '../../state/app';
import { run, useProject, useSequence } from '../../state/project';
import { Button, Row } from '../../ui';
import { comeForward, goBehind, standOf } from '../behind';
import { Making } from './MakeForm';
import css from './making.module.css';
import { hasClicks, Points, type Shown } from './Points';
import { Group, Part } from './section';

const ABOUT = 'The person or the product below this title is cut out for as long as the title shows, and lies in front of the words.';
const RIGHT = 'What was cut out lies in front of the words, and goes along when you move or trim the title or the picture.';
/** Follow from the title, or are clicked on the picture in a window of their own. */
const NOT_SHOWN = ['from', 'to', 'seed', 'points'];

/** Kept while the app is open, so that the next title can get the same treatment. */
const useHow = create<Omit<CutWith, 'clicked'>>(() => ({}));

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
  const [clicked, setClicked] = useState<Record<string, string>>({});
  const models = useApp((s) => s.models);
  const why = obstacle(project, seq, clip);
  // A model whose key was taken away since is not used.
  const used = Object.entries(chosen).filter(([, how]) => models?.some((m) => m.id === how.modelId && m.available));
  const key = JSON.stringify(used);
  const how = useMemo((): CutWith => ({ ...Object.fromEntries(used), clicked }), [key, clicked]);
  const cuts = useMemo(() => (models && !why ? cutsFor(project, seq, clip.id, how) : []), [project, seq, clip.id, models, why, how]);
  const ways = [...new Set(cuts.map((c) => c.request.capability as CutWay))].map((way) => ({ way, own: cuts.filter((c) => c.request.capability === way) }));
  const modelOf = (cut: ToCut) => models?.find((m) => m.id === cut.request.modelId);
  const pointing = (cut: ToCut) => !!modelOf(cut) && takesClicks(modelOf(cut)!);
  const blind = cuts.some((cut) => pointing(cut) && !hasClicks(String(cut.request.params?.points ?? '')));
  const { usd, explain, error } = useEstimate(cuts.map((c) => c.request));
  const photo = cuts.find((c) => c.of.kind === 'image');
  const reason = why ?? error?.message ?? (blind ? 'Click on the picture first' : undefined);
  const place = ({ of, range }: ToCut): Shown => {
    const below = picturesBelow(project, seq, findClip(seq, clip.id)!).map((b) => b.clip).filter((c) => c.assetId === of.id);
    const inside = (c: Clip) => {
      const { start, end } = clipSource(c, exactFps(seq.fps));
      return !range || (start < range.end && end > range.start);
    };
    return { clips: below.filter(inside), part: range ?? undefined };
  };
  // The same file can lie below the title with two parts of it.
  const elsewhere = ({ of, range }: ToCut) => picturesClicked(clicked[of.id] ?? '').filter(({ at }) => range && at !== null && (at < range.start || at > range.end));
  return (
    <>
      {ways.map(({ way, own }) => (
        <Fragment key={way}>
          <Way way={way} modelId={own[0]!.request.modelId!} params={(how[way]?.params ?? {}) as Settings} />
          {own.filter(pointing).map((cut) => (
            <Fragment key={`${cut.of.id} ${cut.range?.start}`}>
              {own.length > 1 && <p className={css.why}>{cut.of.name}</p>}
              <Points
                asset={cut.of} value={String(cut.request.params?.points ?? '')} onChange={(next) => setClicked({ ...clicked, [cut.of.id]: [clicksText(elsewhere(cut)), next].filter(Boolean).join(' | ') })}
                shown={cut.of.kind === 'video' ? place(cut) : undefined} look={modelOf(cut)?.inBrowser}
              />
            </Fragment>
          ))}
        </Fragment>
      ))}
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

function Way({ way, modelId, params }: { way: CutWay; modelId: string; params: Settings }) {
  const model = useApp((s) => s.models?.find((m) => m.id === modelId));
  return (
    <>
      <Row label="Model"><ModelSelect capability={way} value={modelId} onChange={(next) => useHow.setState({ [way]: { modelId: next } })} /></Row>
      {model && <ModelSettings model={model} values={params} omit={NOT_SHOWN} onChange={(next) => useHow.setState({ [way]: { modelId, params: Object.fromEntries(Object.entries(next).filter(([name]) => !NOT_SHOWN.includes(name))) } })} />}
    </>
  );
}
