/** How much of a level bar stays dark, in percent. It shows the top 48 dB. */
export const offOf = (peak: number): number => Math.min(100, Math.max(0, (-20 * Math.log10(Math.max(1e-4, peak)) / 48) * 100));
