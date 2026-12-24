/** The podcast of a brand. It is changed in the brand kit, and in the export window beside what belongs to one episode. */
import type { Show } from '@cutroom/core';
import { liveEdit } from '../state/project';

/** For typing: everything until the field is left is one undo step. */
export const saveShow = (fields: Partial<Show>) => liveEdit(`show ${Object.keys(fields).join()}`, [{ name: 'set_brand', input: { show: fields } }]);

/** What podcast apps want a cover to have at least, in pixels to a side. */
export const LEAST_COVER = 1400;
export const COVER_HINT = `A square picture, best with ${LEAST_COVER} to 3000 pixels to a side`;
