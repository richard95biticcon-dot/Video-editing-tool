import { PanelRightClose, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Copilot } from '../ai/Copilot';
import { watchLevels } from '../ai/levels';
import { watchSongs } from '../ai/rhythm';
import { startFilms } from '../films/maker';
import { listen } from '../lib/shortcuts';
import { isPinch } from '../lib/wheel';
import { ErrorBoundary } from '../shell/ErrorBoundary';
import { setView, useView } from '../state/view';
import { IconButton, Splitter, Tip } from '../ui';
import css from './editor.module.css';
import { watchFirstShot } from './firstShot';
import { EDITOR_HANDS } from './hands';
import { Inspector } from './inspector/Inspector';
import { PANELS } from './panels';
import { Preview } from './preview/Preview';
import { EDITOR_SHORTCUTS } from './shortcuts';
import { ClipList } from './timeline/ClipList';
import { Timeline } from './timeline/Timeline';

const RAIL = 60;
/** What one panel needs in it with its name, and the room above and below all of them. */
const NAMED = 43;
const ENDS = 14;
/** What stays of the right panel while it is closed. */
const STRIP = 44;
/** The picture never gets narrower or lower than this, whatever the panels want. */
const PREVIEW = { width: 380, height: 220 };

export function Editor() {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1440, height: 850 });
  const { leftTab, leftOpen, leftWidth, rightTab, rightOpen, rightWidth, timelineHeight, clipList, clipListWidth, notes } = useView();
  useEffect(() => listen(EDITOR_SHORTCUTS, EDITOR_HANDS), []);
  // A pinch brings the timeline or the picture closer. Beside those it would enlarge the whole page, with half of the editor out of sight.
  useEffect(() => {
    const element = root.current!;
    const hold = (event: WheelEvent) => isPinch(event) && event.preventDefault();
    element.addEventListener('wheel', hold, { passive: false });
    return () => element.removeEventListener('wheel', hold);
  }, []);
  useEffect(startFilms, []);
  useEffect(watchFirstShot, []);
  useEffect(watchLevels, []);
  useEffect(watchSongs, []);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);

  // Notes stand beside the picture, which stays large enough to see what they are about.
  const free = size.width - RAIL - PREVIEW.width - (notes ? 170 : 0);
  const right = rightOpen ? Math.max(280, Math.min(rightWidth, free - (leftOpen ? 260 : 0))) : STRIP;
  const left = Math.max(240, Math.min(leftWidth, free - right));
  const timeline = Math.max(140, Math.min(timelineHeight, size.height - PREVIEW.height));
  const list = Math.max(220, Math.min(clipListWidth, size.width / 2));
  const panel = PANELS.find((p) => p.id === leftTab)!;
  // In a low window the names go, so that every panel can still be seen.
  const bare = size.height - timeline < PANELS.length * NAMED + ENDS;

  return (
    <div className={css.editor} ref={root}>
      <div className={css.top}>
        <nav className={css.rail} style={{ width: RAIL }} data-bare={bare || undefined} aria-label="Panels">
          {PANELS.map(({ id, label, icon: Icon, ai }) => {
            const button = (
              <button key={id} type="button" data-ai={ai} aria-label={label} aria-pressed={leftOpen && leftTab === id} onClick={() => setView(leftOpen && leftTab === id ? { leftOpen: false } : { leftTab: id, leftOpen: true })}>
                <Icon size={18} strokeWidth={1.8} />
                {!bare && label}
              </button>
            );
            return bare ? <Tip key={id} label={label} side="right">{button}</Tip> : button;
          })}
        </nav>
        {leftOpen && (
          <>
            <aside className={css.panel} style={{ width: left }} aria-label={panel.label}>
              <ErrorBoundary key={panel.id} small>
                <panel.component />
              </ErrorBoundary>
            </aside>
            <Splitter axis="x" label="Width of the left panel" value={left} min={240} max={Math.max(240, free - right)} onChange={(leftWidth) => setView({ leftWidth })} onReset={() => setView({ leftWidth: 340 })} />
          </>
        )}
        <main className={css.centre}>
          <Preview />
        </main>
        {rightOpen ? (
          <>
            <Splitter axis="x" flip label="Width of the right panel" value={right} min={280} max={Math.max(280, free - (leftOpen ? 240 : 0))} onChange={(rightWidth) => setView({ rightWidth })} onReset={() => setView({ rightWidth: 330 })} />
            <aside className={css.right} style={{ width: right }}>
              <div className={css.tabs} role="tablist">
                <button type="button" role="tab" aria-selected={rightTab === 'inspector'} onClick={() => setView({ rightTab: 'inspector' })}><SlidersHorizontal size={13} /> Inspector</button>
                <button type="button" role="tab" data-ai aria-selected={rightTab === 'copilot'} onClick={() => setView({ rightTab: 'copilot' })}><Sparkles size={13} /> Copilot</button>
                <IconButton size="sm" label="Close this panel" icon={<PanelRightClose size={14} />} onClick={() => setView({ rightOpen: false })} />
              </div>
              <div className={css.panel} role="tabpanel">
                <ErrorBoundary key={rightTab} small>{rightTab === 'copilot' ? <Copilot /> : <Inspector />}</ErrorBoundary>
              </div>
            </aside>
          </>
        ) : (
          <aside className={css.strip} style={{ width: STRIP }} aria-label="The right panel is closed">
            <IconButton label="Open the inspector" side="left" icon={<SlidersHorizontal size={16} />} onClick={() => setView({ rightTab: 'inspector' })} />
            <IconButton label="Open the copilot" side="left" icon={<Sparkles size={16} />} onClick={() => setView({ rightTab: 'copilot' })} />
          </aside>
        )}
      </div>
      <Splitter axis="y" flip label="Height of the timeline" value={timeline} min={140} max={Math.max(140, size.height - PREVIEW.height)} onChange={(timelineHeight) => setView({ timelineHeight })} onReset={() => setView({ timelineHeight: 340 })} />
      <div className={css.bottom} style={{ height: timeline }}>
        {clipList && (
          <>
            <aside className={css.panel} style={{ width: list }} aria-label="List of clips">
              <ErrorBoundary small><ClipList /></ErrorBoundary>
            </aside>
            <Splitter axis="x" label="Width of the list of clips" value={list} min={220} max={Math.max(220, size.width / 2)} onChange={(clipListWidth) => setView({ clipListWidth })} onReset={() => setView({ clipListWidth: 300 })} />
          </>
        )}
        <div className={css.line}><ErrorBoundary small><Timeline /></ErrorBoundary></div>
      </div>
    </div>
  );
}
