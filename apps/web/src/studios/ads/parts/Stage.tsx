import type { Awareness } from '@cutroom/core/marketing';
import { cx } from '../../../lib/format';
import { Tip } from '../../../ui';
import { STAGES, stageOf } from '../craft/angles';
import css from './parts.module.css';

/** How much the viewer knows already: the five steps every other choice hangs on. */
export function StageScale({ value, onChange }: { value: Awareness; onChange: (stage: Awareness) => void }) {
  const at = STAGES.findIndex((s) => s.id === value);
  return (
    <div className={css.stage} role="radiogroup" aria-label="How much these people know">
      <div>
        {STAGES.map((s, i) => (
          <button key={s.id} type="button" role="radio" aria-checked={i === at} data-near={i < at || undefined} onClick={() => onChange(s.id)}>
            <i />
            <span>{s.name}</span>
          </button>
        ))}
      </div>
      <p>{stageOf(value).about} Ads for them run {stageOf(value).seconds}.</p>
    </div>
  );
}

/** The same in one line, for cards. */
export function StageDots({ value, className }: { value: Awareness; className?: string }) {
  const stage = stageOf(value);
  return (
    <Tip label={stage.about}>
      <span className={cx(css.dots, className)}>
        {STAGES.map((s) => <i key={s.id} data-on={s.id === value || undefined} />)}
        {stage.name}
      </span>
    </Tip>
  );
}
