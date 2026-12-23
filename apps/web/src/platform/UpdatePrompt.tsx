import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RefreshCw, X } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { Button, IconButton } from '@/ui';
import { applyUpdate, useServiceWorker } from './service-worker.ts';

/**
 * "A new version is ready": shown once the service worker has downloaded an update.
 * It sits above the bottom tab bar on phones and in the corner on large screens, announces itself to screen
 * readers without stealing focus, and can be put off ("Later" keeps the current version until the next start,
 * when the update is applied automatically). The settings page offers the same update at any time.
 */
export function UpdatePrompt() {
  const { update } = useServiceWorker();
  const [dismissed, setDismissed] = useState(false);

  if (update === 'none' || (dismissed && update !== 'applying')) return null;
  const applying = update === 'applying';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center px-3 pb-[calc(var(--shell-bottom,0px)+var(--safe-bottom)+0.75rem)] sm:justify-start sm:px-6 lg:pb-6">
      <section
        role="status"
        aria-live="polite"
        aria-label="App update"
        className="pointer-events-auto flex w-full max-w-md animate-rise-in items-start gap-3 rounded-xl border border-line bg-raised p-4 pr-2.5 text-fg shadow-lg"
      >
        <span aria-hidden="true" className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text">
          <RefreshCw className="size-[1.125rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">A new version of {BRAND.name} is ready</p>
          <p className="mt-0.5 text-caption text-muted">
            {applying ? 'Updating…' : 'Update now to get the latest improvements. The app reloads once.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" loading={applying} onClick={applyUpdate}>
              Update now
            </Button>
            {applying ? null : (
              <Button size="sm" variant="ghost" onClick={() => setDismissed(true)}>
                Later
              </Button>
            )}
          </div>
        </div>
        {applying ? null : <IconButton icon={X} label="Dismiss update notice" size="sm" onClick={() => setDismissed(true)} />}
      </section>
    </div>
  );
}

let mounted = false;

/**
 * Renders the prompt in its own React root next to the app. The platform layer starts before the app does and
 * is not part of its component tree, so the notice also survives an error screen in the app itself.
 */
export function mountUpdatePrompt(): void {
  if (mounted) return;
  mounted = true;
  const container = document.createElement('div');
  container.id = 'platform-update';
  document.body.append(container);
  createRoot(container).render(<UpdatePrompt />);
}
