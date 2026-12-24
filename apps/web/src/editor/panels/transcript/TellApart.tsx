/** Finds out who says what in a recording whose words do not say it: by the sound of the voices, free, on this computer. */
import { MOST_VOICES, type Asset } from '@cutroom/core';
import { AudioLines } from 'lucide-react';
import { useState } from 'react';
import { sayVoices, tellVoicesIn, voicesTitle } from '../../../ai/apart';
import { showError, useApp } from '../../../state/app';
import { Button, Popover, Row, Select } from '../../../ui';
import { Getting, isRunning } from './Listening';
import css from './listening.module.css';

const FOUND_OUT = 'auto';
const COUNTS = [{ value: FOUND_OUT, label: 'Find out by itself' }, ...['One', 'Two', 'Three', 'Four', 'Five', 'Six'].slice(0, MOST_VOICES).map((label, i) => ({ value: String(i + 1), label }))];

/** How many people speak, for the ways that go by the sound of their voices. Undefined when that is to be found out. */
export const HowMany = ({ value, onChange }: { value: number | undefined; onChange: (people: number | undefined) => void }) => (
  <Row label="Speakers"><Select label="How many people speak" value={value ? String(value) : FOUND_OUT} onChange={(v) => onChange(Number(v) || undefined)} options={COUNTS} /></Row>
);

/** `again` says that voices are told apart already, with names that will go. */
export function TellApart({ asset, again, onDone }: { asset: Asset; again?: boolean; onDone?: () => void }) {
  const [people, setPeople] = useState<number>();
  const job = useApp((s) => Object.values(s.jobs).find((j) => isRunning(j) && j.title === voicesTitle(asset)));
  const tell = () => void tellVoicesIn(asset.id, people ? { people } : {}).then((told) => {
    sayVoices(asset, told);
    onDone?.();
  }, (error: Error) => error.name === 'AbortError' || showError(error));
  if (job) return <Getting job={job} saying="Listening to the voices" />;
  return (
    <div className={css.tell}>
      <HowMany value={people} onChange={setPeople} />
      <Button variant="ai" block icon={<AudioLines size={14} />} onClick={tell}>Tell the voices apart <span className={css.kinds}>free</span></Button>
      <small>Goes by how the voices sound, on this computer. It is surer when you say how many people speak.{again && ' Names that were given in this recording go back to numbers.'}</small>
    </div>
  );
}

/** Whoever tells voices apart can count wrong. */
export function TellAgain({ asset }: { asset: Asset }) {
  const [open, setOpen] = useState(false);
  return (
    <p className={css.again}>
      Somebody missing, or too many?
      <Popover open={open} onOpenChange={setOpen} width={290} trigger={<button type="button">Tell them apart again</button>}><TellApart asset={asset} again onDone={() => setOpen(false)} /></Popover>
    </p>
  );
}
