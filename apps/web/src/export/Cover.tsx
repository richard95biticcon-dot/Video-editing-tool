/** What the export window says about covers: which videos get one beside them, and the way to choose it. */
import { openCover } from '../editor/cover/CoverDialog';
import { useProject } from '../state/project';
import { Button, Row } from '../ui';
import css from './export.module.css';
import type { Form } from './form';

export function Cover({ form: { files } }: { form: Form }) {
  const open = useProject((p) => p.activeSequenceId);
  const sequences = [...new Set(files.map((f) => f.seq))];
  const having = sequences.filter((s) => s.cover && !s.cover.gone).length;
  const [only] = sequences;
  const single = sequences.length === 1 && only!.id === open;
  const said = having === sequences.length ? 'As a JPG beside the video' : having ? `${having} of ${sequences.length} have one` : single && only!.cover ? 'Its moment was cut out' : 'None';
  return (
    <Row label="Cover">
      <span className={css.fixed} title="The picture that stands for the video until somebody plays it">{said}</span>
      {single && <Button size="sm" onClick={openCover}>{having ? 'Change' : only!.cover ? 'Choose another' : 'Choose'}</Button>}
    </Row>
  );
}
