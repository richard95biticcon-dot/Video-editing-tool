import { audibleClips, type Asset } from '@cutroom/core';
import { useMemo } from 'react';
import { useProject, useProjectStore, useSequence } from '../../../state/project';

/** Whose voices can be heard on the timeline, and which of them nobody has written down yet. */
export function useHeard(): { assets: Asset[]; missing: Asset[]; loading: boolean } {
  const files = useProject((p) => p.assets);
  const transcripts = useProjectStore((s) => s.transcripts);
  const seq = useSequence((s) => s);
  const assets = useMemo(() => [...new Map(audibleClips({ assets: files }, seq).map((c) => [c.asset.id, c.asset])).values()], [files, seq]);
  return { assets, missing: assets.filter((a) => !transcripts[a.id] && !a.hasTranscript), loading: assets.some((a) => !transcripts[a.id] && a.hasTranscript) };
}
