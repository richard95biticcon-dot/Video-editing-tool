import type { Asset } from '@cutroom/core';
import { Pause, Play } from 'lucide-react';
import { useEffect } from 'react';
import { mediaUrl } from '../lib/api';
import { audition, stopAudition, useAudition } from '../state/audition';
import { IconButton, Spinner } from '../ui';

/** Plays a recording from its start. */
export function PlayAsset({ asset, size = 14 }: { asset: Asset; size?: number }) {
  const playing = useAudition((s) => s.id === asset.id);
  useEffect(() => () => {
    if (useAudition.getState().id === asset.id) stopAudition();
  }, [asset.id]);
  if (asset.status === 'processing' || asset.status === 'uploading') return <Spinner size={size} />;
  return (
    <IconButton
      size="sm" label={playing ? 'Stop' : 'Listen'} disabled={!(asset.files.audio ?? mediaUrl(asset, 'original'))}
      icon={playing ? <Pause size={size} fill="currentColor" /> : <Play size={size} fill="currentColor" />} onClick={() => audition(asset)}
    />
  );
}
