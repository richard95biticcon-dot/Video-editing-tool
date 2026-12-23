/** Looks into XML without building a tree of it. */

/** Made once for each name: a sheet has a hundred thousand cells. */
const patterns = (make: (name: string) => RegExp) => {
  const made = new Map<string, RegExp>();
  return (name: string): RegExp => made.get(name) ?? made.set(name, make(name)).get(name)!;
};
const elementOf = patterns((name) => new RegExp(`<((?:\\w+:)?)${name}(?=[\\s/>])([^>]*?)(?:/>|>([\\s\\S]*?)</\\1${name}\\s*>)`, 'g'));
const attributeOf = patterns((name) => new RegExp(`(?:^|\\s)(?:\\w+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));

/** Elements by name, wherever they stand, with or without a prefix. `inner` is undefined for one that is empty. */
export const elements = (xml: string, name: string): { attrs: string; inner: string | undefined; whole: string }[] =>
  [...xml.matchAll(elementOf(name))].map(([whole, , attrs, inner]) => ({ attrs: attrs!, inner, whole }));
export const attribute = (attrs: string, name: string): string | undefined => {
  const found = attributeOf(name).exec(attrs);
  return found ? plain(found[1] ?? found[2]!) : undefined;
};

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** Office writes signs that no XML may hold as "_x000D_". */
export const plain = (text: string): string =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex?: string, decimal?: string, name?: string) => (name ? (NAMED[name] ?? whole) : String.fromCodePoint(Math.min(0x10ffff, hex ? parseInt(hex, 16) : Number(decimal))))).replace(/_x([0-9a-f]{4})_/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
export const written = (text: string): string => text.replace(/(?![\t\n])[\p{Cc}\uFFFE\uFFFF]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
