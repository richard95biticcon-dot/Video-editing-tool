import { Sparkles } from 'lucide-react';
import { money } from '../lib/format';
import { useApp } from '../state/app';
import { Button, Dialog } from '../ui';
import css from './ai.module.css';
import { usePriceQuestion } from './generate';

/** Asks before money is spent. Opens by itself whenever something calls `askPrice`. */
export function PriceDialog() {
  const question = usePriceQuestion((s) => s.question);
  const spend = useApp((s) => s.spend);
  if (!question) return null;
  const { title, lines, answer } = question;
  const known = lines.reduce((sum, line) => sum + (line.usd ?? 0), 0);
  const unknown = lines.filter((line) => line.usd === null).length;
  return (
    <Dialog
      open
      onClose={() => answer(false)}
      title={lines.length > 1 ? `Make ${lines.length} things for ${money(known)}?` : unknown ? `Make "${title}"?` : `Make "${title}" for ${money(known)}?`}
      width={460}
      footer={
        <>
          <Button onClick={() => answer(false)}>Not now</Button>
          <Button variant="ai" icon={<Sparkles size={14} />} autoFocus onClick={() => answer(true)}>{unknown ? 'Make it' : `Spend ${money(known)}`}</Button>
        </>
      }
    >
      <ul className={css.prices}>
        {lines.map((line, i) => (
          <li key={i}>
            <span>{line.name}<small>{line.explain}</small></span>
            <b>{line.usd === null ? 'price unknown' : money(line.usd)}</b>
          </li>
        ))}
      </ul>
      {unknown > 0 && <p className={css.priceNote}>The vendor does not publish a price for {unknown === lines.length ? 'this' : `${unknown} of these`}. It is billed to your own account there.</p>}
      {spend && <p className={css.priceNote}>Spent this month: {money(spend.month)}{spend.monthlyBudget === null ? '' : ` of ${money(spend.monthlyBudget)}`}.</p>}
    </Dialog>
  );
}
