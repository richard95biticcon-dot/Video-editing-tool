import { totalSeconds, type AdWorkspace, type ScriptBeat } from '@cutroom/core';
import { Check, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { ClaudeButton } from '../../kit';
import { plural } from '../../lib/format';
import { Button, Segmented, Tip } from '../../ui';
import { fitAngles } from './craft/angles';
import { findPictures, hooksPrice, scriptPrice, writeMoreHooks, writeNewScript } from './flow';
import { factsFor, goTo, openScript, pickedAngles, pickedHooks, setOpen, useAd, useClaude, useDoing, useOpen, type Step } from './state';
import { useTimes } from './steps/ScriptPanel';
import css from './studio.module.css';

/** The six steps with where each stands. All of them can be opened at any time. */
function stepsOf(ad: AdWorkspace, beats: ScriptBeat[], seconds: number): { id: Step; label: string; state: string; done: boolean }[] {
  const { product, angles, hooks, scripts, variants } = ad;
  const [picked, test] = [pickedAngles(ad), pickedHooks(ad)];
  // The hooks of the test take the place of the first beat.
  const cards = [...test, ...beats.slice(test.length ? 1 : 0)];
  const pictured = cards.filter((c) => c.assetId || ('source' in c && c.source === 'text')).length;
  return [
    { id: 'product', label: 'Product', state: product.name || 'What you sell', done: !!product.name },
    { id: 'angles', label: 'Angles', state: picked.length ? (picked.length === 1 ? picked[0]!.title : plural(picked.length, 'angle')) : angles.length ? `${angles.length} to choose from` : 'The argument', done: picked.length > 0 },
    { id: 'hooks', label: 'Hooks', state: hooks.length ? `${test.length} of ${hooks.length} for the test` : 'The first seconds', done: test.length > 0 },
    { id: 'script', label: 'Script', state: scripts.length ? `${Math.round(seconds)} s, ${plural(beats.length, 'beat')}` : 'What is said', done: scripts.length > 0 },
    { id: 'storyboard', label: 'Storyboard', state: beats.length ? `${pictured} of ${cards.length} pictured` : 'Picture and voice', done: beats.length > 0 && pictured === cards.length },
    { id: 'variants', label: 'Ads', state: variants.length ? `${variants.length} built` : 'Build and test', done: variants.length > 0 },
  ];
}

export function Path() {
  const ad = useAd();
  const script = openScript(ad, useOpen((s) => s.scriptId));
  const seconds = totalSeconds(useTimes(script));
  return (
    <nav className={css.path} aria-label="Steps">
      <ol>
        {stepsOf(ad, script?.beats ?? [], seconds).map((s, i) => (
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
  const working = !!useDoing((s) => s.hooks ?? s.script ?? s.storyboard);
  const facts = factsFor(ad);
  const best = useMemo(() => fitAngles(facts, ad.product)[0], [facts, ad.product]);
  const view = useOpen((s) => s.view);
  const claude = useClaude();
  /** `cost`: what Claude writes when it is pressed has to be paid. */
  const next = (label: string, press: () => void, tip: string, { disabled = false, cost }: { disabled?: boolean; cost?: () => number } = {}) => {
    const button = { variant: 'primary', busy: working, disabled, onClick: press } as const;
    return <Tip label={tip}><span>{cost && claude ? <ClaudeButton {...button} title={undefined} cost={cost}>{label}</ClaudeButton> : <Button {...button}>{label}</Button>}</span></Tip>;
  };
  switch (ad.step) {
    case 'product':
      return next('Choose angles', () => goTo('angles'), ad.product.name ? 'What the ads could argue, sorted by the proof you have' : 'Works without a product too, only less precisely');
    case 'angles':
      return next(ad.hooks.length ? 'On to the hooks' : 'Write hooks', () => {
        goTo('hooks');
        if (!ad.hooks.length) void writeMoreHooks();
      }, !pickedAngles(ad).length && best?.ready ? `Starts with "${best.pattern.name}", because none is picked` : ad.hooks.length ? 'To the hooks' : 'Eight for every picked angle', ad.hooks.length ? {} : { cost: hooksPrice });
    case 'hooks':
      return next(ad.scripts.length ? 'On to the script' : 'Write the script', () => {
        goTo('script');
        if (!ad.scripts.length) void writeNewScript();
      }, ad.scripts.length ? 'To the script' : 'One script that works behind every hook of the test', { disabled: !ad.hooks.length, ...(ad.scripts.length ? {} : { cost: scriptPrice }) });
    case 'script':
      return next(ad.scripts.length ? 'On to the storyboard' : 'Write the script', () => {
        if (!ad.scripts.length) return void writeNewScript();
        goTo('storyboard');
        void findPictures();
      }, ad.scripts.length ? 'Finds a picture for every beat in what you have' : 'With the structure that suits your angle best', ad.scripts.length ? {} : { cost: scriptPrice });
    case 'storyboard':
      return next('Plan the ads', () => goTo('variants'), 'Choose which hooks and shapes to build', { disabled: !ad.scripts.length });
    case 'variants':
      return ad.variants.length > 0 && <Segmented label="Show" value={view} onChange={(v) => setOpen({ view: v })} options={[{ value: 'ads', label: 'Ads' }, { value: 'results', label: 'Results' }]} />;
  }
}
