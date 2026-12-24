/** What the screens show about who is who: a picture of everybody, and how sure it is. */
import type { AnglePerson, Area, Who } from '@cutroom/core';
import { allOf } from '../../lib/format';

export interface Portrait {
  /** Second of the file. */
  at: number;
  /** A square around the face. */
  part: Area;
}

const within = (n: number, most: number): number => Math.max(0, Math.min(most, n));

/** The best picture of somebody: one in which it is known for sure, and of those the closest. Null while nobody knows their face. `shape` is width by height. */
export function portraitOf({ angles }: Who, name: string, shape: number): Portrait | null {
  const [best] = angles.flatMap(({ at, people }) => people.filter((p) => p.name === name).map((face) => ({ at, face })))
    .sort((a, b) => Number(b.face.by !== 'guess') - Number(a.face.by !== 'guess') || b.face.h - a.face.h);
  if (!best) return null;
  const { x, y, h } = best.face;
  const height = Math.min(1, shape, h * 1.8);
  const width = height / shape;
  return { at: best.at, part: { x: within(x - width / 2, 1 - width), y: within(y - height / 2, 1 - height), width, height } };
}

/** What stands at a face. */
export const nameAt = ({ name, by }: AnglePerson): string => (name ? (by === 'guess' ? `${name}?` : name) : by ? 'Does not speak' : 'Who is this?');

/** Whoever has no face yet and may be one of those that nobody knows. */
export function nextAsked({ angles }: Who, voices: readonly string[]): string | null {
  const faces = angles.flatMap((a) => a.people);
  return faces.some((f) => !f.by) ? (voices.find((name) => !faces.some((f) => f.name === name)) ?? null) : null;
}

/** How far it is known who is who, in one sentence. Null without a face. */
export function sureness({ angles }: Who): { text: string; open: boolean } | null {
  if (!angles.length) return null;
  const many = (n: number) => (angles.length === 1 ? 'in the picture' : `in ${n === angles.length ? allOf(n) : `${n} of ${angles.length}`} camera angles`);
  const unknown = angles.filter((a) => a.people.some((p) => !p.by)).length;
  if (unknown) return { text: `Somebody ${many(unknown)} is not known yet.`, open: true };
  const guessed = angles.filter((a) => a.people.some((p) => p.by === 'guess')).length;
  if (guessed) return { text: `Only likely ${many(guessed)}.`, open: true };
  return { text: `Everybody is known ${many(angles.length)}.`, open: false };
}
