/** The person's own .cube files: colour tables that work like the built-in looks. */
import type { Asset } from '@cutroom/core';
import { cubeLut, type Lut } from '@cutroom/engine';
import { useEffect, useMemo, useState } from 'react';
import { mediaUrl } from '../../../lib/api';
import { useProject } from '../../../state/project';
import { pickAndImport, reportImport } from '../../../state/uploads';

export function useOwnLooks(): Asset[] {
  const assets = useProject((p) => p.assets);
  return useMemo(() => Object.values(assets).filter((a) => a.kind === 'lut').sort((a, b) => a.name.localeCompare(b.name)), [assets]);
}

const read = new Map<string, Promise<Lut>>();
export function tableOf(asset: Asset): Promise<Lut> {
  const url = mediaUrl(asset, 'original') ?? '';
  let work = read.get(url);
  if (!work) {
    work = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error('The file could not be read. Check that it is still there.');
      return cubeLut(await response.text());
    });
    work.catch(() => read.delete(url));
    read.set(url, work);
  }
  return work;
}

/** Null while it loads; words when it cannot be used. */
export function useTable(asset: Asset): Lut | string | null {
  const [table, setTable] = useState<Lut | string | null>(null);
  useEffect(() => {
    if (asset.status !== 'ready') return;
    let live = true;
    tableOf(asset).then((lut) => live && setTable(lut), (error: Error) => live && setTable(error.message));
    return () => {
      live = false;
    };
  }, [asset]);
  return asset.status === 'error' ? (asset.error ?? 'The file could not be read.') : table;
}

export const addTables = (): void => void pickAndImport({ accept: '.cube' }).catch(reportImport);
