/** How clips look, move and sound. */
import { z } from 'zod';
import { turnBy } from '../balance';
import { neutralGrade } from '../defaults';
import { sampleKeyframes } from '../ease';
import { EFFECTS, defaultParams, effectDef, sanitizeParams } from '../effects';
import { spokenLevels, unevenIn } from '../levels';
import { LOOKS } from '../looks';
import { misfit, motionPreset } from '../motion';
import { ANIMATABLE, animatable, readProperty, writeProperty } from '../properties';
import { wasHeard } from '../sounds';
import { alignFor, besideCut, seenWith } from '../splitScreen';
import { clipEnd, findClip, handles, type ClipLocation } from '../timeline';
import { heardWith } from '../together';
import { makeTransition, TRANSITIONS, transitionDef } from '../transitions';
import type { Clip, Ease, Keyframe, MotionRef } from '../types';
import { clone } from '../util';
import { closest, command, CommandError, type CommandContext } from './define';
import { beat, blend, clipIds, ease, fit, grade, hex, motionIn, motionLoop, shadow, stroke } from './schemas';
import { paintCard, redressOn } from './stage';

/** Copies the fields that were given onto a nested object and leaves the rest alone. */
function patch(target: object, values: object | undefined): void {
  if (!values) return;
  for (const [key, value] of Object.entries(values)) if (value !== undefined) (target as Record<string, unknown>)[key] = value;
}

/** A fixed value would be invisible under an animation of the same property, so setting one ends the other. */
function dropAnimation(ctx: CommandContext, clip: Clip, paths: string[]): void {
  const animated = paths.filter((p) => clip.keyframes[p]?.length);
  for (const path of animated) delete clip.keyframes[path];
  if (animated.length) ctx.note(`Replaced the animation of ${animated.join(', ')} on ${clip.id} with a fixed value.`);
}

/** Says why nothing is heard of it when the passages of these clips are to be even. */
function sayIfEven(ctx: CommandContext, ids: string[]): void {
  const { assets } = ctx.project;
  const clips = ids.map((id) => ctx.clip(id).clip);
  const files = [...new Set(clips.flatMap((clip) => assets[clip.assetId ?? ''] ?? []))];
  const wordless = files.find((file) => !file.hasTranscript && !spokenLevels(assets, file));
  if (wordless && wasHeard(wordless)) ctx.note(`Nobody speaks in "${wordless.name}", so there are no passages to make even.`);
  else if (wordless) ctx.note(`Nobody knows yet what is said in "${wordless.name}", so its passages stay as they were recorded. ${ctx.actor === 'ai' ? 'Call transcribe for it first.' : 'Choose "Get the words" in the Script panel first.'}`);
  else if (files.every((file) => spokenLevels(assets, file)) && !unevenIn(assets, clips, ctx.fps).passages) ctx.note('All passages in it are equally loud already, so nothing changes.');
}

const fraction = z.number().min(0).max(1);
const TRANSFORM_KEYS = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotation', 'anchorX', 'anchorY', 'flipX', 'flipY'] as const;

const effectType = z.enum(EFFECTS.map((e) => e.id) as [string, ...string[]]);
const transitionType = z.enum(TRANSITIONS.map((t) => t.id) as [string, ...string[]]);
const params = z.record(z.string(), z.union([z.number(), z.string(), z.boolean()]));

const effectList = EFFECTS.map((e) => `${e.id} (${e.params.map((p) => `${p.key}${p.type === 'number' ? ` ${p.min}..${p.max}` : ''}`).join(', ')}): ${e.about}`).join('\n');
const transitionList = TRANSITIONS.map((t) => `${t.id}: ${t.about}${t.params.length ? ` Params: ${t.params.map((p) => (p.options ? `${p.key}=${p.options.map((o) => o.value).join('|')}` : p.key)).join(', ')}.` : ''}`).join('\n');
const lookList = LOOKS.map((l) => `${l.id} (${l.use})`).join(', ');

function motionRef(ctx: CommandContext, clip: Clip, input: { id: string; seconds?: number | undefined; strength?: number | undefined }): MotionRef {
  const preset = motionPreset(input.id)!;
  const wrong = misfit(preset, clip);
  if (wrong) ctx.note(wrong);
  const frames = Math.max(1, ctx.frames(input.seconds ?? preset.seconds));
  return { id: input.id, duration: preset.kind === 'inout' ? Math.min(frames, clip.duration) : preset.kind === 'camera' ? clip.duration : frames, strength: input.strength ?? 1 };
}

/** The camera move of a piece that was cut, set anew: it still goes on from the piece before. */
const goingOn = (now: MotionRef | undefined, next: MotionRef): MotionRef => (now?.part && now.id === next.id ? { ...next, duration: now.duration, part: now.part } : next);

/** dB. The volume of a clip goes no higher. */
const LOUDEST = 12;

/** Where a clip is heard: in the sounds beside it once they were parted, else in itself. */
function heardIn(ctx: CommandContext, place: ClipLocation): ClipLocation[] {
  const beside = place.clip.audio.muted ? heardWith(ctx.project, ctx.seq, place.clip) : [];
  return beside.length ? beside : [place];
}

export const lookCommands = [
  command({
    name: 'set_clip', title: 'Change clip', group: 'clip',
    description: 'Changes how clips sit in the frame: position, size, crop, opacity, blending, corners, shadow, mask, green-screen key, and what fills the space behind them. Only the fields you give change. x and y are fractions of the frame measured from its centre (y grows downward): x 0.25 moves a clip a quarter of the frame to the right.',
    input: z.object({
      clipIds,
      name: z.string().max(200).optional(),
      enabled: z.boolean().optional().describe('false mutes and hides the clip without deleting it.'),
      fit: fit.optional(),
      x: z.number().min(-2).max(2).optional(),
      y: z.number().min(-2).max(2).optional(),
      scale: z.number().min(0).max(20).optional().describe('1 = the size given by fit.'),
      scaleX: z.number().min(0).max(10).optional(),
      scaleY: z.number().min(0).max(10).optional(),
      rotation: z.number().min(-3600).max(3600).optional().describe('Degrees clockwise.'),
      anchorX: fraction.optional(),
      anchorY: fraction.optional(),
      flipX: z.boolean().optional(),
      flipY: z.boolean().optional(),
      opacity: fraction.optional(),
      blend: blend.optional(),
      radius: z.number().min(0).max(540).optional().describe('Corner rounding in pixels at a 1080 short side.'),
      crop: z.object({ left: fraction, top: fraction, right: fraction, bottom: fraction }).partial().optional().describe('Fraction cut off each side.'),
      stroke: stroke.optional(),
      shadow: shadow.optional(),
      mask: z.object({ shape: z.enum(['none', 'rect', 'ellipse', 'linear']), x: z.number().min(-1).max(2), y: z.number().min(-1).max(2), width: z.number().min(0).max(3), height: z.number().min(0).max(3), rotation: z.number().min(-360).max(360), feather: fraction, radius: fraction, invert: z.boolean() }).partial().optional(),
      key: z.object({ enabled: z.boolean(), color: hex, similarity: fraction, smoothness: fraction, spill: fraction }).partial().optional().describe('Removes a solid backdrop such as a green screen.'),
      backdrop: z.object({ type: z.enum(['none', 'blur', 'color', 'edges']), color: hex, blur: z.number().min(0).max(200), dim: fraction }).partial().optional().describe('Fills the frame behind a clip that does not cover it; "blur" uses a blurred copy of the clip, "edges" lets the border of the picture go on, for a photo on a plain ground.'),
      fill: hex.optional().describe('Colour of a solid clip.'),
      beat: beat.nullable().optional(),
      note: z.string().max(2000).optional(),
    }),
    run(ctx, { clipIds: ids, ...v }) {
      for (const id of ids) {
        const { clip } = ctx.clip(id);
        patch(clip, { name: v.name, enabled: v.enabled, fit: v.fit, opacity: v.opacity, blend: v.blend, radius: v.radius, note: v.note, fill: v.fill });
        patch(clip.transform, Object.fromEntries(TRANSFORM_KEYS.map((k) => [k, v[k]])));
        patch(clip.crop, v.crop);
        patch(clip.stroke, v.stroke);
        patch(clip.shadow, v.shadow);
        patch(clip.mask, v.mask);
        patch(clip.key, v.key);
        patch(clip.backdrop, v.backdrop);
        if (clip.crop.left + clip.crop.right > 0.98) clip.crop.right = Math.max(0, 0.98 - clip.crop.left);
        if (clip.crop.top + clip.crop.bottom > 0.98) clip.crop.bottom = Math.max(0, 0.98 - clip.crop.top);
        if (v.beat === null) delete clip.beat;
        else if (v.beat) clip.beat = v.beat;
        if (v.fill && clip.kind === 'solid') {
          paintCard(clip, v.fill);
          redressOn(ctx.project, ctx.seq, clip);
        }
        dropAnimation(ctx, clip, [
          ...TRANSFORM_KEYS.filter((k) => v[k] !== undefined).map((k) => `transform.${k}`),
          ...(v.opacity !== undefined ? ['opacity'] : []), ...(v.radius !== undefined ? ['radius'] : []),
          ...Object.keys(v.crop ?? {}).map((k) => `crop.${k}`), ...Object.keys(v.mask ?? {}).map((k) => `mask.${k}`),
        ]);
      }
      return { changed: ids };
    },
  }),

  command({
    name: 'set_color', title: 'Colour', group: 'clip',
    description: `Gives clips a colour grade: corrects them, makes them warmer, cooler, brighter or darker, or gives them a look. Values are measured from a neutral picture, not added to the current setting. Start from a look with "lut" and dial it with lutMix, or set the controls yourself. Match shots before you stylise them. Looks: ${lookList}.`,
    input: grade.extend({ clipIds, reset: z.boolean().default(false).describe('Go back to neutral before applying the other values.') }),
    run(ctx, { clipIds: ids, reset, lift, gamma, gain, curves, ...v }) {
      if (v.lut && !LOOKS.some((l) => l.id === v.lut) && ctx.project.assets[v.lut]?.kind !== 'lut') {
        throw new CommandError(`No look "${v.lut}".`, `Built-in looks: ${lookList}. An imported .cube file is used by its asset id.`);
      }
      for (const id of ids) {
        const { clip } = ctx.clip(id);
        if (clip.kind === 'audio') throw new CommandError('Audio clips have no colour.');
        if (reset) clip.color = neutralGrade();
        patch(clip.color, v);
        if (!clip.color.keep?.length) delete clip.color.keep;
        patch(clip.color.lift, lift);
        patch(clip.color.gamma, gamma);
        patch(clip.color.gain, gain);
        patch(clip.color.curves, curves);
        dropAnimation(ctx, clip, Object.keys(v).map((k) => `color.${k}`));
      }
      return { changed: ids };
    },
  }),

  command({
    name: 'set_audio', title: 'Clip sound', group: 'clip',
    description: 'Sets the sound of clips: level in dB (0 = as recorded, -60 = silent), fades in seconds, pan, which channel to use, a three-band EQ, high-pass, a voice compressor, and repair of a voice (S sounds, hum, room, noise). studio_voice sets all of the repair from what was measured. For background music under speech, prefer ducking on the track (set_track) over turning the clip down.',
    input: z.object({
      clipIds,
      volume: z.number().min(-60).max(12).optional(),
      volumeBy: z.number().min(-60).max(60).optional().describe('dB louder or quieter than now: every clip from its own volume, and with every point of a volume that was animated. Instead of volume.'),
      pan: z.number().min(-1).max(1).optional(),
      channels: z.enum(['stereo', 'left', 'right', 'mono']).optional().describe('left or right plays that one side in both ears, for a voice heard in only one. mono mixes both.'),
      muted: z.boolean().optional(),
      fadeIn: z.number().min(0).max(30).optional(),
      fadeOut: z.number().min(0).max(30).optional(),
      eqLow: z.number().min(-24).max(24).optional().describe('dB at 120 Hz and below.'),
      eqMid: z.number().min(-24).max(24).optional().describe('dB around 1.8 kHz, where speech is understood.'),
      eqHigh: z.number().min(-24).max(24).optional().describe('dB above 7 kHz.'),
      highpass: z.number().min(0).max(1000).optional().describe('Hz; 80 to 100 removes rumble from a voice. 0 = off.'),
      compress: fraction.optional().describe('Evens out a voice from word to word; 0.4 to 0.6 suits phone recordings.'),
      even: z.boolean().optional().describe('Brings sentences and passages that are louder or quieter than the rest of the recording to one level. Works once the words of the recording are known. balance_sound does it for every voice.'),
      deEss: fraction.optional().describe('Softens sharp S sounds; 0.3 to 0.6.'),
      deHum: fraction.optional().describe('Takes out mains hum; 0.5 to 1.'),
      humHz: z.number().min(45).max(65).optional().describe('Pitch of the hum: 50 in most of the world, 60 in the Americas.'),
      deReverb: fraction.optional().describe('Less echo of the room: turns down what rings on after words, 0.3 to 0.7. The echo within words stays; only clean-voice (generate) takes that away.'),
      deNoise: fraction.optional().describe('Less of a steady noise such as hiss, a fan or air conditioning: 24 dB at 1, 0.3 to 0.7 sounds natural. Works once the recording was listened to (analyze_media with "voice").'),
    }),
    run(ctx, { clipIds: ids, fadeIn, fadeOut, volumeBy, ...v }) {
      if (volumeBy !== undefined && v.volume !== undefined) throw new CommandError('volume and volumeBy were both given.', 'volume sets a level, volumeBy changes the one that is there. Give one of them.');
      const full: string[] = [];
      for (const id of ids) {
        const { clip } = ctx.clip(id);
        const asset = clip.assetId ? ctx.project.assets[clip.assetId] : undefined;
        if (!(clip.kind === 'sequence' || asset?.hasAudio)) throw new CommandError(`${id} (${clip.name}) has no sound.`);
        patch(clip.audio, v);
        if (volumeBy !== undefined) {
          const points = clip.keyframes['audio.volume'] ?? [];
          if (Math.max(clip.audio.volume, ...points.map((k) => k.v)) + volumeBy > LOUDEST) full.push(clip.name);
          turnBy(clip, volumeBy);
        }
        if (!clip.audio.even) delete clip.audio.even;
        if (v.deNoise && asset && !asset.voice) ctx.note(`Nobody has listened to "${asset.name}" yet, so its noise stays until ${ctx.actor === 'ai' ? 'analyze_media has measured it ("voice")' : 'it is measured'}.`);
        if (fadeIn !== undefined) clip.audio.fadeIn = Math.min(clip.duration, ctx.frames(fadeIn));
        if (fadeOut !== undefined) clip.audio.fadeOut = Math.min(clip.duration - clip.audio.fadeIn, ctx.frames(fadeOut));
        dropAnimation(ctx, clip, [...(v.volume !== undefined ? ['audio.volume'] : []), ...(v.pan !== undefined ? ['audio.pan'] : [])]);
      }
      if (v.even) sayIfEven(ctx, ids);
      if (full.length) ctx.note(`${full.length > 1 ? `${full.length} clips are` : `"${full[0]}" is`} at +${LOUDEST} dB now, which is as loud as a clip can be.`);
      return { changed: ids };
    },
  }),

  command({
    name: 'add_effect', title: 'Add effect', group: 'clip',
    description: `Adds a visual effect to clips. Add it to an adjustment clip to affect everything underneath for a stretch of time: what is in the air, such as snow, rain, confetti and soft lights, belongs on one over the whole video. Effects:\n${effectList}`,
    input: z.object({ clipIds, type: effectType, params: params.optional() }),
    run(ctx, input) {
      const added = input.clipIds.map((id) => {
        const { clip } = ctx.clip(id);
        if (clip.kind === 'audio') throw new CommandError('Audio clips cannot carry visual effects.', 'Use set_audio for EQ, compression and fades.');
        const effect = { id: ctx.newId('fx'), type: input.type, enabled: true, params: { ...defaultParams(input.type), ...sanitizeParams(input.type, input.params ?? {}) } };
        clip.effects.push(effect);
        return { clipId: id, effectId: effect.id };
      });
      return { added };
    },
  }),

  command({
    name: 'set_effect', title: 'Adjust effect', group: 'clip',
    description: 'Changes the settings, order or on/off state of an effect already on a clip.',
    input: z.object({ clipId: z.string(), effectId: z.string(), params: params.optional(), enabled: z.boolean().optional(), index: z.number().int().min(0).optional().describe('New position; effects apply in order.') }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      const effect = clip.effects.find((e) => e.id === input.effectId);
      if (!effect) throw new CommandError(`No effect "${input.effectId}" on ${clip.id}.`, clip.effects.length ? `It has: ${clip.effects.map((e) => `${e.id} (${e.type})`).join(', ')}.` : 'It has no effects; use add_effect.');
      if (input.params) {
        const clean = sanitizeParams(effect.type, input.params);
        const unknown = Object.keys(input.params).filter((k) => !(k in clean));
        if (unknown.length) ctx.note(`Ignored ${unknown.join(', ')}; ${effect.type} takes ${effectDef(effect.type)!.params.map((p) => p.key).join(', ')}.`);
        patch(effect.params, clean);
        dropAnimation(ctx, clip, Object.keys(clean).map((k) => `effects.${effect.id}.${k}`));
      }
      if (input.enabled !== undefined) effect.enabled = input.enabled;
      if (input.index !== undefined) {
        clip.effects.splice(clip.effects.indexOf(effect), 1);
        clip.effects.splice(input.index, 0, effect);
      }
      return { effectId: effect.id };
    },
  }),

  command({
    name: 'remove_effects', title: 'Remove effect', group: 'clip',
    description: 'Removes one effect, every effect of a type, or all effects from clips.',
    input: z.object({ clipIds, effectId: z.string().optional(), type: effectType.optional() }),
    run(ctx, input) {
      let removed = 0;
      for (const id of input.clipIds) {
        const { clip } = ctx.clip(id);
        for (const effect of [...clip.effects]) {
          if ((input.effectId && effect.id !== input.effectId) || (input.type && effect.type !== input.type)) continue;
          clip.effects.splice(clip.effects.indexOf(effect), 1);
          for (const path of Object.keys(clip.keyframes)) if (path.startsWith(`effects.${effect.id}.`)) delete clip.keyframes[path];
          removed++;
        }
      }
      return { removed };
    },
  }),

  command({
    name: 'set_motion', title: 'Animate', group: 'clip',
    description: 'Animates clips: an entrance (a title also word by word), an exit, and a loop or camera move such as a slow zoom. This is the quick way to bring stills, text and cut-outs to life; use set_keyframes for anything custom. Pass null to remove one. The pieces of a clip that was cut go on with one camera move, so nothing jumps at the cut.',
    input: z.object({
      clipIds, in: motionIn.nullable().optional(), out: motionIn.nullable().optional(), loop: motionLoop.nullable().optional(),
      afresh: z.boolean().optional().describe('For pieces of a clip that was cut: the camera move begins and ends with each of them.'),
    }),
    run(ctx, input) {
      for (const id of input.clipIds) {
        const { clip } = ctx.clip(id);
        for (const [key, value] of [['motionIn', input.in], ['motionOut', input.out], ['motionLoop', input.loop]] as const) {
          if (value === null) delete clip[key];
          else if (value) clip[key] = input.afresh ? motionRef(ctx, clip, value) : goingOn(clip[key], motionRef(ctx, clip, value));
        }
      }
      return { changed: input.clipIds };
    },
  }),

  command({
    name: 'set_transition', title: 'Transition', group: 'clip',
    description: `Sets the transition at the start of clips, where they meet the clip before. Give clipIds, or trackId to treat every cut on a track. type null makes a plain cut again. Most cuts in short ads should stay plain; use transitions where the idea changes. Between two sounds that touch, dissolve blends one into the other. Types:\n${transitionList}`,
    input: z.object({
      clipIds: z.array(z.string()).optional(),
      trackId: z.string().optional(),
      type: transitionType.nullable(),
      seconds: z.number().min(0.03).max(5).optional(),
      align: z.enum(['center', 'start', 'end']).optional().describe('Where it sits relative to the cut.'),
      ease: ease.optional(),
      params: params.optional(),
      where: z.enum(['start', 'end']).default('start').describe('"end" fades the clip out to nothing, for the last clip.'),
    }),
    run(ctx, input) {
      const targets = input.clipIds?.length
        ? input.clipIds.map((id) => ctx.clip(id))
        : input.trackId
          ? (() => {
              const track = ctx.track(input.trackId);
              ctx.assertEditable(track);
              return track.clips.map((clip, index) => ({ track, clip, index })).filter(({ clip, index }) => index > 0 && clipEnd(track.clips[index - 1]!) === clip.start);
            })()
          : [];
      if (!targets.length) throw new CommandError('No cuts to work on.', 'Give clipIds, or a trackId whose clips touch each other.');
      const key = input.where === 'end' ? 'transitionOut' : 'transitionIn';
      // Shots that share the frame come and go together.
      for (const { clip } of [...targets]) for (const at of seenWith(ctx.seq, clip)) if (!targets.some((t) => t.clip.id === at.clip.id) && ctx.canEdit(at.track)) targets.push(at);
      let held = 0;
      for (const at of targets) {
        const { clip, track, index } = at;
        const sound = clip.kind === 'audio';
        const touching = index > 0 && clipEnd(track.clips[index - 1]!) === clip.start;
        const beside = key === 'transitionIn' && !sound && touching ? besideCut(ctx.seq, at) : { come: [], go: [] };
        for (const side of ['come', 'go'] as const) beside[side] = beside[side].filter((other) => ctx.canEdit(other.track));
        if (sound && input.type !== null && (input.type !== 'dissolve' || input.where === 'end' || !touching)) throw new CommandError('A sound can only blend into the sound it touches.', 'Use "dissolve" where two clips meet, and fades (set_audio) everywhere else.');
        if (input.type === null) {
          delete clip[key];
          for (const { clip: other } of beside.go) delete other.transitionOut;
          continue;
        }
        const def = transitionDef(input.type)!;
        const clean = Object.fromEntries(Object.entries(input.params ?? {}).filter(([k]) => def.params.some((p) => p.key === k)));
        const before = clip[key];
        const same = before?.type === input.type ? before : undefined;
        const length = input.seconds !== undefined ? ctx.frames(input.seconds) : (same?.duration ?? ctx.frames(def.seconds));
        clip[key] = makeTransition(input.type, Math.max(2, length), { align: input.align ?? before?.align ?? alignFor(beside), ...(input.ease ?? before?.ease ? { ease: (input.ease ?? before?.ease) as Ease } : {}), ...(same?.same && { same: same.same }), params: { ...same?.params, ...clean } });
        for (const { clip: other } of beside.go) other.transitionOut = clone(clip[key]!);
        const previous = track.clips[index - 1];
        if (key === 'transitionIn' && !sound && previous && touching) {
          const { align, duration } = clip[key]!;
          const half = Math.ceil(duration / 2);
          const room = (c: Clip) => handles(c, c.assetId ? ctx.project.assets[c.assetId] : undefined, ctx.fps);
          if (room(previous).tail < (align === 'start' ? duration : align === 'end' ? 0 : half) || room(clip).head < (align === 'end' ? duration : align === 'start' ? 0 : half)) held++;
        }
      }
      if (held) ctx.note(`${held} of them have too little spare media around the cut, so a frame is held during the blend. Trim a few frames off those clips for a moving transition.`);
      return { changed: targets.map((t) => t.clip.id) };
    },
  }),

  command({
    name: 'set_keyframes', title: 'Keyframes', group: 'clip',
    description: `Animates a property over time, such as position, zoom or volume. Times are seconds from the start of the clip. Properties: ${ANIMATABLE.flatMap(({ path }) => (path.startsWith('surface.') ? [] : path)).join(', ')}, surface.corners.<0 to 3>.<x or y>, or effects.<effectId>.<param>.`,
    input: z.object({
      clipId: z.string(),
      path: z.string(),
      keys: z.array(z.object({ t: z.number(), v: z.number(), ease: ease.optional() })).min(1).max(500),
      mode: z.enum(['replace', 'merge']).default('replace').describe('merge keeps the other keyframes and only adds or moves these.'),
    }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      if (clip.kind === 'audio' && !input.path.startsWith('audio.')) throw new CommandError('A sound has no picture to animate.', 'What can move are audio.volume and audio.pan.');
      const property = animatable(clip, input.path);
      if (!property) {
        const options = [...ANIMATABLE.map((a) => a.path), ...clip.effects.flatMap((e) => effectDef(e.type)!.params.filter((p) => p.type === 'number').map((p) => `effects.${e.id}.${p.key}`))];
        throw new CommandError(`"${input.path}" cannot be animated on ${clip.id}.`, `Closest: ${closest(input.path, options).join(', ')}.`);
      }
      let limited = false;
      const next: Keyframe[] = input.keys.map((k) => {
        const v = Math.min(property.max, Math.max(property.min, k.v));
        if (v !== k.v) limited = true;
        return { t: ctx.frames(k.t), v, ease: (k.ease ?? 'inOut') as Keyframe['ease'] };
      });
      if (limited) ctx.note(`${property.label} was held to its range of ${property.min} to ${property.max}.`);
      const old = input.mode === 'merge' ? (clip.keyframes[input.path] ?? []).filter((k) => !next.some((n) => n.t === k.t)) : [];
      // Later entries win when two land on the same frame.
      const byTime = new Map([...old, ...next].map((k) => [k.t, k]));
      clip.keyframes[input.path] = [...byTime.values()].sort((a, b) => a.t - b.t);
      return { path: input.path, count: clip.keyframes[input.path]!.length };
    },
  }),

  command({
    name: 'remove_keyframes', title: 'Remove keyframes', group: 'clip',
    description: 'Removes keyframes from a property, or all animation from a clip when no path is given. When none are left, the property keeps the value it had at "hold", so the picture does not jump.',
    input: z.object({ clipId: z.string(), path: z.string().optional(), at: z.number().optional().describe('Only the keyframe at this time, seconds from the start of the clip.'), hold: z.number().optional().describe('Seconds from the start of the clip. Defaults to "at", else the start.') }),
    run(ctx, input) {
      const { clip } = ctx.clip(input.clipId);
      const paths = input.path ? [input.path] : Object.keys(clip.keyframes);
      for (const path of paths) {
        const keys = clip.keyframes[path];
        if (!keys) continue;
        const frame = input.at === undefined ? null : ctx.frames(input.at);
        const kept = frame === null ? [] : keys.filter((k) => k.t !== frame);
        if (kept.length) clip.keyframes[path] = kept;
        else {
          const base = readProperty(clip, path);
          if (base !== undefined) writeProperty(clip, path, sampleKeyframes(keys, ctx.frames(input.hold ?? input.at ?? 0), base));
          delete clip.keyframes[path];
        }
      }
      return { ok: true };
    },
  }),

  command({
    name: 'paste_attributes', title: 'Paste attributes', group: 'clip',
    description: 'Gives other clips a copy of the look of one: its grade, effects, framing or animation. "audio" is how it sounds, from the sound of the one shot to that of the other, also where it lies beside the picture. What is muted stays muted.',
    input: z.object({
      fromClipId: z.string(),
      clipIds,
      what: z.array(z.enum(['frame', 'crop', 'color', 'effects', 'motion', 'keyframes', 'audio', 'style', 'mask'])).min(1).default(['frame', 'crop', 'color', 'effects', 'motion', 'audio', 'style', 'mask']),
    }),
    run(ctx, input) {
      const from = findClip(ctx.seq, input.fromClipId) ?? ctx.clip(input.fromClipId);
      const source = clone(from.clip);
      const sound = clone(heardIn(ctx, from)[0]!.clip);
      const has = (w: (typeof input.what)[number]) => input.what.includes(w);
      const animate = (clip: Clip, like: Clip, which: (path: string) => boolean) => {
        for (const [path, keys] of Object.entries(like.keyframes)) if (which(path) && readProperty(clip, path) !== undefined) clip.keyframes[path] = clone(keys);
      };
      for (const id of input.clipIds) {
        if (id === source.id) continue;
        const place = ctx.clip(id);
        const { clip } = place;
        for (const { clip: heard, track } of has('audio') || has('keyframes') ? heardIn(ctx, place) : []) {
          if (!ctx.canEdit(track)) ctx.note(`The sound of "${clip.name}" stayed as it is, because "${track.name}" is locked.`);
          else {
            if (has('audio')) heard.audio = { ...clone(sound.audio), muted: heard.audio.muted, fadeIn: Math.min(sound.audio.fadeIn, heard.duration), fadeOut: Math.min(sound.audio.fadeOut, heard.duration) };
            if (has('keyframes')) animate(heard, sound, (path) => path.startsWith('audio.'));
          }
        }
        // Nothing is seen of a sound, so it has no look to give or to take.
        if (source.kind === 'audio' || clip.kind === 'audio') continue;
        if (has('frame')) Object.assign(clip, clone({ fit: source.fit, transform: source.transform, opacity: source.opacity, blend: source.blend, backdrop: source.backdrop }));
        if (has('crop')) clip.crop = clone(source.crop);
        if (has('mask')) Object.assign(clip, clone({ mask: source.mask, key: source.key }));
        if (has('color')) clip.color = clone(source.color);
        if (has('style')) {
          Object.assign(clip, clone({ radius: source.radius, stroke: source.stroke, shadow: source.shadow }));
          if (clip.text && source.text) clip.text.style = clone(source.text.style);
          if (clip.caption && source.caption) clip.caption.style = clone(source.caption.style);
        }
        if (has('motion')) {
          for (const key of ['motionIn', 'motionOut', 'motionLoop'] as const) {
            const ref = source[key];
            // On another clip a camera move is whole again, even if it was taken from a piece.
            if (ref) clip[key] = { id: ref.id, strength: ref.strength, duration: Math.min(ref.duration, motionPreset(ref.id)?.kind === 'inout' ? clip.duration : Infinity) };
            else delete clip[key];
          }
        }
        if (has('effects')) {
          for (const path of Object.keys(clip.keyframes)) if (path.startsWith('effects.')) delete clip.keyframes[path];
          clip.effects = source.effects.map((effect) => {
            const copy = { ...clone(effect), id: ctx.newId('fx') };
            for (const [path, keys] of Object.entries(source.keyframes)) if (path.startsWith(`effects.${effect.id}.`)) clip.keyframes[path.replace(effect.id, copy.id)] = clone(keys);
            return copy;
          });
        }
        if (has('keyframes')) animate(clip, source, (path) => !path.startsWith('effects.') && !path.startsWith('audio.'));
      }
      return { changed: input.clipIds };
    },
  }),
];
