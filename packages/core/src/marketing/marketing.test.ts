import { describe, expect, it } from 'vitest';
import {
  ANGLES, BENCHMARKS, CLIP_CRITERIA, CLIP_CTAS, CLIP_EDITING_RULES, COMPLIANCE, CTAS, HOOKS, PLATFORMS, PLAYBOOK, SHOTS, SLOTS, STRUCTURES,
  anglesFor, beatsToTimeline, checkCompliance, fillSlots, getAngle, getCta, getHook, getPlacement, getPlatform, getShot, getStructure, hooksFor,
  totalScore, variantName,
} from './index';
import type { Awareness, HookFamily } from './types';

const STAGES: Awareness[] = ['unaware', 'problem', 'solution', 'product', 'most'];
const FAMILIES: HookFamily[] = [
  'negative', 'curiosity', 'contrarian', 'callout', 'question', 'proof', 'demo', 'story', 'comparison', 'authority', 'listicle', 'offer', 'visual', 'trend',
];
const PLACEMENTS = PLATFORMS.flatMap((p) => p.placements);
const EVERY_PLATFORM = PLATFORMS.map((p) => p.id);

/** Three products with nothing in common, to catch lines that only work for one of them. */
const PRODUCTS = [
  Object.fromEntries(Object.entries(SLOTS).map(([name, slot]) => [name, slot.sample])),
  {
    product: 'Morrow', audience: 'night-shift nurses', pain: 'dry patches by noon', outcome: 'skin that still feels soft at six', time: 'three weeks',
    number: '312', competitor: 'the drugstore one', ingredient: 'glycerin', objection: 'they all do the same thing', price: '$24',
  },
  {
    product: 'Tally', audience: 'freelancers', pain: 'invoice day', outcome: 'invoices that send themselves', time: 'six minutes', number: '1,200',
    competitor: 'the spreadsheet', ingredient: 'auto-matching', objection: 'I can do that in Excel', price: '$9 a month',
  },
];

const wordCount = (text: string) => text.trim().split(/\s+/).length;
const slotsIn = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const from = (where: string, texts: string[]) => texts.map((text) => ({ where, text }));

/** Lines written to be said or shown, before any slot is filled. */
const LINES = [
  ...HOOKS.flatMap((h) => from(`hook ${h.id}`, [...h.verbal, ...h.onScreen, h.example])),
  ...CTAS.flatMap((c) => from(`cta ${c.id}`, [...c.verbal, ...c.onScreen])),
  ...ANGLES.flatMap((a) => from(`angle ${a.id}`, [a.example])),
];

/** Everything a person or the AI writer reads. */
const COPY = [
  ...LINES,
  ...HOOKS.flatMap((h) => from(`hook ${h.id}`, [h.name, h.why, h.avoidWhen, ...h.visual])),
  ...ANGLES.flatMap((a) => from(`angle ${a.id}`, [a.name, a.idea, a.when, ...a.emotions, ...a.questions, ...a.proof])),
  ...STRUCTURES.flatMap((s) => from(`structure ${s.id}`, [s.name, s.summary, ...s.beats.flatMap((b) => [b.name, b.goal, b.vo, b.overlay])])),
  ...CTAS.flatMap((c) => from(`cta ${c.id}`, [c.name, c.why])),
  ...SHOTS.flatMap((s) => from(`shot ${s.id}`, [s.name, s.description, s.prompt, s.camera, ...s.stock])),
  ...CLIP_CRITERIA.flatMap((c) => from(`criterion ${c.id}`, [c.name, c.question, c.high, c.low])),
  ...COMPLIANCE.flatMap((r) => from(`rule ${r.id}`, [r.why, r.fix])),
  ...from('clip rules', CLIP_EDITING_RULES),
  ...Object.entries(PLAYBOOK).flatMap(([key, text]) => (typeof text === 'string' ? from(`playbook ${key}`, [text]) : [])),
];

describe('library', () => {
  it.each(Object.entries({ SHOTS, HOOKS, ANGLES, STRUCTURES, CTAS, PLATFORMS, PLACEMENTS, COMPLIANCE, CLIP_CRITERIA }))('%s has unique, readable ids', (_, list) => {
    const ids = list.map((x) => x.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(ids.filter((id) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))).toEqual([]);
  });

  it('has no broken references', () => {
    const broken = [
      ...HOOKS.flatMap((h) => h.angles.filter((id) => !getAngle(id)).map((id) => `hook ${h.id} > angle ${id}`)),
      ...HOOKS.filter((h) => !getShot(h.shot)).map((h) => `hook ${h.id} > shot ${h.shot}`),
      ...ANGLES.flatMap((a) => a.structures.filter((id) => !getStructure(id)).map((id) => `angle ${a.id} > structure ${id}`)),
      ...STRUCTURES.flatMap((s) => s.beats.flatMap((b) => b.shots.filter((id) => !getShot(id)).map((id) => `structure ${s.id} > shot ${id}`))),
      ...COMPLIANCE.flatMap((r) => r.platforms.filter((id) => id !== 'all' && !getPlatform(id)).map((id) => `rule ${r.id} > platform ${id}`)),
      ...CLIP_CTAS.filter((id) => !getCta(id)).map((id) => `clip CTA ${id}`),
    ];
    expect(broken).toEqual([]);
  });

  it('never leaves a filter empty', () => {
    expect(FAMILIES.filter((family) => !hooksFor({ mode: 'ad', family }).length)).toEqual([]);
    expect(ANGLES.filter((a) => hooksFor({ mode: 'ad', angle: a.id }).length < 5).map((a) => a.id)).toEqual([]);
    expect(ANGLES.flatMap((a) => a.hookFamilies.filter((family) => !hooksFor({ mode: 'ad', angle: a.id, family }).length).map((f) => `${a.id} + ${f}`))).toEqual([]);
    for (const awareness of STAGES) {
      expect(hooksFor({ mode: 'ad', awareness }).length).toBeGreaterThanOrEqual(10);
      expect(anglesFor(awareness).length).toBeGreaterThanOrEqual(5);
      expect(CTAS.filter((c) => c.awareness.includes(awareness)).length).toBeGreaterThanOrEqual(5);
    }
    for (const awareness of ['unaware', 'problem', 'solution'] as const) expect(hooksFor({ mode: 'clip', awareness }).length).toBeGreaterThanOrEqual(15);
  });
});

describe('copy', () => {
  it('avoids phrases everyone has stopped hearing', () => {
    const worn = new RegExp(
      [
        'tired of', 'say goodbye', 'say hello to', 'game[\\s-]?chang\\w+', 'unlock\\w*', 'unleash\\w*', 'elevate your', 'transform your', 'revolution\\w*',
        'look no further', 'this changed my life', 'i was skeptical', 'you need to try this', 'obsessed', "can't live without", 'holy grail', "run,? don't walk",
        'what if i told you', "you won't believe", 'stop scrolling', 'next[\\s-]level', 'level up', 'supercharg\\w*', 'effortless\\w*', 'seamless\\w*',
        'must-have', 'mind-?blowing', 'introducing', 'discover the',
      ].map((phrase) => `\\b${phrase}\\b`).join('|'),
      'i',
    );
    expect(COPY.filter(({ text }) => worn.test(text))).toEqual([]);
  });

  it('has no em dashes, emoji or curly quotes', () => {
    expect(COPY.filter(({ text }) => /[—–“”‘’]|\p{Extended_Pictographic}/u.test(text))).toEqual([]);
  });

  it('uses only slots that can be filled', () => {
    const spoken = ['product', 'audience', 'pain', 'outcome', 'time', 'number', 'competitor', 'ingredient', 'objection', 'price'];
    const pictured = ['product', 'audience', 'setting', 'action', 'mood'];
    expect(Object.keys(SLOTS).sort()).toEqual([...new Set([...spoken, ...pictured])].sort());
    expect(LINES.filter(({ text }) => slotsIn(text).some((s) => !spoken.includes(s)))).toEqual([]);
    expect(SHOTS.filter((s) => slotsIn(s.prompt).some((name) => !pictured.includes(name))).map((s) => s.id)).toEqual([]);
    expect([...HOOKS, ...ANGLES].filter((x) => /[{}]/.test(x.example)).map((x) => x.id)).toEqual([]);
  });

  it('keeps on-screen text to 9 words, filled in or not', () => {
    const lines = [...HOOKS, ...CTAS].flatMap((x) => from(x.id, x.onScreen));
    expect(lines.filter(({ text }) => [text, ...PRODUCTS.map((values) => fillSlots(text, values))].some((t) => wordCount(t) > 9))).toEqual([]);
  });

  it('keeps spoken hooks short enough for one breath', () => {
    const lines = HOOKS.flatMap((h) => from(h.id, h.verbal)).flatMap(({ where, text }) => PRODUCTS.map((values) => ({ where, text: fillSlots(text, values) })));
    expect(lines.filter(({ text }) => wordCount(text) > 20)).toEqual([]);
  });

  it('gives the voice and the screen different jobs', () => {
    const small = new Set(`a an the and or but of to in on at for with it its is are was be this that i im you we my your me so do dont not no one`.split(' '));
    const content = (text: string) => (text.toLowerCase().replace(/'/g, '').match(/[\p{L}\p{N}$]+/gu) ?? []).filter((w) => !small.has(w));
    const echoes = HOOKS.flatMap((h) =>
      h.verbal.flatMap((line, i) => {
        const screen = h.onScreen[i];
        if (!screen) return [`${h.id}: nothing on screen for "${line}"`];
        const said = new Set(content(line));
        const shown = content(screen);
        return shown.filter((w) => said.has(w)).length > shown.length / 2 ? [`${h.id}: "${line}" / "${screen}"`] : [];
      }),
    );
    expect(echoes).toEqual([]);
  });

  it('would not get an ad rejected', () => {
    const filled = LINES.flatMap(({ where, text }) => PRODUCTS.map((values) => ({ where, text: fillSlots(text, values) })));
    expect(checkCompliance(filled, EVERY_PLATFORM).filter((f) => f.severity === 'block').map((f) => `${f.where}: ${f.match}`)).toEqual([]);
  });
});

describe('shots and structures', () => {
  it('asks every generated shot for a vertical frame with room for text', () => {
    expect(SHOTS.filter((s) => !/vertical framing with clear space for text/i.test(s.prompt)).map((s) => s.id)).toEqual([]);
    expect(SHOTS.filter((s) => s.seconds[0] <= 0 || s.seconds[0] >= s.seconds[1] || !s.stock.length).map((s) => s.id)).toEqual([]);
  });

  it.each(STRUCTURES.map((s) => [s.id, s] as const))('%s fills its runtime, opens on a 2 to 4 second hook and ends on the ask', (_, s) => {
    const typical = (s.seconds[0] + s.seconds[1]) / 2;
    expect(sum(s.beats.map((b) => b.share))).toBeCloseTo(1, 3);
    expect(s.beats[0]!.role).toBe('hook');
    expect(s.beats[0]!.share * typical).toBeGreaterThanOrEqual(2);
    expect(s.beats[0]!.share * typical).toBeLessThanOrEqual(4);
    expect(s.beats.at(-1)!.role).toBe('cta');
    expect(s.seconds[0]).toBeLessThan(s.seconds[1]);
  });
});

describe('platforms', () => {
  it.each(PLACEMENTS.map((p) => [p.id, p] as const))('%s has consistent numbers and an honest source', (_, p) => {
    const [w, h] = p.aspect.split(':').map(Number) as [number, number];
    expect(p.width / p.height).toBeCloseTo(w / h, 2);
    expect(p.width - p.safe.left - p.safe.right).toBeGreaterThan(p.width / 2);
    expect(p.height - p.safe.top - p.safe.bottom).toBeGreaterThan(p.height * 0.4);
    expect(p.sweetSpot[0]).toBeLessThanOrEqual(p.sweetSpot[1]);
    if (p.maxSeconds !== null) expect(p.sweetSpot[1]).toBeLessThanOrEqual(p.maxSeconds);
    expect(p.source).toMatch(/https:\/\//);
    if (p.confidence === 'verified') expect(p.source).toMatch(/https:\/\/[\w.-]*(?:facebook|meta|instagram|tiktok|google|youtube|snapchat|pinterest|linkedin)\.com/);
  });
});

describe('clips and playbook', () => {
  it('weighs clip criteria to 1', () => {
    expect(sum(CLIP_CRITERIA.map((c) => c.weight))).toBeCloseTo(1, 6);
    expect(CLIP_CRITERIA.every((c) => c.weight > 0)).toBe(true);
  });

  it('scores a moment by the marks that were given', () => {
    expect(totalScore(Object.fromEntries(CLIP_CRITERIA.map((c) => [c.id, 10])))).toBe(100);
    expect(totalScore({ hook: 6, payoff: 6 })).toBe(60);
    expect(totalScore({})).toBe(0);
  });

  it('keeps each piece of guidance short enough to combine in one prompt', () => {
    const guidance = Object.entries(PLAYBOOK).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
    expect(guidance.length).toBe(10);
    expect(guidance.filter(([, text]) => wordCount(text) >= 200).map(([key]) => key)).toEqual([]);
  });

  it('sources every benchmark', () => {
    expect(PLAYBOOK.BENCHMARKS).toBe(BENCHMARKS);
    expect(BENCHMARKS.filter((b) => !/https:\/\//.test(b.source)).map((b) => b.metric)).toEqual([]);
  });
});

describe('compliance', () => {
  /** At least one line per rule that it has to catch. */
  const CAUGHT: Record<string, string[]> = {
    'disease-cure': ['This tea cures diabetes.', 'It reversed my arthritis.', 'A natural remedy for chronic eczema', 'Stops migraines before they start', 'It treats depression.', 'A cancer-free life'],
    'miracle-claim': ['A miracle cream for tired skin', "It's basically a cure-all."],
    'no-side-effects': ['Zero side effects.', 'It works without any side effects'],
    'absolute-safety': ['100% safe for the whole family', 'Safe for newborns'],
    'clinically-proven': ['Clinically proven to work', 'Backed by a clinical study'],
    'fda-approved': ['An FDA-approved formula', 'Our lab is FDA registered'],
    detox: ['The 7-day detox', 'It flushes out toxins'],
    'body-function': ['Boosts your immune system', 'Speeds up your metabolism'],
    'pain-relief': ['It relieves back pain.', 'No more joint pain', 'Relieves tension headaches'],
    'weight-loss-amount': ['Lose 10 pounds in a week', 'I lost twenty pounds', "I'm down 30 pounds.", 'Drop two dress sizes', 'I went down a dress size', '3 inches off my waist', 'Shed 5 kg by June'],
    'weight-loss-no-effort': ['All without dieting', 'No exercise needed', 'Never diet again'],
    'weight-loss-language': ['Our weight loss tea', 'Burns belly fat'],
    'weight-loss-pinterest': ['Our weight loss tea', 'Get slim for spring'],
    'timed-body-result': ['Clearer skin in 7 days', 'Your teeth get whiter in just 3 days', 'Results in 30 days', 'Thicker hair in eight weeks'],
    'instant-body-result': ['Get slim legs right away', 'Acne gone overnight'],
    'skin-erase': ['Erases fine lines', 'Stretch marks, gone', 'It removes deep wrinkles'],
    'wrinkle-claim': ['Watch the wrinkles vanish'],
    'body-shaming': ['Do you hate your stomach?', 'Time for a summer body', 'Hide your love handles'],
    'attribute-health': ['Do you have diabetes?', 'Struggling with your anxiety?', "If you're depressed, watch this", 'You suffer from hair loss', 'Diabetic? This is for you.', 'Still struggling with acne?'],
    'attribute-age': ['Are you over 50?', "If you're in your 40s, listen", 'Are you 18 years old?', 'At your age, sleep matters'],
    'attribute-identity': ['Are you Christian?', "If you're a gay man in Austin", 'Are you a convicted felon?', 'As a Muslim woman, you know'],
    'attribute-money': ['Are you broke?', 'Get rid of your credit card debt', "You're behind on your rent", 'Are you a single mom in debt?'],
    'attribute-group': ['Meet other seniors near you', 'Talk to other people with diabetes'],
    'before-after': ['Before & after', 'Before → After'],
    'get-rich': ['Get rich quick', 'Make money while you sleep', 'Get money in 10 seconds', 'Turn $100 into $10,000'],
    'income-lifestyle': ['Build passive income', 'You can quit your job'],
    'income-claim': ['I make $5,000 a month', 'She earned €300 per day', 'I made $10k last month'],
    'guaranteed-returns': ['Guaranteed returns', 'Double your money by May', 'A risk-free investment'],
    'payday-loan': ['Payday loans, same day', 'No credit check'],
    'special-ad-category': ["We're hiring drivers", 'Compare home insurance', 'Mortgage rates just fell'],
    crypto: ['Buy Bitcoin in two taps', 'The next altcoin'],
    'number-one': ['The #1 pan in America', 'Rated number one', 'Our no. 1 bestseller', 'The number 1 choice'],
    'best-in-the-world': ["The world's best pan", 'The best coffee on the market', 'Nothing else comes close'],
    'guaranteed-results': ['Guaranteed to work', 'Results guaranteed', 'We guarantee results', '100% effective', 'It works for everyone'],
    clickbait: ["You won't believe the inside", 'Dentists hate this', "They don't want you to know"],
    'rival-attack': ['The other brand is garbage', 'Theirs is a scam', "It's a rip-off"],
    'eco-claim': ['Eco-friendly packaging', 'Non-toxic and chemical-free'],
    'made-in-usa': ['Made in the USA', 'Made in America since 1954', 'Made in the U.S.'],
    'scarcity-claim': ['Only 12 left', 'Almost sold out', 'While supplies last'],
    'deadline-claim': ['Ends tonight', 'This week only', 'Hurry, last chance'],
    'price-claim': ['30% off', 'Was $89, now $59', 'Buy one, get one'],
    'free-trial': ['Start your free trial', 'Cancel anytime', 'Free for 14 days'],
    'risk-free': ['Try it risk-free'],
    'first-person-use': ["I've been using this for a month", 'It saved my skin', 'I swear by it'],
    'not-an-ad': ["This isn't an ad", "Nobody's paying me to say this", 'Not sponsored'],
    'real-customers': ['Real customers, real stories', 'Real people, not actors'],
    'professional-recommends': ['Dermatologist-tested', 'Recommended by doctors', 'My dentist swears by it'],
    'stat-without-source': ['97% of women saw a difference', '9 out of 10 dentists agree', 'One in three people get this wrong'],
    'as-seen-on': ['As seen on TV', 'Featured in Vogue', 'Celebrities love it', 'Loved by celebrities'],
    'no-ai-claim': ['No AI was used', 'Completely unedited', '100% real.'],
    'real-footage-claim': ['Not sped up', 'One take', 'One shot, no cuts'],
    'prescription-drug': ['Like Ozempic, but natural', 'Better than Botox'],
    'cbd-thc': ['CBD gummies', 'With hemp extract'],
    nicotine: ['A new vape', 'Quit cigarettes'],
    alcohol: ['Order wine to your door', 'Our craft beer', 'Join the wine club'],
    gambling: ['Free spins today', 'The best sports betting tips'],
    weapons: ['A gun for home defense', 'Cheap ammo'],
    'replica-goods': ['A perfect replica', '1:1 copy'],
    dupe: ['The best dupe for it', "It's a knockoff"],
    'tiktok-endorsement': ['TikTok Bestseller', 'As seen on TikTok', 'Number 1 song on TikTok'],
    'tiktok-mention': ['TikTok made me buy it', 'Viral on TikTok'],
    'meta-endorsement': ['Instagram-approved', 'Endorsed by Meta'],
    'swipe-up': ['Swipe up to shop'],
    'link-in-bio': ['Link in bio', "The link's in my bio"],
    'engagement-bait': ['Tag a friend who needs this', 'Like, comment and share', 'Comment YES if you agree'],
  };

  /** Ordinary product talk that brushes against a rule and has to pass on every platform. */
  const FINE = [
    'you', 'You know that drawer.', 'Is this you?', 'Meet your new favorite mug.', 'What you do next is up to you.',
    'A manicure kit', 'cured ham', 'It treats leather like skin.', 'Prevents coffee stains', 'Beat back-to-school anxiety with a list.',
    'We dropped 40 pounds on it.', 'We hung 90 pounds from it for a day.', 'I hauled 40 pounds down the stairs.', 'Burns 20 pounds of pellets overnight.',
    'The new stroller is ten pounds lighter.', 'It lost two inches in the wash.', 'We shed two pounds from the frame.', 'Slim down your software bill.',
    'Dries thick hair in ten minutes.', 'Table legs tighten in two minutes.', 'Search results in two seconds.', 'Fix your hair in five minutes.',
    'Removes wrinkles from linen in one pass.', 'Your shirt had wrinkles, and now they are gone.', 'I hate my skin care routine.', 'I hate my old desk.',
    "You're over 50 emails deep.", '30 seconds away', "You're black coffee, I'm oat milk.", 'Your technical debt is showing.', 'The other people in line laughed.',
    'Before and after school', 'You get rich, smooth coffee every time.', 'Get paid in 10 days instead of 45.', 'Double your money back if you hate it.',
    'Get instant cash back at checkout.', 'Costs less than my mortgage.', 'A money-back guarantee', 'Guaranteed to arrive by Friday',
    'The number one mistake is the lid.', 'Our number one priority is the hinge.', 'Pick a time that works for everyone.', 'They hate this at daycare.',
    "Rip off the tape and it's done.", 'My old desk was garbage.', 'Tomorrow is trash day.', 'We made it in us-east-1.', 'The stain is almost gone.',
    'Only one thing left to do.', 'This one was $89.', 'The meeting ran late, in a hurry again.', 'It holds 100% of the pour.', 'This ad-free app',
    '9 out of 10 times it lands upright.', '100% real cheese', 'No filters to replace', 'No cuts, no burns.', 'My roommate keeps borrowing it.',
    'Smells like tobacco and vanilla.', 'Our wine glasses survive the dishwasher.', 'A line of red wine creeps toward the cushion.',
    'Place your bets, which one breaks first?', 'We hit the jackpot with this couch.', 'A pistol-grip drill', 'I rifle through this drawer every morning.',
    'The heat gun is overkill.', 'A foam gun that fits any hose.', "Don't get duped.", 'Swipe up to archive.', 'Comment "guide" and I\'ll send it to you.',
    'Digital detox weekend', "You're the one who broke it.", 'I made this for $6 last week.', 'We made $12 on our first day.', 'People living with roommates', 'No more headaches at tax time.', 'A pain in the neck to assemble', 'My mom asked where I got it.',
  ];

  const check = (text: string, platforms = EVERY_PLATFORM) => checkCompliance([{ text, where: 'test' }], platforms);
  const ruleIds = (text: string, platforms?: string[]) => check(text, platforms).map((f) => f.ruleId);

  it('has patterns that compile and text that explains them', () => {
    for (const rule of COMPLIANCE) {
      expect(() => new RegExp(rule.pattern, 'i')).not.toThrow();
      expect(new RegExp(rule.pattern, 'i').test('')).toBe(false);
      expect(rule.platforms.length && rule.why.length && rule.fix.length).toBeTruthy();
    }
  });

  it('has a tested example for every rule', () => {
    expect(Object.keys(CAUGHT).sort()).toEqual(COMPLIANCE.map((r) => r.id).sort());
  });

  it.each(Object.entries(CAUGHT))('catches %s', (id, lines) => {
    expect(lines.filter((line) => !ruleIds(line).includes(id))).toEqual([]);
  });

  it('leaves ordinary product talk alone', () => {
    expect(FINE.flatMap((line) => check(line).map((f) => `${line} > ${f.ruleId}: ${f.match}`))).toEqual([]);
  });

  it('applies a rule only where it holds', () => {
    expect(ruleIds('Are you over 50?', ['meta'])).toEqual(['attribute-age']);
    expect(ruleIds('Are you over 50?', ['tiktok', 'youtube'])).toEqual([]);
    expect(check('Our weight loss tea', ['pinterest']).map((f) => f.severity)).toEqual(['block']);
    expect(check('Our weight loss tea', ['meta']).map((f) => f.severity)).toEqual(['warn']);
    expect(ruleIds('Link in bio', ['instagram'])).toEqual([]);
    expect(ruleIds('This tea cures diabetes.', [])).toEqual(['disease-cure']);
  });

  it('points at the exact words, through curly quotes and line breaks', () => {
    const text = 'Honestly?\nThis isn’t an\nad.';
    const [finding] = check(text);
    expect(finding).toMatchObject({ ruleId: 'not-an-ad', severity: 'block', where: 'test', match: 'isn’t an\nad' });
    expect(text.slice(finding!.index, finding!.index + finding!.match.length)).toBe(finding!.match);
  });

  it('lists blockers first and mentions a repeated phrase once', () => {
    const findings = checkCompliance([{ text: '30% off. Really, 30% off.', where: 'overlay' }, { text: 'This tea cures diabetes.', where: 'voice' }], ['meta']);
    expect(findings.map((f) => [f.severity, f.where])).toEqual([['block', 'voice'], ['warn', 'overlay']]);
  });

  it('stays fast on a two-hour transcript', () => {
    const talk = `${FINE.join(' ')} lose lose skin clear hair grow only the the your your no more `.repeat(50);
    expect(wordCount(talk)).toBeGreaterThan(18_000);
    const started = Date.now();
    checkCompliance([{ text: talk, where: 'transcript' }, { text: talk.replace(/[.!?]/g, ''), where: 'unpunctuated' }], EVERY_PLATFORM);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});

describe('helpers', () => {
  it('finds things by id and shrugs at unknown ones', () => {
    expect(getHook('price-reveal')?.family).toBe('offer');
    expect(getAngle('us-vs-them')?.structures).toContain('us-vs-them');
    expect(getPlacement('meta-reels')?.aspect).toBe('9:16');
    for (const get of [getHook, getAngle, getStructure, getShot, getPlacement, getPlatform, getCta]) expect(get('nope')).toBeUndefined();
  });

  it('applies every hook filter it is given', () => {
    const hooks = hooksFor({ mode: 'ad', awareness: 'product', family: 'offer', angle: 'cost-math' });
    expect(hooks.length).toBeGreaterThan(0);
    expect(hooks.every((h) => h.modes.includes('ad') && h.awareness.includes('product') && h.family === 'offer' && h.angles.includes('cost-math'))).toBe(true);
    expect(hooksFor({ mode: 'clip', family: 'offer' })).toEqual([]);
  });

  it('mixes families when asked for a short list', () => {
    const six = hooksFor({ mode: 'ad', limit: 6 });
    expect(new Set(six.map((h) => h.family)).size).toBe(6);
    expect(hooksFor({ mode: 'ad', family: 'proof', limit: 3 }).every((h) => h.family === 'proof')).toBe(true);
    expect(hooksFor({ mode: 'ad', limit: 0 })).toEqual([]);
    const all = hooksFor({ mode: 'ad', limit: 999 });
    expect(new Set(all)).toEqual(new Set(hooksFor({ mode: 'ad' })));
    expect(all.length).toBe(hooksFor({ mode: 'ad' }).length);
  });

  it('fills slots the way the sentence needs them', () => {
    expect(fillSlots("It's {price}. I checked twice.", { price: '$24' })).toBe("It's $24. I checked twice.");
    expect(fillSlots('{audience} are going to get this. {competitor} too.', { audience: 'home cooks', competitor: 'the old one' })).toBe('Home cooks are going to get this. The old one too.');
    expect(fillSlots('"{objection}." One star.', { objection: "it's just a pan." })).toBe('"It\'s just a pan." One star.');
    expect(fillSlots('Someone said "{objection}." Okay.', { objection: 'why so much?' })).toBe('Someone said "why so much?" Okay.');
    expect(fillSlots('{product} is here.', { product: 'iPhone case' })).toBe('iPhone case is here.');
    expect(fillSlots('{time} without it', { time: 'two weeks' })).toBe('two weeks without it');
    expect(fillSlots('{number} left', { number: 0 })).toBe('0 left');
  });

  it('leaves unknown slots readable and never prints a brace', () => {
    expect(fillSlots('Stop using {competitor} for {pain}.', { pain: '' })).toBe('Stop using [competitor] for [pain].');
    expect(fillSlots('{ Product } and {weird-slot}', { product: 'the {pan}' })).toBe('the pan and [weird-slot]');
    expect(fillSlots('broken { brace } and {', {})).not.toMatch(/[{}]/);
    expect(COPY.filter(({ text }) => /[{}]/.test(fillSlots(text, {})))).toEqual([]);
  });

  it('lays beats end to end so they sum to the runtime exactly', () => {
    for (const structure of STRUCTURES) {
      for (const total of [6, 7.3, 15, 29.97, 30, 31.4159, 60]) {
        const beats = beatsToTimeline(structure, total);
        let clock = 0;
        for (const [i, beat] of beats.entries()) {
          expect(beat.start).toBe(clock);
          expect(beat.duration).toBeCloseTo(structure.beats[i]!.share * total, 2);
          clock += beat.duration;
        }
        expect(clock).toBe(total);
      }
    }
    const lopsided = { beats: getStructure('pas')!.beats.map((b, i, all) => ({ ...b, share: i === all.length - 1 ? 3 : 0.1 })) };
    expect(sum(beatsToTimeline(lopsided, 23.976).map((b) => b.duration))).toBe(23.976);
  });

  it('gives an empty timeline for a runtime that makes no sense', () => {
    for (const total of [0, -5, NaN, Infinity]) expect(sum(beatsToTimeline(getStructure('pas')!, total).map((b) => b.duration))).toBe(0);
    expect(beatsToTimeline({ beats: [] }, 30)).toEqual([]);
  });

  it('names variants so an export can be split on underscores', () => {
    const base = { product: 'Serum', angle: 'us-vs-them', hook: { n: 3, id: 'price-reveal' }, body: 1, cta: 2, aspect: '9:16', version: 1 };
    expect(variantName(base)).toBe('SERUM_us-vs-them_H03-price-reveal_B1_C2_9x16_v1');
    expect(variantName({ ...base, hook: 'H03-price-reveal', body: 'B1' })).toBe('SERUM_us-vs-them_H03-price-reveal_B1_C2_9x16_v1');
    expect(variantName({ ...base, hook: 'price-reveal', body: undefined, cta: 'true-date' })).toBe('SERUM_us-vs-them_H-price-reveal_C-true-date_9x16_v1');
    expect(variantName({ ...base, product: "Mom's_best  pan (2.0)", version: 12 })).toBe('MOMS-BEST-PAN-2-0_us-vs-them_H03-price-reveal_B1_C2_9x16_v12');
    expect(variantName({ ...base, product: ' !! ', angle: '' })).toBe('PRODUCT_no-angle_H03-price-reveal_B1_C2_9x16_v1');
    expect(variantName({ ...base, product: 'Overnight Barrier Repair Serum Fragrance Free' }).split('_')[0]).toBe('OVERNIGHT-BARRIER-REPAIR-SERUM');
  });
});
