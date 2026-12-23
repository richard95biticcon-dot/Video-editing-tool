/**
 * What was typed, read or proposed while a project was open, without being part of it. It goes when another project is opened or the project
 * gets another client: what is on the screen for one client, or sent to Claude for them, never holds anything of another.
 */
import type { StoreApi } from 'zustand';
import { useProjectStore } from './project';

/** Changes with the project and with whom it is for. */
export function placeNow(): string {
  const { project, client } = useProjectStore.getState();
  return project ? `${project.id} ${client?.id ?? ''}` : '';
}

const resets = new Set<() => void>();
let place = placeNow();
useProjectStore.subscribe(() => {
  if (placeNow() === place) return;
  place = placeNow();
  for (const reset of resets) reset();
});

export const onOtherPlace = (reset: () => void): void => void resets.add(reset);

/** Without names the whole store starts again, else only these parts of it. */
export function perProject<T>(store: Pick<StoreApi<T>, 'getInitialState' | 'setState'>, ...fields: (keyof T)[]): void {
  onOtherPlace(() => {
    const first = store.getInitialState();
    if (fields.length) store.setState(Object.fromEntries(fields.map((field) => [field, first[field]])) as Partial<T>);
    else store.setState(first, true);
  });
}
