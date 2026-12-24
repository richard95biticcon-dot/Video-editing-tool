/** Which of the amounts in a text is the price of the product, and which is something else: what one saves, what has to be ordered, what another thing costs. */

/** With its currency. A bare number can be anything. */
const AMOUNT = String.raw`\p{Sc}\s?\d[\d.,]*\d|\p{Sc}\s?\d|\d[\d.,]*\s?\p{Sc}`;
/** Where one statement ends and the next begins. */
const BETWEEN = /(\n+|[.!?;,]\s+|\s[|·•–—-]\s|[()])/;
/** Stands for a column that is in the text already, so that nothing inside its name is taken for words. */
const PLACE = '\uE000';

const anyOf = (list: string): string => `(?:${list.trim().split(/\s*\|\s*/).join('|')})`;
const [START, END] = [String.raw`(?<![\p{L}\p{N}])`, String.raw`(?![\p{L}\p{N}])`];

/** They say that an amount is about the delivery, or what has to be ordered for something. */
const ORDERED = `
  delivery|shipping|postage|orders|first order|spend|minimum
  |versand|versandkosten|versandkostenfrei|lieferung|bestellung|bestellwert|mindestbestellwert|mindestens
  |livraison|frais|commandes?|envío|gastos|pedidos?|mínimo|spedizione|consegna|ordini|ordine|minimo
  |envio|frete|entrega|encomendas?|verzending|bezorging|bestelling|dostawa|wysyłka|zamówienia`;
/** Anywhere in front of an amount, or right behind it, they say what it is instead: money saved, a condition, the price of something else. */
const OTHERWISE = anyOf(`${ORDERED}
  |saves?|saving|savings|saved|discount|voucher|coupon|gift card|refund|cashback|rebate|deposit|fees?|others?
  |sparen?|sparst|spart|gespart|ersparnis|rabatt|nachlass|gutschein|pfand|gebühr|andere[rns]?
  |économisez|économie|économies|remise|réduction|rabais|carte cadeau|caution|autres?
  |ahorra|ahorro|descuento|rebaja|tarjeta regalo|fianza|otr[oa]s?
  |risparmi|risparmia|risparmio|sconto|carta regalo|altr[ioea]
  |poupe|economize|desconto|cartão presente|outr[oa]s?
  |bespaar|korting|cadeaubon|andere
  |oszczędź|oszczędzasz|rabat|rabatu|inne`);
/** Right in front of an amount. */
const LIMIT = anyOf("over|above|under|below|than|up to|über|unter|als|bis zu|plus de|moins de|jusqu'à|más de|menos de|hasta|oltre|sopra|sotto|fino a|mais de|até|boven|onder|dan|tot|powyżej|poniżej|do");
/** Right behind it. */
const BEHIND = anyOf('off|less|cheaper|back|more|or more|extra|günstiger|weniger|mehr|zurück|billiger|moins|menos|más|meno|più|mais|minder|goedkoper|taniej|mniej');
const OTHER = new RegExp([
  String.raw`${START}${OTHERWISE}${END}[^\p{Sc}]*(?:${AMOUNT})`,
  String.raw`${START}${LIMIT}[\s*]+(?:${AMOUNT})`,
  String.raw`(?:${AMOUNT})[\s*]+(?:(?:of|in|de|en|di|a|van)\s|d')?(?:${OTHERWISE}|${BEHIND})${END}`,
].join('|'), 'iu');
const CONDITION = new RegExp(`${START}${anyOf(ORDERED)}${END}[^\\p{Sc}]*(?:${AMOUNT})|${START}${LIMIT}[\\s*]+(?:${AMOUNT})`, 'iu');
/** What it cost before, or is worth. With such an amount beside the price nobody knows which of the two a table means. */
const BEFORE = new RegExp(`${START}${anyOf("was|were|instead|before|usually|normally|regular|regularly|worth|value|rrp|msrp|statt|vorher|früher|sonst|uvp|normalerweise|wert|au lieu|avant|valeur|en vez|en lugar|antes|valor|invece|prima|valore|em vez|van|eerst|waarde|zamiast|wcześniej|wartość")}${END}`, 'iu');

export interface Amount {
  value: string;
  /** What it cost before. */
  before: boolean;
  /** How many words stand beside it. */
  words: number;
}

const mayBePrice = (part: string): boolean => !OTHER.test(part);
const amounts = (text: string): string[] => text.match(new RegExp(AMOUNT, 'gu')) ?? [];

/** Everything a text says something costs, saves or has cost, without its conditions: "free delivery over £40" says nothing about what is sold. */
export const claimsIn = (text: string): string[] => text.split(BETWEEN).filter((part) => !CONDITION.test(part)).flatMap(amounts);

/** The amounts of a text that can be the price of the product. */
export const pricesIn = (text: string): Amount[] => text.split(BETWEEN).filter(mayBePrice).flatMap((part) => amounts(part)
  .map((value) => ({ value, before: BEFORE.test(part), words: (part.match(/\p{L}+/gu) ?? []).length })));

/** Changes a text everywhere but in the columns it names already, and with `prices` only where an amount can be the price. */
export function besideColumns(text: string, prices: boolean, change: (part: string) => string): string {
  const named: string[] = [];
  const bare = text.replace(/\{[^{}\n]{1,60}\}/g, (column) => {
    named.push(column);
    return PLACE;
  });
  return (prices ? bare.split(BETWEEN) : [bare]).map((part) => (prices && !mayBePrice(part) ? part : change(part))).join('').replaceAll(PLACE, () => named.shift()!);
}

/** The number in an amount, however it is written: 1299 for "€1,299.00" and for "1.299 €". */
export function numberIn(amount: string): number {
  const [, whole = '', cents = ''] = /^([\d.,\s]*?)(?:[.,](\d{1,2}))?$/.exec(amount.replace(/[^\d.,]/g, '')) ?? [];
  return Number(`${whole.replace(/\D/g, '') || 0}.${cents || 0}`);
}
