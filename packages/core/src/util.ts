/** Deep copy for plain data. Also works on immer drafts, which structuredClone refuses. */
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
