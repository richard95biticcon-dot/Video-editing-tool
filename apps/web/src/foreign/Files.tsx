/** The files that a timeline needs, or that are missing, each with where it is. Those that somebody has to look at come first. */
import { isFootage, suits, type AssetKind, type ForeignMedia } from '@cutroom/core';
import { AudioLines, Check, CircleAlert, FileText, Film, HardDrive, Image, MoreHorizontal, TriangleAlert, Type } from 'lucide-react';
import { useState } from 'react';
import { pickAsset } from '../kit';
import { cx } from '../lib/format';
import { Button, IconButton, Menu } from '../ui';
import css from './foreign.module.css';
import type { Whereabouts } from './outcome';

export interface FileRow {
  media: ForeignMedia;
  kind: AssetKind;
  where: Whereabouts;
  /** Where it is, or was. */
  line: string;
  /** What speaks against it. */
  doubt?: string | undefined;
  /** Turned up only after somebody had looked. */
  fresh?: boolean | undefined;
}

const KINDS = { video: Film, audio: AudioLines, image: Image, lut: Image, font: Type, document: FileText } as const;
const MARKS = { here: Check, there: HardDrive, nowhere: CircleAlert } as const;
const FEW = 6;

/** `found`: what was found is shown as well, as far as there is room. */
export function Files({ rows, found = false, onChoose }: { rows: FileRow[]; found?: boolean; onChoose: (key: string, assetId: string | null) => void }) {
  const [all, setAll] = useState(false);
  const order = (row: FileRow): number => (row.fresh ? 0 : row.where === 'nowhere' ? 1 : row.doubt ? 2 : 3);
  const sorted = [...rows].sort((a, b) => order(a) - order(b));
  const urgent = sorted.filter((row) => found || order(row) < 3);
  const shown = all ? sorted : urgent.slice(0, FEW);
  return (
    <>
      {shown.length > 0 && <ul className={css.rows}>{shown.map((row) => <Row key={row.media.key} row={row} onChoose={onChoose} />)}</ul>}
      {(all ? rows.length > FEW : shown.length < rows.length) && <Button size="sm" variant="ghost" className={css.all} aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : rows.length === 1 ? 'Show the file' : `Show all ${rows.length.toLocaleString('en')} files`}</Button>}
    </>
  );
}

function Row({ row: { media, kind, where, line, doubt, fresh }, onChoose }: { row: FileRow; onChoose: (key: string, assetId: string | null) => void }) {
  const [Kind, Mark] = [KINDS[kind], doubt ? TriangleAlert : MARKS[where]];
  const choose = async () => {
    const id = await pickAsset({ title: `Which file is "${media.name}"?`, kinds: !isFootage({ kind }) ? [kind] : media.hasVideo ? ['video', 'image'] : ['audio', 'video'], fits: (asset) => !isFootage(asset) || suits(media, asset) });
    if (id) onChoose(media.key, id);
  };
  return (
    <li data-where={where} data-doubt={doubt !== undefined || undefined}>
      <Kind size={14} />
      <span>
        <b title={media.name}>{media.name}</b>
        <small className={cx(fresh && css.fresh)} title={doubt ?? line}><Mark size={12} />{doubt ?? line}</small>
      </span>
      <Menu
        align="end"
        trigger={<IconButton size="sm" label="Another file" icon={<MoreHorizontal size={15} />} />}
        entries={[
          { label: 'Choose it from the library…', run: () => void choose() },
          where !== 'nowhere' && { label: 'None of them, leave it missing', run: () => onChoose(media.key, null) },
        ]}
      />
    </li>
  );
}
