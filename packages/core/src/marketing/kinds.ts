/**
 * What people sell, sorted the way they talk about it. It decides which examples stand in the form and which questions an
 * ad may open with when little is known yet: they are about the life of the viewer and claim nothing about the product.
 */
import type { Product } from '../types';

/** What somebody who sells this could have typed into each field. ¤ stands for their currency. */
export interface TypedExamples {
  name: string;
  category: string;
  benefits: string[];
  features: string[];
  competitors: string[];
  objections: string[];
  people: string;
  pains: string[];
  desires: string[];
  language: string;
  review: string;
  offer: string;
  /** Left out where hardly anybody gives it to somebody. */
  occasion?: string;
  price: string;
}

export interface ShopKind {
  id: string;
  /** Words that give it away. */
  words: RegExp;
  /** Questions to open with. {animal} is the animal it is for. */
  opens: string[];
  examples: TypedExamples;
}

export const SHOP_KINDS: ShopKind[] = [
  {
    id: 'scent', words: /\b(?:candles?|wax melts?|(?:reed )?diffusers?|incense|room sprays?|perfumes?|fragrances?|eau de \w+|colognes?)\b/i,
    opens: ['What does your living room smell of right now?', 'Which smell takes you straight back somewhere?', 'What does coming home smell like?'],
    examples: {
      name: 'Fig & Cedar candle, 220 g', category: 'Candle', benefits: ['Smells of fig leaf first, then cedar', 'Fills a room in twenty minutes', 'Soy wax, no paraffin'], features: ['Burns for 50 hours', 'Hand poured in Cornwall, 60 at a time', 'Cotton wick'],
      competitors: ['supermarket candles', 'plug-ins', 'room spray'], objections: ['That is a lot for a candle', 'Will it give me a headache?'], people: 'People who need a present', pains: ['Most candles smell of nothing', 'They never know what to give'], desires: ['A room that smells like a walk in the woods'],
      language: 'I just want my flat to smell nice without a headache.', review: 'My whole flat smells like a cabin.', offer: 'Three for the price of two until Sunday', occasion: 'Christmas, last orders 18 December', price: '¤28',
    },
  },
  {
    id: 'pet-food', words: /\b(?:(?:dog|cat|puppy|kitten|pet) (?:food|treats?|chews?)|kibble)\b/i,
    opens: ['What\'s really in your {animal}\'s bowl?','Does your {animal} finish the bowl?', 'Read the back of the bag. What comes first?'],
    examples: {
      name: 'Chicken and rice dry food, 2 kg', category: 'Dog food', benefits: ['60% chicken', 'No wheat, no added sugar', 'Bowls come back empty'], features: ['Baked in Devon, in small batches', 'One bag lasts a 10 kg dog about 16 days'],
      competitors: ['supermarket kibble', 'tins'], objections: ['My dog is fussy', 'Will the change upset his stomach?'], people: 'Owners of fussy dogs', pains: ['He leaves half of it', 'The label says nothing'], desires: ['A bowl that comes back empty'],
      language: 'I just want to know what he is eating.', review: 'Bowl licked clean, every morning.', offer: 'First bag half price', price: '¤24',
    },
  },
  {
    id: 'pet', words: /\b(?:dogs?|cats?|pupp(?:y|ies)|kittens?|pets?|horses?|rabbits?|dog leads?|leash(?:es)?|litter)\b/i,
    opens: ['What does your {animal} do when you get home?', 'Who\'s in charge of the sofa at yours?', 'What would your {animal} pick?'],
    examples: {
      name: 'Washable dog bed, large', category: 'Dog bed', benefits: ['The cover comes off in ten seconds', 'Dry again by the evening', 'He stays off the sofa'], features: ['Zip on three sides', 'Fits dogs up to 35 kg'],
      competitors: ['old blankets', 'flat beds'], objections: ['He chews everything', 'Will he even use it?'], people: 'People with big dogs', pains: ['Hair on everything', 'The bed smells after a week'], desires: ['A living room without dog hair'],
      language: 'I wash this thing every week and it still smells.', review: 'He moved in the same evening.', offer: 'Free second cover this month', price: '¤69',
    },
  },
  {
    id: 'skin', words: /\b(?:serums?|face creams?|hand creams?|eye creams?|lotions?|shampoos?|conditioners?|soaps?|balms?|skin ?care|make-?up|mascaras?|lipsticks?|deodorants?|sunscreens?|razors?|beard oils?|toothpastes?|toothbrush(?:es)?|cosmetics?)\b/i,
    opens: ['What\'s on your bathroom shelf that you really finish?', 'How many bottles stand on the edge of your bath right now?', 'How long do you spend in front of the mirror in the morning?'],
    examples: {
      name: 'Oat hand cream, 75 ml', category: 'Hand cream', benefits: ['Sinks in within a minute', 'No greasy phone afterwards', 'Smells of almost nothing'], features: ['20% oat oil', 'Made in Bristol', 'One tube lasts about 60 days'],
      competitors: ['cheap hand cream', 'baby oil'], objections: ['Is it greasy?', 'I have sensitive skin'], people: 'People who wash their hands all day', pains: ['Hands crack every winter', 'Cream that stays on the phone'], desires: ['Hands that do not catch on the jumper'],
      language: 'I put cream on ten times a day and it does nothing.', review: 'First winter without plasters.', offer: 'Two for one until Friday', occasion: 'Mother\'s Day, last orders on Thursday', price: '¤14',
    },
  },
  {
    id: 'drink', words: /\b(?:coffees?|espresso|teas?|juices?|wines?|beers?|gins?|whisk(?:e)?ys?|kombuchas?|lemonades?|drinks?|cocoa|hot chocolate|matcha)\b/i,
    opens: ['What do you drink when it\'s only you?', 'What\'s the first thing you drink in the morning?','When did you last sit down for a whole cup?'],
    examples: {
      name: 'Morning blend coffee, 250 g', category: 'Coffee', benefits: ['Tastes of hazelnut and dark chocolate', 'Roasted on Monday, with you on Thursday', 'Good with milk'], features: ['Roasted in small batches', 'Whole beans or ground', '16 cups in a bag'],
      competitors: ['supermarket coffee', 'capsules'], objections: ['I can\'t taste the difference', 'I have no grinder'], people: 'People who drink their first cup standing up', pains: ['Coffee that only tastes bitter', 'Beans that sat on a shelf for a year'], desires: ['A cup worth sitting down for'],
      language: 'I only drink it because I need it.', review: 'I stopped putting sugar in.', offer: 'First bag free with a subscription', occasion: 'Father\'s Day, last orders on Wednesday', price: '¤12',
    },
  },
  {
    id: 'food', words: /\b(?:chocolates?|snacks?|granola|honey|jams?|sauces?|olive oil|spices?|breads?|biscuits?|cookies?|cakes?|cheeses?|pasta|protein|meal kits?|meals?|foods?|vegan|sweets|gummies|supplements?|vitamins?)\b/i,
    opens: ['What did you last eat that you told somebody about?', 'What\'s for dinner tonight?', 'What do you eat when nobody\'s looking?'],
    examples: {
      name: 'Smoked chilli honey, 250 g', category: 'Honey', benefits: ['Tastes of smoke first, then honey, then heat', 'Turns a cheese toastie into dinner', 'Good on almost everything'], features: ['Two ingredients', 'Made in small batches', '25 servings in a jar'],
      competitors: ['hot sauce', 'plain honey'], objections: ['Is it very hot?', 'What do I eat it with?'], people: 'People who put chilli on everything', pains: ['Hot sauce that is only hot', 'The same dinner every Tuesday'], desires: ['Dinner that tastes of something'],
      language: 'I am so bored of what I cook.', review: 'I ate half the jar with a spoon.', offer: 'Two for ¤15', occasion: 'Christmas, last orders 18 December', price: '¤9',
    },
  },
  {
    id: 'jewellery', words: /\b(?:necklaces?|earrings?|bracelets?|jewell?er?y|pendants?|(?:gold|silver|wedding|engagement|signet) rings?|rings|wrist ?watch(?:es)?|watches)\b/i,
    opens: ['What do you wear every single day?', 'Which one do you never take off?', 'Who gave you the one you\'re wearing?'],
    examples: {
      name: 'Thin gold hoop earrings', category: 'Earrings', benefits: ['You forget you are wearing them', 'Good enough for a wedding, plain enough for Monday', 'They do not catch on scarves'], features: ['Recycled 14 carat gold', 'Made by hand in Lisbon', '1.2 g each'],
      competitors: ['plated earrings', 'high street jewellery'], objections: ['Do they go green?', 'I lose everything'], people: 'People who wear the same pair every day', pains: ['Cheap ones turn green', 'Ears that itch after an hour'], desires: ['One pair for every day'],
      language: 'I just want one pair I never have to think about.', review: 'I have not taken them off since March.', offer: 'Free engraving until Sunday', occasion: 'Valentine\'s Day, last orders 10 February', price: '¤95',
    },
  },
  {
    id: 'wear', words: /\b(?:t-?shirts?|shirts?|hoodies?|jumpers?|sweaters?|knitwear|jeans|trousers|pants|leggings|dress(?:es)?|jackets?|coats?|shoes?|boots?|trainers|sneakers|sandals|slippers|socks|underwear|bras?|hats?|caps?|scar(?:f|ves)|gloves|swimwear|backpacks?|handbags?|tote bags?|wallets?|sunglasses|clothing)\b/i,
    opens: ['What do you reach for when you\'re already late?', 'What\'s the oldest thing you still love wearing?','How much of your wardrobe do you really wear?'],
    examples: {
      name: 'Merino everyday jumper', category: 'Jumper', benefits: ['Warm without the itch', 'Goes in the washing machine', 'Looks the same after a winter'], features: ['100% merino wool', 'Knitted in Scotland', 'Six colours'],
      competitors: ['cheap jumpers', 'fleeces'], objections: ['Does it itch?', 'Which size am I?'], people: 'People who are always cold', pains: ['Jumpers that itch', 'Bobbles after a month'], desires: ['One jumper for the whole winter'],
      language: 'Every jumper I own itches.', review: 'I wore it four days running. Nobody said a word.', offer: '15% off your first order', occasion: 'Christmas, last orders 18 December', price: '¤89',
    },
  },
  {
    id: 'course', words: /\b(?:(?:online )?courses?|lessons?|class(?:es)?|workshops?|masterclass(?:es)?|webinars?|e-?books?|cook ?books?|books?|coaching|tutorials?|training plans?)\b/i,
    opens: ['What have you always wanted to be able to do?', 'What did you start last year and never finish?', 'When did you last learn something with your own hands?'],
    examples: {
      name: 'Sourdough in a weekend', category: 'Online course', benefits: ['You bake your first loaf on Sunday', 'You learn to read the dough, not the clock'], features: ['12 lessons, 4 hours of video', 'Taught by a baker with 14 years in the trade', 'Yours to keep'],
      competitors: ['recipe videos', 'cookbooks'], objections: ['I don\'t have the time', 'Can I do this without a mixer?'], people: 'People who gave up on sourdough', pains: ['My loaves come out flat', 'Every recipe says something else'], desires: ['Bread that people ask about'],
      language: 'I followed it to the letter and it was a brick.', review: 'My husband asked which bakery it was from.', offer: 'Half price until Sunday', occasion: 'Birthdays', price: '¤65',
    },
  },
  {
    id: 'app', words: /\b(?:apps?|software|saas|plugins?|(?:browser )?extensions?|dashboards?|website builder|web tool|crm|templates?|online tool)\b/i,
    opens: ['What are you still doing by hand?', 'What\'s on your list that never gets done?', 'Which app did you open first this morning?'],
    examples: {
      name: 'Tidyfox', category: 'Budgeting app', benefits: ['Sorts every purchase by itself', 'Shows what is left until payday'], features: ['Works with 40 banks', 'No ads, no selling of data'],
      competitors: ['spreadsheets', 'banking apps'], objections: ['I can do that in a spreadsheet', 'Is it safe to connect my bank?'], people: 'Freelancers', pains: ['I never know where my money went', 'Receipts everywhere'], desires: ['Know on Monday what the week can cost'],
      language: 'I just want to know if I can afford the dentist.', review: 'I stopped being scared of the 20th.', offer: 'First month free', price: '¤4 a month',
    },
  },
  {
    id: 'kitchen', words: /\b(?:pans?|pots?|kni(?:fe|ves)|cookware|bakeware|kettles?|blenders?|skillets?|(?:cutting|chopping) boards?|mugs?|cups?|plates?|bowls?|lunch ?box(?:es)?|air ?fryers?|toasters?|grills?|bottles?|flasks?|grinders?|coffee machines?|espresso machines?)\b/i,
    opens: ['What\'s the one thing in your kitchen you use every day?', 'What did you cook last night?', 'How old is yours?'],
    examples: {
      name: 'Halden 26 cm carbon steel pan', category: 'Cookware', benefits: ['Eggs slide right off', 'Half the weight of cast iron', 'Heats evenly'], features: ['Made of carbon steel', 'Pre-seasoned', 'Oven safe to 260 °C'],
      competitors: ['nonstick pans', 'cast iron', 'takeaway'], objections: ['It\'s just an expensive pan', 'Does it rust?'], people: 'People who cook every evening', pains: ['Eggs stick to the pan', 'Scrubbing for ten minutes', 'A new pan every two years'], desires: ['Breakfast without scrubbing', 'One pan for life'],
      language: 'I just want one pan that doesn\'t hate me.', review: 'My eggs slide right off after a week.', offer: '20% off until Sunday', occasion: 'Weddings', price: '¤79',
    },
  },
  {
    id: 'child', words: /\b(?:toys?|board games?|puzzles?|dolls?|bab(?:y|ies)|toddlers?|kids?|child(?:ren)?|strollers?|pushchairs?|prams?|napp(?:y|ies)|diapers?|school bags?)\b/i,
    opens: ['What did they play with this morning, for longer than five minutes?', 'What\'s under your sofa right now?', 'When was it last quiet at yours?'],
    examples: {
      name: 'Wooden marble run, 60 pieces', category: 'Toy', benefits: ['Keeps them busy for an hour', 'Grandad joins in', 'Everything goes back in one bag'], features: ['Beech wood from Germany', 'From four years', 'No batteries'],
      competitors: ['plastic toys', 'the tablet'], objections: ['Will it be boring in a week?', 'Small parts?'], people: 'Parents of children under ten',pains: ['Toys that last two days', 'Everything makes a noise'], desires: ['An hour without the tablet'],
      language: 'He has a room full of toys and plays with a box.', review: 'It has not left the living room since his birthday.', offer: 'Two for ¤80', occasion: 'Birthdays', price: '¤45',
    },
  },
  {
    id: 'home', words: /\b(?:lamps?|lights?|rugs?|pillows?|blankets?|throws?|duvets?|bed ?linen|sheets?|mattress(?:es)?|cushions?|sofas?|chairs?|stools?|tables?|desks?|shel(?:f|ves)|curtains?|towels?|vases?|plants?|prints?|posters?|picture frames?|clocks?|furniture|vacuums?|mops?|ceramics?)\b/i,
    opens: ['Which corner of your home do you like best?', 'What\'s the first thing you see when you walk in?', 'What would you change first at home?'],
    examples: {
      name: 'Linen throw, 140 x 200', category: 'Blanket', benefits: ['Softer with every wash', 'Covers a whole sofa', 'Cool in summer, warm in winter'], features: ['100% linen', 'Woven in Portugal', 'Five colours'],
      competitors: ['fleece blankets', 'cotton throws'], objections: ['Is linen scratchy?', 'Can I wash it?'], people: 'People who live on their sofa', pains: ['Blankets that shed', 'A sofa that looks tired'], desires: ['A living room that looks finished'],
      language: 'Our sofa is ten years old and looks it.', review: 'The dog has claimed it. We bought a second.', offer: 'Two for ¤150', occasion: 'Housewarmings', price: '¤89',
    },
  },
  {
    id: 'service', words: /\b(?:service|agency|clinic|studio|salon|cleaning|repairs?|consult\w*|appointments?|bookings?|per session|memberships?|gym|physio\w*|dentists?|lawyers?|accountants?|plumbers?|electricians?|photograph(?:y|er)|hotels?|restaurants?|cafes?|tours?|trips?)\b/i,
    opens: ['What have you been putting off?', 'What\'s still on your list from last month?', 'Who do you call when it goes wrong?'],
    examples: {
      name: 'Boiler service with a fixed price', category: 'Heating service', benefits: ['You know the price before we ring the bell', 'Done in under an hour', 'We text you when we are twenty minutes away'], features: ['Fixed price', 'Evenings and Saturdays', '18 years in Leeds'],
      competitors: ['the man from the internet', 'big companies'], objections: ['What will it really cost?', 'Do I have to take a day off?'], people: 'People who rent out a flat', pains: ['Nobody says what it costs', 'Waiting at home from eight to five'], desires: ['One call and it is done'],
      language: 'They said between eight and five and came the next day.', review: 'He was on time. To the minute.', offer: 'Free check with every service this month', price: '¤85',
    },
  },
  {
    id: 'tool', words: /\b(?:drills?|tools?|saws?|screwdrivers?|tents?|bikes?|bicycles?|cycling|camping|garden\w*|mowers?|chargers?|cables?|headphones|earbuds|speakers?|cameras?|trackers?|phone cases?|keyboards?|monitors?|power ?banks?|car|torch(?:es)?|flashlights?)\b/i,
    opens: ['What\'s still on the list from last weekend?', 'What\'s in the drawer that hasn\'t worked for a year?','What do you always have to borrow?'],
    examples: {
      name: 'Pocket power bank, 10,000 mAh', category: 'Power bank', benefits: ['Charges a phone twice', 'Fits in a jeans pocket', 'Full again in an hour'], features: ['180 g', 'Cable built in', 'Two year warranty'],
      competitors: ['cheap power banks', 'the socket at the airport'], objections: ['Can I take it on a plane?', 'Will it still work in a year?'], people: 'People who are out all day', pains: ['The phone dies at four', 'Another cable to forget'], desires: ['A day without looking for a socket'],
      language: 'My phone is dead by four, every day.', review: 'Lent it to a friend. Never got it back.', offer: 'Two for ¤60', occasion: 'Father\'s Day, last orders on Wednesday', price: '¤35',
    },
  },
];

/** For what is none of these, or not known yet. */
export const ANY_KIND: ShopKind = {
  id: 'any', words: /^$/, opens: [],
  examples: {
    name: 'What it is called in your shop', category: 'What kind of thing it is', benefits: ['What happens when somebody uses it', 'What they no longer have to do', 'What people notice first'], features: ['What it is made of', 'How and where it is made', 'How long it lasts'],
    competitors: ['what they buy now', 'what they put up with'], objections: ['What people ask before they buy', 'Why they say no'], people: 'People who ...', pains: ['What goes wrong today', 'What annoys them about it'], desires: ['What they would rather have'],
    language: 'A sentence from an email or a comment', review: 'A sentence from a review, word for word', offer: '20% off until Sunday', occasion: 'Christmas, last orders 18 December', price: '¤49',
  },
};

type Typed = Pick<Product, 'name' | 'category' | 'description' | 'benefits' | 'features'>;

/** What is sold here. The name and the kind that was typed say more than a word somewhere in the description. */
export function shopKindOf({ name, category, description, benefits, features }: Typed): ShopKind {
  for (const text of [category, name, [description, ...benefits, ...features].join(' · ')]) {
    const found = SHOP_KINDS.find((k) => k.words.test(text));
    if (found) return found;
  }
  return ANY_KIND;
}

/** Examples for the empty fields of this shop, in its own money. */
export function examplesFor(product: Typed, currency: string): TypedExamples {
  const { examples } = shopKindOf(product);
  return { ...examples, offer: examples.offer.replace('¤', currency), price: examples.price.replace('¤', currency) };
}

/** Questions an ad may open with, for people who will see it before they know the product. */
export function openingsFor(product: Typed): string[] {
  const text = [product.category, product.name, product.description].join(' ');
  const animal = /\b(?:cats?|kittens?)\b/i.test(text) && !/\bdogs?\b/i.test(text) ? 'cat' : /\b(?:dogs?|pupp(?:y|ies))\b/i.test(text) ? 'dog' : 'pet';
  return shopKindOf(product).opens.map((line) => line.replaceAll('{animal}', animal));
}
