/** What stands in the empty fields: examples about the kind of thing that is sold, in the money it is sold for. */
import type { Product } from '@cutroom/core';
import { examplesFor, type TypedExamples } from '@cutroom/core/marketing';

const EURO = /-(?:AT|BE|CY|DE|EE|ES|FI|FR|GR|HR|IE|IT|LT|LU|LV|MT|NL|PT|SI|SK)$/i;

/** The sign that was typed, else the one of the country this computer is set to. */
const currencyOf = ({ price, offer }: Product, language: string): string => /[£€$]/.exec(`${price} ${offer}`)?.[0] ?? (/-GB$/i.test(language) ? '£' : EURO.test(language) ? '€' : '$');

export const examplesOf = (product: Product, language: string = navigator.language): TypedExamples => examplesFor(product, currencyOf(product, language));
