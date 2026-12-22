/** Answers that stay good for a while. One that failed is not kept. */
export class Cache<T> {
  private readonly kept = new Map<string, { until: number; answer: Promise<T> }>();

  constructor(
    private readonly keepMs: number,
    private readonly most = 200,
  ) {}

  get(key: string, ask: () => Promise<T>): Promise<T> {
    const known = this.kept.get(key);
    if (known && known.until > Date.now()) return known.answer;
    const answer = ask();
    this.kept.delete(key);
    this.kept.set(key, { until: Date.now() + this.keepMs, answer });
    answer.catch(() => this.kept.delete(key));
    if (this.kept.size > this.most) this.kept.delete(this.kept.keys().next().value!);
    return answer;
  }

  forget(key: string): void {
    this.kept.delete(key);
  }
}
