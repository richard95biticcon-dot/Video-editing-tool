import type { HookLabInput, HookLabOutput, OfferGraderInput, OfferGraderOutput } from '@guild/shared/ai';
import { type Ctx, newId } from '../../core/index.ts';

/**
 * Demo data for `npm run seed`: a few coach conversations, one result per tool and the usage and ledger
 * entries behind them, for the demo members. Every row is flagged `demo` and every text says it is sample
 * data. Nothing here calls the API. Safe to run twice: a member who already has demo rows is skipped.
 */

const DEMO_NOTE = '*Sample conversation created by the demo seed. It was written by hand, not generated live.*';
const DEMO_MODEL = 'claude-opus-5-6';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

interface DemoTurn {
  question: string;
  answer: string;
  credits: number;
  daysAgo: number;
}

interface DemoConversation {
  email: string;
  title: string;
  turns: DemoTurn[];
}

const CONVERSATIONS: DemoConversation[] = [
  {
    email: 'leo@demo.example.com',
    title: 'Demo: why subscribers leave in month two',
    turns: [
      {
        daysAgo: 6,
        credits: 2,
        question: 'People sign up for my coffee subscription and cancel after the second box. Where do I even start?',
        answer: `${DEMO_NOTE}

Start by finding out **why** before you change the offer. Early cancellations usually come from one of three places, and each needs a different fix:

1. **The product did not match the promise.** The coffee was fine, but not what the sign-up page led them to expect.
2. **They have too much coffee.** The delivery rhythm is faster than they drink it, so boxes pile up and cancelling feels sensible.
3. **Nothing happened after box one.** No reason to stay arrived before the second charge did.

You cannot tell which one it is from the cancellation count alone.

**This week:** add one required question to the cancellation flow ("What is the main reason you are leaving?") with those three options plus a free-text box, and email the last ten people who cancelled with the same question. I do not have a benchmark to give you for a "normal" cancellation rate, and you do not need one: the split between those three reasons is the number that tells you what to fix.`,
      },
      {
        daysAgo: 5,
        credits: 3,
        question: 'Seven of the ten said they had too much coffee left. So it is the rhythm?',
        answer: `Seven of ten is a small sample, but it points clearly enough to act on, and the fix is cheap to test.

Right now cancelling is the only way a subscriber can slow down. Give them two smaller steps first:

- **Skip a box** with one tap from the "your box ships soon" email.
- **Change the rhythm** (every two, three or four weeks), offered at sign-up and again in that email.

Then make the pause visible *before* the charge: send the shipping reminder three days ahead with both options at the top.

**What to measure:** of the people who open the reminder, how many skip or change rhythm, and whether cancellations in the second month go down over the next two billing cycles. If skips go up and cancellations do not go down, the rhythm was not the real reason and it is worth going back to the other two.`,
      },
    ],
  },
  {
    email: 'priya@demo.example.com',
    title: 'Demo: from hourly projects to a retainer',
    turns: [
      {
        daysAgo: 3,
        credits: 2,
        question: 'I want to move my copywriting clients from one-off projects to retainers. How do I pitch it without sounding like I just want more money?',
        answer: `${DEMO_NOTE}

Pitch the retainer as the answer to a problem the client already has, not as a new way to pay you.

After a sales page rewrite, the client's real problem is usually what happens next: the emails, the ads and the next launch drift back to the old voice, and nobody is testing the new page. A retainer that owns that problem is easy to say yes to.

A structure that tends to work:

- **Name the ongoing job**, for example "keep every customer-facing message consistent with the new page, and test one improvement a month".
- **Fix the scope in outputs**, not hours: a set number of emails, one page test, one review call.
- **Offer it at the handover**, when the value of the project is freshest.

**Next step:** pick the one client whose project finished most recently and write a three-sentence version of that offer for them. If you paste it here I will tighten it with you.`,
      },
    ],
  },
  {
    email: 'sam@demo.example.com',
    title: 'Demo: founding member offer for a climbing gym',
    turns: [
      {
        daysAgo: 1,
        credits: 1,
        question: 'I am opening a climbing gym in three months. What should a founding member offer include?',
        answer: `${DEMO_NOTE}

A founding member offer works when it rewards people for committing before they can see the finished gym. That means lowering their risk and giving them something later members cannot get.

Three parts to decide:

1. **A lasting benefit**: a member rate that stays for as long as they remain a member is the classic one. Only promise it if you can afford it for years.
2. **A reason to act now that is true**: a fixed number of spots or a closing date you will actually keep. Do not invent scarcity; people notice.
3. **Less risk**: for beginners the fear is "what if I do not like it". Your four-week intro course already answers that, so put it inside the offer.

**Next step:** write the offer as one sentence: who it is for, what they get, and why now. Then try it on five people from your target neighbourhood and note which part they ask about first. That question tells you what the page needs to explain.`,
      },
    ],
  },
];

const DEMO_OFFER_INPUT: OfferGraderInput = {
  offer:
    'Second Crack Coffee: a monthly subscription that sends you a bag of freshly roasted beans from a different small roaster each month. Free shipping, cancel any time.',
  audience: 'Home brewers who want fresher beans',
  price: '',
};

const DEMO_OFFER_OUTPUT: OfferGraderOutput = {
  summary:
    'Sample result created by the demo seed, written by hand. The offer is clear and low-risk, but it describes the product rather than the result, and gives the buyer little reason to believe the coffee will be better than what they buy now.',
  levers: [
    { lever: 'dream_outcome', score: 5, assessment: 'Fresh beans and variety are named, but not what that changes for the drinker.', evidence: 'freshly roasted beans from a different small roaster each month' },
    { lever: 'perceived_likelihood', score: 4, assessment: 'Nothing shows how fresh "fresh" is, or how roasters are chosen.', evidence: '' },
    { lever: 'time_delay', score: 6, assessment: 'Monthly delivery is clear; when the first bag arrives is not.', evidence: 'a monthly subscription' },
    { lever: 'effort_sacrifice', score: 8, assessment: 'Free shipping and easy cancellation remove most of the friction.', evidence: 'Free shipping, cancel any time.' },
  ],
  bottleneck: {
    lever: 'perceived_likelihood',
    why: 'The buyer already believes fresh coffee is better. What they cannot tell is whether this subscription will reliably deliver it, so proof would raise perceived value more than a bigger promise would.',
  },
  fixes: [
    {
      title: 'State the roast-to-door window',
      lever: 'perceived_likelihood',
      change: 'Say how many days after roasting a bag ships, and print the roast date on the bag.',
      example: 'Roasted, packed and shipped within [N] days. The roast date is on every bag.',
      effort: 'low',
    },
    {
      title: 'Say when the first bag arrives',
      lever: 'time_delay',
      change: 'Add the dispatch time for new subscribers to the offer.',
      example: 'Your first bag ships within [N] working days of signing up.',
      effort: 'low',
    },
    {
      title: 'Turn variety into a result',
      lever: 'dream_outcome',
      change: 'Describe what trying a new roaster each month gives the drinker.',
      example: 'Find the coffees you would never have picked off a shelf, one roaster at a time.',
      effort: 'medium',
    },
  ],
  rewrittenOffer:
    'Second Crack Coffee sends home brewers one bag from a different small roaster every month, shipped within [N] days of roasting with the roast date on the bag. Your first bag leaves within [N] working days. Shipping is free, and you can skip a month or cancel whenever you like.',
  caveats: ['Sample data: the placeholders in [brackets] stand for facts only the business knows.', 'No price was given, so price was not assessed.'],
};

const DEMO_HOOK_INPUT: HookLabInput = {
  topic: 'Why most welcome emails waste the moment a new subscriber is paying the most attention',
  audience: 'Wellness brands with a small email list',
  platform: 'email_subject',
  tone: 'plain',
};

const DEMO_HOOK_OUTPUT: HookLabOutput = {
  groups: [
    {
      angle: 'Mistake to avoid',
      whenItFits: 'When the reader already sends a welcome email and suspects it is not doing much.',
      hooks: [
        { text: 'Your welcome email is doing one job too few', note: 'Opens a gap: which job?' },
        { text: 'The welcome email mistake nobody notices', note: 'Promises a specific, fixable error.' },
      ],
    },
    {
      angle: 'Specific result',
      whenItFits: 'When you can back the promise with your own numbers; fill in the placeholder first.',
      hooks: [
        { text: 'How one welcome email earned [N] replies', note: 'Needs a real number to be honest.' },
        { text: 'A welcome email people answer', note: 'Result stated without a number.' },
      ],
    },
    {
      angle: 'Question',
      whenItFits: 'When the audience has not thought about the welcome email at all.',
      hooks: [
        { text: 'What does your welcome email ask for?', note: 'Invites a quick self-check.' },
        { text: 'When did you last read your own welcome email?', note: 'Mild challenge.' },
      ],
    },
    {
      angle: 'Contrarian',
      whenItFits: 'When the common advice (send a discount) is what your piece argues against.',
      hooks: [
        { text: 'Skip the welcome discount', note: 'Goes against the usual advice.' },
        { text: 'Your first email should not sell', note: 'Sets up an argument.' },
      ],
    },
  ],
  bestBet: { text: 'Your welcome email is doing one job too few', reason: 'Sample result written by hand: it is specific, needs no proof you do not have, and the piece can pay it off in the first paragraph.' },
  testingTip: 'Send two subject lines to equal random halves of the same send and compare replies or clicks, not just opens. Decide which number counts before you send.',
};

export function seedAi(ctx: Ctx): void {
  const { db, users } = ctx;
  const now = Date.now();

  const addUsage = (userId: string, feature: string, credits: number, at: number, label: string): void => {
    const usageId = newId(at);
    const iso = new Date(at).toISOString();
    // The demo members' balances really go down, so the ledger and the balance on screen agree.
    const balance = users.adjustCredits(userId, -Math.min(credits, users.getById(userId)?.aiCredits ?? 0));
    db.run(
      `INSERT INTO ai_usage (id, user_id, feature, model, connection, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, credits, duration_ms, stop_reason, created_at)
       VALUES (?, ?, ?, ?, 'platform', ?, ?, 0, 0, ?, ?, 'end_turn', ?)`,
      usageId,
      userId,
      feature,
      DEMO_MODEL,
      900 + credits * 150,
      300 + credits * 220,
      credits,
      4000 + credits * 1500,
      iso,
    );
    db.run(
      "INSERT INTO ai_credit_ledger (id, user_id, kind, delta, balance_after, note, usage_id, created_at) VALUES (?, ?, 'usage', ?, ?, ?, ?, ?)",
      newId(at),
      userId,
      -credits,
      balance,
      `${label} (demo data)`,
      usageId,
      iso,
    );
  };

  db.transaction(() => {
    for (const demo of CONVERSATIONS) {
      const user = users.getByEmail(demo.email);
      if (!user) continue;
      if (db.get('SELECT 1 FROM ai_conversations WHERE user_id = ? AND demo = 1 LIMIT 1', user.id)) continue;

      const first = demo.turns[0];
      const last = demo.turns.at(-1);
      if (!first || !last) continue;
      const conversationId = newId(now - first.daysAgo * DAY);
      db.run(
        'INSERT INTO ai_conversations (id, user_id, title, lesson_id, demo, created_at, updated_at) VALUES (?, ?, ?, NULL, 1, ?, ?)',
        conversationId,
        user.id,
        demo.title,
        new Date(now - first.daysAgo * DAY).toISOString(),
        new Date(now - last.daysAgo * DAY + HOUR).toISOString(),
      );
      for (const turn of demo.turns) {
        const asked = now - turn.daysAgo * DAY;
        const answered = asked + 20_000;
        db.run(
          "INSERT INTO ai_messages (id, conversation_id, role, content, status, credits, created_at) VALUES (?, ?, 'user', ?, 'complete', 0, ?)",
          newId(asked),
          conversationId,
          turn.question,
          new Date(asked).toISOString(),
        );
        db.run(
          "INSERT INTO ai_messages (id, conversation_id, role, content, status, credits, created_at) VALUES (?, ?, 'assistant', ?, 'complete', ?, ?)",
          newId(answered),
          conversationId,
          turn.answer,
          turn.credits,
          new Date(answered).toISOString(),
        );
        addUsage(user.id, 'coach', turn.credits, answered, 'Coach reply');
      }
    }

    const toolDemos = [
      { email: 'leo@demo.example.com', toolId: 'offer-grader', input: DEMO_OFFER_INPUT, output: DEMO_OFFER_OUTPUT, credits: 4, daysAgo: 4, label: 'Offer Grader' },
      { email: 'priya@demo.example.com', toolId: 'hook-lab', input: DEMO_HOOK_INPUT, output: DEMO_HOOK_OUTPUT, credits: 3, daysAgo: 2, label: 'Hook Lab' },
    ];
    for (const demo of toolDemos) {
      const user = users.getByEmail(demo.email);
      if (!user) continue;
      if (db.get('SELECT 1 FROM ai_tool_runs WHERE user_id = ? AND tool_id = ? AND demo = 1 LIMIT 1', user.id, demo.toolId)) continue;
      const at = now - demo.daysAgo * DAY;
      db.run(
        "INSERT INTO ai_tool_runs (id, user_id, tool_id, input, output, subject, credits, demo, created_at) VALUES (?, ?, ?, ?, ?, '', ?, 1, ?)",
        newId(at),
        user.id,
        demo.toolId,
        JSON.stringify(demo.input),
        JSON.stringify(demo.output),
        demo.credits,
        new Date(at).toISOString(),
      );
      addUsage(user.id, demo.toolId, demo.credits, at, demo.label);
    }
  });
}
