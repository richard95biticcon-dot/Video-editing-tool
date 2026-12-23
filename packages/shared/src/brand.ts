/**
 * Single source of truth for the product's name and voice.
 * Rename the product here — nothing else in the codebase hard-codes the name.
 */
export const BRAND = {
  name: 'Marketers Guild',
  shortName: 'Guild',
  tagline: 'The membership community for people who love marketing.',
  description:
    'Learn from an ever-growing library of practical marketing lessons, get feedback from an AI coach, and grow alongside marketers who do the work.',
  /** Shown in footers and legal pages. Replace before launch. */
  legalName: 'Marketers Guild',
  supportEmail: 'support@example.com',
  themeColor: '#4f46e5',
  /**
   * The lesson library builds on the published ideas of well-known marketers.
   * This notice is shown wherever those names appear.
   */
  independenceNotice:
    'Marketers Guild is an independent educational community. It is not affiliated with, sponsored by, or endorsed by any author, company or brand mentioned in its lessons. Names of people and works are used only to credit the origin of ideas.',
} as const;

export type Brand = typeof BRAND;
