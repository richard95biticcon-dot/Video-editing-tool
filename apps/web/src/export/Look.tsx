import { FileText, Image, Music, Play } from 'lucide-react';
import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = { mp3: <Music size={18} />, wav: <Music size={18} />, srt: <FileText size={18} />, vtt: <FileText size={18} />, txt: <FileText size={18} />, xml: <FileText size={18} />, jpg: <Image size={18} />, png: <Image size={18} /> };

export const endingOf = (fileName: string): string => fileName.split('.').at(-1)!.toLowerCase();

/** What a finished file looks like, small, or what kind it is. Lies in something with the class "poster" or "small". */
export function Look({ url, name, onFacts }: { url: string; name: string; onFacts?: (facts: { width: number; height: number; seconds: number }) => void }) {
  const ext = endingOf(name);
  return (
    <>
      {(ext === 'mp4' || ext === 'webm') && <video src={`${url}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} onLoadedMetadata={({ currentTarget: v }) => onFacts?.({ width: v.videoWidth, height: v.videoHeight, seconds: v.duration })} />}
      {(ext === 'gif' || ext === 'jpg' || ext === 'png') && <img src={url} alt="" loading="lazy" />}
      {ICONS[ext] ?? <Play size={16} />}
    </>
  );
}
