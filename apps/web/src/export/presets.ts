/** Ready-made settings, by what the file is for. The platforms bring their limits along. */
import { ASPECTS, aspectOf, type Sequence } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { clock } from '../lib/format';
import { DEFAULTS, type ExportSettings } from './settings';

export interface Limits {
  /** Shapes it takes. Null: any. */
  shapes: string[] | null;
  /** Null: long enough for anything that is made here. */
  seconds: number | null;
  megabytes: number | null;
}

export interface Preset {
  id: string;
  name: string;
  about: string;
  group: 'video' | 'platform' | 'part';
  settings: ExportSettings;
  limits?: Limits;
  /** The platform whose rules the check goes by. Left out, those that the project is for. */
  runsOn?: string;
}

/** The limits of a few placements together: what any of them takes, and the size all of them take. */
function limitsOf(...ids: string[]): Limits {
  const slots = PLATFORMS.flatMap((p) => p.placements).filter((p) => ids.includes(p.id));
  const most = (values: (number | null)[]) => (values.includes(null) ? null : Math.max(...(values as number[])));
  const sizes = slots.flatMap((p) => p.maxFileMB ?? []);
  return { shapes: [...new Set(slots.map((p) => p.aspect))], seconds: most(slots.map((p) => p.maxSeconds)), megabytes: sizes.length ? Math.min(...sizes) : null };
}

const POST: ExportSettings = DEFAULTS;
const platform = (id: string, name: string, about: string, limits: Limits, runsOn: string | null = id): Preset => ({ id, name, about, group: 'platform', settings: POST, limits, ...(runsOn && { runsOn }) });

export const PRESETS: readonly Preset[] = [
  { id: 'post', name: 'Ready to post', about: 'One file for every platform: MP4 with H.264, the best sound and picture they accept.', group: 'video', settings: POST },
  { id: 'draft', name: 'Draft to review', about: 'Small and quick, to send around before it is final.', group: 'video', settings: { ...DEFAULTS, quality: 'draft', side: 540 } },
  { id: 'master', name: 'Master copy', about: 'Hardly any loss, very large. For the archive, or to go on in another editor.', group: 'video', settings: { ...DEFAULTS, format: 'prores' } },
  { id: 'clear', name: 'See-through background', about: 'For titles and cutouts that go over other footage. ProRes 4444 for editors, WebM for websites.', group: 'video', settings: { ...DEFAULTS, format: 'prores', clear: true } },
  { id: 'gif', name: 'GIF', about: 'For emails and chats. Keep it to a few seconds, as it gets large quickly.', group: 'video', settings: { ...DEFAULTS, format: 'gif', quality: 'standard', side: 480, every: 2 } },

  platform('tiktok', 'TikTok', 'Posts and In-Feed ads.', limitsOf('tiktok-infeed')),
  platform('reels', 'Instagram Reels', 'Longer Reels are only shown to people who follow the account.', { ...limitsOf('ig-reels'), seconds: 180 }, 'instagram'),
  platform('shorts', 'YouTube Shorts', 'Upright and square videos up to 3 minutes count as Shorts.', { ...limitsOf('yt-shorts'), shapes: ['9:16', '4:5', '2:3', '1:1'] }, 'youtube'),
  platform('meta', 'Meta ads', 'Facebook and Instagram, in feeds, Stories and Reels.', limitsOf('meta-reels', 'meta-stories', 'meta-ig-feed', 'meta-fb-feed', 'meta-square')),
  platform('youtube', 'YouTube', 'Normal videos and in-stream ads.', { shapes: ['16:9'], seconds: 43_200, megabytes: 262_144 }),
  platform('linkedin', 'LinkedIn', 'Posts and ads. Most people watch without sound, so keep the captions.', limitsOf('li-vertical', 'li-square', 'li-wide')),
  platform('x', 'X', 'Accounts without Premium can post up to 2:20.', { shapes: null, seconds: 140, megabytes: 512 }, null),
  platform('snapchat', 'Snapchat', 'Single video ads and Spotlight.', limitsOf('snap-ad')),
  platform('pinterest', 'Pinterest', 'Video pins. Most people watch without sound.', limitsOf('pin-standard', 'pin-vertical')),

  { id: 'still', name: 'Still picture', about: 'One frame, for a cover or a thumbnail.', group: 'part', settings: { ...DEFAULTS, format: 'jpg' } },
  { id: 'sound', name: 'Sound only', about: 'The finished mix as a file of its own.', group: 'part', settings: { ...DEFAULTS, format: 'mp3' } },
  { id: 'podcast', name: 'Podcast episode', about: 'An MP3 for wherever your podcast is hosted: as loud as podcast apps ask for, with its title, the show, the cover and the chapters in it.', group: 'part', settings: { ...DEFAULTS, format: 'mp3', quality: 'standard', loudness: -16, episode: true } },
  { id: 'stems', name: 'Separate sound files', about: 'Voices, music and effects in a file each, to go on in another sound program. They start together, are equally long and add up to the mix.', group: 'part', settings: { ...DEFAULTS, format: 'wav', sound: 'apart' } },
  { id: 'captions', name: 'Captions file', about: 'What is said, in whole lines, to upload beside a video. People switch them on and off. Also for a video without captions in the picture.', group: 'part', settings: { ...DEFAULTS, format: 'srt' } },
  { id: 'edit', name: 'Another editing program', about: 'The timeline itself, to go on in Premiere Pro, DaVinci Resolve, Final Cut Pro or another program. It points at your media files, so keep them where they are.', group: 'part', settings: { ...DEFAULTS, format: 'xml' } },
];

export const presetOf = (id: string): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;

/** "9:16, 4:5 or 1:1" */
export const printShapes = (shapes: string[]): string => (shapes.length > 1 ? `${shapes.slice(0, -1).join(', ')} or ${shapes.at(-1)!}` : shapes[0]!);

/** "9:16, 4:5 or 1:1, up to 10:00, up to 500 MB" */
export function printLimits({ shapes, seconds, megabytes }: Limits): string {
  return [shapes ? printShapes(shapes) : 'any shape', seconds && `up to ${seconds < 7200 ? clock(seconds) : `${Math.round(seconds / 360) / 10} hours`}`, megabytes && `up to ${megabytes < 1000 ? `${megabytes} MB` : `${Math.round(megabytes / 1024)} GB`}`].filter(Boolean).join(', ');
}

/** The shape to offer when a platform does not take the one a sequence has: the closest it does take. */
export function shapeFor(seq: Pick<Sequence, 'width' | 'height'>, { shapes }: Limits): string | null {
  if (!shapes || shapes.includes(aspectOf(seq.width, seq.height))) return null;
  const ratio = (shape: string) => ASPECTS[shape]!.width / ASPECTS[shape]!.height;
  const away = (shape: string) => Math.abs(Math.log(ratio(shape) / (seq.width / seq.height)));
  return [...shapes].sort((a, b) => away(a) - away(b))[0]!;
}
