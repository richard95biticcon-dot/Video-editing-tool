/** What a beat of each kind does in any ad: for structures that were read from a video, and for beats somebody adds. */
import type { Beat, BeatRole } from './types';

export const ROLE_CRAFT: Record<BeatRole, Omit<Beat, 'role' | 'share' | 'counted'>> = {
  hook: {
    name: 'Hook', goal: 'Stop the right person within two seconds.', vo: 'One line that only makes sense if you keep watching. No greeting, no brand name.',
    overlay: 'Who it is for or what is at stake, not the sentence being spoken.', shots: ['hands-on-demo', 'problem-scenario', 'talking-head'],
  },
  problem: {
    name: 'Problem', goal: 'Show that you know exactly how it happens.', vo: 'One specific time it happened: the hour, the place, the thing in their hand.',
    overlay: 'A small detail that shows you have been there.', shots: ['problem-scenario', 'before-state', 'macro-texture'],
  },
  agitate: {
    name: 'What it costs', goal: 'Make leaving it alone feel like a decision.', vo: 'What it leads to by the end of the week or the year. Facts, not drama, and no blame.',
    overlay: 'The running total: money, minutes or tries.', shots: ['graveyard-shelf', 'receipt-closeup', 'time-lapse'],
  },
  turn: {
    name: 'Turn', goal: 'Change the mood and bring in the product.', vo: 'A short line that says what changed. Name the product once.',
    overlay: 'The product name, clean and small.', shots: ['product-hero', 'unboxing', 'object-drop'],
  },
  mechanism: {
    name: 'How it works', goal: 'Leave them able to explain it to somebody else.', vo: 'The one thing that makes it work, compared to something ordinary.',
    overlay: 'The name of that thing in three words or fewer.', shots: ['mechanism-xray', 'macro-texture', 'whiteboard'],
  },
  demo: {
    name: 'Demo', goal: 'Let them see it work instead of hearing that it does.', vo: 'Say less here. Point at what to look at and leave gaps for the real sound.',
    overlay: 'One label on the part that matters, or a running timer.', shots: ['hands-on-demo', 'lifestyle-in-use', 'timer-test'],
  },
  benefit: {
    name: 'Benefit', goal: 'Say what gets better for them.', vo: 'One thing they can do now that they could not do before. Everyday, not perfect.',
    overlay: 'That one thing in three words.', shots: ['after-state', 'lifestyle-in-use', 'reaction'],
  },
  proof: {
    name: 'Proof', goal: 'Answer "sure, but does it?"', vo: 'One number, one test or one real customer. Not three.',
    overlay: 'Where the proof comes from.', shots: ['review-scroll', 'customer-testimonial', 'after-state'],
  },
  objection: {
    name: 'Doubt', goal: 'Remove the doubt they would not say aloud.', vo: 'Agree with the fair part, then answer the rest.',
    overlay: 'The doubt, as a short quote.', shots: ['talking-head', 'hands-on-demo', 'split-screen'],
  },
  comparison: {
    name: 'Comparison', goal: 'Show the difference under the same conditions.', vo: 'What happens with the usual way, then with yours. No sneering.',
    overlay: 'Plain labels on both. No rival brand.', shots: ['split-screen', 'hands-on-demo', 'results-graph'],
  },
  story: {
    name: 'Story', goal: 'Let viewers recognise themselves.', vo: 'What happened, on which day and to whom.',
    overlay: 'Nothing, or the date.', shots: ['problem-scenario', 'archive-photo', 'talking-head'],
  },
  offer: {
    name: 'Offer', goal: 'Make the deal easy to picture.', vo: 'What they get and what it costs, each said once.',
    overlay: 'The price, exactly as it appears at checkout.', shots: ['flat-lay', 'packaging-spin', 'product-hero'],
  },
  cta: {
    name: 'Ask', goal: 'Make the next step small and clear.', vo: 'One action, and what happens after the tap.',
    overlay: 'The action in four words or fewer.', shots: ['offer-end-card', 'product-hero'],
  },
};
