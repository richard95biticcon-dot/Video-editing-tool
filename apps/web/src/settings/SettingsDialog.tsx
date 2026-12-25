/** Keys, models, spending and everything about this computer. Opened with `openSettings` from anywhere in the app. */
import { online } from '../lib/place';
import { Bot, Coins, Keyboard as KeyboardIcon, KeyRound, Settings2, Sparkles } from 'lucide-react';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { loadSettings, useApp, type SettingsPage } from '../state/app';
import { Button, Empty } from '../ui';
import { Assistants } from './Assistants';
import { General } from './General';
import { Keyboard } from './Keyboard';
import { Keys } from './Keys';
import { Models } from './Models';
import { PagedDialog } from './PagedDialog';
import { Spending } from './Spending';

export type PageProps = { go: (page: SettingsPage) => void };

const PAGES: { id: SettingsPage; name: string; icon: ReactNode; Body: ComponentType<PageProps>; /** Works without the server. */ alone?: true }[] = [
  { id: 'keys', name: 'API keys', icon: <KeyRound size={14} />, Body: Keys },
  { id: 'models', name: 'Models', icon: <Sparkles size={14} />, Body: Models },
  { id: 'spend', name: 'Spending', icon: <Coins size={14} />, Body: Spending },
  { id: 'shortcuts', name: 'Keyboard', icon: <KeyboardIcon size={14} />, Body: Keyboard, alone: true },
  // They run on the computer of the person, and reach only a copy that runs there too.
  ...(online ? [] : [{ id: 'assistants' as const, name: 'Other assistants', icon: <Bot size={14} />, Body: Assistants }]),
  { id: 'general', name: online ? 'Your Cutroom' : 'This computer', icon: <Settings2 size={14} />, Body: General },
];

export function SettingsDialog() {
  const asked = useApp((s) => s.settingsOpen);
  const loaded = useApp((s) => s.settings !== null);
  const [page, setPage] = useState<SettingsPage>(asked || 'keys');
  // Asked for again while it is open, for example by a message that wants a key.
  useEffect(() => {
    if (asked) setPage(asked);
  }, [asked]);
  const { Body, alone } = PAGES.find((p) => p.id === page)!;
  return (
    <PagedDialog title="Settings" width={880} page={page} onClose={() => useApp.setState({ settingsOpen: false })} list={
      <div>{PAGES.map(({ id, name, icon }) => <button key={id} type="button" aria-current={id === page || undefined} onClick={() => setPage(id)}>{icon}{name}</button>)}</div>
    }>
      {loaded || alone ? <Body go={setPage} /> : (
        <Empty title="The settings are not here yet" actions={<Button onClick={() => void loadSettings()}>Try again</Button>}>{online ? 'Check your internet connection.' : 'They come from the local server. Check that the window running the app is still open.'}</Empty>
      )}
    </PagedDialog>
  );
}
