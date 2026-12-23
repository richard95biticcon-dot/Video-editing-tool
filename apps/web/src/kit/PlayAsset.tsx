import type { Asset } from '@cutroom/core';
import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton, Spinner } from '../ui';

/** Only one is heard at a time. */
let heard: HTMLAudioElement | null = null;

/** Plays a recording from its start. */
export function PlayAsset({ asset, size = 14 }: { asset: Asset; size?: number }) {
  const mine = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const url = asset.files.audio ?? asset.files.original;
  useEffect(() => () => mine.current?.pause(), []);
  if (asset.status === 'processing' || asset.status === 'uploading') return <Spinner size={size} />;
  const press = () => {
    heard?.pause();
    if (playing) return;
    const sound = new Audio(url);
    heard = mine.current = sound;
    sound.onended = sound.onpause = () => setPlaying(false);
    sound.play().then(() => setPlaying(true), () => setPlaying(false));
  };
  return <IconButton size="sm" label={playing ? 'Stop' : 'Listen'} disabled={!url} icon={playing ? <Pause size={size} fill="currentColor" /> : <Play size={size} fill="currentColor" />} onClick={press} />;
}
