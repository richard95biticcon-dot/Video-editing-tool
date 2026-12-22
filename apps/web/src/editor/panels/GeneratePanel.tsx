/** Making media with AI by hand. The studios and the copilot use the same models, prices and results. */
import { useEffect } from 'react';
import { cx } from '../../lib/format';
import { useProject } from '../../state/project';
import { useMakeDraft } from '../../state/view';
import { Segmented } from '../../ui';
import { belongTo, takeDraft, useBench } from './generate/bench';
import { CopyVoice } from './generate/CopyVoice';
import { GROUPS, groupOf, jobOf } from './generate/jobs';
import { Make } from './generate/Make';
import css from './generate/generate.module.css';
import { Panel, PanelTabs } from './parts';

/** The job last used in each group, so that changing tabs and back does not start over. */
const lastIn = new Map<string, string>();

export function GeneratePanel() {
  const projectId = useProject((p) => p.id);
  const mine = useBench((s) => s.projectId === projectId);
  const job = jobOf(useBench((s) => s.job));
  const group = groupOf(job.id);
  const draft = useMakeDraft((s) => s.draft);
  useEffect(() => belongTo(projectId), [projectId]);
  useEffect(() => {
    if (mine) takeDraft();
  }, [draft, mine]);
  const open = (id: string) => {
    lastIn.set(groupOf(id).id, id);
    useBench.setState({ job: id, shown: null });
  };
  if (!mine) return null;
  return (
    <Panel>
      <PanelTabs label="What to make" value={group.id} options={GROUPS.map((g) => ({ value: g.id, label: g.label }))} onChange={(id) => open(lastIn.get(id) ?? GROUPS.find((g) => g.id === id)!.jobs[0]!.id)} />
      {group.jobs.length > 1 && <Segmented className={cx(css.jobs, group.jobs.length > 3 && css.many)} label="How" value={job.id} options={group.jobs.map((j) => ({ value: j.id, label: j.label }))} onChange={open} />}
      {job.id === 'copy-voice' ? <CopyVoice /> : <Make key={job.id} job={job} />}
    </Panel>
  );
}
