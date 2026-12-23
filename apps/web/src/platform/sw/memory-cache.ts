/**
 * An in-memory Cache Storage for tests: the parts of CacheStorage and Cache the service worker uses
 * (worker.ts), so the worker's real code can run without a browser.
 */

const urlOf = (key: RequestInfo | URL): string => (typeof key === 'string' ? key : key instanceof URL ? key.href : key.url);

export class MemoryCache {
  entries: { url: string; response: Response }[] = [];
  async match(key: RequestInfo | URL): Promise<Response | undefined> {
    return this.entries.find((entry) => entry.url === urlOf(key))?.response.clone();
  }
  async put(key: RequestInfo | URL, response: Response): Promise<void> {
    const url = urlOf(key);
    this.entries = this.entries.filter((entry) => entry.url !== url);
    this.entries.push({ url, response });
  }
  async delete(key: RequestInfo | URL): Promise<boolean> {
    const before = this.entries.length;
    this.entries = this.entries.filter((entry) => entry.url !== urlOf(key));
    return this.entries.length < before;
  }
  async keys(): Promise<Request[]> {
    return this.entries.map((entry) => new Request(entry.url));
  }
  /** Stored URLs without their origin, in the order they were stored. */
  urls(): string[] {
    return this.entries.map((entry) => entry.url.replace(/^[a-z]+:\/\/[^/]+/, ''));
  }
}

export class MemoryCacheStorage {
  stores = new Map<string, MemoryCache>();
  async open(name: string): Promise<MemoryCache> {
    let cache = this.stores.get(name);
    if (!cache) this.stores.set(name, (cache = new MemoryCache()));
    return cache;
  }
  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
  urls(name: string): string[] {
    return this.stores.get(name)?.urls() ?? [];
  }
}
