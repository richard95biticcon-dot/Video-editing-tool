/** The recordings as numbered lines, for somebody who points at numbers, and the list that such an answer stands for. */
import { judgeTakes, type Asset, type Judged } from '@cutroom/core';
import { clock } from '../../lib/format';
import { newEntry, textOfLine, weave, type Entry, type Script } from './lines';

export interface Choice {
  /** Lines in the order of the video, counted from 1, with the id of the footage to show over them. */
  cut: { line: number; over: string | null }[];
  leftOut: { from: number; to: number; why: string }[];
}

/** A stretch longer than this is a topic that was left out, not lines to choose from one by one. */
const LISTED = 12;

/** The recordings as numbered lines, with what a comparison of the words has found. */
export function sheetOf(scripts: readonly Script[]): { text: string; lines: Judged[] } {
  const lines = judgeTakes(scripts.flatMap((s) => s.lines));
  let n = 0;
  const text = scripts.map((script) => [
    `## ${script.asset.name} (${clock(script.asset.duration)})`,
    ...script.lines.map((line) => {
      const { out, instead } = lines[n++]!;
      return `${n} [${(line.end - line.start).toFixed(1)} s]${line.speaker ? ` ${line.speaker}:` : ''} ${textOfLine(line)}${out === undefined ? '' : ` (note: ${out.toLowerCase()}${instead === undefined ? '' : `, see ${instead + 1}`})`}`;
    }),
  ].join('\n')).join('\n\n');
  return { text, lines };
}

/** The list that an answer stands for. Numbers that do not exist and lines that were named twice are passed over. */
export function listFrom({ cut, leftOut }: Choice, lines: readonly Judged[], footage: readonly Asset[]): { entries: Entry[]; seconds: number } {
  const chosen = new Map(cut.flatMap(({ line, over }) => (lines[line - 1] ? [[line - 1, footage.find((a) => a.id === over)?.id] as const] : [])).reverse());
  const order = [...new Set(cut.map((c) => c.line - 1))].filter((i) => chosen.has(i));
  const why = new Map(lines.flatMap(({ out }, i) => (out === undefined ? [] : [[i, out] as const])));
  for (const { from, to, why: reason } of leftOut) if (to - from < LISTED) for (let i = from - 1; i < to; i++) why.set(i, reason);
  const left = [...why.keys()].filter((i) => lines[i] && !chosen.has(i));
  const used = new Set(order.map((i) => lines[i]!));
  return {
    entries: weave(order.map((i) => lines[i]!), left.map((i) => lines[i]!)).map((line): Entry => {
      const i = lines.indexOf(line);
      const over = chosen.get(i);
      return { ...newEntry(line), ...(used.has(line) ? (over ? { over } : {}) : { out: why.get(i)!.slice(0, 120) }) };
    }),
    seconds: order.reduce((sum, i) => sum + lines[i]!.end - lines[i]!.start, 0),
  };
}
