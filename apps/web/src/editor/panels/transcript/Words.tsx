import { AudioLines, LocateFixed, Lock } from 'lucide-react';
import {
  Fragment, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref,
} from 'react';
import { cx, plural } from '../../../lib/format';
import { dragPointer } from '../../../lib/pointer';
import { useProjectStore } from '../../../state/project';
import { Button, Input, TextArea, Toggle } from '../../../ui';
import { saveFix } from './fixes';
import { paragraphOf, rangesOf, rectsOf, wordNear } from './geometry';
import { Marker, MARKS, type Mark } from './highlight';
import { isRun, layOut, looksLikeName, nextSentence, placeText, sameElsewhere, textOf, wordAt, type Paragraph, type Pause, type Run, type SpokenWord, type Span } from './text';
import css from './words.module.css';

/** Where the voice is, in the same seconds as the words. */
export interface Clock {
  now: () => number;
  playing: () => boolean;
  subscribe: (listener: () => void) => () => void;
}

export interface WordsHandle {
  /** Scrolls a word into view. */
  reveal: (position: number) => void;
  focus: () => void;
  /** Opens the box in which these words can be written in another way. With `more` it is ready for words that are missing after them. */
  correct: (span: Span, more?: boolean) => void;
}

export interface WordsProps {
  words: SpokenWord[];
  label: string;
  clock: Clock;
  selection: Span | null;
  onSelect: (span: Span | null) => void;
  /** A word was clicked, or reached with the arrow keys. */
  onWord: (position: number) => void;
  onDelete?: (span: Span) => void;
  marks?: Partial<Record<Mark, Span[]>>;
  /** Pauses at least this long are shown, in seconds. */
  minPause?: number;
  /** Positions of the words after which a pause is meant. */
  meant?: ReadonlySet<number>;
  /** Makes pauses clickable. `chip` is what shows the pause in the text. */
  onPause?: (pause: Pause, chip: Element) => void;
  /** Something was clicked with the right button, before the menu opens: a pause, or null for words. */
  onRight?: (pause: Pause | null) => void;
  /** Colours for the names of speakers, and what a click on a name does. `position` is the first word of the paragraph. */
  names?: { colors: ReadonlyMap<string, string>; onOpen: (position: number, name: HTMLElement) => void };
  /** Draggable ends of a stretch of words. */
  grips?: { span: Span; onMove: (edge: 'start' | 'end', position: number) => void; onDone: () => void } | undefined;
  className?: string;
  ref?: Ref<WordsHandle>;
}

const ordered = (a: number, b: number): Span => ({ from: Math.min(a, b), to: Math.max(a, b) });
/** Pixels that the box for one word is wide. A line of text gets all the room there is. */
const BOX = 236;
const isLong = ({ from, to }: Span, more: boolean): boolean => more || to > from + 1;

export function Words({ words, label, clock, selection, onSelect, onWord, onDelete, marks, minPause = 0.8, meant, onPause, onRight, names, grips, className, ref }: WordsProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const startGrip = useRef<HTMLButtonElement>(null);
  const endGrip = useRef<HTMLButtonElement>(null);
  const transcripts = useProjectStore((s) => s.transcripts);
  const paragraphs = useMemo(() => layOut(words, transcripts, minPause, meant), [words, transcripts, minPause, meant]);
  const [fixing, setFixing] = useState<{ span: Span; more: boolean; x: number; y: number } | null>(null);
  const [away, setAway] = useState(false);
  const live = useRef({ words, paragraphs, selection, away });
  live.current = { words, paragraphs, selection, away };
  /** The fixed end of a selection that is being extended, and where the arrow keys go on from. */
  const anchor = useRef(0);
  const head = useRef(0);
  const fixer = useRef<(span: Span, more?: boolean) => void>(() => undefined);
  const [marker] = useState(() => new Marker());
  useEffect(() => () => marker.clear(), [marker]);

  // ---- Marks

  const mark = useCallback((name: Mark, spans: Span[]) => marker.set(name, sheet.current ? rangesOf(sheet.current, live.current.paragraphs, spans) : []), [marker]);
  useLayoutEffect(() => {
    for (const name of MARKS) mark(name, marks?.[name] ?? []);
  }, [mark, marks, paragraphs]);
  useLayoutEffect(() => mark('selected', selection ? [selection] : []), [mark, selection, paragraphs]);

  // ---- Scrolling

  const reveal = useCallback((position: number, smooth = false) => {
    const box = scroller.current;
    if (!box || !sheet.current || position < 0) return;
    const [rect] = rectsOf(sheet.current, live.current.paragraphs, { from: position, to: position });
    if (!rect) return;
    const top = box.getBoundingClientRect().top;
    const y = rect.top - top;
    if (y > 30 && y < box.clientHeight * (smooth ? 0.72 : 0.9)) return;
    box.scrollTo({ top: box.scrollTop + y - box.clientHeight * 0.3, behavior: smooth && Math.abs(y) < box.clientHeight * 1.5 ? 'smooth' : 'instant' });
  }, []);
  useImperativeHandle(ref, () => ({
    reveal: (position) => {
      reveal(position);
      // Paragraphs get their real height only when they are first drawn, which can push the target away.
      requestAnimationFrame(() => reveal(position));
    },
    focus: () => scroller.current?.focus({ preventScroll: true }),
    correct: (span, more) => fixer.current(span, more),
  }), [reveal]);

  // ---- The word being said

  useEffect(() => {
    let lit = -2;
    const follow = () => {
      const at = wordAt(live.current.words, clock.now());
      if (at === lit) return;
      lit = at;
      mark('spoken', at < 0 ? [] : [{ from: at, to: at }]);
      if (at >= 0 && clock.playing() && !live.current.away) reveal(at, true);
    };
    follow();
    return clock.subscribe(follow);
  }, [clock, mark, reveal, paragraphs]);

  const leave = () => clock.playing() && !away && setAway(true);
  const comeBack = () => {
    setAway(false);
    reveal(wordAt(words, clock.now()));
  };

  // ---- Grips

  useLayoutEffect(() => {
    const place = () => {
      const area = sheet.current?.getBoundingClientRect();
      if (!grips || !area) return;
      const { from, to } = grips.span;
      const first = rectsOf(sheet.current!, paragraphs, { from, to: from })[0];
      const last = rectsOf(sheet.current!, paragraphs, { from: to, to }).at(-1);
      for (const [grip, rect, x] of [[startGrip.current, first, first?.left], [endGrip.current, last, last?.right]] as const) {
        if (!grip) continue;
        grip.hidden = !rect;
        if (rect) Object.assign(grip.style, { left: `${x! - area.left}px`, top: `${rect.top - area.top}px`, height: `${rect.height}px` });
      }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(sheet.current!);
    return () => observer.disconnect();
  }, [grips, paragraphs]);

  const dragGrip = (edge: 'start' | 'end') => (down: PointerEvent<HTMLElement>) => {
    down.stopPropagation();
    dragPointer(down, { move: ({ x, y }) => grips?.onMove(edge, near(x, y)), tick: edgeScroll, end: () => grips?.onDone(), cancel: () => grips?.onDone(), threshold: 1 });
  };

  // ---- Pointer

  const near = (x: number, y: number) => {
    const box = scroller.current!.getBoundingClientRect();
    return wordNear(sheet.current!, live.current.paragraphs, Math.min(box.right - 4, Math.max(box.left + 4, x)), Math.min(box.bottom - 4, Math.max(box.top + 4, y)));
  };
  const edgeScroll = ({ y }: { y: number }): boolean => {
    const box = scroller.current!;
    const { top, bottom } = box.getBoundingClientRect();
    const by = y < top + 24 ? y - top - 24 : y > bottom - 24 ? y - bottom + 24 : 0;
    const before = box.scrollTop;
    box.scrollTop += Math.max(-26, Math.min(26, by * 0.4));
    return box.scrollTop !== before;
  };
  const go = (position: number) => {
    head.current = position;
    onWord(position);
  };
  const paragraphAround = (element: Element): Paragraph => paragraphs[[...sheet.current!.children].indexOf(element.closest('[data-paragraph]')!)]!;
  const pauseAt = (chip: Element): Pause => {
    const pauses = paragraphAround(chip).parts.filter((p): p is Pause => !isRun(p));
    return pauses[[...chip.closest('[data-paragraph]')!.querySelectorAll('[data-pause]')].indexOf(chip)]!;
  };
  const press = (down: PointerEvent<HTMLDivElement>) => {
    if (down.button !== 0 || (down.target as Element).closest('button, input, [data-over]')) return;
    const at = near(down.clientX, down.clientY);
    if (at < 0) return;
    if (down.shiftKey) {
      head.current = at;
      onSelect(ordered(anchor.current, at));
      return;
    }
    anchor.current = at;
    dragPointer(down, {
      click: () => {
        onSelect(null);
        // The drag holds the pointer, so the page sends the click to the whole text instead of to the pause.
        const chip = onPause && (down.target as Element).closest('[data-pause]');
        if (chip) onPause(pauseAt(chip), chip);
        else go(at);
      },
      move: ({ x, y }) => {
        head.current = near(x, y);
        onSelect(ordered(at, head.current));
      },
      tick: edgeScroll,
      threshold: 4,
    });
  };
  const startFixing = (span: Span, more = false) => {
    if (!sheet.current) return;
    const area = sheet.current.getBoundingClientRect();
    const rects = rectsOf(sheet.current, paragraphs, span);
    const last = rects.at(-1);
    if (!last) return;
    onSelect(span);
    setFixing({ span, more, x: isLong(span, more) ? 0 : Math.max(0, Math.min(rects[0]!.left - area.left, area.width - BOX)), y: last.bottom - area.top + 5 });
  };
  fixer.current = startFixing;

  // ---- Keyboard

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    const { key, shiftKey } = event;
    const mod = event.metaKey || event.ctrlKey;
    const done = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    const last = words.length - 1;
    const moves: Record<string, () => number> = {
      ArrowLeft: () => head.current - 1, ArrowRight: () => head.current + 1,
      ArrowUp: () => nextSentence(words, head.current, -1), ArrowDown: () => nextSentence(words, head.current, 1),
      Home: () => 0, End: () => last,
    };
    const move = !mod && !event.altKey && moves[key];
    if (move) {
      done();
      if (!shiftKey && !selection) anchor.current = head.current;
      const to = Math.max(0, Math.min(last, move()));
      if (shiftKey) {
        if (!selection) anchor.current = head.current;
        head.current = to;
        onSelect(ordered(anchor.current, to));
      } else {
        anchor.current = to;
        onSelect(null);
        go(to);
      }
      reveal(to);
    } else if ((key === 'Delete' || key === 'Backspace') && selection && onDelete) {
      done();
      onDelete(selection);
    } else if (key === 'Enter') {
      done();
      startFixing(selection ?? { from: head.current, to: head.current });
    } else if (key === 'Escape' && selection) {
      done();
      onSelect(null);
    } else if (mod && key.toLowerCase() === 'a') {
      done();
      anchor.current = 0;
      head.current = last;
      onSelect({ from: 0, to: last });
    } else if (mod && key.toLowerCase() === 'c' && selection) {
      done();
      void navigator.clipboard.writeText(textOf(words, selection));
    }
  };

  return (
    <div className={cx(css.frame, className)}>
      <div
        ref={scroller}
        className={css.scroller}
        tabIndex={0}
        role="group"
        aria-label={label}
        onKeyDown={onKeyDown}
        onPointerDown={press}
        onClick={(e) => {
          const name = (e.target as Element).closest<HTMLElement>('[data-speaker]');
          if (name) names?.onOpen(paragraphAround(name).first, name);
        }}
        onDoubleClick={(e) => {
          if ((e.target as Element).closest('button, input, [data-over]')) return;
          const at = near(e.clientX, e.clientY);
          if (at >= 0) startFixing({ from: at, to: at });
        }}
        onContextMenu={(e) => {
          const chip = onPause && (e.target as Element).closest('[data-pause]');
          onRight?.(chip ? pauseAt(chip) : null);
          if (chip) return;
          const at = near(e.clientX, e.clientY);
          if (at < 0 || (selection && at >= selection.from && at <= selection.to)) return;
          anchor.current = head.current = at;
          onSelect({ from: at, to: at });
        }}
        onWheel={leave}
        onTouchMove={leave}
      >
        <div className={css.paper}>
          <div ref={sheet} className={css.sheet} data-pauses={onPause ? 'live' : undefined}>
            {paragraphs.map((p, i) => (
              <Block key={p.key} speaker={p.speaker !== paragraphs[i - 1]?.speaker ? p.speaker : undefined} color={p.speaker && names?.colors.get(p.speaker)} time={placeText(p.start)} parts={p.parts} />
            ))}
          </div>
          {grips && (
            <>
              <button ref={startGrip} type="button" className={css.grip} data-edge="start" tabIndex={-1} aria-label="Drag to change where it starts" onPointerDown={dragGrip('start')} />
              <button ref={endGrip} type="button" className={css.grip} data-edge="end" tabIndex={-1} aria-label="Drag to change where it ends" onPointerDown={dragGrip('end')} />
            </>
          )}
          {fixing && (
            <FixBox
              key={`${fixing.span.from}-${fixing.span.to}`}
              words={words}
              span={fixing.span}
              more={fixing.more}
              style={{ left: fixing.x, top: fixing.y, width: isLong(fixing.span, fixing.more) ? '100%' : BOX }}
              onClose={() => {
                setFixing(null);
                scroller.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </div>
      </div>
      {away && <Button size="sm" className={css.back} icon={<LocateFixed size={13} />} onClick={comeBack}>Back to the voice</Button>}
    </div>
  );
}

const sameText = (a: (Run | Pause)[], b: (Run | Pause)[]): boolean => a.length === b.length && a.every((part, i) => {
  const other = b[i]!;
  return isRun(part) ? isRun(other) && part.text === other.text : !isRun(other) && part.reaction === other.reaction && part.meant === other.meant && part.seconds.toFixed(1) === other.seconds.toFixed(1);
});

/** With a colour the name is a button. The keyboard gets to the same place through the list of speakers. */
const Block = memo(function Block({ speaker, color, time, parts }: { speaker: string | undefined; color: string | undefined; time: string; parts: (Run | Pause)[] }) {
  return (
    <div className={css.block} data-paragraph>
      <header>
        {speaker && (color ? <button type="button" tabIndex={-1} data-speaker title="Change the name or the colour" style={{ '--c': color } as CSSProperties}>{speaker}</button> : <b>{speaker}</b>)}
        <time>{time}</time>
      </header>
      <Lines parts={parts} />
    </div>
  );
}, (a, b) => a.speaker === b.speaker && a.color === b.color && a.time === b.time && sameText(a.parts, b.parts));

/** The word joiner keeps a pause on the line of the word before it. */
const Lines = memo(function Lines({ parts }: { parts: (Run | Pause)[] }) {
  return <p>{parts.map((part, i) => (isRun(part) ? part.text : <Fragment key={i}><Gap {...part} /><wbr /></Fragment>))}</p>;
}, (a, b) => sameText(a.parts, b.parts));

const Gap = ({ seconds, reaction, meant }: Pause) => (
  <i data-pause={reaction ? 'reaction' : meant ? 'meant' : ''} title={reaction ? `Something is heard here for ${seconds.toFixed(1)} seconds that is not written down` : `A pause of ${seconds.toFixed(1)} seconds${meant ? '. It is meant, so nothing shortens it by itself' : ''}`}>
    {'\u2060'}{reaction && <AudioLines size={11} />}{meant && <Lock size={10} />}{seconds.toFixed(1)}
  </i>
);

function FixBox({ words, span, more, style, onClose }: { words: SpokenWord[]; span: Span; more: boolean; style: CSSProperties; onClose: () => void }) {
  const heard = textOf(words, span);
  const others = useMemo(() => (more ? 0 : sameElsewhere(words, span).length), [words, span, more]);
  const [text, setText] = useState(more ? `${heard} ` : heard);
  // A misheard name is nearly always misheard every time. "their" for "there" is not.
  const [everywhere, setEverywhere] = useState(() => looksLikeName(words, span));
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const field = box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('textarea, input');
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(more ? field.value.length : 0, field.value.length);
    box.current?.scrollIntoView({ block: 'nearest' });
  }, []);
  const changed = text.trim() !== '' && text.trim() !== heard;
  const Text = isLong(span, more) ? TextArea : Input;
  /** Closing takes the keyboard away from the box, which must not count as leaving it: that would save once more, or what was given up. */
  const closed = useRef(false);
  const close = () => {
    closed.current = true;
    onClose();
  };
  const save = () => {
    if (closed.current) return;
    if (changed) saveFix(words, span, text.trim(), everywhere && others > 0);
    close();
  };
  return (
    <form
      ref={box}
      className={css.fix}
      style={style}
      data-over
      aria-label="Correct the text"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') close();
        else if (e.key === 'Enter' && !e.shiftKey && e.target instanceof HTMLTextAreaElement) {
          e.preventDefault();
          save();
        }
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && save()}
    >
      <Text value={text} aria-label="What was really said" onChange={(e: { target: { value: string } }) => setText(e.target.value)} />
      {others > 0 && <Toggle checked={everywhere} onChange={setEverywhere} label={`Also in ${plural(others, 'other place')}`} />}
      <footer>
        <small>{more ? 'Type what is said after it. The video stays as it is.' : 'Changes the text, not the video.'}</small>
        <Button size="sm" type="submit" variant="primary" disabled={!changed}>{more ? 'Add' : 'Correct'}</Button>
      </footer>
    </form>
  );
}
