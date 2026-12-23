/** The library is written the way people talk in America. For a British shop its words change; those that somebody typed never do. */
import { upper } from './wording';

const WORDS: Record<string, string> = {
  'parking lot': 'car park', 'grocery bill': 'shopping bill', mom: 'mum', math: 'sums', roommate: 'flatmate', closet: 'wardrobe', trash: 'bin', store: 'shop', apartment: 'flat', color: 'colour', colors: 'colours', center: 'centre',
  'go have': 'go and have', 'go see': 'go and see', 'go read': 'go and read', truck: 'van', ride: 'lift', bucks: 'quid', zip: 'postcode', faucet: 'tap', flashlight: 'torch', sidewalk: 'pavement', cozy: 'cosy', recognize: 'recognise', organized: 'organised', couch: 'sofa',
};
const AMERICAN = new RegExp(`\\b(?:${Object.keys(WORDS).join('|')})\\b`, 'gi');

export const inBritish = (text: string): string => text.replace(AMERICAN, (word) => {
  const said = WORDS[word.toLowerCase()]!;
  return /^[A-Z]/.test(word) ? upper(said) : said;
});
