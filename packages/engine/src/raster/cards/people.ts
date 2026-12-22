/** Cards with somebody's words on them: a comment, a review, a chat, a notification. */
import { CHAT_SHAPE, chatAt, chatMessages, ease, reviewAt, type CardFields } from '@cutroom/core';
import { baseline, paletteOf, write, type Pen, type Plan } from './kit';

export function comment(card: CardFields, width: number): Plan {
  const look = paletteOf(card);
  const [pad, face, tail] = [44, 92, 30];
  const who = { picture: card.text('picture'), name: card.text('name') };
  const left = pad + (who.name || who.picture ? face + 26 : 0);
  const room = width - left - pad;
  const label = card.text('label') ? write(card.text('label'), look, room / 2, { size: 32, lines: 1, weight: 500, color: look.quiet }) : null;
  const after = label ? label.width + 10 : 0;
  const name = who.name ? write(who.name, look, room - after, { size: 32, min: 24, lines: 1, weight: 700 }) : null;
  const head = Math.max(label?.height ?? 0, name?.height ?? 0);
  const line = Math.max(label ? baseline(label) : 0, name ? baseline(name) : 0);
  const text = write(card.text('text'), look, room, { size: 52, min: 36, lines: 5, weight: 700, lineHeight: 1.2 });
  const panel = pad * 2 + Math.max(face, head + (head ? 8 : 0) + text.height);
  return {
    width, height: panel + tail, at: () => null,
    draw(pen) {
      // One outline, drawn in one direction: painted one after the other, they would overlap where a colour lets something through.
      pen.freely((ctx) => {
        ctx.roundRect(0, 0, width, panel, 44);
        ctx.moveTo(pad + 84, panel - 2);
        ctx.quadraticCurveTo(pad + 62, panel + tail * 0.9, pad + 4, panel + tail);
        ctx.quadraticCurveTo(pad + 26, panel + tail * 0.7, pad + 22, panel - 2);
        ctx.fillStyle = look.background;
        ctx.fill();
      });
      if (left > pad) pen.avatar(who, pad, pad, face, look);
      if (label) pen.words(label, left, pad + line - baseline(label));
      if (name) pen.words(name, left + after, pad + line - baseline(name));
      pen.words(text, left, pad + head + (head ? 8 : 0));
    },
  };
}

/** `value` of five stars, the last one cut where the value ends. */
function stars(pen: Pen, x: number, y: number, size: number, gap: number, value: number, color: string, empty: string): void {
  for (let i = 0; i < 5; i++) {
    const [at, filled] = [x + i * (size + gap), Math.min(1, Math.max(0, value - i))];
    if (filled < 1) pen.star(at, y, size, empty);
    if (filled > 0) pen.within({ box: [at - gap / 2, y - gap, filled < 1 ? gap / 2 + size * filled : size + gap, size + gap * 2, 0] }, () => pen.star(at, y, size, color));
  }
}

export function review(card: CardFields, width: number): Plan<ReturnType<typeof reviewAt>> {
  const look = paletteOf(card);
  const [pad, size, face] = [52, 60, 84];
  const who = { picture: card.text('picture'), name: card.text('name') };
  const room = width - pad * 2;
  const top = pad + (card.number('stars') ? size + 30 : 0);
  const text = write(card.text('text'), look, room, { size: 48, min: 32, lines: 7, weight: 600, lineHeight: 1.3 });
  const signed = who.name || who.picture;
  const name = write(who.name, look, room - face - 24, { size: 36, min: 26, lines: 1, weight: 700 });
  const about = card.text('about') ? write(card.text('about'), look, room - face - 24, { size: 29, min: 24, lines: 1, weight: 500, color: look.quiet }) : null;
  const foot = top + text.height + 34;
  return {
    width, height: signed ? foot + face + pad : top + text.height + pad, at: (t) => reviewAt(card, t),
    draw(pen, { shown }) {
      pen.box(0, 0, width, this.height, 44, look.background);
      if (card.number('stars')) stars(pen, pad, pad, size, 12, card.number('stars') * ease('out', shown), look.marked, look.faint);
      pen.words(text, pad, top);
      if (!signed) return;
      pen.avatar(who, pad, foot, face, look);
      const lines = name.height + (about?.height ?? 0);
      pen.words(name, pad + face + 24, foot + (face - lines) / 2);
      if (about) pen.words(about, pad + face + 24, foot + (face - lines) / 2 + name.height);
    },
  };
}

/** The bubble with three dots that stands where a message is being written. */
const DOTS = { width: 132, height: 74 };

export function chat(card: CardFields, width: number): Plan<ReturnType<typeof chatAt>> {
  const look = paletteOf(card);
  const [pad, face, padX, padY, gap] = [36, 76, 30, 20, 14];
  const who = { picture: card.text('picture'), name: card.text('name') };
  const name = who.name ? write(who.name, look, width - pad * 2 - face - 22, { size: 36, min: 26, lines: 1, weight: 700 }) : null;
  const head = name || who.picture ? pad + face + 26 : 0;
  let y = head + (head ? 30 : pad);
  const bubbles = chatMessages(card).map(({ text, mine }) => {
    const block = write(text || ' ', look, (width - pad * 2) * 0.78 - padX * 2, { size: 41, min: 41, weight: 500, lineHeight: 1.26, color: mine ? look.onAccent : look.ink });
    const size = { width: Math.max(74, block.width + padX * 2), height: block.height + padY * 2 };
    const bubble = { block, mine, ...size, x: mine ? width - pad - size.width : pad, y };
    y += size.height + gap;
    return bubble;
  });
  const height = Math.min(y - gap + pad, width * CHAT_SHAPE);
  return {
    width, height, at: (t) => chatAt(card, t),
    draw(pen, { arrived, typing }) {
      pen.box(0, 0, width, height, 44, look.background);
      // What does not fit any more moves up and out, as it does on a phone.
      const lowest = bubbles.reduce((low, { y, height: h, mine }, i) => {
        if (typing?.message === i) return low + (y + DOTS.height - low) * typing.shown;
        if (!arrived[i]) return low;
        const from = i && card.on('typing') && !mine ? y + DOTS.height : low;
        return from + (y + h - from) * arrived[i]!;
      }, 0);
      const up = Math.max(0, lowest + pad - height);
      pen.within({ box: [0, head, width, height - head, head ? 0 : 44] }, () => bubbles.forEach(({ block, mine, x, width: w, height: h, y }, i) => {
        const at = y - up;
        // It grows from the corner that points at whoever wrote it.
        pen.pop(arrived[i]!, [mine ? x + w : x, at + h], () => {
          pen.box(x, at, w, h, mine ? [34, 34, 8, 34] : [34, 34, 34, 8], mine ? look.accent : look.faint);
          pen.words(block, x + padX, at + padY);
        });
        if (typing?.message === i) pen.pop(typing.shown, [x, at + DOTS.height], () => {
          pen.box(x, at, DOTS.width, DOTS.height, 34, look.faint);
          for (let n = 0; n < 3; n++) pen.circle(x + 38 + n * 28, at + 37 - (n === typing.dot ? 7 : 0), 8, look.quiet);
        });
      }));
      if (!head) return;
      pen.avatar(who, pad, pad, face, look);
      if (name) pen.words(name, pad + face + 22, pad + (face - name.height) / 2);
      pen.box(0, head, width, 2, 0, look.faint);
    },
  };
}

export function notification(card: CardFields, width: number): Plan {
  const look = paletteOf(card);
  const [pad, icon] = [32, 96];
  const [left, picture] = [pad + icon + 26, card.text('picture')];
  const room = width - left - pad;
  const when = card.text('when') ? write(card.text('when'), look, room / 3, { size: 28, lines: 1, weight: 500, color: look.quiet }) : null;
  const app = card.text('app') ? write(card.text('app'), look, room - (when?.width ?? 0) - 20, { size: 30, min: 24, lines: 1, weight: 600, color: look.quiet }) : null;
  const title = card.text('title') ? write(card.text('title'), look, room, { size: 40, min: 32, lines: 2, weight: 700, lineHeight: 1.2 }) : null;
  const text = card.text('text') ? write(card.text('text'), look, room, { size: 36, min: 30, lines: 3, weight: 500 }) : null;
  const head = Math.max(app?.height ?? 0, when?.height ?? 0);
  const lines = head + (title?.height ?? 0) + (text?.height ?? 0);
  const height = pad * 2 + Math.max(icon, lines);
  return {
    width, height, at: () => null,
    draw(pen) {
      pen.box(0, 0, width, height, 46, look.background);
      if (!pen.picture(picture, pad, pad, icon, icon, 24, 'contain')) {
        pen.box(pad, pad, icon, icon, 24, look.accent);
        pen.bell(pad + icon * 0.16, pad + icon * 0.16, icon * 0.68, look.onAccent);
      }
      let y = pad + Math.max(0, (icon - lines) / 2);
      if (app) pen.words(app, left, y);
      if (when) pen.words(when, width - pad - when.width, y + (head - when.height) / 2);
      y += head;
      if (title) pen.words(title, left, y);
      if (text) pen.words(text, left, y + (title?.height ?? 0));
    },
  };
}
