/** A record to keep with a finished video: what was made with AI, and where everything else came from. */
import { clipEnd, isMadeByAi, wantsCredit, type Asset, type Project, type Sequence } from '@cutroom/core';
import { APP_NAME } from '../brand';
import { clock, plural } from '../lib/format';
import { readContext, type Context, type Use } from './context';
import { creditOf, creditText } from './credits';
import { listed, quote } from './say';
import { disclosure, usedMedia } from './rules/rights';

const KIND: Record<Asset['kind'], string> = { video: 'video', image: 'picture', audio: 'sound', lut: 'look', font: 'font', document: 'document' };

const times = (c: Context, uses: Use[]): string => listed([...uses].sort((a, b) => a.at - b.at).map((u) => `${clock(c.seconds(u.at))} to ${clock(c.seconds(Math.min(c.end, u.at + u.outer.duration)))}`), 6);

/** Made by the app without a model: its sounds, its music and the scratch voice. */
const comesWithApp = (asset: Asset): boolean => !!asset.ai && asset.ai.capability !== 'repair-video' && !isMadeByAi(asset);

const section = (title: string, lines: string[]): string => (lines.length ? `\n${title}\n${lines.join('\n')}\n` : '');

/** What belongs beside a video when it is posted: who made what is in it, and that AI made a person or a voice. Empty when nothing has to be said. */
export function toTell(project: Project, seq: Sequence): { credits: string; ai: string } {
  const c = readContext(project, seq, {}, Date.now());
  return { credits: creditText(usedMedia(c).map(({ asset }) => asset).filter(wantsCredit), { links: true }), ai: disclosure(c) ?? '' };
}

/** Plain text, ready to be saved as a file. `nameOf` turns a model id into the name people know. */
export function auditRecord(project: Project, sequenceId: string, nameOf: (modelId: string) => string = (id) => id, now = new Date()): string {
  const seq = project.sequences[sequenceId];
  if (!seq) return '';
  const c = readContext(project, seq, {}, now.getTime());
  const media = usedMedia(c);
  const made = media.filter(({ asset }) => isMadeByAi(asset));
  const licensed = media.filter(({ asset }) => !isMadeByAi(asset) && asset.rights?.source);
  const others = media.filter(({ asset }) => !isMadeByAi(asset) && !asset.rights?.source);
  const [ours, own] = [others.filter(({ asset }) => comesWithApp(asset)), others.filter(({ asset }) => !comesWithApp(asset))];
  const clips = seq.tracks.flatMap((t) => t.clips.filter((clip) => clip.enabled));
  const byAi = clips.filter((clip) => clip.origin === 'ai').length;
  const sentence = disclosure(c);
  return [
    `${project.name}: ${seq.name}\n`,
    `${seq.width} x ${seq.height}, ${seq.fps} frames per second, ${clock(c.seconds(Math.max(0, ...clips.map(clipEnd))))} long\n`,
    `Record written by ${APP_NAME} on ${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}\n`,
    section('MADE WITH AI', made.length ? made.map(({ asset, uses }) => [
      `- ${asset.name} (${KIND[asset.kind]}), made with ${nameOf(asset.ai!.model)}, at ${times(c, uses)}`,
      ...(asset.syntheticPerson ? ['  Shows a person who does not exist, or who did not do this.'] : []),
      ...(asset.ai!.prompt ? [`  Request: ${quote(asset.ai!.prompt, 400)}`] : []),
      ...(asset.ai!.sourceAssetIds?.length ? [`  Made from: ${listed(asset.ai!.sourceAssetIds.map((id) => project.assets[id]?.name ?? 'a file that was deleted'), 8)}`] : []),
    ].join('\n')) : ['- No picture, video or sound']),
    sentence ? section('SENTENCE FOR VIEWERS', [sentence]) : '',
    section('MEDIA FROM OTHERS', licensed.map(({ asset, uses }) => [
      `- ${creditOf(asset)}, at ${times(c, uses)}`,
      ...(asset.rights!.limits ? [`  Limits: ${asset.rights!.limits}`] : []),
      ...(asset.rights!.expires ? [`  May be used until ${asset.rights!.expires}`] : []),
    ].join('\n'))),
    section(`SOUNDS AND MUSIC OF ${APP_NAME.toUpperCase()}, FREE TO USE`, ours.map(({ asset, uses }) => `- ${asset.name} (${KIND[asset.kind]}), at ${times(c, uses)}`)),
    section('OWN MEDIA, OR MEDIA WITHOUT A NOTED SOURCE', own.map(({ asset, uses }) => `- ${asset.name} (${KIND[asset.kind]}), at ${times(c, uses)}`)),
    section('THE EDIT', [`- ${byAi ? `${byAi} of ${plural(clips.length, 'clip')} were placed or written by AI` : 'Every clip was placed by a person'}`]),
  ].join('');
}
