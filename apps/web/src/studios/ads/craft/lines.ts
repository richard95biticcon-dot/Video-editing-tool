/**
 * Spoken lines for every beat of every structure, for writing a script without AI. The marketing data describes what a
 * beat has to do; these are words that do it. Each beat lists versions, best first. The first one whose facts are all
 * known is used, so nothing is claimed that the product page does not say, and nobody's life is made up. What only the
 * owner or a customer can say stands in [square brackets], for the person to fill in.
 */
import type { Awareness, BeatRole } from '@cutroom/core/marketing';

/** What the voice says, and the text on screen, which may name several split by " | ": the first whose facts are known is used. */
export type Version = readonly [vo: string, overlay: string];

/** On screen instead of a text: a short fact that no voice line of the script says. */
export const DETAIL = '*';

/** Never "a real review": the platforms look for those words, and somebody who has to say it is not believed. */
const REVIEWS = '{rating} out of 5, {crowd} | from a review';
const NAME = '{title}';
const NAME_AND_PRICE = '{title}, {price} | {title}';

const PROOF: Version[] = [
  ['"{quote}" That\'s {by}.', REVIEWS],
  ['"{quote2}" That\'s {by2}.', REVIEWS],
  ['{crowd}. {rating} out of 5.', NAME],
  ['{stat}.', NAME],
  ['{badge}.', NAME],
];
const TURN: Version[] = [['This is {product}.', NAME], ['Here it is.', NAME]];
const DEMO: Version[] = [['{benefit} {benefit2}', DETAIL], ['{benefit}', DETAIL], ['{benefit2}', DETAIL], ['{feature}', DETAIL], ['[What it does for them, in one sentence]', '']];
const DIFFERENCE: Version[] = [['Here\'s the difference. {feature}', DETAIL], ['Here\'s the difference. {contrast}', DETAIL], ['{contents}', 'read the label'], ['{made}', NAME]];
const MECHANISM: Version[] = [...DIFFERENCE, ['Here\'s the difference. [The one thing it does that others cannot]', '']];
const PROBLEM: Version[] = [
  ['{painsaid}', 'sound familiar?'],
  ['{painsaid2}', 'sound familiar?'],
  ['Somebody told us, "{language}"', 'their words, not ours'],
  ['Most people make do with {rivals}.', 'the usual way'],
  ['[What goes wrong today, in one sentence]', ''],
];
const AGITATE: Version[] = [['{costly} Add that up.', 'now add it up'], ['{painsaid2}', 'and then this'], ['Most people make do with {rivals}.', 'the usual way'], ['And next time it\'s the same again.', 'again']];
const COMPARISON: Version[] = [['There are {rivals}. And then there\'s this. {contrast}', NAME], ['Most people make do with {rivals}.', 'the usual way'], ['[What the usual one does, and what this one does]', '']];
const DOUBTS: Version[] = [['"{doubt}" {reply}', 'here\'s the honest answer'], ['"{doubt2}" {reply2}', 'here\'s the honest answer']];
const OBJECTION: Version[] = [...DOUBTS, ['"{objection}" [Your honest answer, in one sentence]', ''], ['{terms}', '{guarantee}'], ['[The doubt you hear most, and your honest answer]', '']];
const DEAL = '{deal} | {title}';
const PRICE: Version[] = [['It\'s {price}{oroffer}. {share}', '{price}'], ['It\'s {price}{oroffer}.', '{price}'], ['It\'s {price}.', '{price}'], ['{offer}. {share}', DEAL], ['{offer}.', DEAL]];
const OFFER: Version[] = [...PRICE, ['[What it costs]', '']];
const BENEFIT: Version[] = [['{benefit}', DETAIL], ['{benefit2}', DETAIL], ['{benefit3}', DETAIL], ['{feature}', DETAIL], ['{lasting}', DETAIL], ['[What they get out of it]', '']];
const STORY: Version[] = [['{madeby}', '{mademore} | {title}'], ['{made}', NAME], ['{painsaid}', 'sound familiar?'], ['[What happened, with the day and the place]', '']];

/** For beats of structures without their own lines, and for beats somebody adds. */
export const BY_ROLE: Record<BeatRole, Version[]> = {
  hook: [['', '']], problem: PROBLEM, agitate: AGITATE, turn: TURN, mechanism: MECHANISM, demo: DEMO, benefit: BENEFIT, proof: [...PROOF, ['{terms}', '{guarantee}'], ['[One review, word for word]', '']], objection: OBJECTION, comparison: COMPARISON, story: STORY, offer: OFFER, cta: [],
};

/**
 * The structure that puts together only what is known. Each beat offers its lines, the writer takes the set that fits the
 * time and says nothing twice, and a beat with nothing to say is left out.
 */
export const SAYS_WHAT_IT_CAN = 'photo-story';

/** One entry per beat of the structure. The hook and the ask are left out: both are chosen on their own. */
export const BY_STRUCTURE: Record<string, readonly (readonly Version[])[]> = {
  [SAYS_WHAT_IT_CAN]: [
    [],
    [
      ['This is {product}. {senses}', NAME], ['This is {product}. {happens}', NAME], ['This is {product}. {benefit}', NAME], ['This is {product}. {benefit2}', NAME], ['This is {product}. {feature}', NAME],
      ['{senses}', NAME], ['{happens}', NAME], ['This is {product}.', NAME],
    ],
    [['{made}', ''], ['{contents}', ''], ['{benefit}', ''], ['{benefit2}', ''], ['{benefit3}', ''], ['{feature}', ''], ['{lasting} That\'s {unitprice}.', '{sum}'], ['{lasting}', '']],
    PROOF, PRICE, [],
  ],
  pas: [[], PROBLEM, AGITATE, TURN, DEMO, BY_ROLE.proof, []],
  'before-after-bridge': [
    [],
    [['Before. {painsaid}', 'before'], ['Before. [What it looks like on a normal day]', 'before']],
    [['After. {happens}', 'after'], ['After. [What is different now]', 'after']],
    [['The only thing that changed is {product}. {feature}', 'what changed'], ['The only thing that changed is {product}.', 'what changed']],
    [],
  ],
  'problem-demo-proof-cta': [
    [], PROBLEM,
    [['This is {product}. {benefit} {benefit2}', DETAIL], ['This is {product}. {benefit}', DETAIL], ['This is {product}. {feature}', DETAIL], ['This is {product}. [What it does, while we watch it]', NAME]],
    BY_ROLE.proof, [],
  ],
  testimonial: [
    [],
    [['[How it was before, in their own words]', '']],
    [['"{objection}" [Why they tried it anyway]', 'the honest bit'], ['[What nearly stopped them, and why they tried it]', 'the honest bit']],
    [['[How they use it, and since when]', NAME]],
    [['"{quote}"', '{by}'], ['[The one thing that changed, in their own words]', '']],
    [],
  ],
  listicle: [
    [],
    [['One. {benefit}', '1. {short}'], ['One. [The reason people see first]', '1.']],
    [['Two. {benefit2}', '2. {short2}'], ['Two. {feature}', '2. {detail}'], ['Two. [How it fits their day]', '2.']],
    [['Three. {benefit3}', '3. {short3}'], ['Three. {feature}', '3. {detail}'], ['Three. {lasting}', '3.'], ['Three. {terms}', '3. {guarantee}'], ['Three. [The reason to remember]', '3.']],
    [['And the honest one. "{doubt}" {answer}', 'the honest one'], ['And the honest one. "{objection}" [Your honest answer]', 'the honest one'], ['And the honest one. [What it cannot do, and who should skip it]', 'the honest one']],
    [],
  ],
  'us-vs-them': [
    [],
    [['Most people make do with {rivals}.', 'the usual one'], ['This is the usual one.', 'the usual one']],
    [['This is {product}. {contrast}', 'this one'], ['This is {product}. {benefit}', 'this one'], ['This is {product}.', 'this one']],
    [['{benefit2} {lasting}', DETAIL], ['{benefit2}', DETAIL], ['{benefit}', DETAIL], ['{feature}', DETAIL], ...PRICE, ['[Two or three differences that anybody can check]', '']],
    [],
  ],
  'founder-story': [
    [],
    [['[What started it: the day, the place, what annoyed you]', '']],
    [['[What went wrong at first]', 'version one']],
    [['{made}', NAME], ['[The one thing you would not give up on]', 'the one rule']],
    [['And now people write things like this. "{quote}"', 'from a review'], ['And now? {crowd}.', NAME], ['[One customer, one moment]', 'today']],
    [],
  ],
  unboxing: [
    [],
    [['[Why it was ordered, said while the tape is being cut]', '']],
    [['[The first thing you notice when you pick it up]', 'first touch']],
    [['[Using it for the first time, straight out of the box]', 'minutes later']],
    [['That\'s {product}, for {price}.', '{price}'], ...OFFER],
    [],
  ],
  'myth-bust': [
    [],
    [['People say, "{doubt}"', 'what everybody says'], ['People say, "{objection}"', 'what everybody says'], ['[What everybody believes, said the way they say it]', 'what everybody says']],
    [['{answer}', 'the part nobody mentions'], ['[The one fact that does not fit]', 'the part nobody mentions']],
    [['So here it is. See for yourself.', 'one test']],
    [['{benefit}', DETAIL], ['{contrast}', DETAIL], ['[What to do instead]', '']],
    [],
  ],
  'skit-pov': [
    [],
    [['"Is that new?" "It\'s {product}." "You already have {rivals}." "I know."', 'them / me'], ['"Is that new?" "Maybe." "What was wrong with the old one?"', 'them / me']],
    [['"Just try it."', '']],
    [['"Oh." "Yeah."', NAME]],
    [],
  ],
  'street-interview': [
    [],
    [['[Three or four short answers, the best one last]', 'the word they keep using']],
    [['"Here. You try it."', 'their first go']],
    [['[What they say, word for word. Keep the one who shrugs.]', 'word for word']],
    [],
  ],
  'one-shot-demo': [[], [['{happens} Here it is, in one go.', 'start to finish'], ['Here it is, in one go.', 'start to finish']], [['And that\'s it. {benefit2}', 'done'], ['And that\'s it.', 'done']], []],
  'offer-retargeting': [
    [], OFFER,
    [['Still not sure? {terms}', '{guarantee}'], ['Still not sure? "{quote}" That\'s {by}.', REVIEWS], ['Still not sure? {crowd}, {rating} out of 5.', NAME], ['Still not sure? Take your time. It\'s all on the page.', NAME]],
    [],
  ],
  'objection-crusher': [
    [], OBJECTION,
    [['"{doubt2}" {reply2}', 'here\'s the honest answer'], ['And the price? {lasting} That\'s {unitprice}.', '{sum}'], ['And the price? It\'s {price}{oroffer}.', '{price}'], ['{terms}', '{guarantee}'], ['[The second doubt, and your honest answer]', '']],
    BY_ROLE.proof, [],
  ],
  'mechanism-explainer': [[], [['Most people make do with {rivals}.', 'the usual way'], ...PROBLEM], MECHANISM, DEMO, BY_ROLE.proof, []],
  'routine-day': [
    [],
    [['[Morning: what comes before it]', '7:10']],
    [['[The moment it is used, and what that used to be like]', '12:30']],
    [['[The evening: what they do instead]', '21:40']],
    [],
  ],
  'text-over-broll': [[], [['', '{painsaid}'], ['', '{opening}'], ['', '{title}']], [['', '{senses}'], ['', '{benefit}'], ['', '{contrast}'], ['', '{title}, {price}'], ['', '{title}']], []],
  'product-and-price': [[], [['', '{title}, {price}'], ['', '{title}']], []],
  'stress-test': [[], [['Round one. [What you do to it]', 'round 1']], [['Round two. [Something worse]', 'round 2']], [['[What broke, and what did not]', 'the damage']], []],
};

/** The one thing worth knowing, for the argument the ad makes. Where an angle is not listed, any of the others will do. */
const SWITCH: Version[] = [['There are {rivals}. And then there\'s this. {contrast}', ''], ...DIFFERENCE.slice(0, 2)];
const SUM: Version[] = [['{lasting} That\'s {unitprice}.', '{sum}'], ['That\'s {unitprice}.', '{sum}']];
const HANDS: Version[] = [['{madeby}', '{mademore}'], ['{made}', '']];
const DOUBT: Version[] = DOUBTS.map(([vo]) => [vo, '']);
export const BY_ANGLE: Record<string, readonly Version[]> = {
  'us-vs-them': SWITCH, 'failed-alternatives': SWITCH, 'easy-switch': SWITCH, 'same-spec-less-money': SWITCH, 'new-mechanism': DIFFERENCE.slice(0, 2), 'cost-math': SUM, 'hidden-cost': SUM,
  'craft-and-care': HANDS, 'founder-mission': HANDS, 'gift-worthy': HANDS, 'ritual-upgrade': [['{senses}', ''], ...HANDS], 'up-close': [['{senses}', ''], ...HANDS],
  'ingredient-truth': [['{contents} {without}', 'read the label'], ['{contents}', 'read the label'], ['{without}', 'read the label']], 'safe-to-try': [['{terms}', '{guarantee}']], 'doubter-convinced': DOUBT, 'myth-bust': DOUBT,
  'first-use-moment': [['{happens}', '']], 'time-back': [['{happens}', '']], 'expert-pick': [['{badge}.', '']],
  'social-proof-scale': [['{crowd}. {rating} out of 5.', ''], ['"{quote2}" That\'s {by2}.', '']],
};

/** Who or what has to be real for a structure to be honest. Shown before choosing it. */
export const NEEDS_REAL: Record<string, string> = {
  testimonial: 'Needs a real customer. The brackets say what to ask them.',
  'founder-story': 'Needs the real founder, saying what really happened.',
  'street-interview': 'Needs real people and real answers.',
  'one-shot-demo': 'Needs one real take without a cut.',
  'stress-test': 'Needs a real test, damage included.',
  unboxing: 'Needs someone opening it on camera.',
  'routine-day': 'Needs one person through a real day.',
  'skit-pov': 'Needs someone willing to act.',
};
/** Cannot be made of photos: the point is to see it happen. */
export const NEEDS_FILM: ReadonlySet<string> = new Set(['testimonial', 'street-interview', 'one-shot-demo', 'stress-test', 'unboxing', 'routine-day', 'skit-pov', 'myth-bust', 'before-after-bridge']);

// ---------------------------------------------------------------------------------------------------------------------
// The ask

const ANYBODY: readonly Awareness[] = ['unaware', 'problem', 'solution', 'product', 'most'];
const WARM: readonly Awareness[] = ['solution', 'product', 'most'];

/** Endings made of the shop's own terms. They come before the library's, because they are known to be true. `read` stands on the closing card when nobody says it. */
export const OWN_ENDINGS: { id: string; name: string; stages: readonly Awareness[]; versions: Version[]; read: string; why: string }[] = [
  { id: 'in-time', name: 'The last day to order', stages: ANYBODY, versions: [['Order by {orderby} and it\'s there for {occasion}.', 'order by {orderby}'], ['Order by {orderby}.', NAME_AND_PRICE]], read: 'order by {orderby}', why: 'A date that is true moves more people than a discount. Take the ad down on that day.' },
  { id: 'the-offer', name: 'The offer', stages: WARM, versions: [['{offer}. It\'s on the page.', NAME_AND_PRICE]], read: '{offer}', why: 'A reason to do it today. It has to be live on the page.' },
  { id: 'terms', name: 'The terms', stages: WARM, versions: [['{tryit} {terms}', '{guarantee}'], ['{terms} Have a look.', '{guarantee}']], read: '{guarantee}', why: 'Says exactly what happens if it goes wrong, which removes the last reason to wait.' },
  { id: 'price-plain', name: 'The price, plainly', stages: WARM, versions: [['It\'s {price}. Have a look.', NAME_AND_PRICE]], read: NAME_AND_PRICE, why: 'Saying the price out loud sorts out who should tap.' },
  { id: 'reviews-first', name: 'Read the reviews first', stages: ['problem', 'solution', 'product'], versions: [['Read the reviews first. There are {reviews} of them.', NAME_AND_PRICE]], read: 'read the reviews first', why: 'Sending people to read what others say shows that there is nothing to hide.' },
  { id: 'have-a-look', name: 'Have a look', stages: ANYBODY, versions: [['Have a look. It\'s all on the page.', NAME_AND_PRICE]], read: 'take a look', why: 'Asks for nothing but a look, which is all somebody will give who has just met it.' },
];
