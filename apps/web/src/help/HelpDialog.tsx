/** How to use the app: the guide, chapter by chapter, and all keys. Opened with `openHelp` from anywhere. */
import { BookOpen, Keyboard } from 'lucide-react';
import { Words } from '../ai/chat/Words';
import { useRoute } from '../lib/router';
import { PagedDialog } from '../settings/PagedDialog';
import { chapterFor, GUIDE } from './guide';
import { Keys } from './Keys';
import css from './help.module.css';
import { closeHelp, HERE, KEYS, openHelp, useHelp } from './store';

export function HelpDialog() {
  const asked = useHelp((s) => s.page);
  const route = useRoute();
  const page = asked === HERE ? chapterFor(route.page === 'project' ? route.mode : undefined) : asked;
  const chapter = GUIDE.find((c) => c.title === page);
  const entry = (id: string, name: string, icon: typeof BookOpen) => {
    const Icon = icon;
    return <button key={id} type="button" aria-current={id === page || undefined} onClick={() => openHelp(id)}><Icon size={14} />{name}</button>;
  };
  return (
    <PagedDialog title="How to use it" width={980} page={page ?? ''} onClose={closeHelp} list={
      <>
        <div>{GUIDE.map(({ title }) => entry(title, title.split(':')[0]!, BookOpen))}</div>
        <div>{entry(KEYS, 'All keys', Keyboard)}</div>
      </>
    }>
      {chapter ? <article className={css.chapter}><h3>{chapter.title}</h3><Words text={chapter.text} large /></article> : <Keys />}
    </PagedDialog>
  );
}
