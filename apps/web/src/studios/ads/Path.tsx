import type { AdWorkspace } from '@cutroom/core';
import { Check, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { plural } from '../../lib/format';
import { Button, Tip } from '../../ui';
import { fitAngles } from './craft/angles';
import { writeMoreHooks } from './flow';
import { factsFor, goTo, pickedAngles, pickedHooks, useAd, useDoing, type Step } from './state';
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
    { id: 'hooks', label: 'Hooks', state: hooks.length ? `${test.length} of ${hooks.length} for the test` : 'The first seconds', done: test.length > 0 },
    { id: 'script', label: 'Script', state: scripts.length ? `${Math.round(beats.reduce((n, b) => n + b.seconds, 0))} s, ${plural(beats.length, 'beat')}` : 'What is said', done: scripts.length > 0 },
    { id: 'storyboard', label: 'Storyboard', state: beats.length ? `${pictured} of ${beats.length} pictured` : 'Picture and voice', done: beats.length > 0 && pictured === beats.length },
    { id: 'variants', label: 'Ads', state: variants.length ? `${variants.length} built` : 'Build and test', done: variants.length > 0 },
  ];
}

export function Path() {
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
      <div className={css.next}><Next ad={ad} /></div>
    </nav>
  );
}

/** One button that always does the next sensible thing. */
function Next({ ad }: { ad: AdWorkspace }) {
  const working = useDoing((s) => s.hooks ?? s.script ?? s.storyboard);
  const facts = factsFor(ad);
  const best = useMemo(() => fitAngles(facts, ad.product)[0], [facts, ad.product]);
  switch (ad.step) {
    case 'product':
      return <Button variant="primary" onClick={() => goTo('angles')}>Choose angles</Button>;
    case 'angles': {
      const none = !pickedAngles(ad).length;
      const press = () => {
        goTo('hooks');
        if (!ad.hooks.length) void writeMoreHooks();
      };
      return <Tip label={none && best?.ready ? `Starts with "${best.pattern.name}", because none is picked` : ad.hooks.length ? 'To the hooks' : 'Eight for every picked angle'}><Button variant="primary" busy={!!working} onClick={press}>{ad.hooks.length ? 'On to the hooks' : 'Write hooks'}</Button></Tip>;
    }
    default:
      return null;
  }
}
