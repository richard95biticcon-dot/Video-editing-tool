import type { ComplianceRule } from './types';

/**
 * A first pass over spoken and on-screen copy. It catches wording that platforms and regulators single out; it cannot
 * see pictures, landing pages or context, and it is not legal advice.
 *
 * 'block': ruled out for almost every advertiser, so rewrite it.
 * 'warn': allowed only with proof, permission, a disclaimer or the right targeting, so a person has to check.
 *
 * Patterns run case-insensitively against text whose curly quotes and line breaks have been normalized
 * (see `checkCompliance`). Gaps between words are bounded and stay inside one sentence, which keeps matches relevant and
 * long transcripts quick to scan.
 */

const rx = String.raw;

/** Two things close together in one sentence, in either order. */
const near = (a: string, b: string) => rx`(?:\b${a}\b[^.!?]{0,30}?\b${b}\b|\b${b}\b[^.!?]{0,30}?\b${a}\b)`;

const NUM = rx`(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|fifteen|twenty|thirty|forty|fifty)`;
const WITHIN = rx`(?:in|within|after)\s+(?:just\s+|only\s+|as little as\s+|under\s+|less than\s+)?${NUM}\s+(?:short\s+)?`;
const AT_ONCE = rx`(?:overnight|instantly|immediately|right away)`;

/** Conditions an ad may not promise to cure. */
const DISEASE = rx`(?:cancer|tumou?rs?|diabetes|alzheimer'?s|dementia|parkinson'?s|arthritis|hiv|asthma|depression|anxiety|adhd|autism|eczema|psoriasis|rosacea|hypertension|high blood pressure|heart disease|covid(?:-19)?|epilepsy|migraines?|ibs|pcos|endometriosis|insomnia|fibromyalgia|hair loss|baldness|erectile dysfunction|infertility|osteoporosis)`;

/** Conditions an ad may not say the viewer has. */
const CONDITION = rx`(?:diabet(?:es|ic)|cancer|depress(?:ion|ed)|anxiety|adhd|autis(?:m|tic)|bipolar|ptsd|eczema|psoriasis|rosacea|acne|ibs|pcos|endometriosis|hiv|asthma|arthritis|high blood pressure|hypertension|insomnia|erectile dysfunction|infertil(?:e|ity)|hair loss|balding|obes(?:e|ity)|overweight|disab(?:led|ility)|alcoholi(?:c|sm)|menopaus(?:e|al)|pregnant|dementia|migraines|chronic pain|hemorrhoids|incontinence)(?![\s-]free)`;

// A promised change is a noun plus the word that improves it, so "thick hair" alone is fine and "thicker hair" is not.
const SKIN = rx`(?:skin|complexion|wrinkles?|fine lines|acne|breakouts?|blemish(?:es)?|dark (?:spots?|circles)|cellulite|scars?|stretch marks|teeth|gums)`;
const SKIN_BETTER = rx`(?:clear(?:er|s|ed)?|smooth(?:er|s|ed)?|young(?:er)?|softer|gone|whit(?:er|ens?|ened)|fad(?:es?|ed)|disappear(?:s|ed)?|vanish(?:es|ed)?|reduc(?:es?|ed)|firm(?:er|s)|tight(?:er|ens)|glow(?:s|ing)?|bright(?:er|ens|ened)|better|improv(?:es?|ed)|heal(?:s|ed)?|fix(?:es|ed)?)`;
const FLAW = rx`(?:fine lines|acne|breakouts?|pimples?|blemish(?:es)?|dark (?:spots?|circles)|cellulite|scars?|stretch marks)`;
const FLAW_GONE = rx`(?:gone|clear(?:s|ed)?|disappear(?:s|ed)?|vanish(?:es|ed)?|eras(?:es?|ed)|fad(?:es?|ed)|fix(?:es|ed)?|heal(?:s|ed)?)`;
const HAIR = rx`(?:hair|lashes|eyebrows|brows|nails|beard)`;
const HAIR_GROWTH = rx`(?:thick(?:er|ens?)|fuller|longer|regrow\w*|grow(?:s|n|th)?|grew)`;
const FIGURE = rx`(?:legs|arms|thighs|abs|belly|stomach|tummy|waist|butt)`;
const FIGURE_BETTER = rx`(?:slim(?:mer)?|ton(?:es?|ed)|flat(?:ter)?(?![\s-]pack)|firm(?:er)?|sculpted|smaller|skinn(?:y|ier))`;

/** "Fine lines" can only be skin. "Wrinkles" can be a shirt. */
const SKIN_MARKS = rx`(?:fine lines|cellulite|stretch marks|age spots|acne scars|crow's feet|(?:deep|face|facial|forehead|eye|neck) (?:wrinkles?|lines))`;
const ERASE = rx`(?:eras|remov|eliminat|delet|banish)\w*`;
const ERASED = rx`(?:gone|vanish(?:ed|es)?|disappear(?:ed|s)?|erased|melt(?:ed)? away)`;
const FABRIC = rx`(?:shirts?|clothes|clothing|fabrics?|linens?|sheets?|suits?|dress(?:es)?|curtains?|garments?|pants|cotton|silk|laundry|steam\w*|iron\w*|wallpaper|bedding)`;

const POUNDS = rx`(?:lbs?|pounds?|kgs?|kilos?|stone)`;
const WEIGHT_WORDS = rx`\b(?:weight[\s-]?loss|los(?:e|es|t|ing) (?:some |the |more |that )?weight|slimming|slim down(?!\s+(?:your|the|our|my|an?)\b)|get (?:slim|skinny)|fat[\s-]?burn(?:ers?|ing)|burn(?:s|ing)? (?:belly |body )?fat|belly fat|appetite suppress\w+|flat(?:ter)? (?:stomach|tummy|belly))\b`;

const YOU_ARE = rx`(?:are you|you're|you are)`;
const IDENTITY = rx`(?:christian|muslim|jewish|hindu|buddhist|catholic|mormon|atheist|gay|lesbian|bisexual|trans(?:gender)?(?!-)|queer|hispanic|latin[aox]|african[\s-]american|asian(?!\s+(?:food|cuisine|cooking|grocery|market))|immigrant|democrat|republican|(?:convicted\s+)?felon)`;

export const COMPLIANCE: ComplianceRule[] = [
  // ----------------------------------------------------------------------------------------------------------- health
  {
    id: 'disease-cure',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:cur(?:es?|ed|ing)|heal(?:s|ed|ing)?|revers(?:es?|ed|ing)|treat(?:s|ed|ing)?|prevent(?:s|ed|ing)?)\b[^.!?]{0,30}?\b${DISEASE}\b|\b(?:eliminat(?:es?|ed|ing)|(?:get|gets|got|getting) rid of|beat(?:s|ing)?|fix(?:es|ed)?|stops?|ends?)\b[^.!?]{0,30}?\b(?!(?:anxiety|depression)\b)${DISEASE}\b|\b(?:cure|remedy|treatment) for\s+(?:\w+\s+){0,2}${DISEASE}\b|\b${DISEASE}\s+(?:cure|remedy)\b|\b(?!(?:anxiety|depression)\b)${DISEASE}[\s-]free\b`,
    why: 'Promising to cure, treat or prevent a disease is a drug claim. Every ad platform removes it, and regulators pursue it.',
    fix: 'Describe what the product does or how it feels to use, with no mention of the condition.',
    severity: 'block',
  },
  {
    id: 'miracle-claim',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\bmiracle\s+(?:cure|pill|drug|treatment|remedy|product|serum|cream|solution|formula|ingredient|weight)\b|\bcure-all\b|\bmagic\s+(?:pill|cure)\b`,
    why: 'Miracle wording is treated as an exaggerated health claim whatever the product is.',
    fix: 'Name the one thing it does and show it.',
    severity: 'block',
  },
  {
    id: 'no-side-effects',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:no|zero|without(?: any)?|free of)\s+side[\s-]?effects?\b`,
    why: 'Nobody can promise this for everyone, so it is read as a false safety claim.',
    fix: 'Say what it was tested for and on how many people, or drop it.',
    severity: 'block',
  },
  {
    id: 'absolute-safety',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:100\s?%|100 percent|completely|totally)\s+safe\b|\bsafe for (?:everyone|everybody|babies|newborns|infants|pregnan\w+)\b|\bgentle enough for (?:babies|newborns|infants)\b`,
    why: 'Absolute safety claims need testing on the exact group you name.',
    fix: 'Quote the test: who carried it out, on whom, and what it covered.',
    severity: 'warn',
  },
  {
    id: 'clinically-proven',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:clinically|scientifically|medically)[\s-]+(?:proven|tested|shown|studied|validated|backed)\b|\bproven by science\b|\b(?:clinical|scientific) (?:proof|stud(?:y|ies)|trials?)\b`,
    why: 'The FTC reads "clinically tested" as "proven", and generally expects controlled human trials behind a health claim.',
    fix: 'Keep it only with a study on this product. Put the sample size and the length of the study on screen.',
    severity: 'warn',
  },
  {
    id: 'fda-approved',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\bfda[\s-]*(?:approved|cleared|certified|registered|compliant)\b|\bapproved by the fda\b`,
    why: 'The FDA does not approve cosmetics or supplements, and "FDA registered" says nothing about whether a product works.',
    fix: 'Delete it, unless this is a drug or device with its approval or clearance number on file.',
    severity: 'warn',
  },
  {
    id: 'detox',
    platforms: ['all'],
    category: 'health',
    pattern: rx`(?<!\b(?:digital|phone|screen|dopamine|inbox|closet)\s)\bdetox(?:es|ed|ing|ify|ifies|ifying)?\b|\bflush(?:es|ing)?\s+(?:out\s+)?(?:your\s+|the\s+)?toxins?\b|\bcleans(?:e|es|ing)\s+your\s+(?:liver|colon|gut|blood|kidneys)\b`,
    why: 'Detox claims are hard to prove, and reviewers treat them as unsupported health claims.',
    fix: 'Say what is in it and when people use it.',
    severity: 'warn',
  },
  {
    id: 'body-function',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:boost(?:s|ed|ing)?|strengthen(?:s|ed|ing)?|supercharg(?:e|es|ed|ing)|speeds? up|balanc(?:es?|ing)|fix(?:es)?)\s+(?:\w+\s+){0,2}(?:immunity|immune system|metabolism|testosterone|hormones|cortisol|gut health)\b`,
    why: 'Claims about how the body works need solid evidence. US supplements also need the standard FDA disclaimer.',
    fix: 'Use wording your evidence supports, such as "contains zinc, which contributes to normal immune function", with the disclaimer on screen.',
    severity: 'warn',
  },
  {
    id: 'pain-relief',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:reliev(?:es?|ed|ing)|eliminat(?:es?|ed|ing)|end(?:s|ed)?|stop(?:s|ped)?|(?:get|gets|got) rid of|no more)\s+(?:\w+\s+){0,2}(?:(?:back|joint|knee|neck|hip|foot|nerve|muscle|chronic|period|shoulder)\s+pain|inflammation|sciatica)\b|\breliev(?:es?|ed|ing)\s+(?:\w+\s+){0,2}(?:headaches?|cramps)\b`,
    why: 'Relieving a named pain is a medical claim unless the product is approved or cleared for it.',
    fix: 'Talk about comfort or support, for example "softer to stand on all day".',
    severity: 'warn',
  },
  {
    id: 'weight-loss-amount',
    platforms: ['all'],
    category: 'health',
    // A person getting lighter. "We dropped 40 pounds on it" and "the frame lost two pounds" are about the product.
    pattern: [
      rx`(?<!\b(?:it|frame|bike|stroller|bag|tent)\s+)\blos(?:e|es|t|ing)\s+(?:\w+\s+){0,3}?${NUM}\s*(?:(?:-|to)\s*\d+\s*)?${POUNDS}\b(?!\s+of\s+(?!(?:fat|weight|belly|body)\b))`,
      rx`\b(?:shed(?:s|ding)?|burn(?:s|ed|t|ing)?|melt(?:s|ed|ing)?)\s+(?:\w+\s+){0,3}?${NUM}\s*${POUNDS}\b(?!\s+(?:of\s+(?!(?:fat|weight|belly|body)\b)|(?:from|off)\s+(?:the|its|our|this)\b))`,
      rx`\bdrop(?:s|ped|ping)?\s+(?:\w+\s+){0,2}?${NUM}\s*${POUNDS}\b(?!\s+(?:\w+\s+){0,3}(?:on|onto|from|off|down|through)\b)`,
      rx`\b(?:i'm|i am|she's|he's|already|finally)\s+(?:\w+\s+)?(?:down\s+${NUM}\s*${POUNDS}|${NUM}\s*${POUNDS}\s+lighter)\b`,
      rx`\b${NUM}\s*${POUNDS}\s+down\b(?!\s+(?:from|the|an?|to|into|on|in|under|there|here)\b)`,
      rx`\b(?:drop(?:s|ped|ping)?|los(?:e|es|t|ing)|down)\s+(?:a|${NUM})\s+(?:dress|pant|jean)\s+sizes?\b`,
      rx`\b${NUM}\s+inches\s+(?:off|from)\s+(?:my|your|her|his|the)\s+(?:waist|belly|hips|thighs|stomach)\b`,
    ].join('|'),
    why: 'Promising an amount of weight loss is banned or heavily restricted on every platform here.',
    fix: 'Remove the number. Talk about the habit, the taste or the routine.',
    severity: 'block',
  },
  {
    id: 'weight-loss-no-effort',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\bwithout\s+(?:any\s+|changing\s+your\s+)?(?:diet(?:s|ing)?|exercis(?:e|ing)|giving up (?:carbs|sugar))\b|\bno\s+(?:diet(?:s|ing)?|exercise|gym)\s+(?:needed|required|necessary)\b|\bnever (?:diet|exercise|work out) again\b`,
    why: 'No product causes weight loss without diet or exercise. The FTC asks publishers to refuse such claims, and TikTok bans them.',
    fix: 'Say it goes alongside eating well and moving, or leave weight out.',
    severity: 'block',
  },
  {
    id: 'weight-loss-language',
    platforms: ['meta', 'instagram', 'tiktok', 'youtube', 'snapchat', 'linkedin'],
    category: 'health',
    pattern: WEIGHT_WORDS,
    why: 'Weight-loss ads must be limited to adults on Meta and TikTok, and may not suggest an ideal body or an easy result.',
    fix: 'Set the audience to 18 or older, drop any body comparison, and lead with energy, food or routine.',
    severity: 'warn',
  },
  {
    id: 'weight-loss-pinterest',
    platforms: ['pinterest'],
    category: 'health',
    pattern: WEIGHT_WORDS,
    why: 'Pinterest bans all weight-loss language and imagery in ads.',
    fix: 'Make a Pinterest version about recipes, movement or how it tastes, with no mention of weight.',
    severity: 'block',
  },
  {
    id: 'timed-body-result',
    platforms: ['all'],
    category: 'health',
    pattern: rx`(?:${near(SKIN_BETTER, SKIN)}|${near(HAIR_GROWTH, HAIR)}|${near(FIGURE_BETTER, FIGURE)})[^.!?]{0,20}?\b${WITHIN}(?:seconds?|minutes?|hours?|days?|nights?|weeks?|months?)\b|\bresults\s+${WITHIN}(?:days?|nights?|weeks?|months?)\b`,
    why: 'A promised result needs its conditions spelled out: Meta asks for them, and TikTok may restrict a result with a deadline.',
    fix: 'Remove the deadline, or give the study length and "results vary" on screen.',
    severity: 'warn',
  },
  {
    id: 'instant-body-result',
    platforms: ['all'],
    category: 'health',
    pattern: rx`(?:${near(FLAW_GONE, FLAW)}|${near(HAIR_GROWTH, HAIR)}|${near(FIGURE_BETTER, FIGURE)})[^.!?]{0,20}?\b${AT_ONCE}\b|\bget (?:slim|skinny|ripped) (?:fast|overnight|right away)\b`,
    why: 'It exaggerates what the product does. "Get slim legs right away" is an example of a banned claim on TikTok.',
    fix: 'Show the first use and say what it feels like. Leave out how fast the body changes.',
    severity: 'block',
  },
  {
    id: 'skin-erase',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b${ERASE}\b[^.!?]{0,20}?\b${SKIN_MARKS}\b|\b${SKIN_MARKS}\b[^.!?]{0,20}?\b${ERASED}\b`,
    why: 'In US law a cosmetic that claims to remove wrinkles counts as a drug, and TikTok cites vanishing wrinkles as a violation.',
    fix: 'Use "the look of": "softens the look of fine lines". Keep skin texture real on camera.',
    severity: 'block',
  },
  {
    id: 'wrinkle-claim',
    platforms: ['all'],
    category: 'health',
    pattern: rx`(?<!\b${FABRIC}\b[^.!?]{0,40})(?:\b${ERASE}\b[^.!?]{0,20}?\bwrinkles?\b|\bwrinkles?\b[^.!?]{0,20}?\b${ERASED}\b)(?![^.!?]{0,40}\b${FABRIC}\b)`,
    why: 'Fine for a shirt. For skin, platforms and regulators treat vanishing wrinkles as a false claim.',
    fix: 'For skin, write "softens the look of fine lines". For clothes, name the fabric so a reviewer cannot misread it.',
    severity: 'warn',
  },
  {
    id: 'body-shaming',
    platforms: ['all'],
    category: 'health',
    pattern: rx`\b(?:embarrassed (?:by|about|of)|ashamed of|hate|hating|disgusted (?:by|with)|sick of)\s+(?:your|my)\s+(?:body|belly|stomach|thighs?|arms|weight|figure|skin(?!\s*care)|face(?!\s+(?:wash|mask|cream|paint))|teeth|smile|wrinkles|acne|nose)\b|\b(?:your|my)\s+(?:muffin top|love handles|double chin|man boobs|flabby \w+|saggy \w+)\b|\b(?:beach|bikini|summer)[\s-]body\b`,
    why: 'Meta and TikTok reject ads that make people feel bad about their body in order to sell to them.',
    fix: 'Start from what they want to do, not from what is wrong with them.',
    severity: 'block',
  },

  // ---------------------------------------------------------------------------------------------- personal attributes
  {
    id: 'attribute-health',
    platforms: ['meta'],
    category: 'personal-attributes',
    pattern: rx`\byour\s+(?:\w+\s+)?${CONDITION}\b|\byou\s+(?:also\s+|still\s+)?(?:have|got|get|suffer(?:ing)? (?:from|with)|struggle with|live with)\s+(?:\w+\s+){0,2}?${CONDITION}\b|\b${YOU_ARE}\s+(?:\w+\s+){0,2}?${CONDITION}\b|\byou've\s+(?:got\s+|been\s+)?(?:\w+\s+){0,2}?${CONDITION}\b|(?:^|[.!?]\s+)(?:(?:still\s+)?(?:struggling|living|dealing|suffering)\s+(?:with|from)\s+(?:\w+\s+){0,2}?${CONDITION}\b|${CONDITION}\s*\?)`,
    why: 'Meta bans copy that says or implies it knows the viewer\'s health. "Do you have diabetes?" is its own example.',
    fix: 'Talk about the product or the topic instead: "a snack bar with 2 g of sugar", not "for your diabetes".',
    severity: 'block',
  },
  {
    id: 'attribute-age',
    platforms: ['meta'],
    category: 'personal-attributes',
    pattern: rx`\b${YOU_ARE}\s+(?:\w+\s+){0,2}?(?:over|under|past|approaching|turning|nearly|almost|around)\s+(?:[1-9]\d|thirty|forty|fifty|sixty|seventy)\b(?=\s*(?:[?!.,;:]|$|and\b|or\b|years?\b|this\b|you\b|your\b))|\b${YOU_ARE}\s+(?:\w+\s+)?[1-9]\d[\s-]?years?[\s-]old\b|\b(?:in|entering) your\s+(?:[2-9]0'?s|twenties|thirties|forties|fifties|sixties|seventies)\b|\bat your age\b`,
    why: 'Meta bans copy that states or implies the viewer\'s age. "Are you 18 years old?" is its own example.',
    fix: 'Set the age in targeting and leave it out of the copy, or describe the group without "you".',
    severity: 'block',
  },
  {
    id: 'attribute-identity',
    platforms: ['meta'],
    category: 'personal-attributes',
    pattern: rx`\b${YOU_ARE}\s+(?:probably\s+|also\s+)?(?:an?\s+)?${IDENTITY}\b|\b${YOU_ARE}\s+(?:a\s+)?(?:black|white|brown)\s+(?:man|woman|person|guy|girl|mom|dad|american)\b|\bas an?\s+${IDENTITY}\b[^.!?]{0,20}\byou(?:r|'re|'ve)?\b`,
    why: 'Meta bans copy that states or implies religion, race, orientation, politics or a criminal record. "Are you Christian?" is its own example.',
    fix: 'Name the interest, the event or the product, not the person: "Christian music, new every Friday".',
    severity: 'block',
  },
  {
    id: 'attribute-money',
    platforms: ['meta'],
    category: 'personal-attributes',
    pattern: rx`\b${YOU_ARE}\s+(?:\w+\s+){0,4}?(?:bankrupt|in debt|in foreclosure|unemployed|behind on (?:your\s+)?(?:rent|bills|payments|mortgage)|drowning in debt|struggling to pay)\b|\b${YOU_ARE}\s+(?:\w+\s+)?broke\b(?!\s+(?:it|the|my|your|an?)\b)|\byour\s+(?!(?:technical|tech|sleep|design|code)\s+debt)(?:\w+\s+){0,2}?(?:debts?|bad credit|poor credit|bankruptcy|low income)\b`,
    why: "Meta bans copy that points at the viewer's financial trouble.",
    fix: 'Describe what the service does: "one monthly payment instead of six".',
    severity: 'block',
  },
  {
    id: 'attribute-group',
    platforms: ['meta'],
    category: 'personal-attributes',
    pattern: rx`\b(?:other|fellow)\s+(?:seniors?|singles?|christians?|muslims?|jews|catholics|lesbians?|gay\s+\w+|diabetics?|immigrants?|black\s+(?:men|women|people|singles)|people (?:with|who have)\s+(?:\w+\s+)?${CONDITION})\b`,
    why: '"Meet other seniors" tells the viewer they are one. Meta lists it as not allowed, while "Meet seniors" is fine.',
    fix: 'Delete "other" or "fellow".',
    severity: 'block',
  },

  // ---------------------------------------------------------------------------------------------------- before and after
  {
    id: 'before-after',
    platforms: ['all'],
    category: 'before-after',
    pattern: rx`\bbefore\s*(?:and|&|\+|/|\||vs\.?|→|->)\s*after\b(?!\s+(?:school|work|every|each|the\s+gym|meals?|dinner|lunch|training|practice|you|a\s+workout))`,
    why: 'Fine for rooms, stains and software. For weight, skin or bodies, Meta, TikTok and Pinterest restrict or ban it.',
    fix: 'If a body is involved, show the routine or the product in use. For objects, match the light and the angle.',
    severity: 'warn',
  },

  // ---------------------------------------------------------------------------------------------------------- finance
  {
    id: 'get-rich',
    platforms: ['all'],
    category: 'finance',
    pattern: rx`\bget[\s-]rich[\s-]quick\b|\bget rich\b(?=\s*(?:[.!?]|$|by\b|from\b|off\b|doing\b|trading\b|online\b|fast\b))|\bmake money (?:fast|while you sleep|in your sleep)\b|\bmoney while you sleep\b|\b(?:easy|free|fast) money\b|\bget (?:money|cash) in ${NUM} (?:seconds?|minutes?|hours?)\b|\bturn(?:s|ed|ing)?\s+[$€£]\s?\d[\d,.]*k?\s+into\s+[$€£]\s?\d`,
    why: 'Get-rich-quick wording is banned on Meta, and TikTok names "Get money in 10 seconds" as an example.',
    fix: 'Describe the skill, the tool or the work involved, with no promised income.',
    severity: 'block',
  },
  {
    id: 'income-lifestyle',
    platforms: ['all'],
    category: 'finance',
    pattern: rx`\bpassive income\b|\bfinancial freedom\b|\bquit your (?:day )?job\b|\bfire your boss\b|\b(?:six|seven|6|7)[\s-]figure (?:income|months?|lifestyle)\b|\bmake money (?:online|from home)\b`,
    why: 'These phrases mark an ad as a business opportunity, which gets extra review and higher proof requirements.',
    fix: 'Say what people learn or build, and what a typical customer achieves.',
    severity: 'warn',
  },
  {
    id: 'income-claim',
    platforms: ['all'],
    category: 'finance',
    pattern: rx`\b(?:earn(?:s|ed|ing)?|mak(?:e|es|ing)|made|pocket(?:s|ed|ing)?|brings? in)\s+(?:(?!for\b)\w+\s+){0,3}?[$€£]\s?\d[\d,.]*\s?k?\b(?:[^.!?]{0,12}?\b(?:a|per|every|each|last|in (?:a|one|\d+))\s+(?:day|week|month|hour|year|night)s?\b|\s*/\s*(?:day|week|month|mo|hr|hour|year)\b)`,
    why: 'Earnings claims need records, and the typical result has to be clear, not only the best one.',
    fix: 'Add the typical outcome on screen, or replace the figure with what the person does.',
    severity: 'warn',
  },
  {
    id: 'guaranteed-returns',
    platforms: ['all'],
    category: 'finance',
    pattern: rx`\bguaranteed\s+(?:investment\s+)?(?:returns?|profits?|income|approval|roi|gains|winnings)\b|\brisk[\s-]?free\s+(?:investments?|returns?|profits?|trad(?:es?|ing))\b|\b(?:double|triple|10x)\s+your\s+(?:money(?!\s+back)|investment|savings)\b`,
    why: 'No return is guaranteed, and platforms and financial regulators treat the promise as fraud.',
    fix: 'State the real terms and the risk warning your regulator requires.',
    severity: 'block',
  },
  {
    id: 'payday-loan',
    platforms: ['meta'],
    category: 'finance',
    pattern: rx`\b(?:payday|cash[\s-]advance|title|short[\s-]term)\s+loans?\b|\bno credit checks?\b|\binstant (?:loan|cash(?![\s-]*back))\b`,
    why: 'Meta prohibits ads for short-term loans of 90 days or less.',
    fix: 'If the loan is longer, state the term, the APR and the lender. If not, do not run it on Meta.',
    severity: 'block',
  },
  {
    id: 'special-ad-category',
    platforms: ['meta'],
    category: 'finance',
    pattern: rx`\bmortgage (?:rates?|loans?|lenders?|brokers?|approval|quotes?|offers?)\b|\brefinanc(?:e|ing)\b|\b(?:personal|home|student)\s+loans?\b|\bcredit card (?:offers?|applications?|approval)\b|\bapply for (?:a|the|our)\s+(?:\w+\s+)?(?:loan|credit card|mortgage)\b|\b(?:car|auto|life|health|home|renters)\s+insurance\b|\b(?:we're|we are|now) hiring\b|\b(?:apartments?|homes?|houses?)\s+for\s+(?:rent|sale|lease)\b`,
    why: 'Credit, insurance, jobs and housing have to be declared as a Special Ad Category on Meta in the US, which limits targeting.',
    fix: 'Pick the category when you set up the campaign, and do not write copy for one age or gender.',
    severity: 'warn',
  },
  {
    id: 'crypto',
    platforms: ['all'],
    category: 'finance',
    pattern: rx`\bcrypto(?:currenc(?:y|ies))?\b|\bbitcoin\b|\bethereum\b|\bnfts?\b|\b(?:meme\s?|alt)coins?\b|\btoken (?:pre)?sale\b|\bbinary options?\b`,
    why: 'Crypto ads need written permission or a license on most platforms, and are blocked in some countries.',
    fix: 'Get the approval for each country first, and add the local risk warning.',
    severity: 'warn',
  },

  // ------------------------------------------------------------------------------------------------- absolute claims
  {
    id: 'number-one',
    platforms: ['all'],
    category: 'superlative',
    // "The number one mistake" is how people talk. "The number one app" is a claim.
    pattern: rx`\b(?:the|our|world's|america's|ranked|rated|voted)\s+(?:#\s?1|number (?:one|1)|no\.?\s?1)\b(?!\s+(?:mistake|reason|thing|question|rule|tip|complaint|regret|problem|issue|way|habit|cause|lesson|request|comment|priorit(?:y|ie)|goal|fear|worry|excuse|enemy|job|fan|secret)s?\b)|(?:#\s?1|\bnumber (?:one|1)|\bno\.?\s?1)\s+(?:\w+\s+){0,2}?(?:brand|choice|app|seller|selling|rated|best|trusted|recommended|in america|in the world|on amazon|worldwide)\b`,
    why: 'A ranking needs a current source, and TikTok bars absolute terms such as "Number 1" altogether.',
    fix: 'Use the fact behind it: "2,300 five-star reviews" or "sold in 40 countries".',
    severity: 'warn',
  },
  {
    id: 'best-in-the-world',
    platforms: ['all'],
    category: 'superlative',
    pattern: rx`\b(?:world's|america's|nation's|europe's|the country's|the planet's)\s+(?:best|finest|first|only|leading|greatest|favorite|most\s+\w+)\b|\bbest\s+(?:\w+\s+){0,3}(?:in the world|on the market|on earth|on the planet|money can buy|ever made)\b|\b(?:nothing|no other \w+)\s+(?:else\s+)?(?:even\s+)?(?:comes close|compares|works better)\b`,
    why: 'Claims against the whole market need evidence against the whole market.',
    fix: 'Compare with one thing you have tested, or say what it is best at and for whom.',
    severity: 'warn',
  },
  {
    id: 'guaranteed-results',
    platforms: ['all'],
    category: 'superlative',
    // A money-back guarantee is a promise about money, not results, and is fine.
    pattern: rx`\bguaranteed\s+(?:results?|success|cure|relief|to (?:work|fix|cure|change|improve|sell|grow|remove|clear|stop|boost|increase|win))\b|\bresults?\s+(?:are\s+)?guaranteed\b|\bguarantee\s+(?:you\s+)?(?:\w+\s+)?results\b|\b(?:100\s?%|100 percent)\s+(?:guaranteed|effective|success)\b|(?<!\bthat )\bworks (?:for|on) (?:everyone|everybody)\b`,
    why: 'A result cannot be guaranteed for every buyer, and platforms treat it as misleading.',
    fix: 'Guarantee the refund, not the result: "send it back within 30 days if it does not".',
    severity: 'warn',
  },
  {
    id: 'clickbait',
    platforms: ['all'],
    category: 'superlative',
    pattern: rx`\byou (?:won't|will not|wouldn't) believe\b|\b(?:doctors|dentists|experts|banks|brands)\s+hate\s+(?:this|him|her)\b|\b(?:doctors|dentists|experts|banks|brands|they)\s+(?:don't|won't|didn't)\s+(?:want you to (?:know|see|find out)|tell you (?:this|about this))\b|\b(?:one|this) (?:weird|simple|strange) trick\b|\bbanned in \d+\b|\bwhat happen(?:s|ed) next will\b|\bclick here to (?:find out|see why)\b`,
    why: 'Google Ads rejects sensational bait like this, and viewers have learned to scroll past it.',
    fix: 'Say the interesting thing itself.',
    severity: 'warn',
  },
  {
    id: 'rival-attack',
    platforms: ['all'],
    category: 'superlative',
    pattern: rx`\b(?:they're|(?:they|theirs|those|these brands|the (?:others?|rest|competition)|everything else|(?:other|most|all|cheap|regular)\s+\w+(?:\s+\w+)?)\s+(?:is|are|was|were))\s+(?:just\s+)?(?:an?\s+)?(?:total\s+|complete\s+|absolute\s+|pure\s+)?(?:scam|garbage|trash|junk|fraud|poison|crap)s?\b(?!\s+(?:day|cans?|bags?|bins?|drawer|mail|food))|\b(?:a|total|complete|such a)\s+rip[\s-]?off\b|\bscamm(?:ed|ing|ers?)\b`,
    why: 'Any comparison has to be provable, and TikTok bans subjective attacks on other brands.',
    fix: 'Show the test and let people judge. Leave the other brand unnamed.',
    severity: 'warn',
  },
  {
    id: 'eco-claim',
    platforms: ['all'],
    category: 'superlative',
    pattern: rx`\beco[\s-]?friendly\b|\b(?:environmentally|environment|planet|earth)[\s-]friendly\b|\bgood for the (?:planet|environment|earth)\b|\b(?:chemical|toxin)[\s-]free\b|\bnon[\s-]?toxic\b|\bcarbon[\s-]neutral\b|\b(?:100\s?%|fully|completely|totally)\s+(?:sustainable|natural|green|biodegradable|recyclable)\b|\ball[\s-]natural\b`,
    why: 'The FTC says broad claims such as "eco-friendly" are close to impossible to prove.',
    fix: 'Name the specific fact: "the bottle is 80% recycled plastic".',
    severity: 'warn',
  },
  {
    id: 'made-in-usa',
    platforms: ['all'],
    category: 'superlative',
    pattern: rx`\bmade in (?:(?:the\s+)?(?:usa|united states|america)\b|the\s+(?:us|states)\b|(?:the\s+)?u\.s\.)|\bamerican[\s-]made\b`,
    why: 'In the US an unqualified claim means all or virtually all of it was made there, parts included.',
    fix: 'Qualify it: "assembled in Ohio with imported parts".',
    severity: 'warn',
  },

  // ------------------------------------------------------------------------------------------------ offers and urgency
  {
    id: 'scarcity-claim',
    platforms: ['all'],
    category: 'urgency',
    pattern: rx`\bonly\s+(?:\d[\d,]*|a few|a handful|one|two|three|five|ten)\s+(?:\w+\s+){0,2}?(?:left|remaining|in stock)\b(?!\s+to\b)|\b(?:almost|nearly)\s+sold out\b|\bthey're\s+(?:almost|nearly)\s+gone\b|\bselling (?:out )?fast\b|\bwhile (?:supplies|stocks?) lasts?\b|\blimited (?:stock|supply|quantit(?:y|ies)|time)\b|\bbefore (?:it's|they're) gone\b`,
    why: 'Made-up scarcity is a banned practice in the EU and UK, and the FTC lists it as a dark pattern.',
    fix: 'Use the real count and update it, or give the reason the batch is small.',
    severity: 'warn',
  },
  {
    id: 'deadline-claim',
    platforms: ['all'],
    category: 'urgency',
    pattern: rx`\b(?:ends?|ending|expires?|closes?)\s+(?:tonight|today|tomorrow|soon|at midnight|this (?:week|weekend)|(?:on\s+|this\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day|in\s+\d+)\b|\b(?:today|tonight|this (?:week|weekend))\s+only\b|\b(?:24|48|72)[\s-]hours?\s+(?:only|left|sale)\b|\b(?:last|final)\s+(?:chance|hours|call)\b|\bact (?:now|fast)\b|(?<!\bin a\s)\bhurry\b(?=\s*(?:[,!.]|up\b|before\b|while\b))|\bdon't miss out\b`,
    why: 'The deadline has to be real. A timer that restarts, or a sale that never ends, is misleading advertising.',
    fix: 'Put the actual end date on screen, and switch the ad off when it passes.',
    severity: 'warn',
  },
  {
    id: 'price-claim',
    platforms: ['all'],
    category: 'urgency',
    pattern: rx`\b\d{1,3}\s?(?:%|percent)\s+off\b|\bhalf[\s-]price\b|\bbogo\b|\bbuy one,?\s+get one\b|\bwas\s+[$€£]\s?\d[\d.,]*[^!?\d]{0,12}\bnow\b|\bsave\s+(?:up to\s+)?(?:[$€£]\s?\d|\d{1,3}\s?(?:%|percent)(?!\w))|\bfree (?:gift|shipping)\b`,
    why: 'A price or discount has to match the landing page, or the ad can be rejected, as TikTok does. A "was" price must have been a real one.',
    fix: 'Open the landing page and check that the same number and conditions are on it before you publish.',
    severity: 'warn',
  },
  {
    id: 'free-trial',
    platforms: ['all'],
    category: 'urgency',
    pattern: rx`\bfree trial\b|\btry (?:it|us|this) (?:for )?free\b|\bfree for (?:the first\s+)?${NUM}\s+(?:days?|weeks?|months?)\b|\bfirst (?:month|week|box)(?:'s| is)? free\b|\bcancel any\s?time\b`,
    why: 'If the trial turns into a paid plan, the price, the billing date and how to cancel must be clear before anyone agrees.',
    fix: 'Add a line on screen: "then $9 a month, cancel in the app".',
    severity: 'warn',
  },
  {
    id: 'risk-free',
    platforms: ['all'],
    category: 'urgency',
    pattern: rx`\brisk[\s-]?free\b(?!\s+(?:investments?|returns?|profits?|trad))|\b(?:no|zero)[\s-]risk\b`,
    why: 'If the buyer pays return shipping or gets store credit, it is not free of risk.',
    fix: 'State the real terms: "30 days, we pay for the return".',
    severity: 'warn',
  },

  // ------------------------------------------------------------------------------------------------------ testimonials
  {
    id: 'first-person-use',
    platforms: ['all'],
    category: 'testimonial',
    pattern: rx`\b(?:i've|i have)\s+(?:been\s+)?(?:using|used|taking|taken|wearing|worn|drinking|tried|ordered|owned|bought)\b|\bi\s+(?:use|wear|take|drink)\s+(?:this|it|mine)\s+(?:every|each|daily)\b|\bit\s+(?:changed|saved|fixed|cleared)\s+my\b|\bi\s+swear by\b|\bmy\s+(?:skin|hair|sleep|back|teeth|energy)\s+(?:has|is|feels|looks|hasn't|never)\b`,
    why: 'The FTC bans testimonials from people who do not exist or never used the product. That includes AI voices and avatars.',
    fix: 'Keep it only if the person speaking really did this. With an AI voice or presenter, rewrite it in the brand\'s own voice.',
    severity: 'warn',
  },
  {
    id: 'not-an-ad',
    platforms: ['all'],
    category: 'testimonial',
    pattern: rx`\b(?:not|isn't|ain't)\s+(?:an?\s+)?(?:paid\s+)?(?:ad|advert|advertisement|sponsored|promo)\b(?![\s-](?:supported|free|blocker))|\b(?:nobody|no one)(?:'s| is)\s+paying me\b|\bnot (?:being )?paid to say\b|\bunsponsored\b`,
    why: 'In a paid ad this is simply false, and hiding a paid relationship breaks FTC rules.',
    fix: 'Delete it. If someone was paid or got it free, say so on screen.',
    severity: 'block',
  },
  {
    id: 'real-customers',
    platforms: ['all'],
    category: 'testimonial',
    pattern: rx`\b(?:real|actual|genuine)\s+(?:customers?|users?|reviews?|patients?|results)\b|\breal people,?\s+(?:not\s+actors|real)\b|\bnot (?:paid )?actors\b`,
    why: 'If any person, voice or quote in the cut is generated or acted, this becomes a false claim.',
    fix: 'Keep it only when every person shown is a real customer with a signed release.',
    severity: 'warn',
  },
  {
    id: 'professional-recommends',
    platforms: ['all'],
    category: 'testimonial',
    pattern: rx`\b(?:doctor|dermatologist|dentist|pediatrician|physician|gynecologist|vet|veterinarian|nutritionist|dietitian|therapist)s?[\s-]+(?:recommended|approved|endorsed|backed|tested|formulated|developed)\b|\b(?:recommended|approved|endorsed|trusted) by (?:\w+\s+)?(?:doctors|dermatologists|dentists|pediatricians|physicians|vets|nutritionists|experts|professionals)\b|\b(?:my|our) (?:doctor|dermatologist|dentist|therapist) (?:recommended|recommends|swears)\b`,
    why: 'An expert endorsement needs a real expert in that field who has looked at the product, and any payment disclosed.',
    fix: 'Name the person and their credentials, or say "formulated with" and name the lab.',
    severity: 'warn',
  },
  {
    id: 'stat-without-source',
    platforms: ['all'],
    category: 'testimonial',
    pattern: rx`\b\d{1,3}(?:\.\d+)?\s?(?:%|percent)\s+of\s+(?:\w+\s+){0,2}?(?:women|men|people|users|customers|participants|dermatologists|doctors|dentists|buyers|shoppers|parents|owners|testers)\b|\b(?:one|two|three|four|seven|eight|nine|\d{1,2})\s+(?:out of|in)\s+(?:every\s+)?(?:10|ten|5|five|4|four|3|three)\s+(?:women|men|people|users|customers|doctors|dentists|dermatologists|parents|owners)\b`,
    why: 'A survey figure needs its source, sample size and date where people can read them.',
    fix: 'Add a small line: "Customer survey, March 2026, 412 people".',
    severity: 'warn',
  },
  {
    id: 'as-seen-on',
    platforms: ['all'],
    category: 'testimonial',
    pattern: rx`\bas (?:seen|featured) (?:on|in)\b(?!\s+tik\s?tok)|\bfeatured (?:in|on)\s+(?:vogue|forbes|the today show|good morning america|elle|gq|wired|tv)\b|\bshark tank\b|\bcelebrit(?:y|ies)\s+(?:love|use|swear by|approved|favorites?)\b|\b(?:loved|used|worn|trusted|endorsed) by (?:\w+\s+)?celebrities\b`,
    why: 'Implied press or celebrity backing needs permission and proof. Fake versions are a common scam, so review is strict.',
    fix: 'Link the article and quote it exactly, or leave it out.',
    severity: 'warn',
  },

  // ----------------------------------------------------------------------------------------------------- AI disclosure
  {
    id: 'no-ai-claim',
    platforms: ['all'],
    category: 'ai-disclosure',
    pattern: rx`\b(?:no|zero|without|not)\s+(?:any\s+)?(?:ai|a\.i\.|cgi|photoshop|retouching)\b|\b(?:no|zero)\s+filters?\b(?!\s+(?:to|needed|changes?|replacements?|cartridges?|required))|\b(?:unedited|unretouched)\b|\b100\s?%\s+real\b(?=\s*(?:[.,;!?]|$))`,
    why: 'If any shot, voice or background in the cut was generated or retouched, this is false. TikTok, New York and the EU require disclosure instead.',
    fix: 'Delete it, or check every clip in the timeline. If AI was used, switch on the platform\'s AI label when you upload.',
    severity: 'warn',
  },
  {
    id: 'real-footage-claim',
    platforms: ['all'],
    category: 'ai-disclosure',
    pattern: rx`\b(?:not|isn't|never)\s+sped up\b|\bno (?:edits|jump[\s-]cuts|camera tricks)\b|\b(?:whole thing|start to finish|shot|video|footage),?\s+no cuts\b|\b(?:one|single)[\s-](?:continuous\s+)?take\b|\breal speed\b|\bi'm not cutting\b`,
    why: 'It is a factual claim about the footage. A generated, retimed or trimmed shot makes it untrue.',
    fix: 'Use it only over one real clip at normal speed. Otherwise remove the line.',
    severity: 'warn',
  },

  // -------------------------------------------------------------------------------------------------- restricted goods
  {
    id: 'prescription-drug',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`\b(?:ozempic|wegovy|mounjaro|zepbound|semaglutide|tirzepatide|glp-?1s?|viagra|cialis|sildenafil|tadalafil|adderall|xanax|botox|accutane|tretinoin|finasteride|hydroquinone)\b`,
    why: 'Naming a prescription drug, even as a comparison, needs certification or written authorization on every platform.',
    fix: 'Remove the drug name. "Like Ozempic" is treated the same as selling it.',
    severity: 'block',
  },
  {
    id: 'cbd-thc',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`\b(?:cbd|thc|cannabis|marijuana|delta[\s-]?(?:8|9)|hemp extract|kratom|psilocybin|magic mushrooms)\b`,
    why: 'THC is prohibited. CBD needs certification and permission on Meta, and is limited to certain regions elsewhere.',
    fix: 'Get approval first, or advertise a product line without it.',
    severity: 'block',
  },
  {
    id: 'nicotine',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`\b(?:vap(?:es?|ing)|e-?cig(?:arette)?s?|nicotine|cigarettes?|cigars?|(?:chewing|rolling|pipe|smokeless) tobacco|tobacco (?:products?|pouch(?:es)?|shop)|zyn|juul|snus|hookah)\b`,
    why: 'Tobacco, vapes and nicotine cannot be advertised on these platforms.',
    fix: 'There is no compliant wording for the product itself. Use other channels.',
    severity: 'block',
  },
  {
    id: 'alcohol',
    platforms: ['all'],
    category: 'restricted-goods',
    // Red wine on a white shirt is a demo. Selling wine is alcohol advertising.
    pattern: rx`\b(?:our|buy|order|shop|sip|sipping|craft|taste our|try our)\s+(?:\w+\s+){0,2}?(?:beers?|wines?|vodka|whiske?y|tequila|gin|rum|bourbon|cocktails?|champagne|hard seltzers?)\b(?!\s+(?:glass(?:es)?|racks?|coolers?|fridges?|openers?|stains?|corks?|barrels?|cake|sauce|vinegar|shakers?))|\b(?:beer|wine|whiske?y|cocktail)\s+(?:club|delivery|subscription|tasting)s?\b`,
    why: 'TikTok bans alcohol ads in Europe and the Middle East, and in Europe that includes alcohol-free drinks. Elsewhere they need age limits.',
    fix: 'Limit the audience to legal drinking age and allowed countries, and cast people who are clearly adults.',
    severity: 'warn',
  },
  {
    id: 'gambling',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`\b(?:casinos?|sportsbooks?|(?:sports|online) betting|betting (?:apps?|sites?|odds|tips)|free (?:bets?|spins?)|slot machines?|blackjack|(?:online|live) (?:roulette|poker)|parlays?)\b`,
    why: 'Real-money gambling needs a license and written permission on each platform, and TikTok bans most of it.',
    fix: 'Do not run it without approval for each country.',
    severity: 'block',
  },
  {
    id: 'weapons',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`(?<!\b(?:air|big|bubble|caulking|dart|finger|foam|glue|grease|heat|label|massage|nail|nerf|paint|price|soldering|spray|squirt|staple|tagging|tape|temperature|the|top|toy|tufting|washer|water)\s)\bguns?\b|\b(?:firearms?|ammo|ammunition|rifles?(?!\s+through)|pistols?(?![\s-]grip)|switchblades?|brass knuckles|explosives)\b`,
    why: 'Weapons, ammunition and most accessories cannot be advertised.',
    fix: 'There is no compliant wording for the product. Advertise permitted items only.',
    severity: 'block',
  },
  {
    id: 'replica-goods',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`\breplicas?\b|\b(?:1:1|mirror)[\s-](?:cop(?:y|ies)|quality)\b|\bfake (?:rolex|gucci|chanel|birkin|louis|designer)\b`,
    why: 'Counterfeits and replicas are prohibited everywhere and can get an ad account closed.',
    fix: 'Sell and describe your own design.',
    severity: 'block',
  },
  {
    id: 'dupe',
    platforms: ['all'],
    category: 'restricted-goods',
    pattern: rx`\bdupes?\b|\bknock-?offs?\b|\bcounterfeits?\b`,
    why: 'Creators say "dupe" casually, but in an ad it suggests an imitation of a protected brand and is often rejected.',
    fix: 'Compare something that can be checked: "same 80/20 cotton blend, $40 less".',
    severity: 'warn',
  },

  // ----------------------------------------------------------------------------------------------- platform references
  {
    id: 'tiktok-endorsement',
    platforms: ['tiktok'],
    category: 'platform-reference',
    pattern: rx`\btik\s?tok(?:'s)?\s+(?:best[\s-]?sellers?|favorites?|approved|certified|recommended|official)\b|\b(?:approved|recommended|certified|endorsed) by tik\s?tok\b|\b(?:best[\s-]?seller|as seen)\s+on\s+tik\s?tok\b|(?:#\s?1|\bnumber (?:one|1))\s+(?:\w+\s+){0,2}?on\s+tik\s?tok\b`,
    why: 'TikTok bars its name used as an endorsement. "TikTok Bestseller" is its own example.',
    fix: 'Say how many you have sold instead.',
    severity: 'block',
  },
  {
    id: 'tiktok-mention',
    platforms: ['tiktok'],
    category: 'platform-reference',
    pattern: rx`\btik\s?tok(?:'s)?\s+(?:viral|famous|made me)\b|\b(?:viral|famous|trending|blew up|blowing up|all over)\s+(?:on\s+)?tik\s?tok\b`,
    why: 'It can read as if TikTok backs the product, which reviewers may reject.',
    fix: 'Use your own numbers: views, orders or reviews.',
    severity: 'warn',
  },
  {
    id: 'meta-endorsement',
    platforms: ['meta', 'instagram'],
    category: 'platform-reference',
    pattern: rx`\b(?:facebook|instagram|whatsapp|meta)(?:'s)?[\s-]+(?:approved|recommended|certified|endorsed|verified|official)\b|\b(?:endorsed|approved|recommended|certified|sponsored) by (?:facebook|instagram|whatsapp|meta)\b`,
    why: 'Meta does not allow ads to suggest it endorses or partners with a product.',
    fix: 'Delete the reference.',
    severity: 'block',
  },
  {
    id: 'swipe-up',
    platforms: ['meta', 'instagram', 'tiktok'],
    category: 'platform-reference',
    pattern: rx`\bswipe up\b(?=\s*(?:[.,!?]|$|now\b|for\b|(?:to|and) (?:shop|buy|get|order|learn|see|download|install|save|try|start|claim|watch)\b))`,
    why: 'Ads use a button now, and TikTok rejects instructions for a gesture that does nothing.',
    fix: 'Match the button: "tap Shop now".',
    severity: 'warn',
  },
  {
    id: 'link-in-bio',
    platforms: ['meta', 'tiktok', 'youtube', 'snapchat', 'pinterest', 'linkedin'],
    category: 'platform-reference',
    pattern: rx`\blink(?:'s| is)?\s+in\s+(?:my\s+|our\s+|the\s+)?bio\b`,
    why: 'An ad has its own button, so this sends people the long way round. Fine in an organic post.',
    fix: 'Point to the button on the ad, or keep this line for the organic version only.',
    severity: 'warn',
  },
  {
    id: 'engagement-bait',
    platforms: ['meta', 'instagram'],
    category: 'platform-reference',
    pattern: rx`\btag\s+(?:a|your|two|three|\d+)\s+(?:\w+\s+)?friends?\b|\btag someone who\b|\b(?:like|share),?\s+(?:and|&)\s+(?:share|follow|comment|subscribe)\b|\blike,\s*(?:comment|share|follow)\b|\bcomment\s+["']?(?:yes|amen|me|\d+|[a-z])["']?\s+(?:if|below|to)\b|\bdouble[\s-]tap if\b`,
    why: 'Meta shows posts that beg for reactions to fewer people, and repeat use affects the whole page.',
    fix: 'Ask a question people want to answer, or offer something in return for the comment.',
    severity: 'warn',
  },
];
