/** What the window for finding and replacing shows: the places of a wording, sorted by the videos and the parts of the plan they are in. */
import { piecesAround, type Project, type WrittenPlace } from '@cutroom/core';
import { PLACES } from '../posting/drafts';
import { AD_PLACES } from '../studios/ads/craft/post';

export interface PlaceGroup {
  id: string;
  title: string;
  sequenceId?: string;
  places: WrittenPlace[];
}

const PLAN: Partial<Record<WrittenPlace['kind'], string>> = { product: 'Product', angle: 'Angles', hook: 'Hooks', script: 'Scripts', moment: 'Moments', brand: 'Brand kit', rule: 'Rules of the brand' };

/** Video by video as they were found, and then what they are made from. */
export function groupsOf({ sequences }: Pick<Project, 'sequences'>, places: readonly WrittenPlace[]): PlaceGroup[] {
  const groups = new Map<string, PlaceGroup>();
  for (const place of places) {
    const { sequenceId, kind } = place;
    const id = sequenceId ?? kind;
    const group = groups.get(id) ?? { id, title: sequenceId ? sequences[sequenceId]!.name : PLAN[kind]!, ...(sequenceId ? { sequenceId } : {}), places: [] };
    group.places.push(place);
    groups.set(id, group);
  }
  return [...groups.values()];
}

const FIELDS: Record<string, string> = {
  name: 'Name', callIt: 'Said out loud', price: 'Price', offer: 'Offer', occasion: 'Occasion', description: 'Description', url: 'Page', benefits: 'What it does', features: 'How it works', objections: 'Doubts', proof: 'Proof',
};
const KINDS: Record<WrittenPlace['kind'], string> = {
  title: 'Title', graphic: 'Graphic', caption: 'Caption', spoken: 'Voice', chapter: 'Chapter', cover: 'Cover', post: 'Post', product: 'Product', angle: 'Angle', hook: 'Hook', script: 'Script', moment: 'Headline', brand: 'Brand', rule: 'Rule',
};

/** What a place is, in a word or two. */
export function whatIs({ kind, of = '' }: Pick<WrittenPlace, 'kind' | 'of'>): string {
  const place = kind === 'post' && [...PLACES, ...AD_PLACES].find((p) => p.id === of);
  return place ? `${place.name} post` : (kind === 'product' && FIELDS[of]) || (kind === 'script' && of) || KINDS[kind];
}

/** As much of a text as fits on a line before the words that were found. */
const LEAD = 34;

/** A text on one line, cut at the words that were found: every second piece says them. Long before them only its last words are shown. */
export function shownAs(text: string, find: string, by: string): string[] {
  const [first = '', ...rest] = piecesAround(text, find, by).map((piece) => piece.replace(/\s+/g, ' '));
  const start = first.length > LEAD && rest.length ? first.indexOf(' ', first.length - LEAD) : -1;
  return [start < 0 ? first : `… ${first.slice(start + 1)}`, ...rest];
}
