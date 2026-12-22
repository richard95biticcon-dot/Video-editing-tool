import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ago, bytes, clock } from '../lib/format';
import { showError } from '../state/app';
import { useProject } from '../state/project';
import { Button, Dialog } from '../ui';
import { addLeft } from './keep';
import { leaveRecorder } from './open';
import css from './record.module.css';
import { RecordWindow } from './RecordWindow';
import { useRecord } from './store';
import { leftBehind, type Tape } from './tape';

/** The recording window, and what was left behind the last time. Lives as long as the project is open. */
export function RecordHost() {
  const open = useRecord((s) => s.order !== null);
  const projectId = useProject((p) => p.id);
  useEffect(() => leaveRecorder, [projectId]);
  return (
    <>
      {open && <RecordWindow />}
      <LeftBehind key={projectId} projectId={projectId} />
    </>
  );
}

const WHAT = (tapes: Tape[]): string => (tapes.length > 1 ? 'Screen and camera' : tapes[0]!.reel.what === 'screen' ? 'Screen' : 'Camera');

/** Recordings that never reached the project, because the page was closed or crashed first. */
function LeftBehind({ projectId }: { projectId: string }) {
  const [takes, setTakes] = useState<Tape[][]>([]);
  const [later, setLater] = useState(false);
  // Without a database nothing can have been left in it.
  useEffect(() => void leftBehind(projectId).then(setTakes, () => {}), [projectId]);
  const done = (tapes: Tape[]) => setTakes((all) => all.filter((t) => t !== tapes));
  return (
    <Dialog open={takes.length > 0 && !later} onClose={() => setLater(true)} title={takes.length > 1 ? 'These recordings are not in the project yet' : 'A recording is not in the project yet'} about="The page was closed before it was added. It is still kept in this browser." footer={<Button onClick={() => setLater(true)}>Ask again next time</Button>}>
      <ul className={css.left}>
        {takes.map((tapes) => {
          const { take, name, startedAt, projectId: from } = tapes[0]!.reel;
          return (
            <li key={take}>
              <div><b>{name}</b><small>{WHAT(tapes)}, {clock(Math.max(...tapes.map((t) => t.reel.seconds)))}, {bytes(tapes.reduce((sum, t) => sum + t.reel.bytes, 0))}, {ago(startedAt)}{from === projectId ? '' : ', from a project that is deleted'}</small></div>
              <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => { done(tapes); void Promise.all(tapes.map((t) => t.erase())).catch(showError); }}>Delete</Button>
              <Button size="sm" variant="primary" icon={<Plus size={13} />} onClick={() => { done(tapes); void addLeft(tapes); }}>Add to the library</Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
