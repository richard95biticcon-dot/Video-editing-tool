/** Dragging files and folders around inside the library, and dropping files from the computer onto a folder. */
import { useState, type DragEvent } from 'react';
import { hasFiles } from '../../../lib/drag';
import { getProject } from '../../../state/project';
import { filesFromDrop, importFiles, reportImport } from '../../../state/uploads';
import { moveTo, useMoving } from './actions';
import { binsInside } from './library';

/** Whether anything would change, and nothing would end up inside itself. */
function canMove(ids: readonly string[], binId: string | null): boolean {
  const { assets, bins } = getProject();
  if (binId && ids.some((id) => bins[id] && binsInside(bins, id).has(binId))) return false;
  return ids.some((id) => (assets[id] ? (assets[id].binId ?? null) : bins[id]?.parentId) !== binId);
}

/** Makes an element a way into a folder. */
export function useFolderDrop(binId: string | null) {
  const [over, setOver] = useState(false);
  const welcome = (event: DragEvent): boolean => hasFiles(event) || (useMoving.getState().ids.length > 0 && canMove(useMoving.getState().ids, binId));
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
      setOver(false);
      if (!welcome(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (hasFiles(event)) filesFromDrop(event.dataTransfer).then((files) => importFiles(files, { binId })).catch(reportImport);
      else moveTo(useMoving.getState().ids, binId);
    },
  };
  return { over, target };
}
