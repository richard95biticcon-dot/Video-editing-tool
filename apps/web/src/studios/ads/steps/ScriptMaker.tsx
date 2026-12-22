import type { AdScript } from '@cutroom/core';
import { beatsToTimeline } from '@cutroom/core/marketing';
import { Film, Sparkles, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Dialog, Segmented, Tag } from '../../../ui';
import { fitStructures, LENGTHS, lengthFor, paceOf, wordBudget } from '../craft/script';
import { writeNewScript } from '../flow';
import { BeatBar, TONES } from '../parts/BeatBar';
import { angleOf, contextFor, pickedAngles, pickedHooks, useAd, useClaude, type By } from '../state';
import css from './script.module.css';

/** Choose how the ad is built and how long it runs, then let it be written. With `replace` it takes the place of that script. */
export function ScriptMaker({ replace, onClose }: { replace: AdScript | null; onClose: () => void }) {
  const ad = useAd();
  const claude = useClaude();
  const angle = angleOf(ad, replace?.angleId ?? pickedHooks(ad)[0]?.angleId ?? pickedAngles(ad)[0]?.id ?? null);
  const { facts, awareness } = contextFor(ad, angle);
  const fits = useMemo(() => fitStructures(facts, angle), [facts, angle]);
  const [openId, setOpenId] = useState(replace?.structureId ?? '');
  const open = fits.find((f) => f.structure.id === openId) ?? fits[0]!;
  const { structure } = open;
  const [chosen, setChosen] = useState<number | null>(replace ? (LENGTHS.find((l) => Math.abs(l - replace.seconds) <= 3) ?? null) : null);
  const seconds = chosen ?? lengthFor(structure, awareness);
  const [wish, setWish] = useState('');
  const [least, most] = structure.seconds;
  const round = (n: number) => n.toFixed(n % 1 ? 1 : 0);
  const write = (by: By) => {
    onClose();
    void writeNewScript({ by, structure, seconds, ...(wish.trim() ? { wish } : {}), ...(replace ? { scriptId: replace.id } : {}) });
  };
  return (
    <Dialog
      open onClose={onClose} width={1060}
      title={replace ? `Write "${replace.title}" again` : 'Write a script'}
      about={replace ? 'The words, pictures and voices of this script are replaced. Undo brings them back.' : 'A structure decides what the viewer learns, and when. The ones that suit your angle and proof come first.'}
      footer={
        <>
          <div className={css.makerLength}>
            <Segmented label="Length" value={String(seconds)} options={LENGTHS.map((l) => ({ value: String(l), label: `${l} s` }))} onChange={(v) => setChosen(Number(v))} />
            <small data-off={seconds < least || seconds > most || undefined}>{seconds < least ? `Tight. It usually takes ${least} s.` : seconds > most ? `Long. It usually ends by ${most} s.` : `Room for about ${wordBudget(seconds, paceOf(ad.voice.speed))} words`}</small>
          </div>
          {claude && <input className={css.wish} value={wish} aria-label="What the script should be like" placeholder="Set it on a Sunday morning" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') write('claude'); e.stopPropagation(); }} />}
          <Button variant={claude ? 'secondary' : 'primary'} icon={<Wand2 size={14} />} onClick={() => write('library')}>{claude ? 'From the library' : 'Write it'}</Button>
          {claude && <Button variant="ai" icon={<Sparkles size={14} />} onClick={() => write('claude')}>Write with Claude</Button>}
        </>
      }
    >
      <div className={css.maker}>
        <ul role="radiogroup" aria-label="Structure">
          {fits.map((f, i) => (
            <li key={f.structure.id}>
              <button type="button" role="radio" aria-checked={f === open} onClick={() => setOpenId(f.structure.id)}>
                <span><b>{f.structure.name}</b>{i === 0 && <Tag tone="accent">Best fit</Tag>}</span>
                <BeatBar beats={f.structure.beats.map((b, n) => ({ id: String(n), role: b.role, name: b.name, seconds: b.share }))} />
              </button>
            </li>
          ))}
        </ul>
        <div key={structure.id} className={css.structure}>
          <h3>{structure.name}</h3>
          <p>{open.reason}</p>
          {open.real && <p className={css.real}><Film size={14} />{open.real}</p>}
          <ol>
            {beatsToTimeline(structure, seconds).map((b, i) => (
              <li key={i} data-tone={TONES[b.role]}>
                <time>{round(b.start)}–{round(b.start + b.duration)} s</time>
                <div><b>{b.name}</b> {b.goal}<small>{b.vo}</small></div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Dialog>
  );
}
