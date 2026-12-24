import type { ShelfItem } from '@cutroom/core';
import type { Mode } from '../lib/router';
import { apart, inEditor, type Entry } from './entries';
import { functions } from './functions';
import { ingredients, yours } from './ingredients';
import { things } from './things';

/** Everything the search looks through but the clips on the timeline. `saved` is what is kept for every project. */
export const everything = (mode: Mode, saved: readonly ShelfItem[]): Entry[] => apart([...functions(mode), ...yours(saved, mode), ...inEditor(mode, ingredients()), ...things(mode)]);
