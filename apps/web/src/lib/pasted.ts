/** What was copied from a document or a web page, with its layout: "# " begins a title, "- " an entry, tabs part the cells of a table, as in docs.ts. */

const BLOCKS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'DL', 'DT', 'DD', 'PRE', 'HEADER', 'FOOTER', 'TABLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
const UNSEEN = new Set(['STYLE', 'SCRIPT', 'TEMPLATE', 'TITLE', 'HEAD', 'NOSCRIPT', 'SVG']);

const lines = (text: string): string[] => text.split('\n').map((line) => line.replace(/ {2,}/g, ' ').trim()).filter(Boolean);

function wordsOf(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.nodeValue ?? '').replace(/\s+/g, ' ');
  if (!(node instanceof Element) || UNSEEN.has(node.tagName.toUpperCase())) return '';
  if (node.tagName === 'BR') return '\n';
  // A line in a cell is shown the way the text of a document shows it.
  if (node instanceof HTMLTableElement) return `\n\n${[...node.rows].map((row) => [...row.cells].map((cell) => lines([...cell.childNodes].map(wordsOf).join('')).join(' / ')).join('\t')).join('\n')}\n\n`;
  const inside = [...node.childNodes].map(wordsOf).join('');
  if (!BLOCKS.has(node.tagName)) return inside;
  const mark = /^H\d$/.test(node.tagName) ? '# ' : node.tagName === 'LI' ? '- ' : '';
  return mark && inside.trim() ? `\n${mark}${inside.trim()}\n` : `\n${inside}\n`;
}

/** Null when it has no titles, lists or tables: then the plain text next to it says as much. */
export function laidOut(html: string): string | null {
  if (!/<(?:table|h[1-6]|li)\b/i.test(html)) return null;
  const text = wordsOf(new DOMParser().parseFromString(html, 'text/html').body);
  return text.replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').replace(/(^|\n)(- .*)\n(?=\n- )/g, '$1$2').trim();
}

/** Puts text where the cursor is, as if it had been typed: undo takes it back. */
export function typeIn(field: HTMLTextAreaElement, text: string): void {
  field.focus();
  // The only way that the browser's own undo knows about. It is old, and works in all of them.
  if (document.execCommand('insertText', false, text)) return;
  field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
