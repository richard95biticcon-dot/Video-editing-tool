/** Things that were added or made in one go. By the clock they lie in the order in which each happened to be ready, which says nothing to a person. */

/** Cuts a list into runs, wherever two neighbours do not belong together. */
export function inRuns<T>(items: readonly T[], together: (before: T, item: T) => boolean): T[][] {
  const runs: T[][] = [];
  for (const [i, item] of items.entries()) {
    if (i && together(items[i - 1]!, item)) runs.at(-1)!.push(item);
    else runs.push([item]);
  }
  return runs;
}
