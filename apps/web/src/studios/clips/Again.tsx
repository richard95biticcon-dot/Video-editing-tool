/** Making a finished clip again. What somebody has done on its timeline is named before it is lost. */
import { lossesOf, momentOf } from '@cutroom/core';
import { create } from 'zustand';
import { getProject, useProject } from '../../state/project';
import { Button, Dialog } from '../../ui';
import { makeClips, renewClip } from './produce';
import css from './review.module.css';

const useAsked = create<{ sequenceId: string | null }>(() => ({ sequenceId: null }));
const close = () => useAsked.setState({ sequenceId: null });

/** Does it at once when there is nothing to lose, and asks first when there is, or when nobody knows. */
export function askAgain(sequenceId: string): void {
  const project = getProject();
  const [seq, moment] = [project.sequences[sequenceId], momentOf(project, sequenceId)];
  if (!seq || !moment) return;
  const { known, lost } = lossesOf(project, seq, moment);
  if (known && !lost.length) void renewClip(moment);
  else useAsked.setState({ sequenceId });
}

export function AskAgain() {
  const { sequenceId } = useAsked();
  const project = useProject((p) => p);
  const [seq, moment] = [project.sequences[sequenceId ?? ''], sequenceId ? momentOf(project, sequenceId) : undefined];
  if (!seq || !moment) return null;
  const { known, lost } = lossesOf(project, seq, moment);
  const start = (work: () => Promise<void>) => () => {
    close();
    void work();
  };
  return (
    <Dialog
      open onClose={close} title="Make it again?" about={seq.name}
      footer={<><Button onClick={close}>Cancel</Button><Button variant="danger" onClick={start(() => renewClip(moment))}>Replace it</Button><Button variant="primary" onClick={start(() => makeClips([moment.id]))}>Make a new one beside it</Button></>}
    >
      <div className={css.ask}>
        {!known && <p>It was made before the app noted when somebody works on a clip. Whatever was changed on its timeline is lost when it is replaced{lost.length ? ', and with it:' : '.'}</p>}
        {known && <p>{lost.length ? 'It is cut anew from its moment, in the style as it is now. This would be lost:' : 'It is cut anew from its moment, in the style as it is now. Nothing is lost.'}</p>}
        {lost.length > 0 && <ul>{lost.map((line) => <li key={line}>{line}</li>)}</ul>}
        <p>Its name, headline, ending, post texts and cover stay, and so do corrected words. A new one beside it leaves this one as it is.</p>
      </div>
    </Dialog>
  );
}
