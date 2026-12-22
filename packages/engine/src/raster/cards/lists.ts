/** Cards made of rows: a checklist, a poll, a step of a how-to, a search with its suggestions. */
import { checklistAt, ease, pollAt, searchAt, stepsAt, type CardFields } from '@cutroom/core';
import { widestWord } from '../layout';
import { mix, paletteOf, write, type Block, type Plan } from './kit';

interface Row {
  y: number;
  height: number;
}

/** Puts blocks under each other, with room around the text of each, and says how far down they reach. */
function stack(blocks: Block[], from: number, gap: number, least: number, around = 0): { rows: Row[]; end: number } {
  let y = from;
  const rows = blocks.map((block) => {
    const row = { y, height: Math.max(least, block.height + around * 2) };
    y += row.height + gap;
    return row;
  });
  return { rows, end: blocks.length ? y - gap : from };
}

export function checklist(card: CardFields, width: number): Plan<ReturnType<typeof checklistAt>> {
  const look = paletteOf(card);
  const [pad, box] = [48, 58];
  const title = card.text('title') ? write(card.text('title'), look, width - pad * 2, { size: 48, min: 36, lines: 2, weight: 800, lineHeight: 1.15 }) : null;
  const items = card.lines('items').map((item) => write(item, look, width - pad * 2 - box - 26, { size: 42, min: 34, lines: 2, weight: 600 }));
  const { rows, end } = stack(items, pad + (title ? title.height + 34 : 0), 26, box);
  return {
    width, height: end + pad, at: (t) => checklistAt(card, t),
    draw(pen, { ticked }) {
      pen.box(0, 0, width, this.height, 44, look.background);
      if (title) pen.words(title, pad, pad);
      items.forEach((item, i) => {
        const [{ y, height }, done] = [rows[i]!, ticked[i]!];
        const middle = y + height / 2;
        pen.circle(pad + box / 2, middle, box / 2, look.faint);
        pen.pop(done, [pad + box / 2, middle], () => {
          pen.circle(pad + box / 2, middle, box / 2, look.accent);
          pen.tick(pad, middle - box / 2, box, look.onAccent, Math.max(0, done * 1.6 - 0.6));
        });
        pen.within({ opacity: 0.55 + 0.45 * done }, () => pen.words(item, pad + box + 26, middle - item.height / 2));
      });
    },
  };
}

/** "Yes 62%" is an answer and its share. */
const answer = (line: string): { text: string; share: number | null } => {
  const found = /^(.*?)[\s:]+(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(line);
  return found ? { text: found[1]!, share: Math.min(100, Number(found[2]!.replace(',', '.'))) } : { text: line, share: null };
};

export function poll(card: CardFields, width: number): Plan<ReturnType<typeof pollAt>> {
  const look = paletteOf(card);
  const [pad, tall, gap] = [48, 104, 18];
  const question = write(card.text('question'), look, width - pad * 2, { size: 50, min: 38, lines: 3, weight: 800, lineHeight: 1.18, align: 'center' });
  const answers = card.lines('options').slice(0, 4).map(answer);
  // Two short answers stand side by side, like two buttons.
  const beside = answers.length === 2 && answers.every((a) => a.share === null && a.text.length <= 12);
  const across = beside ? (width - pad * 2 - gap) / 2 : width - pad * 2;
  const shares = answers.map((a) => (a.share === null ? null : write(`${Math.round(a.share)}%`, look, across, { size: 42, weight: 800, lines: 1 })));
  const edge = Math.max(0, ...shares.map((s) => (s ? s.width + 24 : 0)));
  const texts = answers.map((a) => write(a.text, look, across - 64 - edge, { size: 42, min: 32, lines: 2, weight: 700, lineHeight: 1.15, align: beside ? 'center' : 'left' }));
  const top = pad + question.height + 32;
  const { rows, end } = beside ? { rows: texts.map(() => ({ y: top, height: tall })), end: top + tall } : stack(texts, top, gap, tall, 22);
  const highest = Math.max(0, ...answers.map((a) => a.share ?? 0));
  return {
    width, height: end + pad, at: (t) => pollAt(card, t),
    draw(pen, { filled }) {
      pen.box(0, 0, width, this.height, 44, look.background);
      pen.words(question, (width - question.width) / 2, pad);
      texts.forEach((text, i) => {
        const { share } = answers[i]!;
        const { y, height: h } = rows[i]!;
        const x = pad + (beside ? i * (across + gap) : 0);
        const middle = y + (h - text.height) / 2;
        const part = (across * (share ?? 0) * ease('out', filled)) / 100;
        const write = (color?: string) => {
          const over = color ? { color } : {};
          pen.words(text, beside ? x + (across - text.width) / 2 : x + 32, middle, over);
          const number = shares[i];
          if (number) pen.within({ opacity: filled }, () => pen.words(number, x + across - 32 - number.width, y + (h - number.height) / 2, over));
        };
        if (beside) {
          pen.box(x, y, across, h, 32, i ? look.faint : look.accent);
          return write(i ? undefined : look.onAccent);
        }
        pen.box(x, y, across, h, 30, look.faint);
        write();
        // The answer most people gave is the one in colour. Words are drawn twice, so that they can be read on both sides of the edge.
        const fill = share === highest ? look.accent : mix(look.background, look.ink, 0.24);
        pen.within({ box: [x, y, across, h, 30] }, () => pen.within({ box: [x, y, part, h, 0] }, () => {
          pen.box(x, y, part, h, 0, fill);
          write(share === highest ? look.onAccent : look.ink);
        }));
      });
    },
  };
}

export function steps(card: CardFields, width: number): Plan<ReturnType<typeof stepsAt>> {
  const look = paletteOf(card);
  const [pad, round, bar] = [44, 128, 14];
  const count = Math.round(card.number('of'));
  const now = Math.min(Math.round(card.number('number')), count);
  const left = pad + round + 32;
  const digit = write(String(now), look, round, { size: 76, weight: 800, lineHeight: 1, color: look.onAccent });
  const label = card.text('label') ? write(count > 1 ? `${card.text('label')} ${now}/${count}` : `${card.text('label')} ${now}`, look, width - left - pad, { size: 32, lines: 1, weight: 600, color: look.quiet }) : null;
  const text = write(card.text('text'), look, width - left - pad, { size: 50, min: 36, lines: 3, weight: 800, lineHeight: 1.15 });
  const lines = (label ? label.height + 4 : 0) + text.height;
  const foot = pad + Math.max(round, lines) + 34;
  const gap = Math.min(12, 120 / count);
  const each = (width - pad * 2 - gap * (count - 1)) / count;
  return {
    width, height: count > 1 ? foot + bar + pad : foot - 34 + pad, at: (t) => stepsAt(card, t),
    draw(pen, { filled }) {
      pen.box(0, 0, width, this.height, 44, look.background);
      const middle = pad + Math.max(round, lines) / 2;
      pen.circle(pad + round / 2, middle, round / 2, look.accent);
      pen.words(digit, pad + (round - digit.width) / 2, middle - digit.height / 2);
      if (label) pen.words(label, left, middle - lines / 2);
      pen.words(text, left, middle + lines / 2 - text.height);
      if (count < 2) return;
      for (let i = 0; i < count; i++) {
        pen.box(pad + i * (each + gap), foot, each, bar, bar / 2, look.faint);
        const share = i + 1 < now ? 1 : i + 1 === now ? ease('inOut', filled) : 0;
        if (share) pen.within({ box: [pad + i * (each + gap), foot, each, bar, bar / 2] }, () => pen.box(pad + i * (each + gap), foot, each * share, bar, 0, look.marked));
      }
    },
  };
}

export function search(card: CardFields, width: number): Plan<ReturnType<typeof searchAt>> {
  const look = paletteOf(card);
  const [sign, left, row] = [50, 116, 84];
  const text = write(card.text('text') || ' ', look, width - left - 56, { size: 46, min: 32, lines: 1, weight: 600 });
  const bar = Math.max(120, text.height + 62);
  const found = card.lines('results').map((line) => write(line, look, width - left - 56, { size: 40, min: 30, lines: 1, weight: 500 }));
  const { rows, end } = stack(found, bar + 16 + 22, 0, row);
  /** Where the next letter goes, from the top left corner of the text. */
  const next = (typed: number): { x: number; y: number } => {
    let rest = typed;
    let last = { x: 0, y: 0 };
    for (const word of text.layout.words) {
      if (rest <= 0) break;
      const all = word.pieces.map((p) => p.text).join('');
      const part = [...all].slice(0, rest).join('');
      const whole = rest >= [...all].length;
      last = { x: word.x + (whole ? word.width + (rest > [...all].length ? text.style.size * 0.25 : 0) : widestWord([{ pieces: [{ text: part, accent: false }], gap: false, breaks: false }], text.style)), y: word.line * text.style.size * text.style.lineHeight };
      rest -= [...all].length + 1;
    }
    return last;
  };
  return {
    width, height: found.length ? end + 22 : bar, at: (t) => searchAt(card, t),
    draw(pen, { letters, cursor, results }) {
      pen.box(0, 0, width, bar, 60, look.background);
      pen.magnifier(42, (bar - sign) / 2, sign, look.ink);
      const top = (bar - text.height) / 2;
      pen.words(text, left, top, { letters });
      if (cursor) {
        const { x, y } = next(letters);
        const line = text.style.size * text.style.lineHeight;
        pen.box(left + x + 5, top + y + line * 0.08, 5, line * 0.84, 2.5, look.marked);
      }
      if (!found.length) return;
      pen.within({ opacity: results, grow: 0.96 + 0.04 * ease('out', results), from: [width / 2, bar] }, () => {
        pen.box(0, bar + 16, width, end + 22 - bar - 16, 44, look.background);
        found.forEach((line, i) => {
          const middle = rows[i]!.y + rows[i]!.height / 2;
          pen.magnifier(48, middle - 19, 38, look.quiet);
          pen.words(line, left, middle - line.height / 2);
        });
      });
    },
  };
}
