/** Naming who made what was taken from elsewhere, where its licence asks for that. */
import { piecesAround } from './accents';
import type { Asset, Clip, Project } from './types';

export const wantsCredit = ({ rights }: Pick<Asset, 'rights'>): boolean => /\bcc[ -]by|\battribution\b/i.test(rights?.license ?? '');

/** Finds the titles that name such a maker. They belong to the song or the picture, and to nothing they stand on. */
export function creditLines({ assets }: Pick<Project, 'assets'>): (clip: Clip) => boolean {
  const makers = Object.values(assets).filter(wantsCredit).flatMap(({ rights }) => rights!.author || rights!.source || []);
  return ({ text }) => !!text && makers.some((name) => piecesAround(text.text, name).length > 1);
}
