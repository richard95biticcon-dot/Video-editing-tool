/** Emoji for captions: which word asks for which, and how sparingly they are handed out. */
import type { CaptionWord } from './types';

/** Each emoji with the words it stands for. Only pictures of the thing itself, because a joke that misses reads worse than no emoji. */
const TABLE = `
💰 money cash profit profits wealth rich revenue
💸 expensive overpriced spend spending spent waste wasted fees
💵 dollar dollars bucks salary income paid pay paycheck
🤑 millionaire millionaires billionaire
💳 card subscription checkout payment
🏷 price prices pricing discount discounts sale sales deal deals coupon
🆓 free
🎁 gift gifts present presents giveaway bonus
🛒 cart buy buying bought shop shopping store order orders ordered
📦 package packages box boxes shipping delivery delivered unboxing
🚚 truck ships shipped
📈 growth grow growing grew increase increased scale scaling traffic
📉 drop dropped decline crash crashed losing lost
📊 data numbers statistics stats analytics results chart
🏦 bank banks loan mortgage
🔥 fire hot viral insane crazy trending burn burning
🚀 launch launched launching rocket skyrocket boost boosted startup startups
⚡ fast faster fastest instant instantly quick quickly speed energy power electric lightning
⏰ alarm wake late deadline morning
⏱ seconds second minute minutes timer
⏳ wait waiting waited hours hour patience patient slow slowly
📅 calendar day days week weeks month months year years schedule date today tomorrow
🕐 time o'clock
💡 idea ideas tip tips trick tricks insight insights lightbulb solution
🧠 brain brains mind memory smart smarter think thinking thought psychology intelligence
🤔 wonder wondering why question questions confused confusing maybe
❓ how
🤯 mindblowing unbelievable shocking shocked
😱 scary scared afraid fear terrifying nightmare horror
😍 love loved loves gorgeous adore beautiful
❤️ heart hearts passion
😂 funny hilarious laugh laughed laughing joke jokes
😭 cry cried crying tears sad
😡 angry anger mad furious hate hated annoying annoyed
😤 frustrated frustrating frustration struggle struggling struggled
😴 sleep sleeping asleep tired boring bored bed nap exhausted
😎 cool confident confidence
😅 awkward embarrassing embarrassed oops
🥳 celebrate celebration party birthday congratulations
🤩 amazing awesome incredible
😊 happy happiness smile smiling glad
🤫 secret secrets secretly quiet
🤝 agree agreement partner partners partnership trust trusted together
🙏 thank thanks please grateful pray hope
👏 bravo applause congrats
👍 good great recommend recommended
👎 bad worst terrible awful
💪 strong stronger strength muscle muscles workout workouts gym training fitness
🏃 run running ran runner marathon
🧘 yoga meditation meditate relax relaxed relaxing calm stretch
🏋️ weights lifting squat squats
🏆 win winner winners winning won champion best award awards trophy
🥇 first number-one gold
🎯 goal goals target targets focus focused exactly precise strategy
✅ done yes correct right works worked checked finished proven guaranteed guarantee
❌ no never stop wrong mistake mistakes don't
🚫 ban banned forbidden avoid block blocked
⚠️ warning careful danger dangerous risk risky problem problems
🛑 stopped quit quitting
🔒 lock locked secure security safe safety privacy private password
🔑 key keys unlock unlocked access
🛡 protect protected protection shield insurance
🔍 search searching find finding found google discover look
👀 see watch watching eyes eye notice noticed
👂 listen listening ears ear hear heard
🗣 say said tell told speak speaking speech talk talking
💬 chat comment comments message messages reply text texts texting conversation
📞 call calls called calling phone
📱 app apps iphone android smartphone screen tiktok instagram mobile scroll scrolling
💻 computer laptop software code coding website online program developer
⌨️ keyboard type typing typed
🤖 ai robot robots automation automate automated automatically chatgpt bot
⚙️ settings system systems process machine machines setup
🔧 fix fixed fixing repair tool tools
🔨 build building built hammer
🧩 puzzle piece pieces
🧪 test tested testing experiment experiments science scientific lab chemistry
🔬 research study studies microscope
🎥 video videos camera film filming filmed footage recording record
🎬 movie movies scene scenes edit editing edited clip clips cut
📸 photo photos picture pictures photography
🎙 podcast podcasts microphone mic interview episode
🎧 headphones audio
🎵 music song songs sound sounds melody
🎮 game games gaming gamer playing
🎨 design designs designer art artist color colors colour paint creative
✍️ write writing wrote written script scripts sign signed
📝 notes note list lists plan plans planning planned checklist
📚 book books read reading library learn learning learned
🎓 school college university student students degree graduate education course
👩‍🏫 teacher teachers teach teaching
📧 email emails inbox newsletter
📰 news article articles headline headlines
🌍 world global country countries planet earth
✈️ travel travelling traveling flight flights fly flying vacation trip airport
🏝 beach island holiday paradise
🚗 car cars drive driving drove traffic-jam
🏠 home house houses apartment rent
🏢 office company companies corporate business businesses
👔 boss manager job jobs career work hire hired hiring suit
👥 people team teams group audience community customers customer clients client followers
👶 baby babies kid kids child children
👨‍👩‍👧 family families parents mom dad mother father
👫 friend friends relationship couple
💍 married marriage wedding engaged ring
🐶 dog dogs puppy
🐱 cat cats kitten
👑 king queen luxury premium royal
💎 diamond quality valuable value rare
⭐ star stars review reviews rating rated famous
✨ magic glow glowing shine shiny sparkle new clean
🌟 favourite favorite special
🧴 skin skincare lotion cream moisturizer sunscreen serum
💄 makeup lipstick beauty
💇 hair haircut
🦷 teeth tooth dentist
👗 dress outfit outfits fashion clothes style
👟 shoes shoe sneakers
🚿 shower wash washing
🧼 soap cleaning cleaned
💊 pill pills medicine medication vitamin vitamins supplement supplements
🩺 doctor doctors hospital health healthy
😷 sick ill disease
🤕 pain painful hurt hurts headache injury injured
☕ coffee caffeine espresso
💧 water hydrate hydrated hydration sweat
🍕 pizza
🍔 burger burgers fastfood
🍎 apple fruit fruits diet nutrition
🥗 salad vegetables veggies vegan
🍳 cook cooking cooked breakfast eggs egg kitchen pan
🍽 eat eating food foods meal meals dinner lunch hungry restaurant recipe
🍫 chocolate
🍬 sugar candy sweet sweets
🍷 wine alcohol
🍺 beer drunk
🎂 cake
☀️ sun sunny summer
🌙 night tonight moon evening
❄️ cold winter snow freezing frozen ice
🌧 rain raining rainy
🌱 plant plants seed seeds organic natural nature sustainable
🌳 tree trees forest
⚖️ law legal lawyer lawyers balance
🏛 government tax taxes politics
🥊 fight fighting versus compete competition competitors
⚔️ battle war
💣 bomb explode exploded
☠️ dead death die died killing killer kill
👻 ghost ghosted
🎉 finally
🔁 repeat again every
➡️ next
⬆️ up higher
⬇️ down lower below
🔗 link links bio
👇 here
👉 this
💯 hundred percent totally absolutely
`;

/** Some characters are a drawing in one colour until a marker behind them asks for the picture. */
export const inColor = (emoji: string): string => (/^\p{Extended_Pictographic}$/u.test(emoji) && !/^\p{Emoji_Presentation}$/u.test(emoji) ? `${emoji}\ufe0f` : emoji);

const BY_WORD = new Map(TABLE.trim().split('\n').flatMap((line) => {
  const [emoji, ...words] = line.split(' ');
  return words.map((word) => [word, inColor(emoji!)] as const);
}));

/** Words that fit an emoji but say little. They only get one when a caption is asked for by hand. */
const PLAIN = new Set(['how', 'this', 'here', 'no', 'yes', 'up', 'down', 'next', 'every', 'again', 'new', 'good', 'great', 'time', 'say', 'said', 'see', 'look', 'type', 'cut', 'right', 'work', 'found', 'find', 'done', 'maybe', 'why', 'today', 'day', 'days', 'think', 'thought', 'tell', 'told', 'first', 'don\'t', 'bad', 'people', 'works', 'worked', 'played', 'playing', 'second', 'hope', 'please', 'list', 'run', 'running', 'read', 'process', 'text', 'pay', 'store', 'order', 'group', 'here', 'piece', 'pieces', 'suit']);

const bare = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[’]/g, '\'').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/** The emoji for a word, or null. Knows money and percentages by their signs. */
export function emojiFor(text: string): string | null {
  if (/^[$€£¥]\s?\d|\d\s?[$€£¥]/.test(text.trim())) return '💵';
  const word = bare(text);
  return BY_WORD.get(word) ?? (word.endsWith('s') || word.endsWith('\'s') ? (BY_WORD.get(word.replace(/'?s$/, '')) ?? null) : null);
}

export interface EmojiIdea {
  /** Position of the word in the caption. */
  word: number;
  emoji: string;
}

/** What would suit a caption, best first: highlighted words, then words that carry meaning, then the plain ones. */
export function emojiIdeas(words: readonly Pick<CaptionWord, 'text' | 'emphasis' | 'bleep'>[]): EmojiIdea[] {
  const weight = (index: number) => (words[index]!.emphasis ? 100 : 0) + (PLAIN.has(bare(words[index]!.text)) ? -50 : 0) + bare(words[index]!.text).length;
  const seen = new Set<string>();
  return words
    .flatMap((w, word) => { const emoji = w.bleep ? null : emojiFor(w.text); return emoji ? [{ word, emoji }] : []; })
    .sort((a, b) => weight(b.word) - weight(a.word))
    .filter(({ emoji }) => !seen.has(emoji) && seen.add(emoji));
}

const isPlain = (text: string): boolean => PLAIN.has(bare(text));

/**
 * Chooses emoji for captions in the order they are read: at most one in every `every` captions, and none that was shown a moment ago.
 * Captions that have one already count, and are left alone.
 */
export function chooseEmoji(captions: readonly (readonly Pick<CaptionWord, 'text' | 'emphasis' | 'emoji' | 'bleep'>[])[], every: number): (EmojiIdea | null)[] {
  const last = new Map<string, number>();
  const taken = captions.map((words) => words.find((w) => w.emoji)?.emoji ?? null);
  const near = (index: number): boolean => taken.some((emoji, i) => emoji !== null && Math.abs(i - index) < every);
  return captions.map((words, i) => {
    if (taken[i]) { last.set(taken[i]!, i); return null; }
    if (near(i)) return null;
    const idea = emojiIdeas(words).find(({ word, emoji }) => (words[word]!.emphasis || !isPlain(words[word]!.text)) && i - (last.get(emoji) ?? -Infinity) >= every * 5);
    if (!idea) return null;
    taken[i] = idea.emoji;
    last.set(idea.emoji, i);
    return idea;
  });
}

/** A handful to pick from by hand when nothing suits the words. */
export const COMMON_EMOJI = ['🔥', '💰', '🚀', '😱', '🤯', '😍', '😂', '💡', '✅', '❌', '👀', '👇', '⚠️', '🎯', '💪', '🎉', '❤️', '⏰', '📈', '🤫', '🙏', '👏', '💯', '✨'];

/** One picture and nothing else: a letter or a whole sentence would be drawn far too large. */
export const isEmoji = (text: string): boolean => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]\ufe0f?\u20e3/u.test(text);
