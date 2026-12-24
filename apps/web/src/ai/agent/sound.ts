/** Tools that listen: to the levels of a mix, to where a sound is loudest, and to recordings of the same event. */
import { exactFps, transitionWindows } from '@cutroom/core';
import { z } from 'zod';
import { cutMoments } from '../../editor/panels/audio/cues';
import type { CutSound } from '../../editor/panels/audio/kinds';
import { ApiFailure } from '../../lib/api';
import { plural } from '../../lib/format';
import { getProject, getSequence, run as edit } from '../../state/project';
import { followPeople } from '../framing';
import { balanceSound, soundOnCuts } from '../sound';
import { cutCameras, lineUp, speakersIn, sureness, type CameraPlan } from '../together';
import { id, tool } from './tool';

const SOUNDS = { whoosh: 'whoosh', click: 'click', hit: 'impact', riser: 'riser', bass_drop: 'drop', glitch: 'glitch', scratch: 'scratch', shutter: 'shutter', none: null } as const satisfies Record<string, CutSound | null>;

/** Seconds. A time that was read off a list is seldom exactly on the cut. */
const NEAR = 0.5;

/** The cuts nearest to these times, or every cut with a transition. */
function cutsAt(times: number[] | undefined): number[] {
  const seq = getSequence();
  const rate = exactFps(seq.fps);
  const cuts = cutMoments(seq).map((frame) => frame / rate);
  if (!times) return seq.tracks.flatMap((t) => (t.kind === 'video' && !t.hidden ? transitionWindows(t).flatMap((w) => (w.from && w.to ? [w.to.start / rate] : [])) : []));
  return times.map((time) => cuts.reduce((best, cut) => (Math.abs(cut - time) < Math.min(NEAR, Math.abs(best - time) || Infinity) ? cut : best), time));
}

export const soundTools = [
  tool({
    name: 'balance_sound',
    description:
      'Makes the mix of the open sequence right in one go: the level of every sound, and the loudness of the whole. Listens first, then makes voices equally loud, also from one passage of a recording to the next where its words are known, puts music 18 to 20 dB under speech with ducking, turns down effects that cover the voice, and aims the finished file at -14 LUFS. Muted clips and locked tracks stay as they are. Use it once a cut with voice, music or effects is finished, and when someone says that something is too loud or too quiet. To change one clip on purpose use set_audio.',
    input: z.object({}),
    changes: true,
    title: () => 'Balancing the sound',
    async run(_, { how, signal }) {
      const done = await balanceSound({ run: how, signal });
      return { text: done!.notes.join(' '), clipIds: [...new Set([...done!.output.changed, ...done!.output.evened])] };
    },
  }),

  tool({
    name: 'cut_sound',
    description:
      'Puts a built-in sound on cuts so that its loudest moment falls exactly on them, or takes it off again. Free. A whoosh suits whips, slides and zooms, a click suits something small that appears, a hit suits one strong statement. A riser leads up to a reveal, a bass_drop falls on it, a glitch or the scratch of a record breaks something off, a shutter suits photos. The same sound on every cut tires people, so choose the few that matter. It replaces the one that is there.',
    input: z.object({
      sound: z.enum(Object.keys(SOUNDS) as [keyof typeof SOUNDS, ...(keyof typeof SOUNDS)[]]),
      at: z.array(z.number().min(0)).min(1).optional().describe('Seconds on the timeline; the nearest cut is taken. Leave it out for every cut that has a transition.'),
    }),
    changes: true,
    title: ({ sound }) => (sound === 'none' ? 'Taking the sound off the cuts' : `Putting a ${sound.replace('_', ' ')} on the cuts`),
    async run({ sound, at }, { how }) {
      const cuts = cutsAt(at);
      if (!cuts.length) return 'No cut has a transition, so nothing changed. Say in `at` which cuts are meant.';
      const done = await soundOnCuts(cuts, SOUNDS[sound], { run: how });
      const places = cuts.map((s) => `${s.toFixed(2)}s`).join(', ');
      return { text: `${sound === 'none' ? 'No sound any more' : `A ${sound.replace('_', ' ')} is`} on ${plural(cuts.length, 'cut')}: ${places}. ${done?.notes.join(' ') ?? ''}`.trim(), clipIds: done?.output.clipIds ?? [], at: cuts[0]! };
    },
  }),

  tool({
    name: 'line_up_recordings',
    description:
      'Puts recordings of the same event in sync on the timeline by comparing their sound: the audio of a separate, external microphone under its camera, or a second camera above the first. Offset, loudness, noise and the room do not matter. The picture on the main track stays, the others are laid beside it, cut where it is cut, and linked to it. Nothing moves when the sound does not clearly fit. Use it whenever sound or a second picture was recorded on another device. Every recording needs a clip on the timeline first, no matter where. For one cut that changes between cameras use cut_between_cameras, which lines them up itself.',
    input: z.object({
      clipIds: z.array(id).min(2).describe('One clip of every recording.'),
      cameraSound: z.enum(['off', 'keep']).default('off').describe("\"off\" mutes a camera's own sound where another recording of the same moment is heard."),
    }),
    changes: true,
    title: () => 'Lining up recordings by their sound',
    async run({ clipIds, cameraSound }, { how, signal }) {
      const { fits, apart, clipIds: laid, doubled, notes, moved } = await lineUp(clipIds, { run: how, signal });
      const mute = cameraSound === 'off' && doubled.length > 0;
      if (mute) edit('set_audio', { clipIds: doubled, muted: true }, how);
      const left = apart.map((a) => `"${a.name}" does not fit and stayed where it was.`);
      return { text: [...notes, moved && sureness(fits), ...left, mute && `Muted ${doubled.join(', ')}.`].filter(Boolean).join(' '), clipIds: laid };
    },
  }),

  tool({
    name: 'cut_between_cameras',
    description:
      'Makes one cut from two or more cameras that filmed the same talk, as a multicam switcher does. Lines the cameras up by their sound, finds out who speaks when, and lets the picture switch to that speaker, with a view of everybody now and then, no hurried shots, and the cuts in pauses. The result is a new sequence of ordinary clips; change single shots with show_camera. Use look on each camera first, to know whom it shows. Who speaks is told best by microphones, one for each person; else by a transcript that names the speakers; else by mouths, which needs cameras that show one person each and takes minutes for an hour of video.',
    input: z.object({
      cameras: z.array(z.object({
        assetId: id,
        shows: z.string().min(1).describe('"everybody", or the one person it shows: the asset id of their microphone, their name in the transcript, or "one person" when going by mouths.'),
      })).min(2),
      by: z.enum(['microphones', 'transcript', 'mouths']),
      microphones: z.array(id).optional().describe('For "microphones": a recording for each person. A camera counts if it carries somebody\'s microphone.'),
      transcriptOf: id.optional().describe('For "transcript": the recording it belongs to.'),
      hear: z.array(id).optional().describe('The recordings that are heard. Left out: the microphones, or else the first camera.'),
      shortestShot: z.number().min(1).max(20).default(2),
      wideEvery: z.number().min(0).max(600).default(30).describe('Seconds between two views of everybody. 0: only where nobody else can be shown.'),
      sideBySide: z.boolean().default(false).describe('Where no camera shows everybody: puts the pictures of up to four people side by side for that view.'),
      voiceFirst: z.number().min(0).max(1).default(0).describe('Seconds that whoever begins to speak is heard before they are seen. 0.2 looks less mechanical.'),
      name: z.string().min(1).max(200).optional(),
    }),
    changes: true,
    title: ({ cameras }) => `Cutting between ${cameras.length} cameras`,
    async run({ cameras, by, microphones = [], transcriptOf, hear, shortestShot, wideEvery, sideBySide, voiceFirst, name }, { how, signal }) {
      const { fits, inTheMiddle, ...made } = await cutCameras({
        cameras: cameras.map(({ assetId, shows }) => ({ assetId, shows: shows === 'everybody' ? [] : [by === 'mouths' ? assetId : shows] })),
        by: wayOf(by, cameras, microphones, transcriptOf), sounds: hear ?? (by === 'microphones' ? microphones : [cameras[0]!.assetId]), rhythm: { shortest: shortestShot, wideEvery }, sideBySide, voiceFirst, ...(name ? { name } : {}),
      }, { run: how, signal });
      if (inTheMiddle) await followPeople({ clipIds: inTheMiddle }, { run: how, signal });
      return { text: `${plural(made.shots, 'shot')} in ${made.seconds.toFixed(1)}s, on the new sequence ${made.sequenceId} "${getProject().sequences[made.sequenceId]!.name}", which is open now.${made.shared ? ' Everybody is seen side by side at times.' : ''} ${sureness(fits)}`, clipIds: [] };
    },
  }),
];

/** Checks that everything the chosen way needs was given, because a wrong name would only show as a camera that never appears. */
function wayOf(by: 'microphones' | 'transcript' | 'mouths', cameras: { shows: string }[], microphones: string[], transcriptOf: string | undefined): CameraPlan['by'] {
  if (by === 'mouths') return by;
  const people = by === 'microphones' ? microphones : transcriptOf ? speakersIn(transcriptOf) : [];
  if (people.length < 2) throw new ApiFailure('invalid', by === 'microphones' ? 'That needs the microphones of at least two people.' : 'That needs a transcript that tells at least two speakers apart.', by === 'microphones' ? 'Go by something else, or ask which recordings there are.' : 'Get the words of one recording with transcribe, and have its voices told apart with tell_voices_apart.', 0);
  const unknown = cameras.find(({ shows }) => shows !== 'everybody' && !people.includes(shows));
  if (unknown) throw new ApiFailure('invalid', `"${unknown.shows}" is nobody whose voice can be told.`, `Use "everybody" or one of: ${people.join(', ')}.`, 0);
  return by === 'microphones' ? { microphones } : { transcript: transcriptOf! };
}
