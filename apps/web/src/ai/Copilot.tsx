import { ArrowDown, KeyRound, MessageSquarePlus, Sparkles, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useDrop } from '../kit';
import { cx, money } from '../lib/format';
import { useRoute } from '../lib/router';
import { openSettings, useApp } from '../state/app';
import { useProject } from '../state/project';
import { setView } from '../state/view';
import { Button, Empty, IconButton, Spinner, Tip } from '../ui';
import { newChat, send, useChat } from './agent/chat';
import css from './chat/chat.module.css';
import { Composer } from './chat/Composer';
import { grouped, ItemView, Steps } from './chat/Items';
import { starters } from './chat/starters';
import { attach, fill } from './chat/text';

/** The conversation beside the work. In the studios it is a panel of its own; in the editor, a tab. */
export function Copilot() {
  const route = useRoute();
  const alone = route.page === 'project' && route.mode !== 'edit';
  const started = useChat((s) => s.items.length > 0);
  const topic = useChat((s) => s.items.find((item) => item.type === 'person')?.text);
  const cost = useChat((s) => s.cost);
  const ready = useApp((s) => s.settings?.providers.some((p) => p.id === 'anthropic' && p.hasKey));
  const { over, target } = useDrop({ kinds: ['video', 'image', 'audio', 'document'], onAssets: attach });
  return (
    <div className={cx(css.copilot, over && css.over)} {...target}>
      {(alone || started) && (
        <header>
          {alone && <h2><Sparkles size={13} /> Copilot</h2>}
          <span title={topic}>{topic}</span>
          {cost > 0 && <Tip label="What this chat has cost so far"><b>{money(cost)}</b></Tip>}
          {started && <IconButton label="New chat" size="sm" icon={<MessageSquarePlus size={15} />} onClick={newChat} />}
          {alone && <IconButton label="Close" size="sm" icon={<X size={15} />} onClick={() => setView({ copilotOpen: false })} />}
        </header>
      )}
      {started ? <Conversation /> : <Welcome ready={ready} />}
      {(ready || started) && <Composer />}
    </div>
  );
}

function Welcome({ ready }: { ready: boolean | undefined }) {
  const project = useProject((p) => p);
  if (ready === undefined) return <div className={css.welcome} />;
  if (!ready) {
    return (
      <div className={css.welcome}>
        <Empty icon={<Sparkles size={26} />} title="The copilot works with Claude" actions={<Button variant="primary" icon={<KeyRound size={14} />} onClick={() => openSettings('keys')}>Connect Claude</Button>}>
          Connect your Claude account once, and it can do everything on this timeline that you can do by hand: cut, caption, reframe, write, and make new footage. You pay Anthropic for what you use.
        </Empty>
      </div>
    );
  }
  return (
    <div className={css.welcome}>
      <Sparkles size={26} />
      <h3>Say what you want. I'll do it on the timeline.</h3>
      <p>Everything I change is one undo step, and you can take over whenever you like.</p>
      {starters(project).map(({ label, text, send: now }) => <button key={label} type="button" onClick={() => (now ? send(text) : fill(text))}>{label}{!now && '…'}</button>)}
    </div>
  );
}

/** Follows the newest words, unless the person has scrolled up to read. */
function Conversation() {
  const items = useChat((s) => s.items);
  const busy = useChat((s) => s.busy);
  const doing = useChat((s) => s.doing);
  const frame = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [follows, setFollows] = useState(true);
  const following = useRef(true);
  const top = useRef(0);
  const follow = (on: boolean) => {
    following.current = on;
    setFollows(on);
  };
  const toEnd = () => frame.current?.scrollTo({ top: frame.current.scrollHeight });
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => following.current && toEnd());
    observer.observe(list.current!);
    observer.observe(frame.current!);
    toEnd();
    return () => observer.disconnect();
  }, []);
  const asked = items.findLast((item) => item.type === 'person')?.id;
  useLayoutEffect(() => {
    follow(true);
    toEnd();
  }, [asked]);

  return (
    <div className={css.frame}>
      <div
        ref={frame} className={css.scroll} role="log" aria-label="Conversation with the copilot" tabIndex={0}
        onScroll={({ currentTarget: el }) => {
          // New words push the end away as well, so only moving up counts as leaving it.
          const up = el.scrollTop < top.current - 1;
          top.current = el.scrollTop;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) follow(true);
          else if (up) follow(false);
        }}
      >
        <div ref={list} className={css.list}>
          {grouped(items).map((item) => (Array.isArray(item) ? <Steps key={item[0]!.id} steps={item} /> : item.type === 'step' ? null : <ItemView key={item.id} item={item} last={item === items.at(-1)} />))}
          {busy && doing && <p className={css.doing}><Spinner size={12} /> {doing}</p>}
        </div>
      </div>
      {!follows && <IconButton label="To the newest" className={css.toEnd} variant="secondary" icon={<ArrowDown size={14} />} onClick={() => { follow(true); toEnd(); }} />}
    </div>
  );
}
