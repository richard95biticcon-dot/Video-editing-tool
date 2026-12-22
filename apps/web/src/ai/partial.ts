/** The complete entries of the first list in a JSON text that is still being written. */
export function finishedItems(json: string): unknown[] {
  const items: unknown[] = [];
  let depth = 0;
  let list = -1;
  let from = -1;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (c === '"') {
      const start = i;
      for (i++; i < json.length && json[i] !== '"'; i++) if (json[i] === '\\') i++;
      if (i >= json.length) break;
      if (list === depth && from < 0) from = start;
    } else if (c === '{' || c === '[') {
      if (c === '[' && list < 0) {
        list = ++depth;
        continue;
      }
      if (list === depth && from < 0) from = i;
      depth++;
    } else if (c === '}' || c === ']' || c === ',') {
      if (c !== ',') depth--;
      // An entry is finished when what follows it shows up: a comma, or the end of the list. Closing brackets of the entry itself count too.
      const ends = c === '}' || c === ']' ? depth === list || depth === list - 1 : depth === list;
      if (list >= 0 && from >= 0 && ends) {
        const end = (c === '}' || c === ']') && depth === list ? i + 1 : i;
        try {
          items.push(JSON.parse(json.slice(from, end)));
        } catch {
          // Not a finished entry after all.
        }
        from = -1;
      }
      if (c === ']' && depth === list - 1) break;
    } else if (list === depth && from < 0 && !/\s/.test(c!)) from = i;
  }
  return items;
}
