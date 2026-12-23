/**
 * Final Cut Pro 7 XML, the interchange format both Premiere Pro and DaVinci Resolve import. Carries cuts, tracks,
 * source ranges, speed, position, opacity, dissolves and levels, so a rough cut made here can be finished there.
 */
import { exactFps, fpsRational } from './time';
import { clipEnd, momentIn, positionOfSourceTime, roundOf, sequenceDuration, sourceSpan, sourceTimeAt } from './timeline';
import type { Asset, Clip, Project, Sequence, Track } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (value: number, digits = 4) => String(Math.round(value * 10 ** digits) / 10 ** digits);

export interface XmlExport {
  xml: string;
  /** What this format cannot express, so nobody is surprised in the other editor. */
  lost: string[];
}

/** A sound that goes round as one clip for each round, because other editors know no such thing. */
function unrolled(clip: Clip, asset: Asset | undefined, fps: number): Clip[] {
  const loop = clip.loop !== undefined && asset && roundOf(asset, clip);
  if (!loop) return [clip];
  const { loop: _loop, ...plain } = clip;
  const [first, last] = [clip.sourceIn, clip.sourceIn + sourceSpan(clip, fps)].map((at) => at / loop.round) as [number, number];
  const seams = Array.from({ length: Math.max(0, Math.ceil(last) - Math.floor(first) - 1) }, (_, i) => Math.round(positionOfSourceTime(clip, (Math.floor(first) + 1 + i) * loop.round, fps)));
  const cuts = [...new Set([clip.start, ...seams, clipEnd(clip)])].sort((a, b) => a - b);
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i]!;
    const middle = momentIn(asset, sourceTimeAt(clip, (start + end) / 2 - clip.start - 0.5, fps), clip);
    const piece = { ...plain, id: `${clip.id}-${i + 1}`, start, duration: end - start };
    return { ...piece, sourceIn: Math.max(0, middle - sourceSpan(piece, fps) / 2) };
  });
}

export function toXmeml(project: Project, seq: Sequence, pathOf: (asset: Asset) => string): XmlExport {
  const lost = new Set<string>();
  const seen = new Set<string>();
  const rateXml = (fps: number) => {
    const [, den] = fpsRational(fps);
    return `<rate><timebase>${Math.round(exactFps(fps))}</timebase><ntsc>${den === 1001 ? 'TRUE' : 'FALSE'}</ntsc></rate>`;
  };
  const rate = rateXml(seq.fps);

  const fileXml = (asset: Asset): string => {
    if (seen.has(asset.id)) return `<file id="${asset.id}"/>`;
    seen.add(asset.id);
    const frames = Math.max(1, Math.round((asset.duration || 3600) * exactFps(seq.fps)));
    return `<file id="${asset.id}"><name>${esc(asset.name)}</name><pathurl>${esc(pathOf(asset))}</pathurl>${rate}<duration>${frames}</duration><media>${
      asset.kind === 'audio' ? '' : `<video><samplecharacteristics><width>${asset.width}</width><height>${asset.height}</height></samplecharacteristics></video>`
    }${asset.hasAudio ? '<audio><channelcount>2</channelcount></audio>' : ''}</media></file>`;
  };

  const filter = (id: string, name: string, category: string, type: string, parameters: string) =>
    `<filter><effect><name>${name}</name><effectid>${id}</effectid><effectcategory>${category}</effectcategory><effecttype>${type}</effecttype><mediatype>${type === 'audiolevels' ? 'audio' : 'video'}</mediatype>${parameters}</effect></filter>`;
  const param = (id: string, name: string, value: string) => `<parameter><parameterid>${id}</parameterid><name>${name}</name><value>${value}</value></parameter>`;

  const clipXml = (clip: Clip, kind: 'video' | 'audio'): string => {
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    if (!asset) return '';
    const start = Math.round(clip.sourceIn * exactFps(seq.fps));
    const out = start + Math.max(1, Math.round(sourceSpan(clip, seq.fps) * exactFps(seq.fps)));
    const filters: string[] = [];
    if (kind === 'video') {
      const t = clip.transform;
      const cover = asset.width && asset.height ? (clip.fit === 'contain' ? Math.min : Math.max)(seq.width / asset.width, seq.height / asset.height) : 1;
      const scale = clip.kind === 'image' || asset.kind === 'video' ? cover * t.scale * 100 : t.scale * 100;
      filters.push(filter('basic', 'Basic Motion', 'motion', 'motion', param('scale', 'Scale', n(scale)) + param('rotation', 'Rotation', n(t.rotation)) + `<parameter><parameterid>center</parameterid><name>Center</name><value><horiz>${n(asset.width ? (t.x * seq.width) / asset.width : t.x)}</horiz><vert>${n(asset.height ? (t.y * seq.height) / asset.height : t.y)}</vert></value></parameter>`));
      if (clip.opacity !== 1) filters.push(filter('opacity', 'Opacity', 'motion', 'motion', param('opacity', 'Opacity', n(clip.opacity * 100))));
      if (clip.effects.length || clip.color.lut) lost.add('effects and looks');
      if (clip.mask.shape !== 'none' || clip.inside || clip.key.enabled || Object.values(clip.crop).some(Boolean)) lost.add('masks, crops and green screens');
      if (clip.surface) lost.add('clips that lie on something in the picture (they fill the frame there)');
      if (Object.keys(clip.keyframes).length || clip.motionIn || clip.motionOut || clip.motionLoop) lost.add('animation');
    } else if (clip.audio.volume) filters.push(filter('audiolevels', 'Audio Levels', 'audiolevels', 'audiolevels', param('level', 'Level', n(10 ** (clip.audio.volume / 20)))));
    if (clip.ramp) lost.add('speed ramps (exported at their average speed)');
    const speed = (sourceSpan(clip, seq.fps) * exactFps(seq.fps)) / clip.duration;
    if (Math.abs(speed - 1) > 0.001 || clip.reversed) filters.push(filter('timeremap', 'Time Remap', 'motion', 'motion', param('speed', 'speed', n(speed * 100)) + param('reverse', 'reverse', clip.reversed ? 'TRUE' : 'FALSE') + param('frameblending', 'frameblending', 'FALSE')));
    return `<clipitem id="${clip.id}-${kind}"><name>${esc(clip.name)}</name><enabled>${clip.enabled ? 'TRUE' : 'FALSE'}</enabled><duration>${Math.max(clip.duration, out)}</duration>${rate}<start>${clip.start}</start><end>${clipEnd(clip)}</end><in>${start}</in><out>${start + clip.duration}</out>${fileXml(asset)}${filters.join('')}<sourcetrack><mediatype>${kind}</mediatype><trackindex>1</trackindex></sourcetrack></clipitem>`;
  };

  const trackXml = (track: Track, kind: 'video' | 'audio'): string => {
    const items = track.clips.map((clip) => {
      if (clip.kind === 'text' || clip.kind === 'caption' || clip.kind === 'shape' || clip.kind === 'solid' || clip.kind === 'adjustment' || clip.kind === 'sequence' || clip.kind === 'card') {
        lost.add(clip.kind === 'caption' ? 'captions (export the .srt as well)' : clip.kind === 'card' ? 'graphics' : `${clip.kind} layers`);
        return '';
      }
      if (kind === 'audio' && (clip.audio.muted || !project.assets[clip.assetId ?? '']?.hasAudio)) return '';
      const dissolve = kind === 'video' && clip.transitionIn ? `<transitionitem>${rate}<start>${clip.start - Math.floor(clip.transitionIn.duration / 2)}</start><end>${clip.start + Math.ceil(clip.transitionIn.duration / 2)}</end><alignment>center</alignment><effect><name>Cross Dissolve</name><effectid>Cross Dissolve</effectid><effectcategory>Dissolve</effectcategory><effecttype>transition</effecttype><mediatype>video</mediatype></effect></transitionitem>` : '';
      if (clip.transitionIn && clip.transitionIn.type !== 'dissolve') lost.add('transition styles (exported as dissolves)');
      const pieces = unrolled(clip, project.assets[clip.assetId ?? ''], seq.fps);
      if (pieces.length > 1) lost.add('sounds that go round (each round is a clip there, without the blend between them)');
      return dissolve + pieces.map((piece) => clipXml(piece, kind)).join('');
    });
    return items.some(Boolean) ? `<track>${items.join('')}<enabled>${track.hidden || track.muted ? 'FALSE' : 'TRUE'}</enabled><locked>FALSE</locked></track>` : '';
  };

  const video = seq.tracks.filter((t) => t.kind === 'video').map((t) => trackXml(t, 'video')).join('');
  const audio = seq.tracks.map((t) => trackXml(t, 'audio')).join('');
  if (project.bleep?.on && project.bleep.words.some((w) => seen.has(w.assetId))) lost.add('bleeps (the words can be heard there)');
  const markers = seq.markers.map((m) => `<marker><name>${esc(m.feedback ? [m.feedback.by, m.feedback.text].filter(Boolean).join(': ') : m.name || m.kind)}</name><in>${m.at}</in><out>${m.duration ? m.at + m.duration : -1}</out></marker>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="${seq.id}"><name>${esc(seq.name)}</name><duration>${sequenceDuration(seq)}</duration>${rate}<timecode>${rate}<string>00:00:00:00</string><frame>0</frame><displayformat>NDF</displayformat></timecode><media><video><format><samplecharacteristics>${rate}<width>${seq.width}</width><height>${seq.height}</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>${video}</video><audio><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>${audio}</audio></media>${markers}</sequence></xmeml>\n`;
  return { xml, lost: [...lost] };
}
