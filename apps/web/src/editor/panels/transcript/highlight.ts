/** Colours words through the browser's highlight registry, so marking thousands of them never touches the page itself. */
import './highlight.css';

/** Later ones are drawn over earlier ones. Their looks are in highlight.css. */
const ORDER = ['moment', 'kept', 'teaser', 'filler', 'doubt', 'found', 'now-found', 'selected', 'spoken'] as const;
export type Mark = (typeof ORDER)[number];

function shared(mark: Mark): Highlight {
  const name = `words-${mark}`;
  let highlight = CSS.highlights.get(name);
  if (!highlight) {
    highlight = new Highlight();
    highlight.priority = ORDER.indexOf(mark);
    CSS.highlights.set(name, highlight);
  }
  return highlight;
}

/** What one view has marked. Several views on screen add to the same registry without disturbing each other. */
export class Marker {
  private mine = new Map<Mark, AbstractRange[]>();

  set(mark: Mark, ranges: AbstractRange[]): void {
    const highlight = shared(mark);
    for (const range of this.mine.get(mark) ?? []) highlight.delete(range);
    for (const range of ranges) highlight.add(range);
    this.mine.set(mark, ranges);
  }

  clear(): void {
    for (const mark of this.mine.keys()) this.set(mark, []);
  }
}
