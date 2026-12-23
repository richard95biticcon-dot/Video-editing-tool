import type { AssetKind, AssetRole } from '@cutroom/core';
import { useState, type DragEvent } from 'react';
import { dragged, hasFiles } from '../lib/drag';
import { list } from '../lib/format';
import { toast } from '../state/app';
import { getProject } from '../state/project';
import { filesFromDrop, importFiles, reportImport } from '../state/uploads';

export interface DropOptions {
  /** Kinds of media that make sense here. */
  kinds: AssetKind[];
  onAssets: (assetIds: string[]) => void;
  /** For files that come from outside the app. */
  role?: AssetRole;
  binId?: string | null;
  /** The recording that a transcript belongs to when it comes alone. */
  wordsFor?: string | undefined;
  disabled?: boolean;
}

const NAMES: Record<AssetKind, string> = { video: 'videos', image: 'pictures', audio: 'sound', lut: 'colour tables', font: 'fonts', document: 'documents' };

/** Makes an element take media dragged from the library and files or folders dragged from the computer. */
export function useDrop({ kinds, onAssets, role, binId, wordsFor, disabled }: DropOptions) {
  const [over, setOver] = useState(false);
  const welcome = (event: DragEvent): boolean => {
    if (disabled) return false;
    if (hasFiles(event)) return true;
    const payload = dragged();
    return payload?.type === 'assets' && payload.ids.some((id) => kinds.includes(getProject().assets[id]?.kind as AssetKind));
  };
  const target = {
    onDragOver: (event: DragEvent) => {
      if (!welcome(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
      setOver(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (event: DragEvent) => {
      if (!welcome(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setOver(false);
      const fitting = (ids: string[]) => ids.filter((id) => kinds.includes(getProject().assets[id]?.kind as AssetKind));
      const payload = dragged();
      if (!hasFiles(event)) {
        if (payload?.type === 'assets') onAssets(fitting(payload.ids));
        return;
      }
      filesFromDrop(event.dataTransfer)
        .then((files) => importFiles(files, { ...(role ? { role } : {}), ...(binId === undefined ? {} : { binId }), wordsFor }))
        .then((assets) => {
          const ids = fitting(assets.map((a) => a.id));
          if (ids.length) onAssets(ids);
          else if (assets.length) toast(assets.length > 1 ? 'None of these files can be used here.' : `"${assets[0]!.name}" cannot be used here.`, { detail: `${assets.length > 1 ? 'They are' : 'It is'} in your library now. This place takes ${list(kinds.map((kind) => NAMES[kind]))}.` });
        })
        .catch(reportImport);
    },
  };
  return { over, target };
}
