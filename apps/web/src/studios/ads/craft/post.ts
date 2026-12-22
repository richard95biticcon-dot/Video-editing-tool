/** The text beside the video, for each place it is posted. */
import type { Facts } from './facts';
import { countWords, lower, sameLine, upper } from './wording';

export interface Post {
  title: string;
  text: string;
}

export interface PostPlace {
  /** The key in `sequence.posts`. */
  id: string;
  name: string;
  /** What the two fields are called there. Without a title there is only one. */
  title: string | null;
  text: string;
  tip: string;
}

const PLACES: Record<string, PostPlace> = {
  meta: { id: 'facebook', name: 'Facebook and Instagram ads', title: 'Headline', text: 'Primary text', tip: 'The first line has to stand alone: the rest hides behind "See more". The headline sits next to the button.' },
  instagram: { id: 'instagram', name: 'Instagram', title: null, text: 'Caption', tip: 'Only the first line shows. Say something the video does not.' },
  tiktok: { id: 'tiktok', name: 'TikTok', title: null, text: 'Caption', tip: 'One short line. It covers the bottom of the video.' },
  youtube: { id: 'youtube', name: 'YouTube', title: 'Title', text: 'Description', tip: 'The title is what people read on Shorts. Say what happens in the video.' },
  snapchat: { id: 'snapchat', name: 'Snapchat', title: 'Headline', text: 'Text', tip: 'Very little room. Name the product and the one thing it does.' },
  pinterest: { id: 'pinterest', name: 'Pinterest', title: 'Title', text: 'Description', tip: 'People search here, so use the words they would type.' },
  linkedin: { id: 'linkedin', name: 'LinkedIn', title: 'Headline', text: 'Intro text', tip: 'Start with the point. Nobody opens "See more" for a warm-up.' },
};
export const placesFor = (platformIds: readonly string[]): PostPlace[] => platformIds.flatMap((id) => PLACES[id] ?? []);

const sentence = (text: string): string => (/[.?!]["”]?$/.test(text) ? text : `${text}.`);
const bare = (text: string): string => text.replace(/[.\s]+$/, '');

/** Posts out of the facts and the hook. They never repeat the hook word for word: it is already in the video. */
export function writePost(place: PostPlace, facts: Facts, hook: { verbal: string; onScreen: string } | null): Post {
  const [benefit, second] = facts.benefits;
  const pain = facts.slots.pain[0];
  const price = facts.slots.price[0];
  const quote = facts.quotes.find((q) => countWords(q.text) <= 20)?.text;
  const terms = facts.guarantee && sentence(facts.guarantee.text);
  const name = facts.slots.product.length ? upper(facts.product) : '';
  const opening = [quote && `"${bare(quote)}."`, pain && `${upper(pain)}? There is a way out of that.`, benefit, name && `This is ${facts.product}.`].find((line): line is string => !!line && sameLine(line) !== sameLine(hook?.verbal ?? '')) ?? '';
  const facts2 = [benefit, second].filter((b): b is string => !!b && b !== opening);
  const numbers = facts.rating && facts.reviews ? `${facts.rating} out of 5 from ${facts.reviews} reviews.` : null;
  const offer = facts.offer ? sentence(facts.offer) : price && name ? `${name} is ${price}.` : null;
  const lines = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join('\n\n');
  const headline = [facts.offer, facts.guarantee?.text, benefit && name ? `${name}: ${lower(bare(benefit)).replace(/^it(?:'s| is)? /, '')}` : null, name, facts.name].find((t): t is string => !!t && t.length <= 60) ?? name;
  switch (place.id) {
    case 'tiktok': return { title: '', text: facts2[0] && opening !== facts2[0] ? `${opening} ${facts2[0]}` : opening };
    case 'instagram': return { title: '', text: lines(opening, facts2.join(' '), terms) };
    case 'youtube': return { title: hook ? bare(hook.verbal).slice(0, 90) : headline, text: lines(facts2.join(' '), numbers, offer, terms) };
    case 'snapchat': return { title: name || facts.name, text: bare(benefit ?? opening) };
    case 'pinterest': return { title: facts.name.slice(0, 100), text: lines([...facts2, ...facts.features.slice(0, 2)].join(' '), offer, terms) };
    default: return { title: bare(headline), text: lines(opening, facts2.join(' '), numbers, offer, terms) };
  }
}
