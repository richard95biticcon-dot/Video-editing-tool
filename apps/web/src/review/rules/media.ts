/** Is everything there? The only area that can stop an export. */
import { heardTracks, look, soundTracks, type Asset } from '@cutroom/core';
import { clock, plural } from '../../lib/format';
import { tracksOf, type Context, type Placed, type Rule, type Use } from '../context';
import type { Finding } from '../finding';
import { listed, quote } from '../say';

const inUse = (c: Context): Use[] => c.uses.filter((use) => use.seen || use.heard);
const placesOf = (c: Context, uses: Use[]): string => listed(uses.map((use) => clock(c.seconds(use.at))));

/** What the engine opens is not there yet: pictures come from the original or its high-quality copy, sound from a file of its own. */
const waiting = (asset: Asset, uses: Use[]): boolean =>
  (asset.status === 'uploading' || asset.status === 'processing') &&
  uses.some((use) => (use.seen && !asset.files.original && !asset.files.mezzanine) || (use.heard && !asset.files.audio));

/** The looks of the app itself are no files. */
const lookFile = ({ seen, clip }: Use): string | null => (seen && !look(clip.color.lut) ? clip.color.lut : null);

const unusable: Rule = (c) => {
  const byAsset = new Map<string, Use[]>();
  for (const use of inUse(c)) for (const id of [use.assetId, lookFile(use)]) if (id) byAsset.set(id, [...(byAsset.get(id) ?? []), use]);
  return [...byAsset].flatMap(([id, uses]): Finding[] => {
    const asset = c.project.assets[id];
    const own = uses.filter((use) => use.outer === use.clip);
    const at = Math.min(...uses.map((use) => use.at));
    const base = { area: 'media' as const, severity: 'blocker' as const, at: c.seconds(at), clipIds: [...new Set(uses.map((use) => use.outer.id))] };
    if (asset && waiting(asset, uses)) return [{ ...base, id: `importing:${id}`, title: 'Media is still being imported', detail: `${quote(asset.name)} is used at ${placesOf(c, uses)}. The export can start as soon as it is ready.` }];
    if (asset && asset.status !== 'error' && asset.status !== 'offline') return [];
    const why = asset?.error ?? (asset ? 'Its file cannot be read.' : 'It is no longer in the project.');
    if (uses.every((use) => use.assetId !== id)) return [{
      ...base, id: `missing:${id}`, title: 'The file of a look is missing',
      detail: `${asset ? quote(asset.name) : 'A look from a file'} colours ${listed(uses.map((use) => quote(use.clip.name)))}. ${why}`,
      ...(own.length === uses.length ? c.fix('Take the look off', [{ name: 'set_color', input: { clipIds: own.map((use) => use.clip.id), lut: null } }], tracksOf(own)) : {}),
    }];
    return [{
      ...base, id: `missing:${id}`, title: 'Media is missing',
      detail: `${quote(asset?.name ?? uses[0]!.clip.name)} is used at ${placesOf(c, uses)}. ${why}`,
      ...(own.length === uses.length && own.every((use) => use.clip.assetId === id) ? c.fix('Leave it out', [{ name: 'set_clip', input: { clipIds: own.map((use) => use.clip.id), enabled: false } }], tracksOf(own)) : {}),
    }];
  });
};

const nested: Rule = (c) => inUse(c).filter((use) => use.clip.kind === 'sequence' && !c.project.sequences[use.clip.sequenceId ?? '']).map((use) => ({
  id: `missing:${use.clip.id}`, severity: 'blocker', area: 'media', title: 'Media is missing', at: c.seconds(use.at), clipIds: [use.outer.id],
  detail: `The sequence behind ${quote(use.clip.name)} was deleted. Remove the clip, or undo the deletion.`,
}));

const isEmptySlot = ({ clip }: Placed): boolean => (clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'audio') && !clip.assetId;

const unmade: Rule = (c) => inUse(c).filter(isEmptySlot).map((use) => {
  const { clip, track, outer } = use;
  const base = { severity: 'problem' as const, area: 'media' as const, at: c.seconds(use.at), clipIds: [outer.id] };
  if (clip.pendingJobId) return { ...base, id: `making:${clip.id}`, title: 'Media is still being made', detail: `${quote(clip.name)} is not ready. ${clip.timed ? 'Exported now, what lies under it would be seen instead.' : 'Exported now, it would be an empty card.'} Wait for it, or remove the clip.` };
  return {
    ...base, id: `unmade:${clip.id}`, title: 'Media was never made', detail: `${quote(clip.name.replace(/^Failed: /, ''))} has nothing to show. Make it again, or put another clip in its place.`,
    ...(outer === clip ? c.fix('Remove the empty clip', [{ name: 'delete_clips', input: { clipIds: [clip.id] } }], [track]) : {}),
  };
});

export const isMissingShot = ({ clip }: Placed): boolean => clip.note === 'shot-needed' && clip.kind === 'text';

const shots: Rule = (c) => c.shown.filter(isMissingShot).map(({ clip }) => ({
  id: `shot:${clip.id}`, severity: 'problem', area: 'media', title: 'A shot is still missing', at: c.seconds(clip.start), clipIds: [clip.id],
  detail: `${quote((clip.text?.text ?? '').replace(/^SHOT NEEDED\s*/, ''), 80)}. Film it, generate it or pick something from the library, and drop it on the card.`,
}));

/** Solo is for listening while editing. Left on, it quietly drops the other tracks from the file. */
const solo: Rule = (c) => {
  const on = c.seq.tracks.filter((t) => t.solo);
  const groups = (c.seq.buses ?? []).filter((b) => b.solo);
  const others = c.seq.tracks.filter((t) => !t.solo && t.clips.some((clip) => clip.enabled));
  const unseen = on.some((t) => t.kind === 'video') ? others.filter((t) => t.kind === 'video' && !t.hidden) : [];
  const [heard, sounds] = [heardTracks(c.seq, c.project.assets), soundTracks(c.seq, c.project.assets)];
  const unheard = groups.length || on.some((t) => t.kind === 'audio') ? others.filter((t) => sounds.includes(t) && !t.muted && !heard.includes(t) && !unseen.includes(t)) : [];
  if (!unseen.length && !unheard.length) return [];
  return [{
    id: 'solo', severity: 'problem', area: 'media', title: 'Solo is still on',
    detail: `Only ${listed([...on, ...groups].map((t) => quote(t.name)))} will be in the file, without ${listed([...unseen, ...unheard].map((t) => (t.kind === 'video' && unheard.includes(t) ? `the sound of ${quote(t.name)}` : quote(t.name))))}.`,
    ...c.fix('Turn solo off', [...on.map((t) => ({ name: 'set_track' as const, input: { trackId: t.id, solo: false } })), ...groups.map((b) => ({ name: 'set_sound_group' as const, input: { groupId: b.id, solo: false } }))]),
  }];
};

const notes: Rule = (c) => {
  const open = c.seq.markers.filter((m) => m.kind === 'todo' && m.at < c.end && !m.name.startsWith('Shot needed'));
  if (!open.length) return [];
  return [{ id: 'todo', severity: 'tip', area: 'media', title: open.length === 1 ? 'A note is still open' : `${plural(open.length, 'note')} are still open`, at: c.seconds(open[0]!.at), detail: `${listed(open.map((m) => quote(m.name || 'To do')))}. Delete the markers once they are done.` }];
};

/** The export says nothing when it writes a video without the cover somebody has chosen for it. */
export const LOST_COVER = 'lost-cover';

const cover: Rule = ({ seq, seconds }) => (seq.cover?.gone ? [{
  id: LOST_COVER, severity: 'problem', area: 'media', title: 'The cover has lost its moment', at: seconds(seq.cover.at),
  detail: `What it showed was cut out of the video, so the export leaves the cover out.${seq.cover.title ? ' Its words are kept for the next one.' : ''}`,
}] : []);

export const mediaRules: Rule[] = [unusable, nested, unmade, shots, solo, notes, cover];
