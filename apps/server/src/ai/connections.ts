/** Opens the way to a vendor with the key that belongs to it. */
import type { ProviderId } from '@cutroom/core';
import { ServerError } from '../contracts';
import { VendorHttp } from './http';
import type { KeyStore } from './keys';
import type { Vendor } from './model';

export class Connections {
  constructor(private readonly keys: KeyStore) {}

  readonly has = (provider: ProviderId): boolean => provider === 'local' || this.keys.get(provider) !== null;

  /** Throws "no_key" when this vendor cannot be used yet. */
  open(vendor: Vendor, signal?: AbortSignal): VendorHttp {
    if (!this.has(vendor.id)) throw new ServerError('no_key', `${vendor.name} is not connected.`, `Add a key for ${vendor.name} in Settings. You get one at ${vendor.keyUrl}.`, 401);
    const key = this.keys.get(vendor.id);
    return new VendorHttp({ site: vendor, ...vendor.connect(key ?? ''), redact: (text) => this.keys.redact(text), judged: (good) => this.keys.judged(vendor.id, key, good), signal });
  }

  /** For what a service tells everybody. No key goes along. */
  visit(vendor: Vendor): VendorHttp {
    return new VendorHttp({ site: vendor, bases: vendor.connect('').bases, headers: {}, redact: (text) => this.keys.redact(text) });
  }
}
