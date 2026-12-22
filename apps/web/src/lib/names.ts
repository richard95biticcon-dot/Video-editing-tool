/** Names without the beginning they all share: "H1 · 9:16" instead of "Halden pan ads · Pan that lasts · H1 · 9:16". */
export function shortNames(names: readonly string[]): string[] {
  const parts = names.map((name) => name.split(' · '));
  let shared = 0;
  while (parts.length > 1 && parts.every((p) => p.length > shared + 1 && p[shared] === parts[0]![shared])) shared++;
  return parts.map((p) => p.slice(shared).join(' · '));
}
