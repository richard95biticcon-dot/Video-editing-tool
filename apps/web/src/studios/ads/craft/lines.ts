/**
 * Spoken lines for every beat of every structure, for writing a script without AI. The marketing data describes what a
 * beat has to do; these are words that do it. Each beat lists versions, best first. The first one whose facts are all
 * known is used, so nothing is claimed that the product page does not say. [Square brackets] are for the person to fill.
 */
import type { BeatRole } from '@cutroom/core/marketing';

/** What the voice says, and the text on screen. */
export type Version = readonly [vo: string, overlay: string];

const PROOF: Version[] = [
  ['"{quote}" That\'s a real review, word for word.', '{rating} out of 5, {reviews} reviews'],
  ['"{quote}" That\'s a real review, word for word.', 'one of our reviews'],
  ['{stat}. You can go and read them.', '{stat}'],
  ['{badge}. That wasn\'t us, by the way.', '{badge}'],
  ['{guarantee}. It says so on the page.', '{guarantee}'],
  ['Don\'t take my word for it. Here it is again.', 'same thing, second time'],
];
const TURN: Version[] = [['So. This is {product}.', '{product}']];
const DEMO: Version[] = [['{benefit} {benefit2} Just watch.', 'no trick to it'], ['{benefit} Just watch.', 'no trick to it'], ['Just watch this for a second.', 'watch the middle']];
const MECHANISM: Version[] = [
  ['Here\'s the difference. {feature}', 'the part that matters'],
  ['It\'s the {ingredient}. That\'s what does the work.', '{ingredient}'],
  ['Here\'s the difference. {benefit}', 'the part that matters'],
  ['Here\'s the difference. [the one thing it does that others cannot]', 'the part that matters'],
];
const PROBLEM: Version[] = [
  ['You know how it goes. {pain}, right when you\'re in a hurry.', 'every. single. time.'],
  ['Somebody told us, "{language}" We hear that a lot.', 'their words'],
  ['You\'ve probably got {competitor}. It\'s fine, until the day it isn\'t.', 'sound familiar?'],
  ['It\'s a small thing. That\'s why nobody ever fixes it.', 'sound familiar?'],
];
const AGITATE: Version[] = [['So you replace {competitor}, and it all starts again.', 'again. and again.'], ['And it adds up. Not today. Over a year.', 'now times 365']];
const COMPARISON: Version[] = [['On the left, {competitor}. On the right, {product}. Same job.', 'same test, both sides'], ['The usual one on the left. This one on the right. Same job.', 'same test, both sides']];
const OBJECTION: Version[] = [['"{objection}" Fair. {answer}', '"{objection}"'], ['"{objection}" Fair. [your honest answer, in one sentence]', '"{objection}"'], ['Is it for everyone? No. If yours still does the job, keep it.', 'honestly']];
const OFFER: Version[] = [['{product} is {price}. {offer}.', '{price}'], ['{product} is {price}. That\'s the price on the page, too.', '{price}'], ['The price is on the page, right next to it.', 'see the price']];
const BENEFIT: Version[] = [['{benefit}', '{short}'], ['{feature}', 'worth knowing'], ['[what they get out of it]', '']];
const STORY: Version[] = [['It started with {pain}. Nothing big. Just every single day.', ''], ['It started with something small that happened every single day.', '']];

/** For beats of structures without their own lines, and for beats somebody adds. */
export const BY_ROLE: Record<BeatRole, Version[]> = {
  hook: [['', '']], problem: PROBLEM, agitate: AGITATE, turn: TURN, mechanism: MECHANISM, demo: DEMO, benefit: BENEFIT, proof: PROOF, objection: OBJECTION, comparison: COMPARISON, story: STORY, offer: OFFER, cta: [],
};

/** One entry per beat of the structure. The hook and the ask are left out: both are chosen on their own. */
export const BY_STRUCTURE: Record<string, readonly (readonly Version[])[]> = {
  pas: [[], PROBLEM, AGITATE, TURN, DEMO, PROOF, []],
  'before-after-bridge': [
    [],
    [['This is before. {pain}, like every other day.', 'before'], ['This is before. A completely normal day.', 'before']],
    [['And this is after. {benefit}', 'after'], ['And this is after. Same spot, same light.', 'after']],
    [['One thing changed in between, and it\'s {product}. {feature}', 'what changed'], ['Only one thing changed in between, and it\'s {product}.', 'what changed']],
    [],
  ],
  'problem-demo-proof-cta': [
    [],
    [['Most people have {competitor} and just put up with {pain}.', 'the usual way'], ['Most people just put up with {pain}.', 'the usual way'], ...PROBLEM],
    [['This is {product}. {benefit} {benefit2}', 'watch closely'], ['This is {product}. {benefit} Just watch.', 'watch closely'], ['This is {product}. I\'ll just show you.', 'watch closely']],
    PROOF, [],
  ],
  testimonial: [
    [],
    [['Before this I had {competitor}. And {pain}, pretty much every day.', ''], ['[How it was before, in their own words]', '']],
    [['I nearly didn\'t buy it. I thought, "{objection}"', '"{objection}"'], ['I nearly didn\'t buy it, to be honest.', 'the honest bit']],
    [['So I tried it. {benefit}', 'in use since: [when]'], ['So I tried it at home. This is it.', 'in use since: [when]']],
    [['"{quote}"', 'her words, not ours'], ['[The one thing that changed, in their own words]', '']],
    [],
  ],
  listicle: [
    [],
    [['One. {benefit}', '1. {short}'], ['One. [the most visible reason]', '1.']],
    [['Two. {benefit2}', '2. {short2}'], ['Two. {feature}', '2.'], ['Two. [how it fits their day]', '2.']],
    [['Three. {benefit3}', '3. {short3}'], ['Three. {guarantee}.', '3. {guarantee}'], ['Three. {feature}', '3.'], ['Three. [the strongest reason]', '3.']],
    [['And the honest one: "{objection}" {answer}', 'the honest one'], ['And the honest one: "{objection}" [your honest answer]', 'the honest one'], ['And the honest one. It\'s not for everybody. [who should skip it]', 'the honest one']],
    [],
  ],
  'us-vs-them': [
    [],
    [['This is {competitor}. Watch what happens.', 'the usual one'], ['This is the usual one. Watch what happens.', 'the usual one']],
    [['Now {product}. Same thing, same time. {benefit}', 'this one'], ['Now {product}. Same thing, same time.', 'this one']],
    [['So that\'s the score. {benefit2} {feature}', 'the score'], ['So that\'s the score. {benefit}', 'the score'], ['So that\'s the score. You saw it yourself.', 'the score']],
    [],
  ],
  'founder-story': [
    [],
    [['It started with {pain}. I kept thinking somebody must have fixed this already.', ''], ['It started because I was annoyed. I kept thinking somebody must have fixed this already.', '']],
    [['The first version was bad. I still have it.', 'version one'], ['The first version was bad. I still have it.', 'version one']],
    [['There was one thing I wouldn\'t budge on. {feature}', 'the one rule'], ['There was one thing I wouldn\'t budge on. [what it is]', 'the one rule']],
    [['And now people write to me and say, "{quote}"', 'a real review'], ['{stat}. I still read them.', '{stat}'], ['And now it\'s in other people\'s homes. That still feels strange.', 'today']],
    [],
  ],
  unboxing: [
    [],
    [['I ordered it because of {pain}. So let\'s see.', 'will it fix it?'], ['I\'ve been going back and forth on this one. So let\'s see.', 'worth it?']],
    [['Okay. {feature} You notice that straight away.', 'first touch'], ['Okay. [the first thing you notice when you pick it up]', 'first touch']],
    [['First go, straight out of the box. {benefit}', 'minutes later'], ['First go, straight out of the box.', 'minutes later']],
    [['So that\'s {product}, for {price}.', '{price}'], ...OFFER],
    [],
  ],
  'myth-bust': [
    [],
    [['And I get it. Everybody has {competitor}, so it must be right.', '"everybody has one"'], ['And I get it. It sounds right, because everyone says it.', '"everyone knows that"']],
    [['Here\'s what that leaves out. {feature}', 'the part nobody mentions'], ['Here\'s what that leaves out. {benefit}', 'the part nobody mentions'], ['Here\'s what that leaves out. [the one fact that does not fit]', 'the part nobody mentions']],
    [['So here are both, side by side. I\'ll stop talking.', 'same test, both sides']],
    [['Try it this way instead. {benefit}', 'do this instead'], ['Try it this way instead, just once.', 'do this instead']],
    [],
  ],
  'skit-pov': [
    [],
    [['"Is that new?" "It\'s {product}." "You already have {competitor}." "I know."', 'him / me'], ['"Is that new?" "Maybe." "What was wrong with the old one?"', 'him / me']],
    [['"Just try it."', '']],
    [['"Oh." "Yeah." "Okay, that\'s annoying."', '{product}']],
    [],
  ],
  'street-interview': [
    [],
    [['[Three or four short answers, the best one last]', 'the word they keep using']],
    [['"Here. You try it."', 'their first go']],
    [['[Their reaction, word for word. Keep the one who shrugs.]', 'word for word']],
    [],
  ],
  'one-shot-demo': [[], [['I\'m just going to do it, and you can watch. {benefit}', 'start to finish'], ['I\'m just going to do it, and you can watch.', 'start to finish']], [['And that\'s it. {benefit2}', 'done'], ['And that\'s it. Done.', 'done']], []],
  'offer-retargeting': [
    [],
    [['{product}, {price}. {offer}.', '{price}'], ['{product}, {price}. Same one you looked at.', '{price}'], ...OFFER],
    [['Still not sure? {guarantee}.', '{guarantee}'], ['Still not sure? "{quote}"', 'a real review'], ['Still not sure? Read the reviews first. That\'s what I\'d do.', 'take your time']],
    [],
  ],
  'objection-crusher': [
    [], OBJECTION,
    [['And yes, it\'s {price}. Divide that by every day you\'ll use it.', '{price} ÷ 365'], ['And the other one. "{objection2}" {answer2}', '"{objection2}"'], ['And add up what the usual way costs you in a year. Go on.', 'do the sum']],
    PROOF, [],
  ],
  'mechanism-explainer': [
    [],
    [['Take {competitor}. It\'s fine, until one day. {pain}.', 'the usual way'], ['Most of them work the same way, so they fail the same way.', 'the usual way']],
    MECHANISM,
    [['And there it is, happening. {benefit}', 'right there'], ['And there it is, happening.', 'right there']],
    PROOF, [],
  ],
  'routine-day': [
    [],
    [['Morning. Nothing special. This is where {pain} used to come in.', '7:10'], ['Morning. Nothing special.', '7:10']],
    [['And then this. {benefit}', '12:30'], ['And then this. I do like this part.', '12:30']],
    [['By the evening I\'ve forgotten about it. That\'s sort of the point.', '21:40']],
    [],
  ],
  'text-over-broll': [[], [['', '{pain}. again.'], ['', 'you know the feeling']], [['', '{benefit}'], ['', 'it doesn\'t have to be like that']], []],
  'stress-test': [
    [],
    [['Round one. Nobody would ever do this at home.', 'round 1']],
    [['Okay. One more. This one\'s worse.', 'round 2']],
    [['Right. Let\'s look at it properly, scratches included. {benefit}', 'what broke, what didn\'t'], ['Right. Let\'s look at it properly, scratches included.', 'what broke, what didn\'t']],
    [],
  ],
};

/** Who or what has to be real for a structure to be honest. Shown before choosing it. */
export const NEEDS_REAL: Record<string, string> = {
  testimonial: 'Needs a real customer. The lines here only show the shape; swap in what they really said.',
  'founder-story': 'Needs the real founder, saying what really happened.',
  'street-interview': 'Needs real people and real answers.',
  'one-shot-demo': 'Needs one real take without a cut.',
  'stress-test': 'Needs a real test, damage included.',
  unboxing: 'Needs someone opening it on camera.',
  'routine-day': 'Needs one person through a real day.',
  'skit-pov': 'Needs someone willing to act.',
};

// ---------------------------------------------------------------------------------------------------------------------
// The ask

/** Extra endings made of the shop's own terms. They come before the library's, because they are known to be true. */
export const OWN_ENDINGS: { id: string; name: string; warm: boolean | null; versions: Version[]; why: string }[] = [
  { id: 'terms', name: 'The terms', warm: true, versions: [['{tryit} {guarantee}.', '{guarantee}']], why: 'Says exactly what happens if it goes wrong, which removes the last reason to wait.' },
  { id: 'the-offer', name: 'The offer', warm: true, versions: [['{offer}. It\'s on the page.', '{offer}']], why: 'A reason to do it today. It has to be live on the page.' },
  { id: 'price-plain', name: 'The price, plainly', warm: true, versions: [['It\'s {price}. Go have a look.', '{price}']], why: 'Saying the price out loud sorts out who should tap.' },
  { id: 'reviews-first', name: 'Read the reviews first', warm: null, versions: [['Go read the reviews, all {reviews} of them. The bad ones too.', '{rating} out of 5'], ['Go read the reviews. The bad ones too.', '{rating} out of 5']], why: 'Pointing at the mixed reviews is more convincing than pointing at the perfect ones.' },
];
