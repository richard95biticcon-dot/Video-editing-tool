export interface LessonSection {
  /** DOM id of the section heading, unique within the lesson. Empty title: text before the first heading. */
  id: string;
  title: string;
  /** The Markdown under the heading (without the heading line). */
  markdown: string;
}

function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

const FENCE = /^\s{0,3}(```|~~~)/;
const HEADING = /^\s{0,3}##\s+(.+?)\s*#*\s*$/;

/**
 * Splits a lesson body at its second-level headings, so the reader can number the sections, link to them
 * and style some of them (the action step) on their own. Headings inside code fences are left alone.
 */
export function splitSections(markdown: string): LessonSection[] {
  const sections: LessonSection[] = [];
  const used = new Set<string>();
  let title = '';
  let lines: string[] = [];
  let fence: string | null = null;

  const flush = () => {
    const body = lines.join('\n').trim();
    lines = [];
    if (title === '' && body === '') return;
    let id = `section-${slugify(title || 'introduction')}`;
    for (let n = 2; used.has(id); n++) id = `section-${slugify(title || 'introduction')}-${n}`;
    used.add(id);
    sections.push({ id, title, markdown: body });
  };

  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const marker = FENCE.exec(line)?.[1] ?? null;
    if (marker) {
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
    }
    const heading = fence === null && marker === null ? HEADING.exec(line) : null;
    if (heading?.[1]) {
      flush();
      title = heading[1];
    } else {
      lines.push(line);
    }
  }
  flush();
  return sections;
}
