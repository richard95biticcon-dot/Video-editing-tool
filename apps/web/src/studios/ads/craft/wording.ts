/**
 * Turning what people type into a form into something that can stand inside a spoken line. The hook and script templates
 * are written around fixed grammatical shapes ("If you're dealing with {pain}"), and nobody fills in a form with grammar
 * in mind. A value that cannot be bent into the right shape comes back as null and is left out, never forced in.
 */
import { countWords, UNSPACED } from '@cutroom/core';

const tidy = (text: string): string => text.replace(/\s+/g, ' ').replace(/^["“”'‘]+|["“”]+$/g, '').replace(/[.;,:!]+$/, '').trim();
const firstWord = (text: string): string => /^[\w'’-]+/.exec(text)?.[0] ?? '';
export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** "Stuck eggs" becomes "stuck eggs"; "I", "USB-C" and "iPhone" stay. */
export const lower = (text: string): string => (/^(?:I\b|[A-Z][^a-z\s]|[a-z])/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1));

/** Verbs people use when they say what goes wrong or what they wish for. Only these are recognised in the middle of a phrase. */
const VERBS = new Set(('ache arrive bend blister block boil break breathe bubble buckle build burn buzz buy catch change charge chip clean clog close clump collapse come cook cost cover crack crease crumble cry curl cut dent dig '
  + 'die disappear drain drink drip drop dry eat end fade fail fall feel fill finish fit flake float fog fold forget freeze fry get give glow go grow hang happen hear heat help hold hurt itch jam keep kill know last lead leak learn leave lie lift look loosen lose make '
  + 'matter melt miss move need open overheat pay peel pile pill pinch pop pull push rattle read rip rise roll rub run rust sag save say scratch scrub separate shake shed shift show shrink sink sit sleep slide slip smell smoke smudge snag snap snore spend spill spin split spoil squeak stain start stay '
  + 'stick stink stop streak stretch swell take tangle taste tear throw tip tire trip turn twist understand vanish wake want warp wash waste wear wobble work worry wrinkle').split(' '));
const DOUBLED = new Set('chip clip clog cut drip drop fit get jam let plan pop put rip rub run sag scrub set shed sit skip slip snag snap spin split stop tip trip wrap'.split(' '));
/** At the end of a phrase these are things: "coffee stains", "back aches", "cable tangles". */
const ALSO_THINGS = new Set('ache blister break bubble burn change chip clump cost crack crease cut dent drip drop fall fold help jam leak look open pile pill rip scratch shed show smell smudge snag spill split stain start streak stretch tangle taste tear trip turn work wrinkle'.split(' '));
const PRONOUN = /^(?:i|you|they|we|people|it|he|she|this|that|everyone|nobody)$/i;

/** The plain form of a verb: "gets" and "get" are both "get". Null when it is not one of the known verbs. */
function verbOf(word: string): string | null {
  const w = word.toLowerCase();
  for (const form of [w, w.replace(/ies$/, 'y'), w.replace(/s$/, ''), w.replace(/es$/, '')]) if (VERBS.has(form)) return form;
  return null;
}

export function ing(verb: string): string {
  if (DOUBLED.has(verb)) return `${verb}${verb.at(-1)}ing`;
  if (/ie$/.test(verb)) return `${verb.slice(0, -2)}ying`;
  return `${/[^eoy]e$/.test(verb) ? verb.slice(0, -1) : verb}ing`;
}

interface Clause {
  subject: string;
  /** Plain form, or "is" for any form of "to be". */
  verb: string;
  /** As written: "slides", "are". */
  written: string;
  rest: string;
}

/** Finds who does what in a short phrase such as "eggs stick to the pan". */
function clauseOf(text: string): Clause | null {
  const words = text.split(' ');
  for (let i = 1; i < Math.min(words.length, 5); i++) {
    const word = words[i]!;
    // "Serums that sit on the skin" is a thing already, and the verb only describes it.
    if (/^(?:that|which|who|whose|where)$/i.test(word)) return null;
    const be = /^(?:is|are|was|were)$/i.test(word);
    const before = words[i - 1]!.toLowerCase();
    // "a way to clean", "the slow drip", "shows what is left": a verb after one of these is not the verb of the sentence.
    if (/^(?:to|a|an|the|and|or|of|in|on|for|with|my|your|no|not|what|how|why)$/.test(before)) continue;
    const verb = be ? 'is' : verbOf(word);
    if (!verb) continue;
    const plural = /s$/.test(before) && !/ss$/.test(before);
    // "coffee stains" is a thing, "stains stay" is a sentence. The subject and the verb have to agree in number.
    if (!be && plural === /s$/i.test(word) && !PRONOUN.test(before)) continue;
    if (i === words.length - 1 && ALSO_THINGS.has(verb) && !PRONOUN.test(before)) continue;
    return { subject: words.slice(0, i).join(' '), verb, written: word, rest: words.slice(i + 1).join(' ') };
  }
  return null;
}

const ADJECTIVE = /(?:able|ible|ful|less|ous|ive|ish|ic|-proof|-free|-safe|-stick|resistant)$/i;
const ADJECTIVES = new Set(('adjustable affordable big bulky cheap clean cold compact comfortable cool cosy cozy cruelty dark delicate dry durable easy even expensive fast firm flat fragile fresh gentle greasy hard heavy hot huge large light lightweight long loud messy '
  + 'narrow natural naturally new noisy nonstick odourless odorless old organic oven oversized pricey quick quiet safe sharp simple slim slippery slow small smart smooth soft solid sticky stiff strong sturdy thick thin tight tiny tough ugly uncomfortable vegan warm washable waterproof weak wireless').split(' '));
const isAdjective = (word: string): boolean => ADJECTIVES.has(word.toLowerCase()) || ADJECTIVE.test(word);

const COMPLAINT = /^(?:(?:i'?m|i am|they'?re|they are|you'?re|you are|we'?re|we are|being)\s+)?(?:(?:so |really |always |constantly )*(?:tired of|sick of|fed up with|dealing with|struggling with|struggle with|worried about|annoyed by|hate|hates|hating|problems? with|trouble with|the fact that))\s+/i;
const OWNER = /^(?:my|your|their|our|his|her)\s+/i;
const PERSON = /^(?:i|you|they|we|people)\s+/i;
const I_AM = /^(?:i'?m|i am|we'?re|we are|you'?re|you are)\s+/i;
/** "Most candles smell of nothing" says something about most of them. As a thing it would say it about all. */
const COUNTED = /^(?:most|many|some|all|every|each|any|few|both|half|everything|nothing)\s/i;
/** A second verb would have to be bent as well: "smell of nothing or give a headache". */
const TWO_PARTS = /\b(?:and|or|but)\s+(?!(?:the|a|an|my|your|their|his|her|no|not|to|in|on|at|with)\b|\w+(?:ing|s)\b)\w/i;

/** What somebody says about themselves, said to them: "my eggs stick" becomes "your eggs stick". */
const toYou = (text: string): string => text.replace(/\bI'm\b/gi, "you're").replace(/\bI'(ve|d|ll)\b/gi, "you'$1").replace(/\bI am\b/gi, 'you are').replace(/\bI was\b/gi, 'you were')
  .replace(/\bI\b/g, 'you').replace(/\b(?:my|our)\b/gi, 'your').replace(/\b(?:me|us)\b/gi, 'you').replace(/\bmine\b/gi, 'yours').replace(/\b(?:myself|ourselves)\b/gi, 'yourself');

/** The other way round, for lines in which somebody talks about themselves: "sprays giving you a headache" becomes "sprays giving me a headache". */
export const toMe = (text: string): string => text.replace(/\byou're\b/gi, "I'm").replace(/\byou'(ve|d|ll)\b/gi, "I'$1").replace(/\byou (?:are|were)\b/gi, (be) => (/were/i.test(be) ? 'I was' : 'I am'))
  .replace(/\byour\b/gi, 'my').replace(/\byours\b/gi, 'mine').replace(/\byourself\b/gi, 'myself')
  .replace(/\byou\b(?=(?:\s+([\w'’]+))?)/gi, (_, next?: string) => (next && (verbOf(next) || /^(?:have|can|can't|could|do|don't|did|never|always|just|only|really|should|would|want|need)$/i.test(next)) ? 'I' : 'me'));

/** Something that bothers people, as a thing and said to them: "eggs stick to the pan" becomes "eggs sticking to the pan". */
export function asPain(typed: string): string | null {
  const pain = painIn(typed);
  return pain && toYou(pain);
}

function painIn(typed: string): string | null {
  const said = tidy(typed);
  // "I hate stuck eggs": who hates it goes too, but only when a complaint follows.
  const complaint = said.replace(PERSON, '');
  let text = lower((COMPLAINT.test(complaint) ? complaint : said).replace(COMPLAINT, '').replace(OWNER, ''));
  if (!text || COUNTED.test(text) || I_AM.test(text) || /[?]/.test(text) || text.split(' ').length > 12) return null;
  const cannot = /^(?:(?:i|you|they|we|people)\s+)?(?:can'?t|cannot|can not)\s+(.+)$/i.exec(text);
  if (cannot) return `not being able to ${toYou(cannot[1]!)}`;
  const person = /^(?:i|you|they|we|people)\s+(?:(?:always|constantly|keep|just)\s+)?(don'?t |do not |never )?(\w+)(.*)$/i.exec(text);
  if (person) {
    const word = person[2]!.toLowerCase();
    const verb = verbOf(word) ?? (/^(?:have|has)$/.test(word) ? 'have' : null);
    return verb && !TWO_PARTS.test(person[3]!) ? `${person[1] ? 'never ' : ''}${ing(verb)}${toYou(person[3]!).replace(/\btheir\b/gi, 'your')}` : null;
  }
  text = text.replace(/^(?:having to|have to)\s/i, 'having to ');
  const head = firstWord(text);
  if (PRONOUN.test(head) || /^(?:too|so|very|really|it's|there's|there)$/i.test(head)) return null;
  const clause = clauseOf(text);
  if (clause && TWO_PARTS.test(clause.rest)) return null;
  if (clause) return `${clause.subject} ${clause.verb === 'is' ? 'being' : ing(clause.verb)}${clause.rest ? ` ${clause.rest}` : ''}`;
  // "My dog squeals at night": the second word can only be a verb, though none that is known.
  if (OWNER.test(said) && /^[^\s]*[^s\s]\s\w*[^s]s\s/.test(text)) return null;
  if (text.split(' ').every((w) => isAdjective(w) || /^(?:and|or|to)$/i.test(w))) return null;
  // "Clean the pan every night" as typed is an order; people mean the chore.
  const verb = verbOf(head);
  if (verb && head === verb && text !== head && !/s$/.test(head)) return `${ing(verb)}${text.slice(head.length)}`;
  return text;
}

/** What only people do. In front of anything else "they" are the things that bother them: "they fall apart". */
const PEOPLE_DO = /^(?:(?:always|never|don'?t|do not|can'?t|cannot|just|often|only)\s+)*(?:know|want|need|forget|feel|hate|love|spend|waste|buy|have|get|worry|try|read|scrub|clean|wait|search|look|lose|pay|sleep|cook|eat|drink|struggle|give|think|throw|understand)\b/i;

/** Somebody who does or feels something, and what: "I never know what to give". Null when it is about a thing. */
function personIn(said: string): string | null {
  const [, who, rest] = /^(i|we|you|they)\s+(.+)$/i.exec(said) ?? [];
  return rest && (who!.toLowerCase() !== 'they' || PEOPLE_DO.test(rest)) ? toYou(who!.toLowerCase() === 'they' ? rest.replace(/\btheir\b/gi, 'your') : rest) : null;
}

/** What bothers people, said to them in the words that were typed: "They never know what to give" becomes "You never know what to give." */
export function asSaid(typed: string): string | null {
  const said = tidy(typed);
  if (!said || said.split(' ').length > 14 || /[?]/.test(said)) return null;
  const complaint = said.replace(PERSON, '');
  if (COMPLAINT.test(said) || COMPLAINT.test(complaint)) return `${upper(toYou((COMPLAINT.test(said) ? said : complaint).replace(COMPLAINT, '')))}.`;
  if (I_AM.test(said)) return `${upper(toYou(said.replace(I_AM, "I'm ")))}.`;
  const person = personIn(said);
  return `${person ? `You ${person}` : upper(toYou(said))}.`;
}

/** The same as a question that claims nothing: "Never know what to give?", "Eggs sticking to the pan?" Null when it would not be one people ask. */
export function asQuestion(typed: string): string | null {
  const said = tidy(typed);
  const short = (text: string) => (text.split(' ').length <= 9 ? `${upper(text)}?` : null);
  if (/\?$/.test(said)) return short(toYou(said.slice(0, -1)));
  if (I_AM.test(said) && !COMPLAINT.test(said)) return short(toYou(said.replace(I_AM, '')));
  const person = personIn(said);
  if (person && (/^(?:always|never|don'?t|do not|can'?t|cannot|just|often|only)\s/i.test(person) || TWO_PARTS.test(person))) return short(person);
  const pain = asPain(typed);
  // Nobody says "The label saying nothing?"
  if (!pain || (/^the\s/i.test(said) && isWhole(said))) return null;
  // Nor "Water being warm by lunch?", but "Water warm by lunch?"
  return short(pain.replace(/^(\S+(?: \S+){0,3}) being /, '$1 '));
}

/** What people get, as a thing and said to them: "eggs slide right off" becomes "eggs that slide right off". */
export function asOutcome(typed: string): string | null {
  const outcome = outcomeIn(typed);
  return outcome && toYou(outcome);
}

function outcomeIn(typed: string): string | null {
  const text = lower(tidy(typed).replace(/^(?:(?:i|they|you|we)\s+)?(?:want|wants|wish for|would love|need)\s+(?:to\s+)?/i, '').replace(/^to\s+/i, '').replace(OWNER, ''));
  if (!text || /[?]/.test(text) || text.split(' ').length > 12 || does(text)) return null;
  const head = firstWord(text);
  if (PRONOUN.test(head) || /^(?:too|so|very|really|made|works?|half|not|never|no|hand(?:-?\w+)?)$/i.test(head) || PARTICIPLE.test(head) || /ly$/i.test(head) || /ing$/i.test(head)) return null;
  if (verbOf(head) && !/s$/.test(head)) return `a way to ${text}`;
  const clause = clauseOf(text);
  // "My whole flat" is one flat. Most other things may be ones nobody counts, such as skin.
  const one = /^whole$/i.test(head) ? 'a ' : /^entire$/i.test(head) ? 'an ' : '';
  if (clause) return `${one}${clause.subject} that ${clause.written}${clause.rest ? ` ${clause.rest}` : ''}`;
  if (/^(?:a|an|the|more|less|fewer|one|better)$/i.test(head) || /\s(?:that|without|with|in|for)\s/.test(text)) return text;
  const words = text.split(' ');
  // Without an article, only a plural stands alone: "clear mornings" does, "stainless handle" and "oven safe" do not.
  return /[^s]s$/.test(words.at(-1)!) && !isAdjective(words.at(-1)!) ? text : null;
}

/** Things that have no singular in everyday speech. */
const PAIRS = /(?:pants|jeans|leggings|tights|shorts|glasses|sunglasses|scissors|headphones|earbuds|pyjamas|pajamas|trousers|tweezers|clippers|groceries|vitamins|wipes|sheets)$/i;

function singular(thing: string): string {
  if (PAIRS.test(thing) || !/[^sui]s$/i.test(thing)) return thing;
  return thing.replace(/ies$/, 'y').replace(/(ss|sh|ch|x|z)es$/, '$1').replace(/([^s])s$/, '$1');
}

/** What comes by the pound or the litre takes no article: "I used to sell cast iron". */
const SUBSTANCES = /\b(?:iron|steel|plastic|paper|cardboard|wood|leather|cotton|wool|foil|coffee|tea|water|milk|juice|wine|beer|food|kibble|bread|chocolate|honey|granola|jam|sugar|salt|butter|oil|gas|soap|shampoo|conditioner|detergent|powder|cream|lotion|gel|foam|wax|glue|tape|toothpaste|deodorant|perfume|sunscreen|makeup|skincare|medicine|software|equipment|cookware|jewellery|jewelry|furniture|clothing|clothes|underwear|swimwear|stationery|incense|takeout|takeaway|delivery|therapy|coaching|training)$/;

/** What they use today, as the templates name it: "Nonstick pans" becomes "the nonstick pan". Brands come back as null: naming a rival is a legal question, not a wording one. */
export function asRival(typed: string): string | null {
  const text = tidy(typed).replace(/^(?:a|an|the|my|your|their|our|using|buying)\s+/i, '');
  if (!text || text.split(' ').length > 6 || /^(?:nothing|none|nobody|no)\b/i.test(text)) return null;
  const [head, ...rest] = text.split(' ');
  const named = (word: string) => /^[A-Z][a-z]|^[a-z]+[A-Z]/.test(word);
  if (rest.some(named) || (!rest.length && /^[A-Z]/.test(head!))) return null;
  const thing = singular(lower(text));
  return SUBSTANCES.test(thing) ? thing : `the ${thing}`;
}
export const isPlural = (thing: string): boolean => PAIRS.test(thing);

/** "Supermarket candles" are several, "cast iron" is not. */
export const several = (thing: string): boolean => /[^sui]s$/i.test(thing);
const withArticle = (thing: string): string => (several(thing) || SUBSTANCES.test(thing) ? thing : `${/^(?:[aeio]|u(?!ni|se))/i.test(thing) ? 'an' : 'a'} ${thing}`);

/** The same as people say it when they talk about them all: "supermarket candles", "cast iron", "room sprays". */
export function asRivals(typed: string): string | null {
  const thing = lower(tidy(typed).replace(/^(?:a|an|the|my|your|their|our|using|buying)\s+/i, ''));
  if (!asRival(typed)) return null;
  // "A socket at the airport" stays one: the last word of it is not the thing.
  if (several(thing) || SUBSTANCES.test(thing) || /\s(?:from|at|of|in|with|for|on|to)\s/.test(thing)) return withArticle(thing);
  return /[^aeiou]y$/.test(thing) ? `${thing.slice(0, -1)}ies` : `${thing}${/(?:[sxz]|[cs]h)$/.test(thing) ? 'es' : 's'}`;
}

/** "Home cooks" as the templates want them: several people, in lowercase. Null when it does not name people. "People who sit at a desk all day" may take longer to say. */
export function asPeople(typed: string): string | null {
  const text = tidy(typed).replace(/^(?:the|for|all|our)\s+/i, '').split(/\s[–—-]\s|[,(:;]/)[0]!.trim();
  const people = lower(text);
  if (!text || text.split(' ').length > (/^(?:anyone|everyone|people|those)\s(?:who|with|that)\b/.test(people) ? 10 : 6)) return null;
  if (/^(?:anyone|everyone|people)\b/.test(people)) return people.replace(/^(?:anyone|everyone)/, 'people').replace(/\bwho (\w+)/, (_, verb: string) => `who ${{ is: 'are', has: 'have', does: 'do' }[verb] ?? verbOf(verb) ?? verb}`);
  return /[^s]s\b|\b(?:people|parents|men|women|children|folks)\b/.test(people) ? people : null;
}

/** The amount alone, the way it is said: "From $29.00/mo" becomes "$29 a month". */
export function asPrice(typed: string): string | null {
  const amount = /(?:[$€£¥]|(?:US|CA|AU)\$|CHF|kr)\s?\d[\d.,]*|\d[\d.,]*\s?(?:€|zł|(?:euros?|dollars?|pounds?|EUR|USD|GBP|CHF|kr)\b)/i.exec(typed)?.[0]?.replace(/[.,]$/, '').replace(/[.,]00\b/, '').replace(/([$€£])\s/, '$1');
  if (!amount) return null;
  const every = /(?:\/|\bper\b|\ba\b|\bevery\b)\s*(mo|month|week|wk|year|yr|day)/i.exec(typed)?.[1]?.toLowerCase();
  return every ? `${amount} a ${{ mo: 'month', wk: 'week', yr: 'year' }[every] ?? every}` : amount;
}

/** The doubt as a customer would type it, always a full sentence: "too heavy" becomes "it's too heavy". */
export function asDoubt(typed: string): string | null {
  const text = tidy(typed);
  if (!text || text.split(' ').length > 16) return null;
  if (/\?$/.test(text)) return text;
  if (/^(?:too|so|just|probably|not|only|hard|difficult)\s/i.test(text) || text.split(' ').every((w) => isAdjective(w))) return `it's ${lower(text)}`;
  if (/\b(?:i|it|they|you|he|she|this|that|we)\b|'s\b|n't\b|\b(?:is|are|will|would|does|do|looks?|sounds?|has|have|needs?|costs?)\b/i.test(text) || clauseOf(lower(text))) return lower(text);
  return `what about ${/^(?:the|a|an)\s/i.test(text) ? lower(text) : `the ${lower(text)}`}?`;
}

/** Measurements, wherever they are written. */
const SIZES = /\b\d+(?:[.,]\d+)?\s?(?:cm|mm|m|in|inch(?:es)?|ft|g|kg|oz|lbs?|ml|l|lit(?:re|er)s?|w|v|mah|gb|tb|packs?|pcs|pieces|count|ct|x)\b\.?|\b\d+(?:[.,]\d+)?["”]/gi;

/** How somebody made it, without saying that "it is": "Baked in Yorkshire", "Hand-poured in Leeds". */
export const PARTICIPLE = /^(?:made|built|designed|baked|brewed|woven|sewn|stitched|knitted|poured|printed|tested|grown|roasted|milled|pressed|mixed|cooked|carved|packed|recorded|filmed|written|translated|taught|hand(?:-?\w+)?)$/i;

const OPENS_VERB = /^(?:a|an|the|every|each|all|any|your|you|its|itself|what|how|when|where|who|up|down|out|off|away|back|evenly|faster|quickly|automatically|twice|less|more)$/i;
/** Whether it says what the product does, so that "it" can stand in front: "Heats evenly". A verb in front of one of those words is one, known or not. */
export function does(typed: string): boolean {
  const [head = '', next = ''] = tidy(typed).split(' ');
  if (!/[^s]s$/i.test(head) || /^drinks$/i.test(head) || clauseOf(lower(tidy(typed)))) return false;
  return verbOf(head) !== null || /^(?:locks|charges|connects|removes|lets|uses|sorts)$/i.test(head) || OPENS_VERB.test(next);
}

/** Whether somebody or something does something in it, with nothing missing: "Eggs slide right off", "You bake your first loaf on Sunday". */
export const isWhole = (typed: string): boolean => /^(?:it|they|you|we|this|that|there|i|every|each|nothing)\s/i.test(tidy(typed)) || clauseOf(lower(tidy(typed))) !== null;

/** The same about things that come in twos and more, such as boots and sheets: "They heat evenly." */
export const aboutMany = (sentence: string): string => sentence.replace(/^It's /, "They're ").replace(/^It (\w+)/, (_, verb: string) => `They ${verbOf(verb) ?? verb.replace(/s$/, '')}`);

/** A benefit from a list as something a person would say: "Heats evenly" becomes "It heats evenly." */
export function asSentence(typed: string): string {
  const text = tidy(typed);
  if (!text) return '';
  const end = /[?]$/.test(text) ? '' : '.';
  const words = text.split(' ');
  const head = firstWord(text);
  const say = (start: string) => `${start} ${lower(text)}${end}`;
  if (/^(?:it|they|you|we|this|that|there|no|never|i|every|each|nothing)$/i.test(head) || /^\d+ years (?:in|of)\s/i.test(text)) return upper(text) + end;
  if (/^(?:half|twice|as|so|now|also|pre-\w+|ready|less|yours)$/i.test(head) || PARTICIPLE.test(head) || /ly$/i.test(head)) return say("It's");
  // "1.4 kg" and "60% chicken" are what it is, "100 days to return it" is what you get.
  if (/^\d+\s?%/.test(text) || new RegExp(`^${SIZES.source}$`, 'i').test(text)) return say("It's");
  if (clauseOf(lower(text))) return upper(text) + end;
  if (/^\S+[- ](?:year|month|week|day)s? (?:warranty|guarantee|trial)$/i.test(text)) return say('You get a');
  if (/^(?:a|an|one|two|three|free|lifetime|\d+)$/i.test(head) || /^\d/.test(text)) return say('You get');
  if (does(text)) return say('It');
  // "Dry again by the evening" is what it is by then. "Dry your hands" is what somebody does.
  if (isAdjective(head) && verbOf(head) && !OPENS_VERB.test(words[1] ?? '')) return say("It's");
  if (verbOf(head) || /^(?:lock|charge|connect|remove|let|use)$/i.test(head)) return say('You');
  // "Oven safe to 260 °C" describes it; "stainless handle" names a part, which is said as it stands.
  const describes = words.some((w, i) => isAdjective(w) && (i === words.length - 1 || /^(?:to|for|in|on|and|after|with|enough|up)$/i.test(words[i + 1]!)));
  return describes ? say("It's") : upper(text) + end;
}

const GENERIC = /^(?:organic|premium|natural|wireless|smart|mini|portable|electric|handmade|new|classic|original|professional|adjustable|reusable|stainless|genuine|luxury|ultra|super|the|our|a|an)$/i;
/** Words that are never part of a brand, so a title in Capitals can be said in lowercase. */
const THINGS = new Set(('app bag balm bar bars bed belt bike blanket blender board book boots bottle bowl box bra bracelet brush butter cable camera candle cap case chair charger chocolate cleaner coat coffee comb course cover cream cup cushion diffuser dress drink drops duvet earbuds earrings filter food frame gloves granola grill gum gummies hat headphones honey hoodie jacket jar jeans jumper kettle kit knife '
  + 'lamp leggings light lipstick lotion machine mask mat mattress melts mirror mop mug necklace notebook oil organiser organizer pan pans pants pillow planner plate powder protein purifier rack razor ring robe roller rug scarf serum set shampoo sheets shirt shoes shorts skillet soap socks sofa speaker spray stand stool stroller sunglasses sunscreen supplement sweater table tea tent toothbrush towel towels toy tracker trainers treats trousers umbrella vacuum vase vest vitamins wallet watch wax wipes yoghurt').split(' '));

/** What it is made of, which a title in Capitals writes like a name. */
const STUFF = /^(?:carbon|steel|iron|cast|cotton|linen|wool|merino|leather|wood|wooden|oak|bamboo|ceramic|glass|silicone|titanium|copper|brass|silver|gold|cashmere|silk|down|memory|foam|soy|magnesium|zinc|retinol|collagen|vitamin|protein|aluminium|aluminum|plastic|rubber|stone|marble|canvas|denim|waterproof|lightweight|non-?stick)$/i;
/** Says too little alone: it is "the dog food", not "the food". In a title in Capitals only these come before it, anything else may be the name. */
const TWO_WORDS = /^(?:food|oil|bag|case|bottle|board|cream|butter|set|kit|box|light|stand|rack|pad|cover|game|holder|spray|powder|machine|cleaner|brush|melts|bed|toy|treats|wrap|course|app|book)$/i;
const IN_FRONT = /^(?:dog|cat|pet|baby|water|hot|phone|laptop|travel|gift|face|hand|eye|body|olive|peanut|almond|cutting|chopping|night|card|sleeping|tote|lunch|coffee|espresso|washing|desk|standing|yoga|hair|lip|online|video|photo|recipe|cook)$/i;

/** Words a title in ordinary spelling begins with, which are no name: "Oat hand cream", "Pocket power bank". */
const ORDINARY = /^(?:oat|chicken|beef|salmon|turkey|lamb|rice|almond|peanut|lemon|orange|apple|cherry|rose|lavender|mint|chilli|walnut|beech|birch|pine|morning|evening|everyday|weekend|summer|winter|kids?'?|men'?s|women'?s|baby|dog|cat|pocket|desk|travel|gift|hand|kitchen|garden|bath|night|boiler|window|carpet|house|car|bike|walking)$/i;
const isOrdinary = (word: string): boolean => ORDINARY.test(word) || GENERIC.test(word) || STUFF.test(word) || PARTICIPLE.test(word) || isAdjective(word) || /[^e]ed$/i.test(word);

/** The title without sizes, signs and what comes after it: "Boiler service with a fixed price" is "Boiler service". */
const plainTitle = (title: string): string => title.split(/\s[|–—-]\s|[,(:|]/)[0]!.replace(SIZES, ' ').replace(/[®™©]/g, '').replace(/^(?:the|our|a|an)\s+/i, '').replace(/\s+/g, ' ').trim()
  .replace(/^(\S+ \S+(?: \S+)*?) (?:with|for|from|at|by|in|on) [a-z].*$/, '$1');

/** The thing a title ends in, with the word it cannot do without: "candle", "dog food". Null when the title is only a name. */
export function thingIn(title: string): string | null {
  const words = plainTitle(title).split(' ').filter(Boolean);
  const last = words.at(-1) ?? '';
  // One word in lowercase is somebody typing a kind of thing, not a name.
  if (!THINGS.has(last.toLowerCase()) && (!/^[a-z]/.test(last) || /^(?:in|on|of|for|to|with|by|and|the|a|an)$/i.test(words.at(-2) ?? ''))) return null;
  const before = words.at(-2) ?? '';
  const needsIt = TWO_WORDS.test(last) ? !STUFF.test(before) : !THINGS.has(last.toLowerCase());
  return (needsIt && (/^[a-z]/.test(before) || IN_FRONT.test(before)) && !GENERIC.test(before) ? `${before} ${last}` : last).toLowerCase();
}

/** "a candle", "dog food", "an online course": as it stands behind a price or a question. */
export const oneOf = withArticle;

/** What people would call it in the middle of a sentence: "Halden 26 cm Carbon Steel Pan" becomes "the Halden pan", "Fig & Cedar candle" stays whole. */
export function spokenName(title: string): string {
  const name = plainTitle(title);
  const thing = thingIn(title);
  const words = name.split(' ').filter(Boolean);
  if (!thing) return name;
  // With one capital, in front of an ordinary word, it says what the thing is. Nothing in it is a name.
  if (words.length > 1 && words.length < 7 && isOrdinary(words[0]!) && !words.slice(1).some((w) => /^[A-Z]/.test(w))) return `the ${words.filter((w) => words.length < 3 || !GENERIC.test(w)).join(' ').toLowerCase()}`;
  // The name in front is what people remember. It ends where a material, a general word or an ordinary one begins.
  const front = words.slice(0, words.length - thing.split(' ').length);
  const ends = front.findIndex((w, i) => !/^(?:[A-Z0-9&+]|and$)/.test(w) || (!/^(?:&|\+|and)$/.test(front[i - 1] ?? '') && (GENERIC.test(w) || STUFF.test(w) || PARTICIPLE.test(w))));
  const own = front.slice(0, ends < 0 ? front.length : ends).slice(0, 4).join(' ').replace(/\s(?:&|\+|and)$/, '');
  if (own) return `the ${own} ${thing}`;
  // Without one, the material or kind says which one is meant: "the cotton sheets".
  return `the ${words.slice(-2).filter((w, i, all) => i === all.length - 1 || words.length === 2 || !GENERIC.test(w)).join(' ').toLowerCase()}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Counting and comparing

/** Words a second: a narrator, somebody talking to the camera, and the most anyone can follow. */
export const PACE = { narrator: 2.5, creator: 3, ceiling: 3.3 } as const;

/** How many words this is when read aloud. "$79" is three words, "2,140" is five. */
export function spokenWords(text: string): number {
  // "10cm" is said like "10", but where no spaces stand between words, there are others around the number.
  return text.split(/\s+/).reduce((sum, word) => {
    const digits = word.replace(/\D/g, '').length;
    if (!digits) return sum + countWords(word);
    return sum + (UNSPACED.test(word) ? countWords(word.replace(/[\d.,]+/g, '')) : 0) + ([1, 2, 4, 5, 6, 8][digits - 1] ?? digits) + (/[$€£%]/.test(word) ? 1 : 0) + (/\d[.]\d/.test(word) ? 1 : 0);
  }, 0);
}

/** Seconds it takes to say, with the breath between sentences. */
export function secondsToSay(text: string, pace: number = PACE.creator): number {
  const breaths = (text.trim().match(/[.!?…]["”’']?\s|[。！？](?=.)/g) ?? []).length;
  return Math.round((spokenWords(text) / pace + breaths * 0.2) * 10) / 10;
}

export { countWords };

const SMALL = new Set(("a an and are as at be been but by can did do does don't every for from get go got had has have he her his how i i'm i've if in is it it's its just like me my no not of on one or our out she so than that that's the their them then there there's these "
  + "they this to too up us was we were what when which who will with would you your you're").split(' '));
/** The words that carry meaning, for comparing two texts. */
export function keywords(text: string): string[] {
  const words = text.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) ?? [];
  return [...new Set(words.filter((w) => w.length > 1 && !SMALL.has(w)).map((w) => w.replace(/'s$/, '').replace(/(?<=\w{3})ies$/, 'y').replace(/(?<=\w{2}[^su])s$/, '')))];
}

/** How much of `part` is already in `whole`, 0..1. */
export function overlap(part: string, whole: string): number {
  const mine = keywords(part);
  if (!mine.length) return 0;
  const theirs = new Set(keywords(whole));
  return mine.filter((w) => theirs.has(w)).length / mine.length;
}

/** For telling whether two lines are the same apart from spelling and punctuation. */
export const sameLine = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
