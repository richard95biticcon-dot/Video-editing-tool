import { aspectOf, exactFps, sequenceDuration, type ClipCandidate, type Sequence } from '@cutroom/core';
import { Clapperboard } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Thumb } from '../../kit';
import { clock, plural } from '../../lib/format';
import { listen } from '../../lib/shortcuts';
import { ReviewSummary } from '../../review';
import { getProject, run, useProject } from '../../state/project';
import { Button, Empty, Segmented } from '../../ui';
import { AppButtons, APPS, type AppId } from './AppButtons';
import { ClipPanel, openInEditor } from './ClipPanel';
import { madeClips } from './made';
import { usePicture } from './pictures';
import css from './review.module.css';
import { Screen, ScreenBar, toggleScreen } from './Screen';
import { goTo } from './state';
import { MakeClips } from './StyleStep';

export function ReviewStep() {
  const candidates = useProject((p) => p.clip.candidates);
  const sequences = useProject((p) => p.sequences);
  const openId = useProject((p) => p.activeSequenceId);
  const made = useMemo(() => madeClips(getProject()), [candidates, sequences]);
  const all = made.flatMap((m) => [m.sequence, ...m.versions]);
  const open = all.find((s) => s.id === openId);
  const kept = candidates.filter((c) => c.status === 'kept').length;
  const first = all[0]?.id;

  // What is shown here is the open sequence, so the copilot and the editor work on the same one.
  useEffect(() => {
    if (!open && first) run('activate_sequence', { sequenceId: first });
  }, [open, first]);
  useEffect(() => {
    const step = (by: 1 | -1) => {
      const ids = madeClips(getProject()).flatMap((m) => [m.sequence.id, ...m.versions.map((v) => v.id)]);
      const next = ids[ids.indexOf(getProject().activeSequenceId) + by];
      if (next) run('activate_sequence', { sequenceId: next });
    };
    return listen([
      { group: 'Clips', keys: 'space', label: 'Play or pause', run: toggleScreen },
      { group: 'Clips', keys: 'up', label: 'Previous clip', run: () => step(-1) },
      { group: 'Clips', keys: 'down', label: 'Next clip', run: () => step(1) },
      { group: 'Clips', keys: 'e', label: 'Open in the editor', run: () => openInEditor(getProject().activeSequenceId) },
    ]);
  }, []);

  if (!all.length) {
    return (
      <Empty icon={<Clapperboard size={24} strokeWidth={1.6} />} title="No clips have been made yet." actions={kept ? <MakeClips count={kept} /> : <Button variant="primary" onClick={() => goTo('moments')}>To the moments</Button>}>
        {kept ? `You kept ${plural(kept, 'moment')}. Making them into clips takes a few seconds.` : 'Keep the moments you like. Each one becomes a clip.'}
      </Empty>
    );
  }
  return (
    <div className={css.review}>
      <section className={css.list} aria-label="Finished clips">
        {kept > 0 && <div className={css.waiting}><p>{plural(kept, 'kept moment is', 'kept moments are')} not a clip yet.</p><MakeClips count={kept} quiet /></div>}
        <ol>
          {made.map(({ moment, sequence, versions }, i) => (
            <li key={moment.id}>
              <Card number={i + 1} moment={moment} seq={sequence} open={sequence.id === openId} />
              {versions.map((v) => <Version key={v.id} seq={v} open={v.id === openId} />)}
            </li>
          ))}
        </ol>
      </section>
      {open && <Stage seq={open} />}
      {open && <ClipPanel key={open.id} seq={open} made={made.find((m) => m.sequence.id === open.id || m.versions.some((v) => v.id === open.id))!} />}
    </div>
  );
}

const show = (sequenceId: string): void => void run('activate_sequence', { sequenceId });
export const secondsOf = (seq: Sequence): number => sequenceDuration(seq) / exactFps(seq.fps);

function Card({ number, moment, seq, open }: { number: number; moment: ClipCandidate; seq: Sequence; open: boolean }) {
  const asset = useProject((p) => p.assets[moment.assetId]);
  const picture = usePicture(seq);
  return (
    <button type="button" className={css.card} aria-current={open || undefined} onClick={() => show(seq.id)}>
      <span className={css.picture}>{picture ? <img src={picture} alt="" /> : asset && <Thumb asset={asset} at={moment.start + 1} scrub={false} badge={false} />}</span>
      <span className={css.about}>
        <b title={seq.name}>{number}. {seq.name}</b>
        <small>{clock(secondsOf(seq))}, {aspectOf(seq.width, seq.height)}</small>
        <small><ReviewSummary sequenceId={seq.id} /></small>
      </span>
    </button>
  );
}

function Version({ seq, open }: { seq: Sequence; open: boolean }) {
  return (
    <button type="button" className={css.version} aria-current={open || undefined} onClick={() => show(seq.id)}>
      <i style={{ aspectRatio: `${seq.width} / ${seq.height}` }} />
      <span title={seq.name}>{seq.name}</span>
      <small>{aspectOf(seq.width, seq.height)}</small>
    </button>
  );
}

function Stage({ seq }: { seq: Sequence }) {
  const project = useProject((p) => p);
  const [app, setApp] = useState<AppId | 'none'>('none');
  const tall = aspectOf(seq.width, seq.height) === '9:16';
  return (
    <section className={css.stage} aria-label="The clip">
      <Screen project={project} round={tall}>{tall && app !== 'none' && <AppButtons app={app} text={seq.posts?.[app]?.text || seq.posts?.[app]?.title || seq.name} />}</Screen>
      <ScreenBar project={project} />
      {tall && <Segmented<AppId | 'none'> label="Show the buttons of" value={app} onChange={setApp} options={[{ value: 'none', label: 'Just the clip' }, ...APPS.map((a) => ({ value: a.id, label: a.name }))]} />}
    </section>
  );
}
