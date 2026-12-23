const ALPHABET = '0123456789abcdefghijkmnpqrstuvwxyz'; // no l/o: ids are read aloud and typed by people and models

export type IdPrefix =
  | 'prj' | 'ast' | 'bin' | 'seq' | 'trk' | 'clp' | 'fx' | 'mrk' | 'lnk' | 'grp' | 'job'
  | 'ang' | 'hok' | 'scr' | 'bea' | 'var' | 'cnd' | 'aud' | 'prf' | 'bnd' | 'txn' | 'msg' | 'exp' | 'sub' | 'shf' | 'per' | 'lin' | 'evt' | 'fnd' | 'sty' | 'pag' | 'vid' | 'cli' | 'lay' | 'les' | 'str' | 'bus';

/** Short on purpose: ids appear in every timeline description the AI reads, so length costs tokens on each turn. */
export function makeId(prefix: IdPrefix, random: () => number = Math.random): string {
  const length = prefix === 'prj' || prefix === 'ast' ? 10 : 7;
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return `${prefix}_${out}`;
}

/** Ids become folder names on the server, so this is a security check as much as a format check. */
export function isId(value: unknown, prefix?: IdPrefix): value is string {
  return typeof value === 'string' && /^[a-z]{2,3}_[0-9a-z]{4,24}$/.test(value) && (!prefix || value.startsWith(`${prefix}_`));
}
