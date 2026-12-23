export type Block = { type: 'text'; lines: string[] } | { type: 'title'; lines: string[] } | { type: 'quote'; lines: string[] } | { type: 'list'; ordered: boolean; from: number; items: { text: string; deep: boolean }[] } | { type: 'code'; lines: string[] };

const ITEM = /^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;

/** The few parts of Markdown that make sense in a narrow chat. Also takes text that is still arriving. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let open: Block | null = null;
  const start = (block: Block): Block => (out.push(block), (open = block));
  for (const line of text.split('\n')) {
    const now = open as Block | null;
    if (now?.type === 'code') {
      if (/^\s*```/.test(line)) open = null;
      else now.lines.push(line);
      continue;
    }
    const item = ITEM.exec(line);
    const quoted = QUOTE.exec(line)?.[1];
    if (/^\s*```/.test(line)) start({ type: 'code', lines: [] });
    else if (!line.trim()) open = now?.type === 'list' ? now : null;
    else if (quoted !== undefined && now?.type === 'quote') now.lines.push(quoted);
    else if (quoted !== undefined) start({ type: 'quote', lines: [quoted] });
    else if (/^#{1,6}\s/.test(line)) {
      start({ type: 'title', lines: [line.replace(/^#+\s+/, '')] });
      open = null;
    } else if (item) {
      const entry = { text: item[3]!, deep: item[1]!.length > 1 };
      if (now?.type === 'list' && (now.ordered === !!item[2] || entry.deep)) now.items.push(entry);
      else start({ type: 'list', ordered: !!item[2], from: Number(item[2] ?? 1), items: [entry] });
    } else if (now?.type === 'text') now.lines.push(line);
    else if (now?.type === 'list' && /^\s+\S/.test(line)) now.items.at(-1)!.text += ` ${line.trim()}`;
    else start({ type: 'text', lines: [line] });
  }
  return out;
}
