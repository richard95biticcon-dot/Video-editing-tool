/** Between word positions and places on the page. The sheet's children are the paragraphs, in order. */
import { isRun, lastAtOrBelow, type Paragraph, type Span } from './text';

interface Piece {
  node: Text;
  start: number;
  end: number;
}

const textNodes = (paragraph: Element): Text[] => [...(paragraph.querySelector('p')?.childNodes ?? [])].filter((n): n is Text => n.nodeType === Node.TEXT_NODE);

export const paragraphOf = (paragraphs: Paragraph[], position: number): number => Math.max(0, lastAtOrBelow(paragraphs, position, (p) => p.first));

function piecesOf(sheet: Element, paragraphs: Paragraph[], span: Span): Piece[] {
  const out: Piece[] = [];
  for (let i = paragraphOf(paragraphs, span.from); i < paragraphs.length && paragraphs[i]!.first <= span.to; i++) {
    const element = sheet.children[i];
    if (!element) break;
    const nodes = textNodes(element);
    paragraphs[i]!.parts.filter(isRun).forEach((run, k) => {
      const node = nodes[k];
      const last = run.first + run.at.length - 1;
      const from = Math.max(span.from, run.first);
      const to = Math.min(span.to, last);
      if (!node || from > to || node.length < run.text.length) return;
      out.push({ node, start: run.at[from - run.first]!, end: to === last ? run.text.length : run.at[to - run.first + 1]! - 1 });
    });
  }
  return out;
}

/** For marking. Static ranges cost nothing while the page changes, and marks are set anew after every change anyway. */
export const rangesOf = (sheet: Element, paragraphs: Paragraph[], spans: Span[]): AbstractRange[] =>
  spans.flatMap((span) => piecesOf(sheet, paragraphs, span)).map(({ node, start, end }) => new StaticRange({ startContainer: node, startOffset: start, endContainer: node, endOffset: end }));

/** One rectangle per line of text, in window pixels. */
export function rectsOf(sheet: Element, paragraphs: Paragraph[], span: Span): DOMRect[] {
  return piecesOf(sheet, paragraphs, span).flatMap(({ node, start, end }) => {
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    return [...range.getClientRects()];
  });
}

function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  if ('caretPositionFromPoint' in document) {
    const caret = document.caretPositionFromPoint(x, y);
    return caret && { node: caret.offsetNode, offset: caret.offset };
  }
  const range = (document as Document).caretRangeFromPoint(x, y);
  return range && { node: range.startContainer, offset: range.startOffset };
}

/** The run of words at a point on the page, and how far into it. On a pause that is the end of the words before it. */
function runAt(paragraph: Element, x: number, y: number): { k: number; offset: number } | null {
  const line = paragraph.querySelector('p')!;
  const caret = caretAt(x, y);
  if (!caret) return null;
  let node: Node | null = caret.node === line ? line.childNodes[caret.offset] ?? line.lastChild : caret.node;
  while (node && node.parentNode !== line) node = node.parentNode;
  while (node && node.nodeType !== Node.TEXT_NODE) node = node.previousSibling;
  const k = node ? textNodes(paragraph).indexOf(node as Text) : -1;
  return k < 0 ? null : { k, offset: node === caret.node ? caret.offset : (node as Text).length };
}

/** Position of the word at or nearest to a point on the page. */
export function wordNear(sheet: Element, paragraphs: Paragraph[], x: number, y: number): number {
  let lo = 0;
  let hi = Math.min(paragraphs.length, sheet.children.length) - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sheet.children[mid]!.getBoundingClientRect().bottom < y) lo = mid + 1;
    else hi = mid;
  }
  const paragraph = paragraphs[lo]!;
  const element = sheet.children[lo]!;
  const wordIn = ({ k, offset }: { k: number; offset: number }): number => {
    const run = paragraph.parts.filter(isRun)[k]!;
    return run.first + Math.max(0, lastAtOrBelow(run.at, offset, (at) => at));
  };
  const exact = runAt(element, x, y);
  if (exact) return wordIn(exact);
  // Beside or between the lines: the nearest line decides, then the nearest end of it.
  const text = element.querySelector('p')!.getBoundingClientRect();
  if (y < text.top) return paragraph.first;
  if (y > text.bottom) return paragraph.last;
  const inside = runAt(element, Math.min(text.right - 2, Math.max(text.left + 2, x)), y);
  if (inside) return wordIn(inside);
  return x < text.left ? paragraph.first : paragraph.last;
}
