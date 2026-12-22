/** Plain arithmetic only. Returns null for anything else. */
export function evaluate(text: string): number | null {
  const tokens = text.replace(/,/g, '.').match(/\d*\.?\d+|[-+*/()]/g);
  if (!tokens || tokens.join('').length !== text.replace(/,/g, '.').replace(/[\s%°a-z]/gi, '').length) return null;
  let i = 0;
  const factor = (): number => {
    const t = tokens[i++];
    if (t === '-') return -factor();
    if (t === '+') return factor();
    if (t === '(') {
      const v = sum();
      i++;
      return v;
    }
    return Number(t);
  };
  const product = (): number => {
    let v = factor();
    while (tokens[i] === '*' || tokens[i] === '/') v = tokens[i++] === '*' ? v * factor() : v / factor();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product();
    return v;
  };
  const value = sum();
  return i >= tokens.length && Number.isFinite(value) ? value : null;
}
