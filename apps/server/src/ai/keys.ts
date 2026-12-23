/**
 * Vendor keys. They live in one file only this user can read, or in environment variables, and are handed to vendor
 * requests and to nothing else: `redact` runs over every text that came from a vendor before it is shown or stored.
 */
import { join } from 'node:path';
import type { ProviderId, ProviderStatus } from '@cutroom/core';
import { ServerError, type Keys } from '../contracts';
import { JsonFile } from './store';

type Saved = Partial<Record<ProviderId, string>>;

const MIN_LENGTH = 8;
export const HIDDEN = '[key hidden]';

/** People paste keys with quotes, with the variable name, or with the word that goes in front of it in a header. */
export function cleanKey(pasted: string): string {
  const key = pasted
    .trim()
    .replace(/^[A-Z][A-Z0-9_]*\s*=\s*/, '')
    .replace(/^(["'`])(.*)\1$/, '$2')
    .replace(/^(bearer|key|token)\s+/i, '')
    .trim();
  if (/\s/.test(key)) throw new ServerError('invalid', 'That key has a space or a line break in it.', 'Copy it again, only the key itself.');
  if (!/^[\x21-\x7e]+$/.test(key)) throw new ServerError('invalid', 'That does not look like a key: it has characters a key never has.', 'Copy it again from the vendor’s page.');
  if (key.length < MIN_LENGTH) throw new ServerError('invalid', 'That is too short to be a key.', 'Copy the whole key again from the vendor’s page.');
  return key;
}

export class KeyStore implements Keys {
  /** Keys that their company turned down when they were last used. */
  private readonly refused = new Map<ProviderId, string>();
  /** Called when a key turns out to be bad, or good after all. */
  onVerdict: () => void = () => {};

  private constructor(
    private readonly file: JsonFile<Saved>,
    /** Environment variables per provider, first match wins. */
    private readonly names: Partial<Record<ProviderId, string[]>>,
    private readonly env: NodeJS.ProcessEnv,
  ) {}

  static async open(dataDir: string, names: Partial<Record<ProviderId, string[]>>, env: NodeJS.ProcessEnv = process.env): Promise<KeyStore> {
    const read = (saved: unknown): Saved => Object.fromEntries(Object.entries(saved as object).filter(([, key]) => typeof key === 'string' && key));
    return new KeyStore(await JsonFile.open<Saved>(join(dataDir, 'secrets.json'), {}, read, 0o600), names, env);
  }

  get(provider: ProviderId): string | null {
    return this.file.value[provider] ?? this.fromEnv(provider);
  }

  status(provider: ProviderId): Pick<ProviderStatus, 'hasKey' | 'source' | 'last4' | 'refused'> {
    const saved = this.file.value[provider];
    const key = saved ?? this.fromEnv(provider);
    // Four characters of a short key would be a good part of it.
    const refused = key !== null && this.refused.get(provider) === key;
    return { hasKey: key !== null, source: saved ? 'saved' : key ? 'environment' : null, last4: key && key.length >= 16 ? key.slice(-4) : null, ...(refused && { refused }) };
  }

  /** Notes what a company said to a key. Work that began with an earlier key says nothing about the one that is there now. */
  judged(provider: ProviderId, key: string | null, good: boolean): void {
    if (key === null || key !== this.get(provider)) return;
    const wasRefused = this.refused.get(provider) === key;
    if (good) this.refused.delete(provider);
    else this.refused.set(provider, key);
    if (wasRefused === good) this.onVerdict();
  }

  async set(provider: ProviderId, key: string | null): Promise<void> {
    const clean = key === null ? null : cleanKey(key);
    await this.file.update(({ [provider]: _, ...rest }) => (clean === null ? rest : { ...rest, [provider]: clean }));
  }

  /** Removes every key this server knows from a text, also when it was cut in halves or escaped for a URL. */
  redact(text: string): string {
    const known = new Set([...Object.values(this.file.value), ...Object.keys(this.names).map((id) => this.fromEnv(id as ProviderId))]);
    const parts = [...known].flatMap((key) => (key ? [key, encodeURIComponent(key), ...key.split(':')] : [])).filter((part) => part.length >= MIN_LENGTH);
    return parts.sort((a, b) => b.length - a.length).reduce((out, part) => out.replaceAll(part, HIDDEN), text);
  }

  private fromEnv(provider: ProviderId): string | null {
    for (const name of this.names[provider] ?? []) {
      const key = this.env[name]?.trim();
      if (key) return key;
    }
    return null;
  }
}
