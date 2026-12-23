/** Messages from the system for whoever does something else while a long task runs. */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useChat } from '../ai/agent/chat';
import { useOutside } from '../ai/agent/outside';
import { usePriceQuestion } from '../ai/generate';
import { showError, toast, useApp } from '../state/app';
import { useProject } from '../state/project';
import { openLeft } from '../state/view';
import { copilotNews, endedSince, isActive, isLong, LONG, newsOf, priceNews, type News } from './news';

interface Telling {
  on: boolean;
  /** Whether messages are wanted is asked only once. */
  asked: boolean;
}
export const useTelling = create<Telling>()(persist((): Telling => ({ on: true, asked: false }), { name: 'cutroom.notify', version: 1 }));

export type Permission = NotificationPermission | 'missing';
const permission = (): Permission => ('Notification' in window ? Notification.permission : 'missing');

/** Follows what the person changes in the settings of the browser. */
export function usePermission(): Permission {
  const [now, setNow] = useState(permission);
  useEffect(() => {
    const read = () => setNow(permission());
    let status: PermissionStatus | null = null;
    // Not every browser answers for messages. Then it is read again when the person comes back to the page.
    void navigator.permissions?.query({ name: 'notifications' }).then((found) => {
      status = found;
      found.addEventListener('change', read);
    }, () => {});
    window.addEventListener('focus', read);
    return () => {
      status?.removeEventListener('change', read);
      window.removeEventListener('focus', read);
    };
  }, []);
  return now;
}

/** Has to be called from a click: otherwise browsers do not show their question. */
export async function allowMessages(): Promise<void> {
  useTelling.setState({ on: true, asked: true });
  if (permission() === 'default') await Notification.requestPermission();
  if (permission() === 'denied') toast('The browser does not let this page show messages.', { detail: 'Allow them with the icon beside the address. The switch is in Settings, This computer.' });
}

/** The page is behind something else, or another program has the keyboard. */
const away = (): boolean => document.visibilityState === 'hidden' || !document.hasFocus();
/** Whoever looks at the page sees it there. */
const wanted = (): boolean => away() && permission() === 'granted' && useTelling.getState().on;

function show({ kind, title, body, tag }: News): void {
  try {
    const message = new Notification(title, { body, tag });
    message.onclick = () => {
      window.focus();
      message.close();
      if (kind === 'export' || kind === 'page') void import('../export/queue').then((m) => m.showFiles(), showError);
      else if (kind === 'generate' || kind === 'split') openLeft('media');
    };
  } catch {
    // Some browsers have the name and not the thing. The message inside the page is still there.
  }
}

function ask(): void {
  useTelling.setState({ asked: true });
  toast('This takes a moment.', { life: 20_000, detail: 'Your system can show a message when it is done, so that you can do something else meanwhile.', action: { label: 'Tell me when it is done', run: () => void allowMessages().catch(showError) } });
}

/** Watches the tasks of the open project. */
export function useSystemNews(): void {
  const id = useProject((p) => p.id);
  const name = useProject((p) => p.name);
  useEffect(() => {
    const mine = () => Object.values(useApp.getState().jobs).filter((job) => job.projectId === id);
    let waiting: ReturnType<typeof endedSince> = [];
    const off = useApp.subscribe(({ jobs }, { jobs: before }) => {
      if (jobs === before) return;
      const now = mine();
      const ended = endedSince(before, now);
      if (!wanted()) {
        waiting = [];
        return;
      }
      const { tell, wait } = newsOf([...waiting, ...ended], now, name);
      waiting = wait;
      tell.forEach(show);
    });
    const wondering = setInterval(() => {
      const { on, asked } = useTelling.getState();
      if (asked || !on || permission() !== 'default') clearInterval(wondering);
      else if (!away() && mine().some((job) => isLong(job) && isActive(job) && Date.now() - job.createdAt > LONG)) ask();
    }, 2000);
    return () => {
      off();
      clearInterval(wondering);
    };
  }, [id, name]);
}

/** Watches the copilot and other assistants: they wait for answers, and may be done while the person does something else. */
export function useAssistantNews(): void {
  useEffect(() => {
    let began = 0;
    const say = (news: News | null) => void (news && wanted() && show(news));
    const offs = [
      useChat.subscribe((now, before) => {
        if (now.busy && !before.busy) began = Date.now();
        say(copilotNews(before, now, Date.now() - began));
      }),
      useOutside.subscribe(({ question, client }, before) => {
        if (question && question !== before.question) say(priceNews(client, question.title, question.lines));
      }),
      usePriceQuestion.subscribe(({ question }, before) => {
        if (question && question !== before.question) say(priceNews('A price', question.title, question.lines));
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);
}
