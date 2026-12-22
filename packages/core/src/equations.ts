/** Solves equations in place, largest pivot first. Every row holds the factors and then the result. All zeros when there is no single answer. */
export function solveEquations(rows: number[][]): number[] {
  const n = rows.length;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(rows[k]![i]!) > Math.abs(rows[pivot]![i]!)) pivot = k;
    [rows[i], rows[pivot]] = [rows[pivot]!, rows[i]!];
    const top = rows[i]!;
    if (Math.abs(top[i]!) < 1e-9) return new Array<number>(n).fill(0);
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const by = rows[k]![i]! / top[i]!;
      for (let j = i; j <= n; j++) rows[k]![j]! -= by * top[j]!;
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!);
}
