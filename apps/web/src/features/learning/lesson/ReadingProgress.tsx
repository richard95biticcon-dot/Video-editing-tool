import { useEffect, useState, type RefObject } from 'react';

/** How far the reader is through `target`, 0 to 1: 0 until its top reaches the reading line, 1 when its end is on screen. */
export function useReadingProgress(target: RefObject<HTMLElement | null>): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const element = target.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const viewport = window.innerHeight || document.documentElement.clientHeight;
      // The "reading line" sits a third of the way down the screen.
      const line = viewport / 3;
      const distance = rect.height - (viewport - line);
      const ratio = distance <= 0 ? (rect.top < line ? 1 : 0) : (line - rect.top) / distance;
      setProgress(Math.min(1, Math.max(0, ratio)));
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // The article grows after mount (the Markdown renderer is loaded on demand).
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    if (observer && target.current) observer.observe(target.current);
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
    };
  }, [target]);

  return progress;
}

/** A hairline under the top bar that fills as the lesson is read. */
export function ReadingProgressBar({ progress }: { progress: number }) {
  const percent = Math.round(progress * 100);
  return (
    <div
      role="progressbar"
      aria-label="Reading progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent}% read`}
      className="pointer-events-none fixed inset-x-0 top-[calc(var(--shell-topbar-h)+var(--safe-top))] z-20 h-[3px] bg-transparent lg:left-(--shell-sidebar-w)"
    >
      <div
        className="h-full origin-left bg-accent transition-transform duration-(--duration-fast) ease-linear"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}
