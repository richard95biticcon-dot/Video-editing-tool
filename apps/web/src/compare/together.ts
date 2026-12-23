/** Plays two cuts of a video at the same moment. One leads: its time counts, and its sound is heard. The other shows, without sound, what it has of that moment. */
import type { Place } from '@cutroom/core';
import type { Player } from '@cutroom/engine';
import { otherSide, type Pair, type Side } from './sides';

export interface Running {
  lead: Side;
  /** Of the side that leads. */
  frame: number;
  /** The same moment on the other side. */
  other: Place;
  playing: boolean;
  waiting: boolean;
}

/** So many frames apart still looks like the same moment. */
const CLOSE = 3;
/** Milliseconds between two corrections. A slow computer would do nothing else without a break. */
const BREAK = 600;
/** Whoever is more frames behind than this was somewhere else. That says nothing about how long a start takes. */
const SLOWEST = 45;

type Playing = Pick<Player, 'on' | 'play' | 'pause' | 'seek' | 'setVolume' | 'frame' | 'state'>;

export class Together {
  private lead: Side = 'now';
  /** Both start at once, so neither needs a head start. */
  private fresh = false;
  /** Frames that go by until a player that is told to play moves. Measured with every start. */
  private delay = 3;
  private startedAt = -Infinity;
  /** The frame the other side was last started from, until it moves. */
  private from: number | null = null;
  private readonly stops: (() => void)[];

  constructor(private readonly players: Record<Side, Playing>, private places: Pair['places'], private readonly tell: (running: Running) => void, private readonly clock = () => performance.now()) {
    this.stops = (['then', 'now'] as const).flatMap((side) => [
      players[side].on('frame', (frame) => (side === this.lead ? this.follow(frame) : this.moved(frame))),
      players[side].on('state', () => side === this.lead && this.follow(players[side].frame)),
    ]);
    this.listen();
  }

  dispose(): void {
    for (const stop of this.stops) stop();
  }

  /** One of the timelines was changed. */
  setPlaces(places: Pair['places']): void {
    this.places = places;
    this.follow(this.players[this.lead].frame);
  }

  /** Changes the side that leads. It goes on at the moment that is on the screen. */
  setLead(side: Side): void {
    if (side === this.lead) return;
    const { frame, state } = this.players[this.lead];
    const { at } = this.places[this.lead](frame);
    this.pause();
    this.lead = side;
    this.listen();
    if (state.playing) this.play(at);
    else this.seek(at);
  }

  seek(frame: number): void {
    const to = Math.max(0, Math.round(frame));
    if (this.players[this.lead].state.playing) return this.play(to);
    this.players[this.lead].seek(to);
    this.follow(to);
  }

  play(from?: number): void {
    this.pause();
    this.fresh = true;
    this.players[this.lead].play(from === undefined ? undefined : { from });
    this.fresh = false;
  }

  pause(): void {
    this.players.now.pause();
    this.players.then.pause();
  }

  private listen(): void {
    this.players[this.lead].setVolume(1);
    this.players[otherSide(this.lead)].setVolume(0);
  }

  private follow(frame: number): void {
    const [{ state: { playing, waiting } }, other] = [this.players[this.lead], this.players[otherSide(this.lead)]];
    const place = this.places[this.lead](frame);
    // For what only this side has, the other one waits at the cut.
    if (!playing || waiting || place.gone) {
      this.from = null;
      other.pause();
      if (other.frame !== place.at) other.seek(place.at);
    } else if (!other.state.playing || (Math.abs(other.frame - place.at) > CLOSE && this.clock() - this.startedAt > BREAK)) this.start(frame);
    this.tell({ lead: this.lead, frame, other: place, playing, waiting });
  }

  private start(frame: number): void {
    const [here, there] = [frame, frame + this.delay].map(this.places[this.lead]) as [Place, Place];
    const { at } = this.fresh || there.gone ? here : there;
    this.from = this.fresh ? null : at;
    this.startedAt = this.clock();
    this.players[otherSide(this.lead)].play({ from: at });
  }

  private moved(frame: number): void {
    if (this.from === null || frame <= this.from) return;
    this.from = null;
    const behind = this.places[this.lead](this.players[this.lead].frame).at - frame;
    if (Math.abs(behind) <= SLOWEST) this.delay = Math.min(SLOWEST, Math.max(0, this.delay + behind));
  }
}
