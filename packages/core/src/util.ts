/** Deep copy for plain data. Also works on immer drafts, which structuredClone refuses. */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The way words are compared, without capitals, accents and quotation marks: "Café" is found by "cafe". */
export const plain = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[\p{M}’'"“”]/gu, '');
