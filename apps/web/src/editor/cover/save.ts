/** What can be done with a finished cover apart from the export: it goes into the library, or to the downloads. */
import type { Asset, Cover } from '@cutroom/core';
import { save } from '../../export/run';
import { api } from '../../lib/api';
import { getProject, getSequence, importAssets } from '../../state/project';
import { coverPicture } from './picture';

const nameOf = (): string => `${getSequence().name} cover.jpg`;
const finished = (cover: Cover): Promise<Blob> => coverPicture(getProject(), getSequence().id, cover);

export async function keepCover(cover: Cover): Promise<Asset | null> {
  const { assets, bins } = await api.upload(getProject().id, await finished(cover), nameOf());
  importAssets(assets, bins);
  return assets[0] ?? null;
}

export const downloadCover = async (cover: Cover): Promise<void> => void save(await finished(cover), nameOf());
