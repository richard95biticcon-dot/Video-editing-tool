import { audibleClips, wasHeard, type Asset, type Project, type Sequence, type Transcripts } from '@cutroom/core';
import { useMemo } from 'react';
import { useProject, useProjectStore, useSequence } from '../../../state/project';

interface Heard {
  assets: Asset[];
  missing: Asset[];
  loading: boolean;
}

/** Whose voices can be heard on some timelines, and which of them nobody has written down yet. */
export function heardOn({ assets: files }: Pick<Project, 'assets'>, sequences: readonly Sequence[], transcripts: Transcripts): Heard {
  const assets = [...new Map(sequences.flatMap((seq) => audibleClips({ assets: files }, seq)).map((c) => [c.asset.id, c.asset])).values()];
  return { assets, missing: assets.filter((a) => !transcripts[a.id] && !wasHeard(a)), loading: assets.some((a) => !transcripts[a.id] && wasHeard(a)) };
}

/** On the open timeline. */
export function useHeard(): Heard {
  const assets = useProject((p) => p.assets);
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = useSequence((s) => s);
  return useMemo(() => heardOn({ assets }, [seq], transcripts), [assets, seq, transcripts]);
}
