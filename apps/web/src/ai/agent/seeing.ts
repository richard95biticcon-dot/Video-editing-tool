/** Tools for what is in the picture: things to follow, faces to hide, shaky shots, and colours by numbers. All of it is free and stays on this computer. */
import { PLACED, bestLook, clipEnd, correction, exactFps, findClip, hiddenBetween, secondsToFrames, type Clip } from '@cutroom/core';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { facePictures } from '../../local';
import { getProject, getSequence, run } from '../../state/project';
import { runTask } from '../../state/tasks';
import { balance, match } from '../colors';
import { findCamera } from '../inset';
import { follow, followRest, footage, hideFaces, lostWords, peopleIn, steady, type Use } from '../seeing';
import { followSurface, groundOf, snapCorners } from '../surfaces';
import { id, short, tool } from './tool';

const clipIds = z.array(id).min(1).max(40);
const nameOf = (clipId: string): string => {
  const clip = findClip(getSequence(), clipId)?.clip;
  return short(getProject().assets[clip?.assetId ?? '']?.name ?? 'a clip', 32);
};
const inSeconds = (seconds: number): string => `${seconds.toFixed(2)} s`;
const spanOf = (clip: Clip): [number, number] => {
  const fps = exactFps(getSequence().fps);
  return [clip.start / fps, clipEnd(clip) / fps];
};

const corner = z.object({ x: z.number().min(-1.5).max(1.5), y: z.number().min(-1.5).max(1.5) });
const SIDES = ['top', 'right', 'bottom', 'left'];
const KEEP = { nothing: 'normal', shine: 'screen', shade: 'multiply' } as const;

const THEN = { blur: 'blur', pixelate: 'pixels', cover: 'solid' } as const;
const refused = (): ApiFailure => new ApiFailure('refused', 'The path could not be written down.', 'Look at the clip again: it may have been changed or deleted meanwhile.', 409);
const NOBODY = 'No face was found. Faces that are small, turned away or half covered are missed. follow_thing hides them too.';

export const seeingTools = [
  tool({
    name: 'follow_thing',
    changes: true,
    description:
      'Tracks one object in a video through every frame, forwards and backwards from the moment you point it out, and lets something go along with it: blur, pixelate or cover it (number plates, screens, logos, names), a correction of light and colour for it alone or for everything but it (a face in the shade, a product that should stand out, an eye led by darkening the rest), a mask that shows nothing else, clips from a track above that stick to it (texts, stickers, pictures), or a new title that is a label for it. Point at it with a box: look at the frame first, at a moment when all of it can be seen well. It finds the thing again after it was covered for a while, and says where it was lost, why, and from when on it may be something else. For faces use hide_faces. The path becomes ordinary keyframes.',
    input: z.object({
      clipId: id.describe('The video or picture clip that shows the thing.'),
      at: z.number().min(0).describe('Seconds on the timeline: the moment the box belongs to.'),
      x: z.number().min(-0.5).max(0.5).describe('Middle of the box as a fraction of the frame, from its centre.'),
      y: z.number().min(-0.5).max(0.5).describe('Downwards.'),
      width: z.number().min(0.01).max(1).describe('Of the box, as a fraction of the frame. Close around the thing.'),
      height: z.number().min(0.01).max(1),
      then: z.enum(['blur', 'pixelate', 'cover', 'correct', 'mask', 'stick', 'title']),
      shape: z.enum(['oval', 'box']).default('box').describe('Of a blur, a correction or a mask. A box also covers the corners of plates and screens. An oval suits heads and round things.'),
      correct: correction.extend({ outside: z.boolean().optional().describe('Everywhere but there.'), softness: z.number().min(0).max(1).optional().describe('0.5 unless you say otherwise. A face or a sky needs a soft edge.') }).optional().describe('For "correct". Small values: half a stop is easily seen. Change it later with set_effect.'),
      clipIds: clipIds.optional().describe('For "stick": the clips that go along. Put them in place first.'),
      grow: z.boolean().default(true).describe('For "stick": they get larger when the thing comes closer.'),
      turn: z.boolean().default(false).describe('For "stick": they turn with it.'),
      text: z.string().min(1).max(120).optional().describe('For "title".'),
      goOn: z.string().optional().describe('After it was lost: the effectId that came back, or "mask" or "stick", with a box at a moment when it can be seen again. What was found before stays.'),
      direction: z.enum(['both', 'before', 'after']).default('both').describe('Where to follow it from that moment.'),
    }),
    title: ({ clipId }) => `Following something in "${nameOf(clipId)}"`,
    async run({ clipId, at, x, y, width, height, then, shape, correct, clipIds: along = [], grow, turn, text, goOn, direction }, { how, signal }) {
      const seq = getSequence();
      const { clip } = footage(clipId);
      const [from, to] = spanOf(clip);
      const frame = secondsToFrames(at, seq.fps);
      if (frame < clip.start || frame >= clipEnd(clip)) throw new ApiFailure('invalid', `That clip is on screen from ${inSeconds(from)} to ${inSeconds(to)}, not at ${inSeconds(at)}.`, 'Give a moment in between.', 422);
      if (then === 'stick' && !along.length) throw new ApiFailure('invalid', 'Nothing was named that should go along.', 'Put a text, sticker or picture on a track above and give its id in clipIds.', 422);
      if (then === 'correct' && !goOn && !Object.values(correct ?? {}).some((v) => typeof v === 'number' && v !== 0)) throw new ApiFailure('invalid', 'Nothing was given that should change.', 'Give exposure, contrast, temperature or others in correct.', 422);
      if (then === 'title' && !text) throw new ApiFailure('invalid', 'The title has no words.', 'Give them in text.', 422);
      const use: Use = then === 'mask' ? { for: 'mask', shape: shape === 'oval' ? 'ellipse' : 'rect', goOn: goOn !== undefined }
        : then === 'stick' ? { for: 'pin', clipIds: along, size: grow, turn, goOn: goOn !== undefined }
        : then === 'title' ? { for: 'title', text: text! }
        : then === 'correct' ? { for: 'correct', shape, ...correct, ...(goOn ? { effectId: goOn } : {}) }
        : { for: 'hide', style: THEN[then], shape, ...(goOn ? { effectId: goOn } : {}) };
      const box = { cx: (x + 0.5) * seq.width, cy: (y + 0.5) * seq.height, width: width * seq.width, height: height * seq.height, rotation: 0 };
      const done = await follow({ clipId, frame, box }, use, { back: direction !== 'after', on: direction !== 'before' }, { run: how, signal });
      if (!done) throw refused();
      const covered = done.lost.find((l) => l.why === 'covered' && l.back === undefined);
      const [odd] = done.unsure;
      return {
        text: [
          `It goes along from ${inSeconds(done.from)} to ${inSeconds(done.to)}.`, lostWords(done, inSeconds),
          done.effectId ? `effectId ${done.effectId}.` : then === 'title' ? `The title is ${done.clipIds[0]}.` : '',
          covered ? `If it can be seen again ${covered.before ? 'before' : 'after'} ${inSeconds(covered.at)}, put a box around it there and call this with goOn.` : '',
          odd === undefined ? 'Look at two or three moments to be sure.'
            : `Look at ${inSeconds(odd)} and a few moments after it. Where it slides off, call this again from there with goOn, a new box and direction "after". The markers named "Look here" are notes about this for the person: remove those that are settled.`,
        ].filter(Boolean).join(' '),
        clipIds: done.clipIds, at: done.from,
      };
    },
  }),

  tool({
    name: 'lay_on_thing',
    changes: true,
    description:
      'Lays a clip on something flat in the footage under it and keeps it there while that moves, turns and comes closer: an app or a video on the screen of a phone, a laptop or a TV, a poster on a wall, a label on a box. Put the clip on a track above the footage first (add_clip). Then look at the frame at a moment when the whole thing is large and sharp, and give its four corners. Being off by a few percent of its size is fine: the edges are found from there and followed through every frame, forwards and backwards. For a screen give the corners of the glass, not of the phone. It says which sides had no clear edge, where the thing was lost, and from when on it may be wrong. Fingers in front of it are covered by the clip. The corners become ordinary keyframes.',
    input: z.object({
      clipId: id.describe('The clip that is to lie on it.'),
      at: z.number().min(0).describe('Seconds on the timeline: the moment the corners belong to.'),
      topLeft: corner.describe('Fractions of the frame from its centre, y downwards. Named as somebody would who holds the thing upright, also when it lies on its side or upside down in the picture.'),
      topRight: corner, bottomRight: corner, bottomLeft: corner,
      aspect: z.number().min(0.1).max(10).optional().describe('Width for one unit of height of the thing itself, when you know it: 0.46 for most phones, 1.6 for a laptop. Else it is worked out from how it is seen.'),
      radius: z.number().min(0).max(540).optional().describe('How round its corners are, when its shorter side is 1080. About 130 for phones, 0 for paper and TVs.'),
      keep: z.enum(['nothing', 'shine', 'shade']).optional().describe('What stays visible of the thing itself. "shine": reflections on a dark screen. "shade": folds, texture and shadows on something light.'),
      snap: z.boolean().default(true).describe('Pulls the corners onto the edges next to them. Off for something without edges of its own, such as a part of a wall.'),
      follow: z.boolean().default(true).describe('Off when the clip is only to lie there.'),
      direction: z.enum(['both', 'before', 'after']).default('both').describe('Where to follow it from that moment.'),
      goOn: z.boolean().default(false).describe('After it was lost or slid off: the corners at a moment when it can be seen well again. What was found before stays; with direction "after" only until that moment.'),
    }),
    title: ({ clipId }) => `Laying "${nameOf(clipId)}" on something`,
    async run({ clipId, at, topLeft, topRight, bottomRight, bottomLeft, aspect, radius, keep, snap, follow: along, direction, goOn }, { how, signal }) {
      const seq = getSequence();
      const clip = findClip(seq, clipId)?.clip;
      if (!clip) throw new ApiFailure('not_found', `There is no clip ${clipId}.`, 'Read the timeline again.', 404);
      const [from, to] = spanOf(clip);
      const frame = secondsToFrames(at, seq.fps);
      if (frame < clip.start || frame >= clipEnd(clip)) throw new ApiFailure('invalid', `That clip is on screen from ${inSeconds(from)} to ${inSeconds(to)}, not at ${inSeconds(at)}.`, 'Give a moment in between.', 422);
      const corners = { topLeft, topRight, bottomRight, bottomLeft };
      const again = goOn && !!clip.surface;
      const placed = again ? run('move_corners', { clipId, at, corners, onwards: direction === 'after', forget: direction === 'after' }, how) : run('put_on_surface', { clipId, corners, ...(aspect ? { aspect } : {}) }, how);
      if (!placed) throw refused();
      if (again && aspect) run('put_on_surface', { clipId, aspect }, how);
      if (radius !== undefined || keep) run('set_clip', { clipIds: [clipId], ...(radius !== undefined ? { radius } : {}), ...(keep ? { blend: KEEP[keep] } : {}) }, how);
      const under = groundOf(clipId, frame);
      if (!under) return { text: 'It lies there. There is no video or picture under it at that moment, so there is nothing to follow.', clipIds: [clipId], at };
      const sides = snap ? await snapCorners(clipId, frame, { run: how, signal }) : null;
      const missing = SIDES.filter((_, i) => sides && !sides[i]);
      const edges = !sides ? '' : missing.length === 4 ? 'No edge was found near the corners, so they are where you put them. If the thing has edges, look at that frame again, closer.'
        : missing.length ? `No clear edge on the ${missing.join(' and the ')}: that part is where you put it.` : 'All four edges were found.';
      const done = along ? await followSurface(clipId, frame, { ways: { back: direction !== 'after', on: direction !== 'before' }, goOn: again }, { run: how, signal }) : null;
      if (along && !done) throw refused();
      const [odd] = done?.unsure ?? [];
      return {
        text: [
          edges, done ? `It stays on it from ${inSeconds(done.from)} to ${inSeconds(done.to)}. ${lostWords(done, inSeconds)}` : 'It lies there, and does not follow.',
          odd === undefined ? 'Look at two or three moments to be sure, with the edges of the thing in mind.' : `Look at ${inSeconds(odd)} and a few moments after it. Where it slides off, call this again from there with goOn, the right corners and direction "after".`,
        ].filter(Boolean).join(' '),
        clipIds: [clipId], at,
      };
    },
  }),

  tool({
    name: 'follow_rest',
    changes: true,
    description: 'Goes on hiding or correcting what is hidden or corrected in a clip already where that clip was made longer afterwards. It knows where those things were last, so there is nothing to point at. Use it after you made such a clip longer, and when a check says that something hidden may show again. New faces in the longer part need hide_faces.',
    input: z.object({ clipId: id }),
    title: ({ clipId }) => `Following the rest of "${nameOf(clipId)}"`,
    async run({ clipId }, { how, signal }) {
      const { clip } = footage(clipId);
      const open = clip.effects.filter((e) => {
        const { before, after } = hiddenBetween(clip, e.id);
        return PLACED.has(e.type) && (before || after);
      });
      if (!open.length) return { text: 'What follows something in it does so to both ends already.', clipIds: [clipId] };
      const lines: string[] = [];
      for (const { id: effectId } of open) {
        const done = await followRest(clipId, effectId, { run: how, signal });
        if (!done) throw refused();
        lines.push(`${effectId} goes on from ${inSeconds(done.from)} to ${inSeconds(done.to)}. ${lostWords(done, inSeconds)}`.trim());
      }
      return { text: `${lines.join(' ')} Look at two or three moments to be sure.`, clipIds: [clipId] };
    },
  }),

  tool({
    name: 'list_faces',
    description: 'Shows who is in a video or a picture on the timeline, with a number for every person. For hide_faces, when only some people should be hidden. Changes nothing.',
    input: z.object({ clipId: id }),
    title: ({ clipId }) => `Looking who is in "${nameOf(clipId)}"`,
    async run({ clipId }, { signal }) {
      const people = await peopleIn(clipId, signal);
      const { asset } = footage(clipId);
      if (!people.length) return NOBODY;
      const pictures = await runTask({ title: `Pictures of the faces in ${asset.name}`, kind: 'analyze', assetId: asset.id, signal }, (work) => facePictures(asset, people.slice(0, 12).map(bestLook), work)).done;
      return { text: `${plural(people.length, 'person', 'people')}, in the order of the pictures: ${people.map((p, i) => `${i + 1} (seen ${plural(p.seen.length, 'time')})`).join(', ')}. Somebody who was out of the picture for a while counts again.`, pictures, clipIds: [clipId] };
    },
  }),

  tool({
    name: 'hide_faces',
    changes: true,
    description: 'Finds every face in videos and pictures and hides it with a blur, pixels or a cover wherever it goes, so that nobody can be recognised: everybody, or only some people, with their numbers from list_faces. Say afterwards that a face that is turned away or very small can be missed, and that the person should watch it once.',
    input: z.object({
      clipIds,
      faces: z.array(z.number().int().min(1)).min(1).optional().describe('Numbers from list_faces, to hide only these people. One clip only.'),
      style: z.enum(['blur', 'pixelate', 'cover']).default('blur'),
      strength: z.number().min(0).max(1).default(0.6),
    }),
    title: ({ clipIds: ids }) => `Hiding faces in ${ids.length > 1 ? plural(ids.length, 'clip') : `"${nameOf(ids[0]!)}"`}`,
    async run({ clipIds: ids, faces, style, strength }, { how, signal }) {
      if (faces && ids.length > 1) throw new ApiFailure('invalid', 'The numbers belong to one clip.', 'Hide the faces of each clip in a call of its own.', 422);
      let count = 0;
      for (const clipId of ids) {
        const people = await peopleIn(clipId, signal);
        const wrong = faces?.find((n) => n > people.length);
        if (wrong) throw new ApiFailure('not_found', `There is no face ${wrong}, only ${people.length}.`, 'Call list_faces to see who is there.', 404);
        const done = await hideFaces(clipId, { people: faces ? faces.map((n) => people[n - 1]!) : people, style: THEN[style], strength }, { run: how, signal });
        if (!done) throw new ApiFailure('refused', 'The faces could not be hidden.', 'Look at the clip again: it may have been changed or deleted meanwhile.', 409);
        count += done.people;
      }
      return { text: count ? `${plural(count, 'face')} hidden. Look at a few moments.` : NOBODY, clipIds: ids };
    },
  }),

  tool({
    name: 'find_camera_picture',
    changes: true,
    description: 'Finds the small camera picture in a recording of a screen, a game, slides or a call, and remembers where it is. camera_and_screen and the clip layout "screen" need to know. Free, and nothing leaves this computer. Look at a frame of the recording afterwards: the box can be wrong, or around something else that moves. Then correct it with camera in camera_and_screen.',
    input: z.object({ assetId: id }),
    title: ({ assetId }) => `Looking for the camera picture in "${short(getProject().assets[assetId]?.name ?? 'a recording', 32)}"`,
    async run({ assetId }, { how, signal }) {
      const found = await findCamera(assetId, { run: how, signal });
      if (!found) return 'No small camera picture was found. Look at a frame: if there is one, pass where it is as camera in camera_and_screen.';
      return `It begins at x ${found.x}, y ${found.y} from the top left, ${found.width} wide and ${found.height} high, as fractions of the recording.`;
    },
  }),

  tool({
    name: 'steady_shot',
    changes: true,
    description: 'Stabilizes a shaky, handheld video. It measures how the camera moved in every frame, smooths that, and shows the picture a little closer so that no edge can be seen; it tells you how much closer. 0.5 keeps the way a person moves with the camera, 1 is close to a tripod. It cannot repair blur or a rolling, wobbling picture. Look at the clip afterwards: heads and text near the edge may be cut off.',
    input: z.object({ clipIds, strength: z.number().min(0.05).max(1).default(0.5), off: z.boolean().default(false).describe('Takes the steadying away again.') }),
    title: ({ clipIds: ids, off }) => `${off ? 'No longer steadying' : 'Steadying'} ${ids.length > 1 ? plural(ids.length, 'clip') : `"${nameOf(ids[0]!)}"`}`,
    async run({ clipIds: ids, strength, off }, { how, signal }) {
      if (off) {
        run('set_steady', { clipIds: ids, remove: true }, how);
        return { text: 'They are shown as they were filmed.', clipIds: ids };
      }
      const done = await steady(ids, strength, { run: how, signal });
      if (!done) throw new ApiFailure('refused', 'The clip could not be steadied.', 'Look at it again: it may have been changed or deleted meanwhile.', 409);
      return { text: done.map((d) => `${d.clipId}: shown ${Math.round((d.zoom - 1) * 100)}% closer${d.strength < strength ? `, and only at strength ${d.strength.toFixed(2)}, because more would cut off too much` : ''}.`).join('\n'), clipIds: ids };
    },
  }),

  tool({
    name: 'match_color',
    changes: true,
    description: 'Colours by numbers, from the pictures themselves. With a clip or a file to look like, it gives every clip its brightness, contrast, white balance and colourfulness: for shots of two cameras, or a reference picture. Without one it balances each clip alone: white balance, exposure, white and black point. The result is ordinary settings of set_color, and looks, curves and wheels stay. Do this before giving clips a look. Use look with numbers to check.',
    input: z.object({ clipIds, likeClipId: id.optional().describe('Look like this clip as it is graded now.'), likeAssetId: id.optional().describe('Look like this picture or video from the library.') }),
    title: ({ clipIds: ids, likeClipId, likeAssetId }) => `${likeClipId || likeAssetId ? 'Matching' : 'Balancing'} the colours of ${ids.length > 1 ? plural(ids.length, 'clip') : `"${nameOf(ids[0]!)}"`}`,
    async run({ clipIds: ids, likeClipId, likeAssetId }, { how, signal }) {
      const to = likeClipId ? { clipId: likeClipId } : likeAssetId ? { assetId: likeAssetId } : null;
      const done = to ? await match(ids.filter((clipId) => clipId !== likeClipId), to, { run: how, signal }) : await balance(ids, { run: how, signal });
      if (!done) throw new ApiFailure('refused', 'The colours could not be set.', 'Look at the clip again: it may have been changed or deleted meanwhile.', 409);
      return { text: done.map((d) => `${d.clipId}: ${d.words ? `now ${d.words}` : 'it was right already'}.`).join('\n'), clipIds: ids };
    },
  }),
];
