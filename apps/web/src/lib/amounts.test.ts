import { expect, it } from 'vitest';
import { besideColumns, claimsIn, numberIn, pricesIn } from './amounts';

const prices = (text: string): string[] => pricesIn(text).map((a) => (a.before ? `before ${a.value}` : a.value));

it('knows the price of a product by the words beside an amount', () => {
  const price = ['Only $59', '*$59* today', 'From $59', 'The perfect gift for $59', 'Order now for $59', 'Now $59 with free delivery', 'Jetzt nur 59 €', 'Seulement 59 €', 'Solo 59 €', '$59 a pan', 'Price: $59'];
  for (const text of price) expect(prices(text), text).toHaveLength(1);
  const other = [
    'Save $10 today', 'Save up to $10', 'You *save* $10', '$10 off', '*$10* off your first order', 'Get $10 back', '$10 less than the others', 'Free delivery over $50', 'Free shipping on orders of $50', 'Shipping $5', '$5 shipping',
    'Spend $50 and get a lid', 'Other pans cost $30', 'A pan under $60', 'Spare 10 €', '10 € sparen', '10 € Rabatt', '10 € günstiger', 'Versandkostenfrei ab 50 €', 'Andere Pfannen kosten 30 €', '10 € de réduction', "10 € d'économie",
    'Livraison offerte dès 50 €', 'Ahorra 10 €', '10 € de descuento', 'Envío gratis desde 50 €', '10 € di sconto', 'Spedizione gratuita oltre 50 €', 'Poupe 10 €', '10 € de desconto', '10 € korting', 'Gratis verzending vanaf 50 €',
  ];
  for (const text of other) expect(prices(text), text).toEqual([]);
  expect(prices('Now $59. Free delivery over $50')).toEqual(['$59']);
  expect(prices('$59, save $10')).toEqual(['$59']);
  expect(prices('Now $59 instead of $79')).toEqual(['before $59', 'before $79']);
  expect(prices('Was $79\nNow $59')).toEqual(['before $79', '$59']);
  expect(prices('39 people, 4.9 stars')).toEqual([]);
});

it('leaves out what has to be ordered, and nothing else that is said about money', () => {
  expect(claimsIn('Only £24 today, free delivery over £40')).toEqual(['£24']);
  expect(claimsIn('Save *$10* today\nWas 79 €, now 59 €')).toEqual(['$10', '79 €', '59 €']);
  for (const text of ['Free shipping on orders of $50', 'A pan under $60', 'Versandkostenfrei ab 50 €', 'Envío gratis desde 50 €', 'Shipping $4.95']) expect(claimsIn(text), text).toEqual([]);
});

it('changes a text beside its columns, and for a price only where one can be', () => {
  const swap = (part: string) => part.replaceAll('$59', '{Price}');
  expect(besideColumns('{Save (EUR)} $59, save $59 (or $59)', true, swap)).toBe('{Save (EUR)} {Price}, save $59 (or {Price})');
  expect(besideColumns('{Save $59} save $59', false, swap)).toBe('{Save $59} save {Price}');
});

it('reads the number of an amount in every way of writing', () => {
  for (const text of ['$1,299.00', '1.299 €', '1.299,00 €', '€ 1 299', '1299']) expect(numberIn(text), text).toBe(1299);
  expect(['$3.49', '3,49 €', '€3.5', '$59', ''].map(numberIn)).toEqual([3.49, 3.49, 3.5, 59, 0]);
});
