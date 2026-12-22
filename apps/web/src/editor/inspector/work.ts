/** Work that takes a while and is started by a button in the inspector. It outlives the panel, so its button stays busy when somebody comes back to it. */
import { create } from 'zustand';
import { showError } from '../../state/app';

/** Which work is going on, by its name. */
const useBusy = create<Record<string, boolean>>(() => ({}));

export function useWork(id: string): [busy: boolean, start: (work: () => Promise<unknown>) => void] {
  const busy = useBusy((s) => s[id] ?? false);
  return [busy, (work) => {
    useBusy.setState({ [id]: true });
    work().catch(showError).finally(() => useBusy.setState({ [id]: false }));
  }];
}
