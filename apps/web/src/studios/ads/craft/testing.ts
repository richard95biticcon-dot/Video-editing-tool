/** Five shops that have nothing in common, each once with everything typed in and once with next to nothing. What is written without AI has to suit all of them. */
import { emptyProduct, type Audience, type Product, type ProofPoint } from '@cutroom/core';

const proof = (kind: ProofPoint['kind'], text: string, source = 'page'): ProofPoint => ({ id: text, kind, text, source });
const people = (name: string, pains: string[], more: Partial<Audience> = {}): Audience => ({ id: name, name, pains, desires: [], language: [], awareness: 'problem', ...more });
const make = (typed: Partial<Product>): Product => ({ ...emptyProduct(), ...typed });

export const MUCH = {
  candle: make({
    name: 'Fig & Cedar candle', category: 'Candle', description: 'Hand-poured soy candle in an amber jar.', price: '£28', offer: 'Three for £72 until Christmas', occasion: 'Christmas, last orders 18 December', competitors: ['supermarket candles'],
    benefits: ['Soy wax, no paraffin', 'Hand poured in Leeds, in batches of 60', 'Smells of fig leaf first, then cedar, then a little smoke'], features: ['Cotton wick that does not soot', 'Burns for 50 hours'],
    proof: [proof('stat', '4.9 out of 5 from 212 reviews'), proof('guarantee', 'Returns within 30 days'), proof('testimonial', 'My whole flat smells like a cabin.', 'Priya'), proof('testimonial', 'Third order. That says it.', 'Tom')],
    audiences: [people('People who need a present that is not socks', ['They never know what to give', 'Most candles smell of nothing or give a headache'])],
  }),
  app: make({
    name: 'Tidyfox', category: 'Budgeting app', description: 'An app that sorts your spending by itself and shows what is left until payday.', price: '€4 a month', offer: 'First month free', competitors: ['spreadsheets'],
    benefits: ['Sorts every purchase by itself', 'Shows what is left until payday'], features: ['Works with 40 banks', 'No ads, no selling of data'], objections: ['I can do that in a spreadsheet', 'Is it safe to connect my bank?'],
    proof: [proof('stat', '4.6 out of 5 from 3,100 ratings', 'App Store'), proof('testimonial', 'I stopped being scared of the 20th.', 'Jonas'), proof('guarantee', 'Cancel any time in the app')],
    audiences: [people('Freelancers', ['I never know where my money went', 'Receipts everywhere'], { language: ['I just want to know if I can afford the dentist.'] })],
  }),
  pan: make({
    name: 'Halden 26 cm carbon steel pan', category: 'Cookware', description: 'A lighter pan that gets hotter than cast iron and turns naturally non-stick.', price: '$79', offer: '20% off until Sunday', competitors: ['Nonstick pans'],
    benefits: ['Eggs slide right off', 'Half the weight of cast iron', 'Heats evenly'], features: ['1.4 kg', 'Made of carbon steel', 'Oven safe to 260 °C'], objections: ["It's just an expensive pan", 'Does it rust?'],
    proof: [proof('stat', '4.8 out of 5 from 2,140 reviews'), proof('testimonial', 'My eggs slide right off after a week.', 'Review by Anna'), proof('guarantee', 'Free returns for 100 days')],
    audiences: [people('Home cooks', ['Eggs stick to the pan', 'replacing pans every year'], { desires: ['Eggs slide right off'], language: ["I just want one pan that doesn't hate me."], awareness: 'solution' })],
  }),
  dogFood: make({
    name: 'Barley & Bone chicken and rice dog food, 2 kg', category: 'Dog food', description: 'Dry food for grown dogs, baked in small batches in Yorkshire.', price: '£24', offer: 'Free delivery over £40', competitors: ['supermarket kibble'],
    benefits: ['60% chicken', 'No wheat, no added sugar', 'Baked in Yorkshire, in small batches'], features: ['One bag lasts a 10 kg dog about 16 days', 'Kibble the size of a pea'], objections: ['My dog is fussy'],
    proof: [proof('testimonial', 'Bowl licked clean, every single morning.', 'Sam, about Biscuit'), proof('testimonial', 'He waits by the cupboard now.', 'Ruth'), proof('stat', '4.7 out of 5 from 640 reviews')],
    audiences: [people('Owners of fussy dogs', ['He leaves half of it', 'You read the label and understand nothing'])],
  }),
  course: make({
    name: 'Bread in a Weekend', category: 'Online course', description: 'An online course that takes you from flour to a proper sourdough loaf in one weekend.', price: '£65', competitors: ['recipe videos'],
    benefits: ['You bake your first loaf on Sunday', 'You learn to read the dough, not the clock'], features: ['12 lessons, 4 hours of video', 'Taught by a baker with 14 years in the trade', 'Yours to keep'], objections: ["I don't have the time", 'Can I do this without a mixer?'],
    proof: [proof('testimonial', 'My husband asked which bakery it was from.', 'Claire'), proof('guarantee', 'Money back within 14 days'), proof('stat', '1,900 people have baked with it')],
    audiences: [people('People who gave up on sourdough', ['My loaves come out flat', 'Every recipe says something else'])],
  }),
} satisfies Record<string, Product>;

export type Shop = keyof typeof MUCH;
/** The same with a name and, where somebody would know it by heart, a kind or a price. */
export const LITTLE: Record<Shop, Product> = {
  candle: make({ name: 'Fig & Cedar candle', price: '£28' }), app: make({ name: 'Tidyfox', category: 'Budgeting app' }), pan: make({ name: 'Halden pan', price: '$79' }),
  dogFood: make({ name: 'Barley & Bone dog food', price: '£24' }), course: make({ name: 'Bread in a Weekend', category: 'Online course', price: '£65' }),
};
export const SHOPS: [string, Product][] = [...Object.entries(MUCH).map(([id, p]): [string, Product] => [`${id}, much`, p]), ...Object.entries(LITTLE).map(([id, p]): [string, Product] => [`${id}, little`, p])];

/** What no sentence may show, wherever it is read: an open slot, a blank for somebody to fill, two articles, two full stops, a space before a comma. */
export const BROKEN = /\{\w+\}|\[[^\]]+\]|undefined|null|\s[.,?!]|[.,]{2}|\b(?:a|the) (?:a|an|the)\b|^[a-z]|["“][a-z]/;
