/**
 * Patterns made only of what the shop or a customer has said already. Nobody has to act and nothing is invented, so
 * these are what gets offered without being asked for. The library has many more. Each of those says what has to be true
 * before it may run, and waits until somebody picks it.
 */
import type { HookPattern } from '@cutroom/core/marketing';

interface OwnPattern extends Omit<HookPattern, 'modes'> {
  /** What has to be true, whichever line is used. */
  rule: string;
  /** The camera has to show it happening. */
  shown?: true;
}

/** Text on screen may name several, best first, split by " | ": the first whose facts are all known is used. */
const PATTERNS: OwnPattern[] = [
  {
    id: 'what-it-is-like', name: 'What it is like', family: 'visual', awareness: ['unaware', 'problem', 'solution', 'product'], shot: 'macro-texture',
    why: 'Nobody can smell, taste or touch a video. Said slowly over a close picture, the words do it for them.',
    verbal: ['{senses}', 'Close your eyes. {senses}', 'You can\'t {sense} a video, so I\'ll tell you. {senses}'],
    onScreen: ['what it {sense}s like', '{title}', 'what it {sense}s like'],
    visual: ['{product} so close that it fills the frame, one slow move along it.', '{product} alone in soft light, nothing else in the frame.'],
    angles: ['up-close', 'gift-worthy', 'ritual-upgrade', 'season-moment', 'craft-and-care', 'first-use-moment', 'ingredient-truth'],
    rule: 'Only what it really smells, tastes, sounds or feels like.', avoidWhen: 'The words are general. "Fresh" says nothing, "cut grass" does.', example: 'Fig leaf first. Then cedar. Then a little smoke.',
  },
  {
    id: 'said-out-loud', name: 'Their problem, said out loud', family: 'callout', awareness: ['unaware', 'problem', 'solution'], shot: 'problem-scenario',
    why: 'Somebody who has thought exactly that stops to hear who else has.',
    verbal: ['{painsaid}'], onScreen: ['you\'re not the only one'],
    visual: ['The moment it goes wrong, from where they stand.'],
    angles: ['unnamed-problem', 'failed-alternatives', 'hidden-cost', 'gift-worthy', 'time-back', 'identity-fit', 'us-vs-them', 'season-moment'],
    rule: 'It has to be something people really tell you.', avoidWhen: 'You guessed it. Take it from what people write to you.', example: 'You never know what to give.',
  },
  {
    id: 'asked-plainly', name: 'Their problem, as a question', family: 'question', awareness: ['unaware', 'problem', 'solution'], shot: 'problem-scenario',
    why: 'Whoever has the problem says yes before they know it is an ad. Everybody else scrolls on, which is fine.',
    verbal: ['{painasked}', 'Be honest. {painasked}'], onScreen: ['here\'s one answer', 'here\'s one answer'],
    visual: ['The moment it goes wrong, from where they stand.', 'Somebody stops halfway through it and looks up.'],
    angles: ['unnamed-problem', 'failed-alternatives', 'hidden-cost', 'gift-worthy', 'time-back', 'identity-fit', 'season-moment'],
    rule: 'The next line has to be your answer to it.', avoidWhen: 'Hardly anybody would say yes.', example: 'Never know what to give?',
  },
  {
    id: 'customer-words', name: 'In their own words', family: 'callout', awareness: ['unaware', 'problem', 'solution'], shot: 'problem-scenario',
    why: 'People stop for a sentence they have said themselves. No copywriter can beat it, because it is not copy.',
    verbal: ['"{language}" If you\'ve ever said that, stay a second.', '"{language}"', 'Somebody told us, "{language}"'],
    onScreen: ['their words, not ours', 'who else says this?', 'word for word'],
    visual: ['The exact moment that makes someone say it, filmed from where they stand.', 'Someone says it to themselves, not to the camera, in the middle of the chore.'],
    angles: ['unnamed-problem', 'identity-fit', 'failed-alternatives', 'hidden-cost', 'time-back', 'doubter-convinced', 'founder-mission'],
    rule: 'It has to be something a customer really said.', avoidWhen: 'You made the sentence up. Take it from a review, an email or a comment.', example: '"I just want one pan that doesn\'t hate me."',
  },
  {
    id: 'this-ones-for', name: 'This one is for them', family: 'callout', awareness: ['unaware', 'problem', 'solution'], shot: 'product-hero',
    why: 'Whoever it names looks up. Whoever it sends away was not going to buy.',
    verbal: ['This one\'s for {audience}. Everybody else, carry on.'], onScreen: ['{title}, {price} | {title}'],
    visual: ['{product} where one of them would keep it.'],
    angles: ['identity-fit', 'gift-worthy', 'unnamed-problem', 'season-moment', 'first-use-moment'],
    rule: 'It has to be right for them, and not only for them.', avoidWhen: 'The group is defined by health, age, race, religion, sexuality or money trouble. Name the job, the hobby or the habit.', example: 'This one\'s for people who drink their first cup standing up. Everybody else, carry on.',
  },
  {
    id: 'present-wanted', name: 'Still looking for a present', family: 'question', awareness: ['problem', 'solution', 'product', 'most'], shot: 'product-hero',
    why: 'In the weeks before a date, half the people scrolling have a name on their list and no idea.',
    verbal: ['Still looking for {agift}?', 'If you still need {agift}, here\'s one.'], onScreen: ['{title}, {price} | {title}', 'order by {orderby} | {title}, {price} | {title}'],
    visual: ['{product} filling the frame, ready to give.', '{product} beside a box and a ribbon.'],
    angles: ['gift-worthy', 'season-moment', 'real-scarcity'],
    rule: 'Only while it can still arrive in time.', avoidWhen: 'The date has passed. Take the ad down on that day.', example: 'Still looking for a Christmas present?',
  },
  {
    id: 'present-sorted', name: 'That is one present sorted', family: 'offer', awareness: ['problem', 'solution', 'product', 'most'], shot: 'offer-end-card',
    why: 'It sells one thing less to think about, which is what people are short of before a date.',
    verbal: ['That\'s {agift} sorted. {price}.', 'Order by {orderby} and it\'s there for {occasion}.'], onScreen: ['{title}', '{title}, {price} | {title}'],
    visual: ['{product} wrapped, with a name tag on it.', 'A calendar with one day circled, {product} in front of it.'],
    angles: ['gift-worthy', 'season-moment', 'real-scarcity'],
    rule: 'The last day to order has to be the one on your page.', avoidWhen: 'You cannot promise that it arrives in time.', example: "That's a Christmas present sorted. £28.",
  },
  {
    id: 'do-the-sum', name: 'What one use costs', family: 'comparison', awareness: ['solution', 'product', 'most'], shot: 'offer-end-card',
    why: 'A price has nothing to stand next to until somebody says how long the thing lasts.',
    verbal: ['{price} for {athing}? {lasting}', '{price} works out at {unitprice}.', '{unitprice}. That\'s what {product} costs.'], onScreen: ['{unitprice}', '{sum}', '{sum}'],
    visual: ['{product} with its price beside it.', 'The sum, written by hand on a piece of paper.'],
    angles: ['cost-math', 'hidden-cost', 'same-spec-less-money', 'doubter-convinced', 'us-vs-them'],
    rule: 'How long it lasts has to be true for everybody who buys it.', avoidWhen: 'Most people use it less than your sum needs.', example: '£28 for a candle? It burns for 50 hours.',
  },
  {
    id: 'who-made-it', name: 'Who made it, and where', family: 'story', awareness: ['unaware', 'problem', 'solution', 'product'], shot: 'founder-workspace',
    why: 'Most things in the feed come from nowhere. A place and a pair of hands are easy to remember.',
    verbal: ['{madeby}', '{made}', '{product} comes from {place}.'], onScreen: ['{mademore} | {title}', '{title}', '{maderun}'],
    visual: ['Hands at work on it, in the room where it is made.', '{product} on the bench it was made on.'],
    angles: ['craft-and-care', 'founder-mission', 'gift-worthy', 'ingredient-truth', 'up-close', 'us-vs-them'],
    rule: 'Only if it really is made there, in that way.', avoidWhen: 'Only the last step happens there.', example: 'Somebody in Leeds poured this by hand.',
  },
  {
    id: 'what-is-in-it', name: 'What is in it, and what is not', family: 'listicle', awareness: ['solution', 'product'], shot: 'macro-texture',
    why: 'A short list, read out without a comment, sounds like somebody with nothing to hide.',
    verbal: ['{contents}', '{without}', 'First, what\'s not in it. {without}'], onScreen: ['read the label', '{inside} | {title}', '{inside} | {title}'],
    visual: ['The label, close enough to read.', 'What it is made of, laid out beside {product}.'],
    angles: ['ingredient-truth', 'craft-and-care', 'new-mechanism', 'same-spec-less-money', 'up-close', 'us-vs-them'],
    rule: 'It has to say the same on the label.', avoidWhen: 'The list needs explaining.', example: "What's in it? 60% chicken.",
  },
  {
    id: 'compare-plainly', name: 'The usual ones, and this one', family: 'comparison', awareness: ['solution', 'product'], shot: 'product-hero',
    why: 'It names what they have at home and gives one reason to look at something else.',
    verbal: ['There are {rivals}. And then there\'s this. {contrast}'], onScreen: ['{title}, {price} | {title}'],
    visual: ['{product} beside the usual one, same light, same table.'],
    angles: ['us-vs-them', 'failed-alternatives', 'new-mechanism', 'ingredient-truth', 'easy-switch', 'same-spec-less-money'],
    rule: 'Say nothing about the others that you could not prove.', avoidWhen: 'The difference is a matter of taste.', example: "There are supermarket candles. And then there's this. Soy wax, no paraffin.",
  },
  {
    id: 'keep-yours', name: 'Then keep what you have', family: 'contrarian', awareness: ['problem', 'solution', 'product'], shot: 'product-hero',
    why: 'An ad that sends the wrong people away is believed by the right ones.',
    verbal: ['If you\'re happy with {rivals}, this isn\'t for you.', 'If you can live with {pain}, keep your money.'], onScreen: ['{title}, {price} | {title}', '{title}, {price} | {title}'],
    visual: ['{product} alone in the frame, nobody selling it.'],
    angles: ['us-vs-them', 'failed-alternatives', 'cost-math', 'hidden-cost', 'easy-switch', 'identity-fit'],
    rule: 'Mean it: the ad says who should not buy.', avoidWhen: 'The next sentence takes it back.', example: "If you're happy with supermarket candles, this isn't for you.",
  },
  {
    id: 'review-line', name: 'One real review', family: 'proof', awareness: ['solution', 'product', 'most'], shot: 'review-scroll',
    why: 'One specific sentence from a stranger is easier to believe than a rating, and it was never written to sell.',
    verbal: ['"{quote}"', 'I\'m just going to read you one review. "{quote}"', '"{quote}" I didn\'t write that. {author} did.'],
    onScreen: ['{rating} out of 5, {crowd} | {author}, in a review', '{author}, in a review', 'from a review, word for word'],
    visual: ['The review on a phone held up to the lens, {product} out of focus behind it.', 'A thumb scrolls through reviews and stops on this one.'],
    angles: ['social-proof-scale', 'doubter-convinced', 'safe-to-try', 'first-use-moment', 'ritual-upgrade', 'failed-alternatives', 'gift-worthy', 'easy-switch'],
    rule: 'Use it word for word, and keep the original.', avoidWhen: 'The review was edited, paid for or written by someone who works for you.', example: '"My eggs slide right off after a week."',
  },
  {
    id: 'the-number', name: 'The number, nothing else', family: 'proof', awareness: ['solution', 'product', 'most'], shot: 'text-card',
    why: 'A figure that nobody explains or praises reads like a fact.',
    verbal: ['{crowd}. {rating} out of 5.', '{stat}.', '{badge}.'], onScreen: ['"{quote}" | {title}', '{title}', '{title}'],
    visual: ['The number, large, on a plain card.', '{product}, with the number above it.'],
    angles: ['social-proof-scale', 'doubter-convinced', 'safe-to-try', 'expert-pick', 'us-vs-them'],
    rule: 'Use the real number, and keep a screenshot of it.', avoidWhen: 'It is smaller than people would expect.', example: '212 reviews. 4.9 out of 5.',
  },
  {
    id: 'say-it-plainly', name: 'What it does, in one sentence', family: 'demo', awareness: ['solution', 'product'], shot: 'product-hero',
    why: 'No run-up and no adjective. Whoever needs that keeps watching.',
    verbal: ['{claim}'], onScreen: ['{title}, {price} | {title}'],
    visual: ['{product} at the moment the sentence is about.'],
    angles: ['new-mechanism', 'first-use-moment', 'us-vs-them', 'time-back', 'easy-switch', 'identity-fit', 'cost-math'],
    rule: 'Only what it really does, for everybody.', avoidWhen: 'It could be said of any product of the kind.', example: 'Eggs slide right off.',
  },
  {
    id: 'plain-claim', name: 'One claim, then the proof', family: 'demo', awareness: ['solution', 'product'], shot: 'hands-on-demo', shown: true,
    why: 'A flat sentence followed by the thing itself. The viewer waits to catch it failing.',
    verbal: ['{happens} Watch.', '{happens} Here, I\'ll show you.', 'One claim. {happens} Let\'s see.'],
    onScreen: ['no trick to it', 'watch the whole thing', 'one claim, one test'],
    visual: ['Hands already using {product}, the moment the claim is about in the middle of the frame.', 'The claim about to be tested, everything set up, nobody touching it yet.'],
    angles: ['new-mechanism', 'first-use-moment', 'us-vs-them', 'craft-and-care', 'time-back', 'ingredient-truth', 'easy-switch'],
    rule: 'The next shot has to show it.', avoidWhen: 'You cannot show it happening. Then it is only a claim.', example: 'Eggs slide right off. Watch.',
  },
  {
    id: 'doubt-said', name: 'Their doubt, and the answer', family: 'contrarian', awareness: ['solution', 'product'], shot: 'product-hero',
    why: 'Said by the shop itself, the doubt loses most of its weight, and the answer gets heard.',
    verbal: ['"{doubt}" {reply}', '"{doubt}" We hear that one.'], onScreen: ['{title}', 'here\'s the honest answer'],
    visual: ['{product} on a plain table, nobody defending it.'],
    angles: ['doubter-convinced', 'cost-math', 'safe-to-try', 'myth-bust', 'easy-switch'],
    rule: 'The answer has to be in the same ad.', avoidWhen: 'Your honest answer is "it depends".', example: '"That is a lot for a candle." Fair. It burns for 50 hours. That\'s 56p an hour.',
  },
  {
    id: 'open-question', name: 'A question about them', family: 'question', awareness: ['unaware', 'problem', 'solution'], shot: 'product-hero',
    why: 'It is about their home and their day, not about a product, so there is nothing to scroll away from yet.',
    verbal: ['{opening}'], onScreen: ['{senserun} | {title}, {price} | {title}'],
    visual: ['{product} in a real room, where it would stand.'],
    angles: ['up-close', 'ritual-upgrade', 'unnamed-problem', 'season-moment', 'gift-worthy'],
    rule: 'The next line has to have something to do with the question.', avoidWhen: 'People know your product already. They want the price.', example: 'What does coming home smell like?',
  },
  {
    id: 'just-show-it', name: 'Show it and name it', family: 'visual', awareness: ['solution', 'product', 'most'], shot: 'product-hero',
    why: 'For something that looks good, the plainest sentence is often the quickest way in.',
    verbal: ['This is {product}. {price}.', 'This is {product}.'], onScreen: ['{difference} | {opening}', '{price} | {opening}'],
    visual: ['{product} filling the frame, one slow move toward it.'],
    angles: ['up-close', 'newness', 'same-spec-less-money'],
    rule: 'The picture has to be good enough to stand alone.', avoidWhen: 'It looks like everybody else\'s.', example: 'This is the Fig & Cedar candle. £28.',
  },
  {
    id: 'offer-out-loud', name: 'The offer, nothing else', family: 'offer', awareness: ['most'], shot: 'offer-end-card',
    why: 'People who already want it do not need a story. They need to hear what changed.',
    verbal: ['{offer}. That\'s the whole ad.', '{bundle}. {share}', '{offer}. I\'ll let you get back to it.'], onScreen: ['{title}, {price} | {title}', '{each}', '{title}'],
    visual: ['{product} on a plain table, a price tag turned over beside it.', 'Everything in the order laid out from above, tag last.'],
    angles: ['real-scarcity', 'season-moment', 'newness', 'cost-math', 'gift-worthy', 'safe-to-try'],
    rule: 'The offer has to be live on the page.', avoidWhen: 'Strangers will see it. Without wanting the product first, a discount says nothing.', example: "20% off until Sunday. That's the whole ad.",
  },
  {
    id: 'the-way-out', name: 'The way out first', family: 'offer', awareness: ['product', 'most'], shot: 'order-packing',
    why: 'The last worry before buying is being stuck with it. Opening on the exit is unusual, and it answers that before they ask.',
    verbal: ['Don\'t like it? {terms}', 'What if you don\'t like it? {terms}', 'Let\'s start with the way out. {terms}'],
    onScreen: ['the worst case, spelled out', '{title}, {price} | {title}', 'read that again'],
    visual: ['{product} goes back into its box, and the box gets a returns label.', 'A returned parcel is opened on a packing bench by someone who is not upset about it.'],
    angles: ['safe-to-try', 'doubter-convinced', 'easy-switch', 'newness'],
    rule: 'The ad and the page have to give the same terms.', avoidWhen: 'The terms have conditions the ad does not mention.', example: "Don't like it? You've got 100 days to send it back.",
  },
];

export const OWN: HookPattern[] = PATTERNS.map((p) => ({ ...p, modes: ['ad'] }));
/** What stands behind each of them, written like the library's in `patterns.ts`. */
export const BEHIND_OWN: Record<string, [string, string]> = Object.fromEntries(PATTERNS.map(({ id, verbal, rule, shown }) => [id, [(shown ? 's' : 'a').repeat(verbal.length), rule]]));
