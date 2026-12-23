import type { Clip } from '@cutroom/core';
import { BookmarkPlus } from 'lucide-react';
import { useSubjects } from '../editor/panels/subject';
import { useSelectedClips } from '../editor/properties';
import { activeSequence, useProject, useProjectStore } from '../state/project';
import { Button, IconButton, type ButtonProps } from '../ui';
import { lacks, type Takeable, type Taken } from './take';
import { saveThis } from './windows';

const LABEL: Record<Takeable, string> = { caption: 'Save this style', title: 'Save this style', look: 'Save this look', effects: 'Save these effects', piece: 'Save these clips', brand: 'Save this one', product: 'Keep this product' };
const WHY: Record<Takeable, string> = {
  caption: 'Keeps how these captions look', title: 'Keeps how the selected title looks and moves', look: 'Keeps the colours of this clip', effects: 'Keeps the effects of this clip with their settings',
  piece: 'Keeps the selected clips with their texts and media', brand: 'Keeps this brand kit', product: 'Keeps its facts, offer, proof, people and pictures',
};

interface SaveThisProps extends Pick<ButtonProps, 'variant'> {
  kind: Takeable;
  label?: string;
  /** Only the sign, for a line that is full. */
  small?: boolean;
  /** What is saved, when it lies on no timeline. */
  taken?: Taken | undefined;
}

/** "Save this …", where the thing is made. */
export function SaveThis({ kind, label = LABEL[kind], small, taken, ...rest }: SaveThisProps) {
  const lacking = useLacks(kind);
  const missing = taken ? null : lacking;
  const whose = useProjectStore((s) => (s.client ? `, for every project for ${s.client.name}` : ', for every project'));
  const props = { icon: <BookmarkPlus size={13} />, disabled: missing !== null, onClick: () => saveThis(kind, taken) };
  if (small) return <IconButton size="sm" label={missing ?? label + whose} {...props} />;
  return <Button size="sm" variant="ghost" title={missing ?? WHY[kind] + whose} {...rest} {...props}>{label}</Button>;
}

function useLacks(kind: Takeable): string | null {
  const chosen = useSelectedClips();
  const seen: Clip[] = useSubjects();
  return useProject((project) => lacks(kind, project, activeSequence(project), kind === 'piece' ? chosen : seen));
}
