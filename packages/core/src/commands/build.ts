/**
 * Assembles whole sequences from the studios' plans: an ad from a script and a hook, a clip from a moment.
 * The result is an ordinary timeline made with the same commands a person uses, so everything in it can be edited.
 */
import { z } from 'zod';
import { captionsFor } from '../captions';
import { apart, givenBy, readable } from '../cards';
import { ASPECTS, makeSequence } from '../defaults';
import { clipSource, facesKnown, momentRanges } from '../faces';
import { spokenSeconds, spokenShot, voicePart } from '../filmed';
import { jumpsOn } from '../jumps';
import { CAMERA_SCREEN, largestPiece, seamOf, showPiece, turned } from '../pieces';
import { captionHeight, keepSafe, safeArea, targetPlatforms } from '../safe';
import { exactFps } from '../time';
import { clipEnd, findClip, sequenceDuration } from '../timeline';
import { speakingSeconds } from '../transcripts';
import type { AdHook, AdScript, Asset, Clip, ClipRecipe, ScriptBeat, Sequence } from '../types';
import { freeName } from '../versions';
import { cardCommands } from './cards';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { captionTrack, graphicsCommands, styleCaptions, textHeight } from './graphics';
import { lookCommands } from './look';
import { pieceCommands } from './pieces';
import { smartCommands } from './smart';
import { DIMMED, placeSound } from './soundPicture';
import { structureCommands } from './structure';

const pick = <T extends { name: string }>(list: readonly T[], name: string): T => {
  const found = list.find((c) => c.name === name);
  if (!found) throw new Error(`Missing command ${name}`);
  return found;
};
// The builders speak in commands, which keeps them honest: they can do nothing a person could not do by hand.
const run = (ctx: CommandContext, name: string, input: Record<string, unknown>): Record<string, unknown> => {
  const def = pick([...editCommands, ...graphicsCommands, ...cardCommands, ...lookCommands, ...pieceCommands, ...smartCommands, ...structureCommands] as unknown as { name: string }[], name);
  const notes = ctx.notes.length;
  const result = invoke(ctx, def as never, input as never) as Record<string, unknown>;
  // What a single step has to say, such as which track it took, means nothing to somebody who asked for a whole ad.
  ctx.notes.length = notes;
  return result;
};

const clipOf = (ctx: CommandContext, result: Record<string, unknown>): Clip => findClip(ctx.seq, String(result.clipId))!.clip;

function openSequence(ctx: CommandContext, name: string, aspect: string): Sequence {
  const size = ASPECTS[aspect];
  if (!size) throw new CommandError(`Unknown aspect "${aspect}".`, `Use ${Object.keys(ASPECTS).join(', ')}.`);
  const seq = makeSequence({ id: ctx.newId('seq'), name, width: size.width, height: size.height, createdAt: ctx.now });
  for (const track of seq.tracks) track.id = ctx.newId('trk');
  ctx.project.sequences[seq.id] = seq;
  ctx.project.activeSequenceId = seq.id;
  return ctx.project.sequences[seq.id]!;
}

const usable = (asset: Asset | undefined): asset is Asset => Boolean(asset && (asset.status === 'ready' || asset.status === 'processing') && (asset.kind === 'image' || asset.duration > 0));

// ---------------------------------------------------------------------------------------------------------------------
// Ads

const brandColors = (ctx: CommandContext) => {
  const [ink = '#ffffff', paper = '#111111', accent = '#d7f64a'] = ctx.project.brand.colors;
  return { ink, paper, accent };
};

/** Brand choices that apply to every title. Untouched defaults are left alone so presets keep their own character. */
function brandStyle(ctx: CommandContext): Record<string, unknown> {
  const { brand } = ctx.project;
  return { accent: brandColors(ctx).accent, ...(brand.headingFont !== 'Montserrat' ? { font: brand.headingFont } : {}) };
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

function overlayPreset(beat: ScriptBeat): { preset: string; y: number; seconds?: number } {
  const quote = /^["“']/.test(beat.overlay.trim());
  switch (beat.role) {
    case 'hook': return { preset: words(beat.overlay) > 7 ? 'native' : 'headline', y: -0.25, seconds: 3.2 };
    case 'offer': return { preset: 'price', y: -0.24 };
    case 'cta': return { preset: 'button', y: 0.08 };
    case 'proof': return quote ? { preset: 'quote', y: -0.2 } : /^[\d*$€£]/.test(beat.overlay.trim()) ? { preset: 'stat', y: -0.24 } : { preset: 'native', y: -0.26 };
    case 'mechanism': case 'demo': case 'benefit': return { preset: 'step', y: -0.32 };
    default: return { preset: 'native', y: -0.26 };
  }
}

/** Fills a stretch of the main track with a video, however long the source is. */
function placeVideo(ctx: CommandContext, asset: Asset, beat: ScriptBeat, at: number, seconds: number, muted: boolean): Clip[] {
  const from = Math.min(beat.sourceIn, Math.max(0, asset.duration - 0.5));
  const available = asset.duration - from;
  const made: Clip[] = [];
  if (available >= seconds - 0.02) made.push(clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at, from, duration: seconds, mode: 'overwrite', role: 'main', fit: 'cover' })));
  else if (available / seconds >= 0.66) {
    // Slightly slower is invisible on most shots and beats running out of picture.
    const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at, from, duration: available, mode: 'overwrite', role: 'main', fit: 'cover' }));
    clip.speed = available / seconds;
    clip.duration = ctx.frames(at + seconds) - clip.start;
    made.push(clip);
  } else {
    // Too short: use it again from the start, tighter each second time so the repeat reads as a new cut.
    let cursor = at;
    for (let i = 0; cursor < at + seconds - 0.05 && i < 40; i++) {
      const start = i ? 0 : from;
      const length = Math.min(at + seconds - cursor, asset.duration - start);
      const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at: cursor, from: start, duration: length, mode: 'overwrite', role: 'main', fit: 'cover', ...(i % 2 ? { motion: { id: 'punch-in' } } : {}) }));
      made.push(clip);
      cursor = clipEnd(clip) / exactFps(ctx.fps);
    }
  }
  for (const clip of made) {
    clip.beat = beat.role;
    clip.audio.muted = muted || !asset.hasAudio;
  }
  if (facesKnown(asset, made.map((c) => clipSource(c, ctx.fps))) && Math.abs(Math.log((asset.width / asset.height) / (ctx.seq.width / ctx.seq.height))) > 0.05) run(ctx, 'auto_reframe', { clipIds: made.map((c) => c.id) });
  return made;
}

const CAMERA = ['push-in', 'pan-right', 'pull-out', 'pan-left'];

function placeImage(ctx: CommandContext, asset: Asset, beat: ScriptBeat, at: number, seconds: number, index: number): void {
  const { paper } = brandColors(ctx);
  if (asset.hasAlpha || asset.role === 'cutout' || asset.role === 'logo') {
    run(ctx, 'add_solid', { color: paper, at, duration: seconds, role: 'main', mode: 'overwrite', beat: beat.role });
    const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at, duration: seconds, role: 'broll', fit: 'contain' }));
    clip.beat = beat.role;
    clip.transform.scale = 0.72;
    clip.transform.y = beat.role === 'cta' ? -0.1 : 0;
    clip.shadow = { enabled: true, color: '#00000066', blur: 60, x: 0, y: 30 };
    run(ctx, 'set_motion', { clipIds: [clip.id], in: { id: beat.role === 'hook' ? 'pop' : 'fly-in' }, loop: { id: 'float' } });
    return;
  }
  const mismatch = Math.abs(Math.log((asset.width / asset.height || 1) / (ctx.seq.width / ctx.seq.height)));
  const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at, duration: seconds, role: 'main', mode: 'overwrite', fit: mismatch > 0.6 ? 'contain' : 'cover', motion: { id: CAMERA[index % CAMERA.length] } }));
  clip.beat = beat.role;
  // Cropping a landscape packshot to portrait would cut the product in half, so show all of it over its own blur.
  if (mismatch > 0.6) clip.backdrop = { type: 'blur', color: paper, blur: 70, dim: 0.25 };
}

/** A stand-in for a shot that does not exist yet. It says what to film, so the draft doubles as a shot list. */
function placeCard(ctx: CommandContext, beat: ScriptBeat, at: number, seconds: number): void {
  const { paper } = brandColors(ctx);
  run(ctx, 'add_solid', { color: paper, at, duration: seconds, role: 'main', mode: 'overwrite', beat: beat.role });
  if (beat.source === 'text' || !beat.visual) return;
  const clip = clipOf(ctx, run(ctx, 'add_text', { text: `SHOT NEEDED\n${beat.visual}`, at, duration: seconds, preset: 'disclaimer', y: 0, width: 0.7, in: null, style: { size: 34, fill: '#ffffff99', align: 'center' } }));
  clip.note = 'shot-needed';
  run(ctx, 'add_marker', { at, name: `Shot needed: ${beat.visual.slice(0, 200)}`, kind: 'todo', duration: seconds });
}

/** Splits a line into captions of a few words each, timed evenly. */
function captionPages({ text, start, end }: { text: string; start: number; end: number }, most: number): { text: string; start: number; end: number }[] {
  const words = text.split(/\s+/).filter(Boolean);
  const each = (end - start) / words.length;
  return Array.from({ length: Math.ceil(words.length / most) }, (_, i) => ({ text: words.slice(i * most, (i + 1) * most).join(' '), start: start + i * most * each, end: start + Math.min(words.length, (i + 1) * most) * each }));
}

function adName({ project: { ad, name } }: CommandContext, script: AdScript, hook: AdHook | null, aspect: string, several: boolean): string {
  const argument = (s: AdScript) => ad.angles.find((a) => a.id === (hook?.angleId ?? s.angleId))?.title ?? s.title;
  // Two bodies for one argument are only told apart by their number.
  const twin = several || ad.scripts.some((s) => s !== script && argument(s) === argument(script));
  const short = (text: string) => (text.length <= 40 ? text : text.slice(0, 41).replace(/\s+\S*$/, '').slice(0, 40));
  const parts = [ad.product.name || name, argument(script), `H${hook ? ad.hooks.indexOf(hook) + 1 : 0}`, ...(twin ? [`B${ad.scripts.indexOf(script) + 1}`] : []), aspect];
  return parts.map((part) => short(part.trim())).join(' · ');
}

function buildAd(ctx: CommandContext, script: AdScript, hook: AdHook | null, aspect: string, opts: { captions: boolean; music: boolean; bodies: number }): { sequenceId: string; name: string; seconds: number; shotsNeeded: number } {
  const { ad, brand, assets } = ctx.project;
  const name = adName(ctx, script, hook, aspect, opts.bodies > 1);
  const seq = openSequence(ctx, freeName(ctx.project, name, ' v'), aspect);
  const area = safeArea(seq, targetPlatforms(ctx.project));
  const cutout = ad.product.imageAssetIds.map((id) => assets[id]).find((a) => a && (a.hasAlpha || a.role === 'cutout'));
  const packshot = cutout ?? ad.product.imageAssetIds.map((id) => assets[id]).find(usable);
  // Text on screen stays above the place where the captions will be.
  const look = captionsFor(ad);
  const floor = opts.captions ? keepSafe(look.y, captionHeight(look, seq), area) - captionHeight(look, seq) / 2 - 0.015 : 0.5;
  let at = 0;
  let shotsNeeded = 0;
  const spoken = new Set<string>();
  const unspoken: { text: string; start: number; end: number }[] = [];

  script.beats.forEach((original, index) => {
    const swap = hook && index === 0;
    const beat: ScriptBeat = swap
      ? { ...original, vo: hook.verbal, overlay: hook.onScreen, visual: hook.visual || original.visual, assetId: hook.assetId ?? original.assetId, sourceIn: hook.assetId ? hook.sourceIn : original.sourceIn, sourceOut: (hook.assetId ? hook : original).sourceOut ?? null, sourceNext: (hook.assetId ? hook : original).sourceNext ?? null, voAssetId: hook.voAssetId, voPart: hook.voPart ?? null }
      : original;
    const voice = beat.voAssetId ? assets[beat.voAssetId] : undefined;
    const hasVoice = usable(voice) && voice.kind !== 'image';
    const heard = hasVoice ? voicePart(beat, voice) : null;
    const shot = spokenShot(beat, assets);
    // A hook without a shot of its own borrows the first one of the script, but not the line that is spoken in it.
    const otherLine = Boolean(swap && !hook.assetId && spokenShot(original, assets));
    const last = index === script.beats.length - 1;
    // The script gave its first beat the time its own opening needs. Another hook may take longer to say.
    const planned = swap ? Math.max(beat.seconds, speakingSeconds(beat.vo, ctx.project.ad.voice.speed) + 0.3) : beat.seconds;
    const [tail, least] = [last ? 0.6 : 0.1, beat.role === 'cta' ? 1.8 : 0.5];
    const seconds = shot ? spokenSeconds(beat, shot, tail, least) : Math.max(heard ? heard.end - heard.start + tail : planned, least);
    // Work from whole frames so beats meet exactly and rounding never adds up.
    const start = Math.round(at * exactFps(seq.fps)) / exactFps(seq.fps);
    const length = Math.round(seconds * exactFps(seq.fps)) / exactFps(seq.fps);

    const picture = beat.assetId ? assets[beat.assetId] : undefined;
    if (shot) for (const clip of placeVideo(ctx, shot, beat, start, length, false)) clip.audio.compress = 0.3;
    else if (usable(picture) && picture.kind === 'video') placeVideo(ctx, picture, beat, start, length, hasVoice || otherLine);
    else if (usable(picture) && picture.kind === 'image') placeImage(ctx, picture, beat, start, length, index);
    else if (usable(packshot) && beat.source !== 'text' && (beat.source === 'product' || ['offer', 'cta', 'mechanism', 'demo'].includes(beat.role))) placeImage(ctx, packshot, beat, start, length, index);
    else {
      placeCard(ctx, beat, start, length);
      if (beat.source !== 'text') shotsNeeded++;
    }

    if (shot) spoken.add(shot.id);
    else if (hasVoice) {
      const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: voice.id, at: start, from: heard!.start, to: heard!.end, part: voice.kind === 'video' ? 'sound' : 'both', role: 'voice', mode: 'overwrite', beat: beat.role }));
      clip.audio.compress = 0.3;
      spoken.add(voice.id);
    } else if (beat.vo.trim()) unspoken.push({ text: beat.vo, start, end: start + Math.min(length, speakingSeconds(beat.vo, ad.voice.speed)) });
    if (beat.overlay.trim()) {
      const { preset, y, seconds: hold } = overlayPreset(beat);
      const style = preset === 'button' ? { box: { color: brandColors(ctx).accent } } : preset === 'native' || preset === 'quote' ? {} : brandStyle(ctx);
      const text = clipOf(ctx, run(ctx, 'add_text', { text: beat.overlay, at: start, duration: Math.min(length, hold ?? length), preset, y: keepSafe(y, preset === 'button' ? 0.06 : 0.12, area), beat: beat.role, style }));
      text.beat = beat.role;
      text.transform.y = Math.min(text.transform.y, floor - textHeight(text, seq) / 2);
    }
    if (beat.role === 'cta' && brand.logoAssetId && usable(assets[brand.logoAssetId])) {
      const logo = clipOf(ctx, run(ctx, 'add_clip', { assetId: brand.logoAssetId, at: start, duration: length, role: 'overlay', fit: 'contain' }));
      Object.assign(logo.transform, { scale: 0.26, y: -0.33 });
      run(ctx, 'set_motion', { clipIds: [logo.id], in: { id: 'fade' } });
    }
    at = start + length;
  });

  const music = ad.musicAssetId ? assets[ad.musicAssetId] : undefined;
  if (opts.music && usable(music) && music.kind !== 'image') {
    for (let cursor = 0; cursor < at - 0.1; cursor += music.duration) {
      const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: music.id, at: cursor, duration: Math.min(music.duration, at - cursor), role: 'music', mode: 'overwrite' }));
      clip.audio.volume = -8;
      if (cursor + music.duration >= at - 0.1) clip.audio.fadeOut = Math.min(clip.duration, ctx.frames(0.8));
    }
  }
  if (opts.captions && (spoken.size || unspoken.length)) styleCaptions(ctx, captionTrack(ctx), ad);
  if (opts.captions && spoken.size) {
    if ([...spoken].some((id) => ctx.transcripts[id]?.words.length)) run(ctx, 'add_captions', { trackIds: seq.tracks.filter((t) => t.role === 'voice' || t.clips.some((c) => c.audio.compress && spoken.has(c.assetId ?? ''))).map((t) => t.id) });
    else ctx.note('No word timings for the voiceover yet, so captions were left out. Transcribe it and run add_captions.');
  }
  // What nobody has spoken yet is shown at speaking pace, so that an ad can be read and timed before a cent was spent on voices.
  const written = opts.captions ? unspoken.flatMap((line) => captionPages(line, look.maxWords)) : [];
  if (written.length) run(ctx, 'write_captions', { lines: written, replace: false });
  const angleId = hook?.angleId ?? script.angleId;
  seq.variant = { scriptId: script.id, aspect, version: Number(seq.name.slice(name.length + 2)) || 1, ...(hook ? { hookId: hook.id } : {}), ...(angleId ? { angleId } : {}) };
  ad.variants.push({ id: ctx.newId('var'), name: seq.name, scriptId: script.id, hookId: hook?.id ?? null, aspect, sequenceId: seq.id });
  return { sequenceId: seq.id, name: seq.name, seconds: Math.round(at * 100) / 100, shotsNeeded };
}

// ---------------------------------------------------------------------------------------------------------------------
// Clips

/** How tall a face may get in its half of the frame, and the least of the picture that is shown of somebody. */
const FACE = 0.42;
const LEAST = 0.3;

/** Stacks two people from one wide shot, each in one half of the frame. */
function splitLayout(ctx: CommandContext, clip: Clip, asset: Asset): boolean {
  const samples = (asset.faces?.samples ?? []).slice(Math.floor(clip.sourceIn / (asset.faces?.interval || 1)), Math.ceil((clip.sourceIn + clip.duration / exactFps(ctx.fps)) / (asset.faces?.interval || 1)) + 1).filter((s) => s.length >= 2);
  if (samples.length < 3) return false;
  const pairs = samples.map((s) => [...s].sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 2).sort((a, b) => a.x - b.x));
  const usual = (i: number, key: 'x' | 'y' | 'h') => pairs.map((p) => p[i]![key]).sort((a, b) => a - b)[Math.floor(pairs.length / 2)]!;
  const apart = usual(1, 'x') - usual(0, 'x');
  if (apart < 0.15) return false;
  const shape = ctx.seq.width / (ctx.seq.height / 2);
  const second = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at: clip.start / exactFps(ctx.fps), from: clip.sourceIn, duration: clip.duration / exactFps(ctx.fps), role: 'broll' }));
  second.audio.muted = true;
  clip.linkId = second.linkId = ctx.newId('lnk');
  [clip, second].forEach((target, i) => {
    const face = usual(i, 'h');
    // As close as it gets without cutting into the face, so that the other person stays out of the picture.
    const width = Math.min(1, Math.max(apart, LEAST, ((face / FACE) * shape * asset.height) / asset.width));
    const height = Math.min(1, (width * asset.width) / asset.height / shape);
    // Eyes belong above the middle.
    const [x, y] = [usual(i, 'x'), usual(i, 'y') + height * 0.08];
    const room = { x: Math.min(1 - width, Math.max(0, x - width / 2)), y: Math.min(1 - height, Math.max(0, y - height / 2)), width, height };
    showPiece(target, asset, ctx.seq, { piece: largestPiece(room, asset, shape, { x, y }), part: { x: 0, y: i / 2, width: 1, height: 0.5 } });
  });
  return true;
}

/** Something to look at for a recording that is only sound: a colour or a picture, and the voice as a wave. */
function soundPicture(ctx: CommandContext, recipe: ClipRecipe, seconds: number, headline: Clip | null): void {
  const { seq, project } = ctx;
  const given = givenBy(project);
  const paper = recipe.backdropColor ?? given.ground;
  const time = { at: 0, duration: seconds };
  const chosen = recipe.backdropAssetId ? project.assets[recipe.backdropAssetId] : undefined;
  const image = usable(chosen) && chosen.width && chosen.height ? chosen : null;
  // A picture of another shape than the frame, such as the cover of a podcast, is shown whole.
  const whole = image && (image.hasAlpha || Math.abs(Math.log(image.width / image.height / (seq.width / seq.height))) > 0.12);
  const back = clipOf(ctx, image
    ? run(ctx, 'add_clip', { assetId: image.id, ...time, role: 'main', ...(whole ? { fit: 'contain' } : { fit: 'cover', motion: { id: 'push-in' } }) })
    : run(ctx, 'add_solid', { color: paper, ...time, role: 'main' }));
  if (whole) back.backdrop = image.hasAlpha ? { ...back.backdrop, type: 'color', color: paper } : { type: 'blur', color: paper, blur: 70, dim: 0.45 };
  else if (image) back.color.exposure = DIMMED;
  const accent = image || apart(given.accent, paper) > 0.25 ? given.accent : readable(paper, given);
  const wave = recipe.wave === false ? null : clipOf(ctx, run(ctx, 'add_card', { template: 'wave', ...time, fields: { accent } }));
  const look = captionsFor(recipe);
  const captions = recipe.captions ? { ...look, y: keepSafe(look.y, captionHeight(look, seq), safeArea(seq, targetPlatforms(project))) } : null;
  placeSound(project, seq, { headline, captions, back, wave });
}

export const buildCommands = [
  command({
    name: 'build_ads', title: 'Build ads', group: 'ads',
    description: 'Turns scripts into finished timelines: one new sequence for every combination of script, hook and aspect ratio. Uses the media and voice takes chosen on each beat, adds on-screen text, captions, ducked music, logo and call to action, and puts a labelled card wherever a shot is still missing.',
    input: z.object({
      scriptIds: z.array(z.string()).min(1).max(5).describe('Usually one. Several test different bodies or calls to action against each other.'),
      hookIds: z.array(z.string()).max(30).default([]).describe('Each replaces the first beat. Empty uses the script\'s own opening.'),
      aspects: z.array(z.enum(Object.keys(ASPECTS) as [string, ...string[]])).min(1).max(5).default(['9:16']),
      captions: z.boolean().default(true),
      music: z.boolean().default(true),
    }),
    run(ctx, input) {
      const { ad } = ctx.project;
      const scripts = input.scriptIds.map((id) => {
        const script = ad.scripts.find((s) => s.id === id);
        if (!script) throw new CommandError(`No script "${id}".`, `Scripts: ${ad.scripts.map((s) => `${s.id} (${s.title})`).join(', ') || 'none yet; use add_script'}.`);
        return script;
      });
      const hooks = input.hookIds.map((id) => {
        const hook = ad.hooks.find((h) => h.id === id);
        if (!hook) throw new CommandError(`No hook "${id}".`);
        return hook;
      });
      const total = scripts.length * Math.max(1, hooks.length) * input.aspects.length;
      if (total > 60) throw new CommandError(`That would make ${total} ads at once.`, 'Choose fewer hooks, scripts or shapes: 60 is the most in one go.');
      const built = [];
      for (const script of scripts) {
        for (const hook of hooks.length ? hooks : [null]) {
          for (const aspect of input.aspects) built.push(buildAd(ctx, script, hook, aspect, { ...input, bodies: scripts.length }));
        }
      }
      ctx.project.activeSequenceId = built[0]!.sequenceId;
      return { sequences: built };
    },
  }),

  command({
    name: 'build_clips', title: 'Make clips', group: 'clips',
    description: 'Turns suggested moments of a long video into finished vertical clips, one new sequence each, following the clip recipe: framing, tightened speech, punch-ins, captions, headline and progress bar. A recording that is only sound gets a background, a sound wave, and the headline for all of its length.',
    input: z.object({ candidateIds: z.array(z.string()).min(1).max(40) }),
    run(ctx, input) {
      const { clip: studio } = ctx.project;
      const { recipe } = studio;
      const built = [];
      for (const id of input.candidateIds) {
        const candidate = studio.candidates.find((c) => c.id === id);
        if (!candidate) throw new CommandError(`No clip suggestion "${id}".`, `Suggestions: ${studio.candidates.map((c) => c.id).join(', ') || 'none yet; use add_candidates'}.`);
        const asset = ctx.asset(candidate.assetId);
        const seq = openSequence(ctx, candidate.title || 'Clip', recipe.aspect);
        const ranges = momentRanges(candidate);
        const onlySound = asset.kind === 'audio';
        const clips = ranges.map(({ start, end }, i) => {
          const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, from: Math.max(0, start), to: Math.min(asset.duration, end), ...(onlySound ? { role: 'voice' } : { role: 'main', fit: 'cover' }), ...(i ? { mode: 'append' } : { at: 0, mode: 'overwrite' }) }));
          clip.audio.compress = 0.35;
          return clip;
        });

        let layout = onlySound ? 'fill' : recipe.layout;
        if (layout === 'split' && !clips.map((clip) => splitLayout(ctx, clip, asset)).some(Boolean)) {
          ctx.note(`"${candidate.title}": two faces were not visible for long enough to split the screen, so it follows one speaker.`);
          layout = 'follow';
        }
        if (layout === 'screen' && !asset.inset) {
          ctx.note(`"${candidate.title}": it is not known where the camera picture is in this recording, so all of it is shown.`);
          layout = 'blur';
        }
        if (layout === 'screen') run(ctx, 'camera_and_screen', { clipIds: clips.map((c) => c.id), ...turned({ ...CAMERA_SCREEN, ...recipe.camera }, seq) });
        if (layout === 'blur' || layout === 'letterbox') {
          for (const clip of clips) {
            clip.fit = 'contain';
            if (layout === 'blur') clip.backdrop = { type: 'blur', color: '#000000', blur: 70, dim: 0.3 };
          }
        }
        const heard = ctx.transcripts[asset.id] || asset.silences;
        if (heard && (recipe.removeSilences || recipe.removeFillers)) run(ctx, 'tighten_speech', { maxPause: recipe.removeSilences ? recipe.silenceSeconds : null, fillers: recipe.removeFillers && Boolean(ctx.transcripts[asset.id]) });
        const inParts = layout === 'split' || layout === 'screen';
        if (recipe.punchIns && !inParts && asset.hasAudio && asset.kind === 'video') run(ctx, 'punch_ins', { splitSentences: Boolean(ctx.transcripts[asset.id]), strength: layout === 'follow' || layout === 'fill' ? 0.8 : 0.5 });
        if (layout === 'follow' && asset.kind === 'video') {
          if (facesKnown(asset, ranges)) run(ctx, 'auto_reframe', {});
          else ctx.note(`"${candidate.title}": faces have not been located in this video yet, so the crop is centred.`);
        }
        // Last, because a crop that follows somebody moves the picture as well.
        if (recipe.smoothJumps && seq.tracks.some((t) => jumpsOn(t, ctx.project.assets, seq.fps).length)) run(ctx, 'smooth_jumps', {});
        const seconds = sequenceDuration(seq) / exactFps(seq.fps);
        const headline = recipe.headline && candidate.headline.trim() ? clipOf(ctx, run(ctx, 'add_text', { text: candidate.headline, at: 0, duration: onlySound ? seconds : Math.min(seconds, 4), preset: 'native', y: keepSafe(-0.29, 0.1, safeArea(seq, targetPlatforms(ctx.project))), style: { size: 62 }, beat: 'hook' })) : null;
        if (onlySound) soundPicture(ctx, recipe, seconds, headline);
        // Between two pictures the words stand where these meet, clear of both faces: the headline above the line, captions below it.
        const seam = inParts ? seamOf(clips[0]!, asset, seq) : null;
        if (headline && seam !== null) headline.transform.y = seam - textHeight(headline, seq) / 2;
        if (recipe.progressBar) run(ctx, 'add_shape', { shape: 'progress', at: 0, duration: seconds, y: 0.496, width: 1, height: 0.008, fill: ctx.project.brand.colors[2] ?? '#d7f64a' });
        if (recipe.captions) {
          if (ctx.transcripts[asset.id]?.words.length) {
            const style = styleCaptions(ctx, captionTrack(ctx), recipe);
            run(ctx, 'add_captions', {});
            if (seam !== null) style.y = Math.round((seam + captionHeight(style, seq) / 2) * 1000) / 1000;
          } else ctx.note(`"${candidate.title}": no transcript, so no captions.`);
        }
        candidate.status = 'made';
        candidate.sequenceId = seq.id;
        built.push({ candidateId: id, sequenceId: seq.id, name: seq.name, seconds: Math.round(seconds * 100) / 100 });
      }
      ctx.project.activeSequenceId = built[0]!.sequenceId;
      return { sequences: built };
    },
  }),
];
