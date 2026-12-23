/** The steps of a macro in words. */
import { stepWords, type Asset, type SavedStep } from '@cutroom/core';
import css from './macros.module.css';

export const filesById = (assets: readonly Asset[]): Record<string, Asset> => Object.fromEntries(assets.map((a) => [a.id, a]));

export function Steps({ steps, assets }: { steps: readonly SavedStep[]; assets: readonly Asset[] }) {
  const files = filesById(assets);
  return (
    <ol className={css.steps}>
      {steps.map((step, i) => {
        const { title, detail } = stepWords(step, files);
        return <li key={i} title={detail || undefined}><b>{title}</b>{detail && <small>{detail}</small>}</li>;
      })}
    </ol>
  );
}

/** The same in one line. */
export const stepsInLine = (steps: readonly SavedStep[], assets: readonly Asset[]): string =>
  steps.map((step) => stepWords(step, filesById(assets))).map(({ title, detail }) => (detail ? `${title} (${detail})` : title)).join(', ');
