/**
 * The part that runs on the browser's audio thread. It plays numbered pieces of sound from a deck and reports how far it
 * got. The code is text because an audio thread needs a URL to load from, and this way it works in every kind of build.
 */
import { QUANTUM } from './voice';

export const PROCESSOR = 'cutroom-speakers';

/** From the page: a new deck, a piece of sound, or an order to a deck. */
export type ToWorklet =
  | { type: 'deck'; id: number }
  | { type: 'piece'; id: number; index: number; left: Float32Array; right: Float32Array; /** Blend over from the piece it replaces. */ blend: boolean }
  | { type: 'run'; id: number; running: boolean }
  | { type: 'end'; id: number; pieces: number };

/** Back to the page: at `time` on the audio clock, deck `id` had played `at` samples. */
export interface Report {
  id: number;
  at: number;
  time: number;
  /** Not moving: held, or out of sound. */
  still: boolean;
  dry: boolean;
}

const code = `
const SIZE = ${QUANTUM};
const FADE = 1 / 192;
const BLEND = 256;

registerProcessor('${PROCESSOR}', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.deck = this.empty(0);
    this.leaving = [];
    this.calls = 0;
    this.port.onmessage = ({ data }) => this.receive(data);
  }

  empty(id) {
    return { id, pieces: new Map(), at: 0, end: Infinity, running: false, level: 0, last: [0, 0], dry: false, late: false };
  }

  receive(m) {
    if (m.type === 'deck') {
      this.leaving.push(this.deck);
      this.deck = this.empty(m.id);
      return;
    }
    const deck = this.deck;
    if (deck.id !== m.id) return;
    if (m.type === 'run') deck.running = m.running;
    else if (m.type === 'end') deck.end = m.pieces;
    else this.store(deck, m);
  }

  store(deck, { index, left, right, blend }) {
    const current = Math.floor(deck.at / SIZE);
    if (index < current) {
      deck.late = deck.late || blend;
      return;
    }
    const old = deck.pieces.get(index);
    if (old && (blend || deck.late || index === current)) {
      const from = index === current ? deck.at % SIZE : 0;
      for (const [now, before] of [[left, old[0]], [right, old[1]]]) {
        for (let i = 0; i < SIZE; i++) {
          const w = Math.min(1, Math.max(0, (i - from) / BLEND));
          now[i] = before[i] + (now[i] - before[i]) * w;
        }
      }
    }
    deck.late = false;
    deck.pieces.set(index, [left, right]);
  }

  play(deck, left, right, wanted) {
    for (let i = 0; i < left.length; i++) {
      const index = Math.floor(deck.at / SIZE);
      const piece = deck.pieces.get(index);
      const target = wanted && piece ? 1 : 0;
      deck.level = target > deck.level ? Math.min(1, deck.level + FADE) : target < deck.level ? Math.max(0, deck.level - FADE) : deck.level;
      if (piece && (wanted || deck.level > 0)) {
        const offset = deck.at % SIZE;
        deck.last[0] = piece[0][offset];
        deck.last[1] = piece[1][offset];
        deck.at++;
        if (offset === SIZE - 1) deck.pieces.delete(index);
      }
      left[i] += deck.last[0] * deck.level;
      right[i] += deck.last[1] * deck.level;
    }
  }

  process(inputs, [output]) {
    const left = output[0];
    const right = output[1] || output[0];
    this.leaving = this.leaving.filter((deck) => {
      this.play(deck, left, right, false);
      return deck.level > 0;
    });
    const { deck } = this;
    const before = deck.at;
    this.play(deck, left, right, deck.running);
    const still = deck.at === before;
    const dry = still && deck.running && before < deck.end * SIZE;
    if (still !== deck.still || dry !== deck.dry || ++this.calls % 8 === 0) {
      this.port.postMessage({ id: deck.id, at: deck.at, time: currentTime + left.length / sampleRate, still, dry });
    }
    deck.still = still;
    deck.dry = dry;
    return true;
  }
});
`;

export const loadWorklet = async (context: AudioContext): Promise<void> => {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
};
