import { BRAND, type LegalDoc, type LegalDocument, type SiteSettings, type UpdateSiteInput, LEGAL_DOCS, LEGAL_DOC_MAX_LENGTH } from '@guild/shared';
import { z } from 'zod';
import type { Config } from './config.ts';
import { nowIso } from './ids.ts';
import type { SettingsStore } from './settings.ts';

/**
 * What the operator says about their own site: where members write for help, and the Terms and Privacy
 * policy members agree to. All of it lives in the settings store, so it is changed from the app (Admin) and
 * never needs a rebuild of the clients.
 */
export const SITE_SETTING_KEYS = {
  supportEmail: 'core.site.supportEmail',
  terms: 'core.site.terms',
  privacy: 'core.site.privacy',
} as const;

const StoredDocSchema = z.object({ markdown: z.string().min(1).max(LEGAL_DOC_MAX_LENGTH), updatedAt: z.string() });

export interface Site {
  /** the operator's address from the app, else SUPPORT_EMAIL, else the built-in default */
  supportEmail(): string;
  /** a published legal document, or null while the operator has not published it */
  legal(doc: LegalDoc): LegalDocument | null;
  /** which legal documents are published */
  published(): Record<LegalDoc, boolean>;
  /** everything, for the admin's editor */
  settings(): SiteSettings;
  /** Applies the fields that were sent and returns the names of those that actually changed. */
  update(input: UpdateSiteInput): string[];
}

export function createSite(config: Pick<Config, 'supportEmail'>, settings: SettingsStore): Site {
  const supportEmail = settings.define(SITE_SETTING_KEYS.supportEmail, z.string().email(), '');
  const docs = {
    terms: settings.define(SITE_SETTING_KEYS.terms, StoredDocSchema.nullable(), null),
    privacy: settings.define(SITE_SETTING_KEYS.privacy, StoredDocSchema.nullable(), null),
  } satisfies Record<LegalDoc, unknown>;

  const site: Site = {
    supportEmail: () => supportEmail.get() || config.supportEmail || BRAND.supportEmail,
    legal: (doc) => docs[doc].get(),
    published: () => ({ terms: docs.terms.get() !== null, privacy: docs.privacy.get() !== null }),
    settings() {
      const terms = docs.terms.get();
      const privacy = docs.privacy.get();
      return {
        supportEmail: site.supportEmail(),
        terms: terms?.markdown ?? '',
        privacy: privacy?.markdown ?? '',
        termsUpdatedAt: terms?.updatedAt ?? null,
        privacyUpdatedAt: privacy?.updatedAt ?? null,
      };
    },
    update(input) {
      const changed: string[] = [];
      if (input.supportEmail !== undefined && input.supportEmail !== supportEmail.get()) {
        if (input.supportEmail === '') supportEmail.reset();
        else supportEmail.set(input.supportEmail);
        changed.push('supportEmail');
      }
      for (const doc of LEGAL_DOCS) {
        const markdown = input[doc];
        if (markdown === undefined) continue;
        const current = docs[doc].get();
        // A document that is only white space is not a document: it would publish an empty page.
        if (markdown.trim() === '') {
          if (current === null) continue;
          docs[doc].reset();
        } else {
          if (current?.markdown === markdown) continue;
          docs[doc].set({ markdown, updatedAt: nowIso() });
        }
        changed.push(doc);
      }
      return changed;
    },
  };
  return site;
}
