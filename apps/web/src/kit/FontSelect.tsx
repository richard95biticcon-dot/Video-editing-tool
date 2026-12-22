import { fontsOf } from '@cutroom/core';
import { useMemo } from 'react';
import { useProject } from '../state/project';
import { pickAndImport, reportImport } from '../state/uploads';
import { Select } from '../ui';

const MOODS = { clean: 'Clean', loud: 'Loud', elegant: 'Elegant', playful: 'Playful', technical: 'Technical' };
const ADD = '+';

interface Props {
  value: string | null;
  onChange: (family: string) => void;
  label: string;
  placeholder?: string;
  id?: string;
  className?: string;
}

/** The project's own fonts, those that come with the app, and a way to add more. */
export function FontSelect({ onChange, ...rest }: Props) {
  const assets = useProject((p) => p.assets);
  const options = useMemo(() => [
    ...fontsOf(assets).map((f) => ({ value: f.family, label: f.family, about: f.own ? 'Yours' : MOODS[f.mood], style: { fontFamily: `"${f.family}"`, fontSize: 14 } })),
    { value: ADD, label: 'Add a font', about: 'A .ttf, .otf or .woff2 file' },
  ], [assets]);
  const add = async () => {
    const made = await pickAndImport({ accept: '.ttf,.otf,.woff2', multiple: true });
    const family = made.find((a) => a.font)?.font?.family;
    if (family) onChange(family);
  };
  return <Select {...rest} options={options} onChange={(value) => (value === ADD ? void add().catch(reportImport) : onChange(value))} />;
}
