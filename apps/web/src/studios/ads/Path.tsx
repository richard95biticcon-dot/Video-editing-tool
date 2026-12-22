import type { AdWorkspace } from '@cutroom/core';
import { Check, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { plural } from '../../lib/format';
import { Button } from '../../ui';
import { goTo, pickedAngles, pickedHooks, useAd, type Step } from './state';
import css from './studio.module.css';

/** The six steps with where each stands. All of them can be opened at any time. */
function stepsOf(ad: AdWorkspace): { id: Step; label: string; state: string; done: boolean }[] {
  const { product, angles, hooks, scripts, variants } = ad;
  const [picked, test] = [pickedAngles(ad), pickedHooks(ad)];
  const beats = scripts[0]?.beats ?? [];
  const pictured = beats.filter((b) => b.assetId || b.source === 'text').length;
  return [
    { id: 'product', label: 'Product', state: product.name || 'What you sell', done: !!product.name },
    { id: 'angles', label: 'Angles', state: picked.length ? (picked.length === 1 ? picked[0]!.title : plural(picked.length, 'angle')) : angles.length ? `${angles.length} to choose from` : 'The argument', done: picked.length > 0 },
    { id: 'hooks', label: 'Hooks', state: hooks.length ? `${hooks.length} written${test.length ? `, ${test.length} for the test` : ''}` : 'The first seconds', done: test.length > 0 },
    { id: 'script', label: 'Script', state: scripts.length ? `${Math.round(beats.reduce((n, b) => n + b.seconds, 0))} s, ${plural(beats.length, 'beat')}` : 'What is said', done: scripts.length > 0 },
    { id: 'storyboard', label: 'Storyboard', state: beats.length ? `${pictured} of ${beats.length} pictured` : 'Picture and voice', done: beats.length > 0 && pictured === beats.length },
    { id: 'variants', label: 'Ads', state: variants.length ? plural(variants.length, 'ad') : 'Build and test', done: variants.length > 0 },
  ];
}

export function Path({ next }: { next?: ReactNode }) {
  const ad = useAd();
  return (
    <nav className={css.path} aria-label="Steps">
      <ol>
        {stepsOf(ad).map((s, i) => (
          <li key={s.id}>
            {i > 0 && <ChevronRight size={14} className={css.arrow} />}
            <button type="button" aria-current={s.id === ad.step ? 'step' : undefined} data-done={s.done || undefined} aria-label={s.label} onClick={() => goTo(s.id)}>
              <i>{s.done && s.id !== ad.step ? <Check size={12} strokeWidth={3} /> : i + 1}</i>
              <span><b>{s.label}</b><small title={s.state}>{s.state}</small></span>
            </button>
          </li>
        ))}
      </ol>
      <div className={css.next}>{next ?? <Button variant="primary" onClick={() => goTo('angles')}>Choose angles</Button>}</div>
    </nav>
  );
}
