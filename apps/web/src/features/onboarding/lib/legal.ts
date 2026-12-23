/**
 * The page already shows the document's name as its one <h1>, so every heading in the operator's Markdown
 * moves one level down ("# Refunds" becomes "## Refunds"). Fenced code is left alone.
 */
export function demoteHeadings(markdown: string): string {
  const lines = markdown.split('\n');
  let fence: string | null = null;
  return lines
    .map((line, index) => {
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
      if (marker) {
        if (fence === null) fence = marker[0] ?? null;
        else if (marker[0] === fence) fence = null;
        return line;
      }
      if (fence !== null) return line;
      // "# Title" … "##### Title": one more #. A level-six heading has nowhere lower to go.
      if (/^ {0,3}#{1,5}(?:\s|$)/.test(line)) return line.replace('#', '##');
      // A line underlined with "===" is a level-one heading; underlined with "---" it is level two.
      if (/^ {0,3}=+\s*$/.test(line) && (lines[index - 1] ?? '').trim() !== '') return line.replace(/=/g, '-');
      return line;
    })
    .join('\n');
}
