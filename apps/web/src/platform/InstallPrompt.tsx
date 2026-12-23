import { useState, type ReactNode } from 'react';
import { CircleCheck, Download, EllipsisVertical, MonitorSmartphone, RefreshCw, Server, Share, Smartphone, WifiOff } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { getApiBase } from '@/lib/api.ts';
import { getPlatformInfo, type OperatingSystem } from '@/lib/platform.ts';
import { Alert, Badge, Button, Card, CardHeader, useToast } from '@/ui';
import { desktopBridge } from './desktop.ts';
import { type InstallGuide, installGuide, supportsInstallPrompt, useInstallPrompt } from './install.ts';
import { applyUpdate, checkForUpdate, useServiceWorker } from './service-worker.ts';

/**
 * The "app" card of the settings page. It always says where the member stands:
 *
 *   browser, installable        a button that opens the browser's install prompt
 *   browser, no prompt          the manual steps for that browser (iOS Safari, Safari on a Mac, a browser menu)
 *   installed (PWA)             the installed state, offline readiness, and updates
 *   desktop app                 version, where the data lives (this computer or a hosted community), connection settings
 *   iOS / Android app           the installed state and the server it talks to
 */
export default function InstallPrompt() {
  const info = getPlatformInfo();
  if (info.platform === 'electron') return <DesktopCard />;
  if (info.platform === 'capacitor') return <NativeCard os={info.os} />;
  return <WebCard os={info.os} standalone={info.platform === 'pwa'} />;
}

function hostOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function Fact({ icon: Icon, children }: { icon: typeof CircleCheck; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[0.9375rem] text-fg">
      <Icon className="mt-0.5 size-[1.125rem] shrink-0 text-muted" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

function Steps({ label, children }: { label: string; children: ReactNode[] }) {
  return (
    <ol aria-label={label} className="grid gap-3 text-[0.9375rem] text-fg">
      {children.map((step, index) => (
        <li key={index} className="flex items-start gap-3">
          <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-text">
            {index + 1}
          </span>
          <span className="min-w-0 pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  );
}

const inlineIcon = 'mx-0.5 inline size-4 align-[-0.15em] text-muted';

function ManualSteps({ guide }: { guide: InstallGuide }) {
  switch (guide) {
    case 'ios-safari':
      return (
        <Steps label="How to install on iPhone and iPad">
          {[
            <>
              Tap the Share button <Share className={inlineIcon} aria-hidden="true" /> in Safari’s toolbar.
            </>,
            <>Scroll down and choose “Add to Home Screen”.</>,
            <>Tap “Add”. {BRAND.name} now opens full screen from your Home Screen.</>,
          ]}
        </Steps>
      );
    case 'ios-browser':
      return (
        <Steps label="How to install on iPhone and iPad">
          {[
            <>
              Open your browser’s Share menu <Share className={inlineIcon} aria-hidden="true" />.
            </>,
            <>Choose “Add to Home Screen”.</>,
            <>Tap “Add”. {BRAND.name} now opens full screen from your Home Screen.</>,
          ]}
        </Steps>
      );
    case 'ios-in-app':
      return (
        <Alert tone="info" title="Open this page in Safari first">
          You are in another app’s built-in browser, which cannot install apps. Use its menu to open this page in Safari, then return to
          this screen for the steps.
        </Alert>
      );
    case 'macos-safari':
      return (
        <Steps label="How to install in Safari on a Mac">
          {[
            <>Open the File menu in Safari’s menu bar.</>,
            <>Choose “Add to Dock…”.</>,
            <>Click “Add”. {BRAND.name} now opens in its own window from the Dock.</>,
          ]}
        </Steps>
      );
    case 'browser-menu':
      return (
        <div className="grid gap-4">
          <Steps label="How to install from your browser’s menu">
            {[
              <>
                Open your browser’s menu <EllipsisVertical className={inlineIcon} aria-hidden="true" />.
              </>,
              <>Choose “Install {BRAND.name}” or “Install app”. On a phone it may be called “Add to Home screen”.</>,
            ]}
          </Steps>
          <p className="text-caption text-muted">
            No such entry? Then it is probably installed already: look for {BRAND.name} on your home screen or in your app launcher.
          </p>
        </div>
      );
    case 'unsupported':
      return (
        <Alert tone="neutral" title="This browser cannot install apps">
          Open {BRAND.name} in Chrome, Edge or Safari to install it. Everything else works here as usual.
        </Alert>
      );
  }
}

function WebCard({ os, standalone }: { os: OperatingSystem; standalone: boolean }) {
  const { state, install } = useInstallPrompt();
  const worker = useServiceWorker();
  const toast = useToast();
  const [installing, setInstalling] = useState(false);
  const [checking, setChecking] = useState(false);

  const isInstalled = standalone || state === 'installed';
  const guide = installGuide(os, navigator.userAgent, supportsInstallPrompt());

  const onInstall = async (): Promise<void> => {
    setInstalling(true);
    try {
      if (await install()) toast.success(`${BRAND.name} is installed`, 'Open it from your home screen, dock or app launcher.');
    } finally {
      setInstalling(false);
    }
  };

  const onCheck = async (): Promise<void> => {
    setChecking(true);
    try {
      const result = await checkForUpdate();
      if (result === 'current') toast.success('You have the latest version');
      else if (result === 'unavailable') toast.error('Could not check for updates', 'Check your connection and try again.');
      // 'ready' needs no toast: the update notice appears right here.
    } finally {
      setChecking(false);
    }
  };

  return (
    <Card as="section" aria-label={`${BRAND.name} app`}>
      <CardHeader
        title={isInstalled ? `${BRAND.name} is installed` : `Install ${BRAND.name}`}
        description={
          standalone
            ? 'You are using the installed app on this device.'
            : state === 'installed'
              ? 'Open it from your home screen, dock or app launcher.'
              : 'Open it from your home screen or dock, in its own window, and keep reading the lessons you have opened when you are offline.'
        }
        action={
          isInstalled ? (
            <Badge tone="success" icon={CircleCheck}>
              Installed
            </Badge>
          ) : undefined
        }
      />

      <div className="grid gap-5">
        {isInstalled ? null : state === 'available' ? (
          <div>
            <Button icon={Download} loading={installing} onClick={() => void onInstall()}>
              Install the app
            </Button>
          </div>
        ) : (
          <ManualSteps guide={guide} />
        )}

        {worker.supported ? (
          <ul className="grid gap-2.5">
            {worker.offlineReady ? (
              <Fact icon={CircleCheck}>Offline reading is on: lessons you open stay available on this device without a connection.</Fact>
            ) : (
              <Fact icon={WifiOff}>Offline reading is being set up. It is ready the next time you open {BRAND.name}.</Fact>
            )}
          </ul>
        ) : null}

        {worker.update !== 'none' ? (
          <Alert
            tone="info"
            title="A new version is ready"
            actions={
              <Button size="sm" icon={RefreshCw} loading={worker.update === 'applying'} onClick={applyUpdate}>
                Update now
              </Button>
            }
          >
            Updating reloads the app. It takes a moment.
          </Alert>
        ) : worker.supported && worker.offlineReady ? (
          <div>
            <Button variant="secondary" size="sm" icon={RefreshCw} loading={checking} onClick={() => void onCheck()}>
              Check for updates
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function DesktopCard() {
  const bridge = desktopBridge();
  const hosted = bridge?.mode === 'hosted';
  const host = hostOf(bridge?.serverUrl);
  const openSettings = bridge?.openConnectionSettings;

  return (
    <Card as="section" aria-label={`${BRAND.name} desktop app`}>
      <CardHeader
        title={`${BRAND.name} for desktop`}
        description={bridge?.version ? `Version ${bridge.version}` : 'You are using the desktop app.'}
        action={
          <Badge tone="success" icon={CircleCheck}>
            Installed
          </Badge>
        }
      />
      <div className="grid gap-5">
        <ul className="grid gap-2.5">
          {hosted ? (
            <Fact icon={Server}>Connected to {host ? <strong className="font-semibold">{host}</strong> : 'a hosted community'}. Your account and progress live on that server.</Fact>
          ) : (
            <Fact icon={MonitorSmartphone}>
              Running on this computer. The library, your account and your progress are stored locally and work without a connection.
            </Fact>
          )}
        </ul>
        {openSettings ? (
          <div>
            <Button variant="secondary" size="sm" icon={Server} onClick={() => openSettings()}>
              Connection settings
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function NativeCard({ os }: { os: OperatingSystem }) {
  const host = hostOf(getApiBase());
  const device = os === 'ios' ? 'iPhone and iPad' : os === 'android' ? 'Android' : 'mobile';
  return (
    <Card as="section" aria-label={`${BRAND.name} mobile app`}>
      <CardHeader
        title={`${BRAND.name} for ${device}`}
        description="You are using the installed app."
        action={
          <Badge tone="success" icon={CircleCheck}>
            Installed
          </Badge>
        }
      />
      <ul className="grid gap-2.5">
        <Fact icon={Smartphone}>Updates arrive through your device’s app store.</Fact>
        {host ? (
          <Fact icon={Server}>
            Connected to <strong className="font-semibold">{host}</strong>.
          </Fact>
        ) : null}
      </ul>
    </Card>
  );
}
