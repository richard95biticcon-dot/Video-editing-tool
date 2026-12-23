import { Download, Share } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { getPlatformInfo } from '@/lib/platform.ts';
import { Button, Card, CardHeader, useToast } from '@/ui';
import { useInstallPrompt } from './install.ts';

/**
 * Offers to install the app where that is possible: the browser's own prompt on Chromium,
 * the "Add to Home Screen" steps on iOS Safari. Renders nothing inside an installed app or native shell.
 */
export default function InstallPrompt() {
  const { state, install } = useInstallPrompt();
  const toast = useToast();
  const info = getPlatformInfo();

  if (info.isStandalone || state === 'installed') return null;

  if (state === 'available') {
    return (
      <Card>
        <CardHeader title={`Install ${BRAND.name}`} description="Open it from your home screen or dock, in its own window, without the browser bars." />
        <Button
          icon={Download}
          onClick={() =>
            void install().then((accepted) => {
              if (accepted) toast.success(`${BRAND.name} is installed`);
            })
          }
        >
          Install the app
        </Button>
      </Card>
    );
  }

  if (info.os === 'ios') {
    return (
      <Card>
        <CardHeader title={`Add ${BRAND.name} to your Home Screen`} description="It opens full screen, like any other app." />
        <ol className="grid gap-2 text-[0.9375rem] text-fg">
          <li className="flex items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-text">1</span>
            Tap the Share button <Share className="size-4 text-muted" aria-hidden="true" /> in Safari.
          </li>
          <li className="flex items-center gap-2">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-text">2</span>
            Choose “Add to Home Screen”.
          </li>
        </ol>
      </Card>
    );
  }

  return null;
}
