/** An element on a card: built on a made-up project of the same shape as the video, over a sample picture. */
import { allClips, clipEnd, exactFps, makeAsset, runCommand, sequenceDuration, type Asset, type BrandKit, type CommandInput, type CommandName, type CommandOutput, type Product, type Project, type Sequence } from '@cutroom/core';
import type { Shown } from '../effects/scenes';
import { bottle, person, place } from '../samples';
import { RATE, sceneOf, stillAsset, type Still } from '../stage';
import type { Act, Element } from './build';

export interface Look {
  brand: BrandKit;
  product: Product;
  width: number;
  height: number;
  logo: OffscreenCanvas | null;
  /** The project's own fonts, which the brand may use. */
  fonts: Record<string, Asset>;
}

const PAGE = '#efece4';

export function elementScene(element: Element, { brand, product, width, height, logo, fonts }: Look, over: 'picture' | 'nothing'): Shown {
  const stills: Record<string, Still> = { before: place(), after: person(), product: bottle(), ...(logo ? { logo } : {}) };
  const made = sceneOf([], stills, { sequence: { width, height, background: element.page ? PAGE : (element.ground ?? '#1b1c20') } });
  const voice = makeAsset({ id: 'voice', kind: 'audio', name: 'voice', duration: element.seconds, hasAudio: true });
  const assets = { ...fonts, voice, ...Object.fromEntries(Object.entries(stills).map(([id, still]) => [id, { ...stillAsset(id, still), hasAlpha: id === 'product' }])) };
  let project: Project = { ...made.project, assets, brand: { ...brand, logoAssetId: logo ? 'logo' : null }, ad: { ...made.project.ad, product: { ...product, imageAssetIds: ['product'] } } };
  const act: Act = <N extends CommandName>(name: N, input: CommandInput<N>) => {
    const result = runCommand(project, name, input);
    project = result.project;
    return result.output as CommandOutput<N>;
  };
  if (over === 'picture') act('add_clip', { assetId: 'after', at: 0, duration: element.seconds * 3, role: 'main', fit: 'cover' });
  if (element.page) act('add_text', { text: 'this part', y: 0, at: 0, duration: element.seconds, in: null, loop: null, style: { size: 150, weight: 800, fill: '#17181b', shadow: { enabled: false } } });
  if (element.sound) act('add_clip', { assetId: 'voice', at: 0, role: 'voice' });
  const ids = element.build(act, { at: 0, seconds: element.seconds }, project, ['before', 'after']);
  if (element.zoom) act('set_clip', { clipIds: ids, scale: element.zoom, x: 0, y: 0 });
  // What the brand and the product say can take longer to read than the samples do.
  const length = Math.max(...allClips(project.sequences.card!).filter(({ clip }) => ids.includes(clip.id)).map(({ clip }) => clipEnd(clip))) / RATE;
  return { scene: { project, pictures: made.pictures }, rest: length * (element.rest ?? 0.72), length };
}

/** Seconds. */
export const lengthOf = (seq: Sequence): number => sequenceDuration(seq) / exactFps(seq.fps);
