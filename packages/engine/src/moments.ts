/** Several moments of a video beside each other, each on a canvas of its own: both sides of a cut while it is being moved. */
import { mediaNeeds, sequenceDuration, type MediaNeed, type Project } from '@cutroom/core';
import type { Compositor, MediaUrl } from './contract';
import { createCompositor, cubeLut } from './gl/index';
import { Pictures } from './media/pictures';

/** While something is dragged, its pictures get this long to arrive before the next ones are aimed at. */
const AIM_MS = 150;
/** After this long, the closest picture at hand is better than the old one. */
const ROUGH_AFTER_MS = 60;

export interface Moment {
  /** On the timeline. Where the video has not begun or is over, the canvas is left empty. */
  frame: number;
  canvas: HTMLCanvasElement;
}

export interface Moments {
  /** Draws them as soon as they are decoded. The newest call wins. `shown` is called once, when each has a picture, be it only a close one. */
  show(project: Project, sequenceId: string, moments: readonly Moment[], shown?: () => void): void;
  dispose(): void;
}

interface Aim {
  project: Project;
  sequenceId: string;
  moments: readonly { moment: Moment; needs: MediaNeed[]; state: 'waiting' | 'close' | 'exact' }[];
  since: number;
  shown: (() => void) | undefined;
}

/** One compositor and one set of decoders draw all of them in turn. */
class Board implements Moments {
  private readonly compositor: Compositor;
  private readonly pictures: Pictures;
  private next: Aim | null = null;
  private aim: Aim | null = null;
  private raf = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(mediaUrl: MediaUrl) {
    this.compositor = createCompositor(new OffscreenCanvas(2, 2));
    this.compositor.onRestored = this.redraw;
    this.pictures = new Pictures({ mediaUrl, quality: 'preview', parseLut: cubeLut, onChange: () => this.wake(), onLook: this.redraw });
    document.fonts.addEventListener('loadingdone', this.redraw);
  }

  show(project: Project, sequenceId: string, moments: readonly Moment[], shown?: () => void): void {
    const seq = project.sequences[sequenceId];
    if (!seq) return;
    const length = sequenceDuration(seq);
    const needs = (frame: number) => (frame >= 0 && frame < length ? mediaNeeds(project, seq, frame) : []);
    this.next = { project, sequenceId, moments: moments.map((moment) => ({ moment, needs: needs(moment.frame), state: 'waiting' })), since: 0, shown };
    this.wake();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.next = this.aim = null;
    document.fonts.removeEventListener('loadingdone', this.redraw);
    this.pictures.dispose();
    this.compositor.dispose();
  }

  /** A font, a colour table or the graphics card came back, so everything looks different now. */
  private readonly redraw = (): void => {
    for (const one of this.aim?.moments ?? []) one.state = 'waiting';
    this.wake();
  };

  private wake(): void {
    this.raf ||= requestAnimationFrame((now) => {
      this.raf = 0;
      this.step(now);
    });
  }

  private step(now: number): void {
    if (this.next && (!this.aim || now - this.aim.since > AIM_MS || this.aim.moments.every((m) => m.state === 'exact'))) {
      this.aim = { ...this.next, since: now };
      this.next = null;
      this.pictures.expect(this.aim.project, this.aim.moments.map((m) => m.needs));
    }
    const { aim } = this;
    if (!aim) return;
    const waited = now - aim.since >= ROUGH_AFTER_MS;
    for (const one of aim.moments) {
      if (one.state === 'exact') continue;
      const exact = this.pictures.ready(aim.project, one.needs);
      if (!exact && !(waited && this.pictures.ready(aim.project, one.needs, true))) continue;
      this.draw(aim, one.moment, !exact);
      one.state = exact ? 'exact' : 'close';
    }
    if (aim.moments.every((m) => m.state !== 'waiting')) {
      aim.shown?.();
      aim.shown = undefined;
    }
    clearTimeout(this.timer);
    if (this.next || aim.moments.some((m) => m.state !== 'exact')) this.timer = setTimeout(() => this.wake(), waited ? AIM_MS : ROUGH_AFTER_MS);
  }

  private draw({ project, sequenceId }: Aim, { frame, canvas }: Moment, rough: boolean): void {
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (frame < 0 || frame >= sequenceDuration(project.sequences[sequenceId]!)) return;
    this.compositor.resize(canvas.width, canvas.height);
    this.pictures.loose = rough;
    this.compositor.render(project, sequenceId, frame, this.pictures);
    ctx.drawImage(this.compositor.canvas, 0, 0);
  }
}

export const createMoments = ({ mediaUrl }: { mediaUrl: MediaUrl }): Moments => new Board(mediaUrl);
