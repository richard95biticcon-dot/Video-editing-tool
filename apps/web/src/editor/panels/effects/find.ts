/** What the search over the whole panel finds. An empty search finds everything. */
import { EFFECTS, LOOKS, MOTIONS, moveFits, type Asset, type Clip, type EffectDef, type Look, type MotionPreset } from '@cutroom/core';
import { matches } from '../match';
import type { Slot } from './scenes';

export const SLOTS: readonly { value: Slot; label: string; title: string; about: string; none: string }[] = [
  { value: 'in', label: 'In', title: 'Comes in', about: 'How the clip arrives.', none: 'The clip is simply there from its first frame.' },
  { value: 'out', label: 'Out', title: 'Goes out', about: 'How the clip leaves.', none: 'The clip stays until its last frame.' },
  { value: 'loop', label: 'Loop', title: 'Keeps moving', about: 'Repeats for as long as the clip is there.', none: 'The clip holds still.' },
  { value: 'camera', label: 'Camera', title: 'Camera moves', about: 'One slow move over the whole clip, also called a Ken Burns move.', none: 'The clip holds still.' },
];
const KINDS: Record<Slot, MotionPreset['kind']> = { in: 'inout', out: 'inout', loop: 'loop', camera: 'camera' };

export const findLooks = (query: string): Look[] => LOOKS.filter((l) => matches(query, l.name, l.use, 'look colour grade filter'));
export const findOwnLooks = (query: string, own: Asset[]): Asset[] => own.filter((a) => matches(query, a.name, 'look cube lut own'));
export const findEffects = (query: string): EffectDef[] => EFFECTS.filter((e) => matches(query, e.name, e.about, e.group, 'effect'));
export const findMoves = (query: string, slot: Slot): MotionPreset[] => MOTIONS.filter((m) => m.kind === KINDS[slot] && matches(query, m.name, m.about, SLOTS.find((s) => s.value === slot)!.title, 'motion animation'));
/** What has to be selected before a move can be used. */
export const missing = (move: MotionPreset, clips: Clip[]): string | false => !!move.needs && !(clips.length > 0 && clips.every((c) => moveFits(move, c))) && `Select a ${move.needs === 'letters' ? 'title' : 'mark drawn by hand'} to use it.`;
export const findsAnything = (query: string, own: Asset[]): boolean => [findLooks(query), findOwnLooks(query, own), findEffects(query), ...SLOTS.map((s) => findMoves(query, s.value))].some((found) => found.length > 0);
