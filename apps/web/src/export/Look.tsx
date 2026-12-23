import { FileText, Image, Music, Play } from 'lucide-react';
import type { ReactNode } from 'react';

const TEXT = <FileText size={18} />;
const ICONS: Record<string, ReactNode> = { mp3: <Music size={18} />, wav: <Music size={18} />, srt: TEXT, vtt: TEXT, txt: TEXT, xml: TEXT, fcpxml: TEXT, otio: TEXT, edl: TEXT, jpg: <Image size={18} />, png: <Image size={18} /> };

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
