/** Where each entry of the library lies: folders first, then files, in columns. Lets a library of thousands draw only what is on screen. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Grid {
  folders: number;
  files: number;
  columns: number;
  folderColumns: number;
  /** Width of one file and of one folder. */
  tile: number;
  folder: number;
  fileHeight: number;
  gap: number;
  /** Where the files begin. */
  top: number;
  height: number;
}

const FOLDER_HEIGHT = 36;
const LABEL = 38;
export const ROW_HEIGHT = 40;

/** `size` is the wished width of a picture. A list has one column and no gaps. */
export function gridOf(width: number, folders: number, files: number, layout: 'grid' | 'list', size: number): Grid {
  const list = layout === 'list';
  const gap = list ? 0 : 10;
  const columns = list ? 1 : Math.max(1, Math.round((width + gap) / (size + gap)));
  const folderColumns = list ? 1 : Math.max(1, Math.floor((width + gap) / (132 + gap)));
  const tile = Math.floor((width - gap * (columns - 1)) / columns);
  const folder = Math.floor((width - gap * (folderColumns - 1)) / folderColumns);
  const fileHeight = list ? ROW_HEIGHT : Math.round(tile * 0.68) + LABEL;
  const folderGap = list ? 0 : 6;
  const folderRows = Math.ceil(folders / folderColumns);
  const top = folderRows ? folderRows * (FOLDER_HEIGHT + folderGap) + (list ? 0 : 6) : 0;
  const rows = Math.ceil(files / columns);
  return { folders, files, columns, folderColumns, tile, folder, fileHeight, gap, top, height: top + rows * fileHeight + Math.max(0, rows - 1) * gap };
}

export function boxOf(g: Grid, index: number): Box {
  if (index < g.folders) {
    const folderGap = g.gap ? 6 : 0;
    return { x: (index % g.folderColumns) * (g.folder + g.gap), y: Math.floor(index / g.folderColumns) * (FOLDER_HEIGHT + folderGap), width: g.folder, height: FOLDER_HEIGHT };
  }
  const i = index - g.folders;
  return { x: (i % g.columns) * (g.tile + g.gap), y: g.top + Math.floor(i / g.columns) * (g.fileHeight + g.gap), width: g.tile, height: g.fileHeight };
}

/** The entries that touch this part of the page, plus some on either side so that scrolling does not show holes. */
export function inView(g: Grid, from: number, to: number, spare = 240): number[] {
  const out: number[] = [];
  const count = g.folders + g.files;
  // Folders are few; files are found by their row.
  for (let i = 0; i < g.folders; i++) {
    const box = boxOf(g, i);
    if (box.y + box.height > from - spare && box.y < to + spare) out.push(i);
  }
  const row = (y: number) => Math.floor((y - g.top) / (g.fileHeight + g.gap));
  const first = g.folders + Math.max(0, row(from - spare)) * g.columns;
  const last = g.folders + (row(to + spare) + 1) * g.columns;
  for (let i = first; i < Math.min(count, last); i++) out.push(i);
  return out;
}

/** Entries under a rectangle drawn with the mouse. */
export function inRect(g: Grid, rect: Box): number[] {
  return inView(g, rect.y, rect.y + rect.height, 0).filter((i) => {
    const box = boxOf(g, i);
    return box.x < rect.x + rect.width && box.x + box.width > rect.x && box.y < rect.y + rect.height && box.y + box.height > rect.y;
  });
}

/** Where an arrow key leads. Up and down keep to the column, also across the border between folders and files. */
export function stepFrom(g: Grid, index: number, key: string, page: number): number {
  const count = g.folders + g.files;
  if (!count) return -1;
  if (index < 0) return key === 'end' ? count - 1 : 0;
  switch (key) {
    case 'left':
      return Math.max(0, index - 1);
    case 'right':
      return Math.min(count - 1, index + 1);
    case 'home':
      return 0;
    case 'end':
      return count - 1;
    default: {
      const down = key === 'down' || key === 'pagedown';
      const here = boxOf(g, index);
      const wanted = here.y + (key === 'up' || key === 'down' ? (down ? here.height + g.gap + 1 : -g.gap - 1) : (down ? 1 : -1) * page + here.height / 2);
      const middle = here.x + here.width / 2;
      // The nearest entry in that direction: first by row, then by column.
      let best = index;
      let distance = Infinity;
      for (let i = 0; i < count; i++) {
        const box = boxOf(g, i);
        if (down ? box.y <= here.y : box.y >= here.y) continue;
        const off = Math.abs(box.y + box.height / 2 - wanted) * 1000 + Math.abs(box.x + box.width / 2 - middle);
        if (off < distance) [best, distance] = [i, off];
      }
      return best;
    }
  }
}

/** How far to scroll so that a box is fully on screen. */
export function scrollFor(box: Box, top: number, height: number, margin = 8): number {
  if (box.y - margin < top) return Math.max(0, box.y - margin);
  if (box.y + box.height + margin > top + height) return box.y + box.height + margin - height;
  return top;
}
