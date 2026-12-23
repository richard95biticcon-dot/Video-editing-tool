/**
 * Assembles whole sequences from the studios' plans: an ad from a script and a hook, a clip from a moment.
 * The result is an ordinary timeline made with the same commands a person uses, so everything in it can be edited.
 */
import { z } from 'zod';
import { closingWords } from '../ask';
import { ingredients, packshotOf, takesPackshot, usable, withHook } from '../built';
import { captionsFor } from '../captionLook';
import { momentMark } from '../clipWork';
import { startClosed } from '../closed';
import { apart, givenBy, readable } from '../cards';
import { readableOn } from '../contrast';
import { ASPECTS, makeSequence } from '../defaults';
import { clipSource, facesKnown, momentRanges, momentsToMake, MOST_CLIPS } from '../faces';
import { spokenSeconds, spokenShot, voicePart } from '../filmed';
import { jumpsOn } from '../jumps';
import { CAMERA_SCREEN, turned } from '../pieces';
import { photoFit, wordsOver } from '../photos';
import { cutsHard, shareInSight } from '../reframe';
import { areaFor, captionHeight, keepSafe } from '../safe';
import { clearHeight, seatCaptions } from '../captionSeat';
import { shotAt, shotParts } from '../stage';
import { exactFps } from '../time';
import { clipEnd, findClip, sequenceDuration } from '../timeline';
import { speakingSeconds } from '../transcripts';
import type { AdHook, AdScript, Asset, Clip, ClipRecipe, ScriptBeat, Sequence } from '../types';
import { freeName, nextVersion } from '../versions';
import { changeBed, layMusic } from './bed';
import { brandStyle } from './brandStyle';
import { cardCommands } from './cards';
import { command, CommandError, invoke, type CommandContext } from './define';
import { editCommands } from './edit';
import { framingCommands } from './framing';
import { captionTrack, graphicsCommands, styleCaptions, textHeight } from './graphics';
import { addHeadline, placeHeadline } from './headline';
import { lookCommands } from './look';
import { pieceCommands } from './pieces';
import { smartCommands } from './smart';
import { DIMMED, placeSound } from './soundPicture';
import { speedCommands } from './speed';
import { arrange, captionsTrack, inkCaptions, inkTitles } from './stage';
import { structureCommands } from './structure';
import { colorBySpeaker } from './words';

const pick = <T extends { name: string }>(list: readonly T[], name: string): T => {
  const found = list.find((c) => c.name === name);
  if (!found) throw new Error(`Missing command ${name}`);
  return found;
};
// The builders speak in commands, which keeps them honest: they can do nothing a person could not do by hand.
const run = (ctx: CommandContext, name: string, input: Record<string, unknown>): Record<string, unknown> => {
  const def = pick([...editCommands, ...speedCommands, ...graphicsCommands, ...cardCommands, ...lookCommands, ...pieceCommands, ...smartCommands, ...framingCommands, ...structureCommands] as unknown as { name: string }[], name);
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

// ---------------------------------------------------------------------------------------------------------------------
// Ads

const paperOf = (ctx: CommandContext): string => (ctx.project.brand.colors[1] ?? '#111111').slice(0, 7);

/** Of the line about the offer on the closing card. The button is what people should press. */
const OFFER_SIZE = 68;
/** A few words may be large. The more there are, the smaller they get, so that a sentence still leaves room for the picture. */
const sizeFor = (text: string, most: number): number => Math.max(56, Math.round(most - text.trim().length * 0.6));

/**
 * How the words on the screen are set. One ad has one hand: every title is in the type of the headings, the opening a little larger than the others.
 * Only what is a thing of its own stands on a label: the price, what a customer says, and the button.
 */
function overlayLook({ role, overlay }: ScriptBeat): { preset: string; y: number; seconds?: number; size?: number } {
  switch (role) {
    case 'hook': return { preset: 'headline', y: -0.25, seconds: 3.2, size: sizeFor(overlay, 112) };
    case 'offer': return { preset: 'price', y: -0.24 };
    case 'cta': return { preset: 'headline', y: -0.05, size: OFFER_SIZE };
    case 'proof': return /^["“']/.test(overlay.trim()) ? { preset: 'quote', y: -0.2 } : { preset: 'headline', y: -0.24, size: sizeFor(overlay, 104) };
    default: return { preset: 'headline', y: -0.3, size: sizeFor(overlay, 96) };
  }
}

/** Slightly slower is invisible on most shots, and beats running out of picture. */
const SLOWEST = 0.66;

/** Fills a stretch of the main track with a video, however long the source is. */
function placeVideo(ctx: CommandContext, asset: Asset, beat: ScriptBeat, at: number, seconds: number, muted: boolean): Clip[] {
  const from = Math.min(beat.sourceIn, Math.max(0, asset.duration - 0.5));
  // Too short: it is used again from the start, tighter each second time so the repeat reads as a new cut. Never for a last few frames.
  const again = Math.min(40, Math.max(0, Math.ceil((seconds * SLOWEST - (asset.duration - from)) / asset.duration)));
  const speed = Math.min(1, (asset.duration - from + again * asset.duration + 0.02) / seconds);
  const made: Clip[] = [];
  let cursor = at;
  for (let i = 0; i <= again; i++) {
    const start = i ? 0 : from;
    const end = i === again ? at + seconds : Math.min(at + seconds, cursor + (asset.duration - start) / speed);
    const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at: cursor, from: start, duration: Math.min((end - cursor) * speed, asset.duration - start), mode: 'overwrite', role: 'main', fit: 'cover', ...(i % 2 ? { motion: { id: 'punch-in' } } : {}) }));
    if (speed < 1) clip.speed = speed;
    clip.duration = ctx.frames(end) - clip.start;
    made.push(clip);
    cursor = clipEnd(clip) / exactFps(ctx.fps);
  }
  for (const clip of made) {
    clip.beat = beat.role;
    clip.audio.muted = muted || !asset.hasAudio;
  }
  if (facesKnown(asset, made.map((c) => clipSource(c, ctx.fps))) && Math.abs(Math.log((asset.width / asset.height) / (ctx.seq.width / ctx.seq.height))) > 0.05) run(ctx, 'auto_reframe', { clipIds: made.map((c) => c.id) });
  return made;
}

/** With less than this share of a photo in sight something may be missing that belongs to it. */
const NEARLY_ALL = 0.78;

/**
 * A cut-out and a photo of the product on a plain ground stand on a colour card, where words have a place of their own, and so does an upright photo
 * in a wide frame, with the words beside it. `arrange` puts them there. The last beat always is such a card, unless its picture was made for this shape.
 * Returns the photo when it fills the frame itself, so that words lie on it.
 */
function placeImage(ctx: CommandContext, asset: Asset, beat: ScriptBeat, at: number, seconds: number, index: number): Clip | null {
  const paper = paperOf(ctx);
  const free = asset.hasAlpha || asset.role === 'cutout' || asset.role === 'logo';
  const upright = asset.width / asset.height < ctx.seq.width / ctx.seq.height;
  if (free || asset.tones?.subject || (beat.role === 'cta' && shareInSight(asset, ctx.seq) < NEARLY_ALL) || (upright && cutsHard(asset, ctx.seq) && beat.overlay.trim())) {
    run(ctx, 'add_solid', { color: paper, at, duration: seconds, role: 'main', mode: 'overwrite', beat: beat.role });
    const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at, duration: seconds, role: 'broll', fit: 'contain' }));
    clip.beat = beat.role;
    if (free) clip.shadow = { enabled: true, color: '#00000066', blur: 60, x: 0, y: 30 };
    // The first frame is the one people see before anything plays, so nothing is on its way there.
    run(ctx, 'set_motion', { clipIds: [clip.id], ...(free && at > 0 ? { in: { id: 'fly-in' } } : {}), loop: free ? { id: 'float' } : { id: 'push-in', strength: 0.5 } });
    return null;
  }
  const fills = photoFit(asset, ctx.seq, index);
  const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, at, duration: seconds, role: 'main', mode: 'overwrite', fit: fills ? 'cover' : 'contain', motion: { id: fills?.motion ?? 'push-in' } }));
  clip.beat = beat.role;
  if (fills) Object.assign(clip.transform, { x: fills.x, y: fills.y });
  else clip.backdrop = { type: 'blur', color: paper, blur: 70, dim: 0.25 };
  return fills ? clip : null;
}

/** A stand-in for a shot that does not exist yet. It says what to film, so the draft doubles as a shot list. */
function placeCard(ctx: CommandContext, beat: ScriptBeat, at: number, seconds: number): void {
  const paper = paperOf(ctx);
  run(ctx, 'add_solid', { color: paper, at, duration: seconds, role: 'main', mode: 'overwrite', beat: beat.role });
  if (beat.source === 'text' || !beat.visual) return;
  const clip = clipOf(ctx, run(ctx, 'add_text', { text: `SHOT NEEDED\n${beat.visual}`, at, duration: seconds, preset: 'disclaimer', y: 0, width: 0.7, in: null, style: { size: 34, fill: `${readableOn(paper)}b3`, align: 'center' } }));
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
  const version = nextVersion(ctx.project, name);
  const seq = openSequence(ctx, version > 1 ? `${name} v${version}` : name, aspect);
  const angleId = hook?.angleId ?? script.angleId;
  seq.variant = { scriptId: script.id, aspect, version, ...(hook ? { hookId: hook.id } : {}), ...(angleId ? { angleId } : {}) };
  const area = areaFor(ctx.project, seq);
  const packshot = packshotOf(ctx.project);
  // Text on screen stays above the place where the captions will be.
  const look = captionsFor(ad, brand);
  const floor = opts.captions ? clearHeight(ctx.project, seq, look) - captionHeight(look, seq) / 2 - 0.015 : 0.5;
  let at = 0;
  let shotsNeeded = 0;
  const shots: { start: number; role: ScriptBeat['role'] }[] = [];
  const spoken = new Set<string>();
  const unspoken: { text: string; start: number; end: number }[] = [];

  script.beats.forEach((original, index) => {
    const swap = hook && index === 0;
    const beat = swap ? withHook(original, hook) : original;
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

    const chosen = beat.assetId ? assets[beat.assetId] : undefined;
    const picture = usable(chosen) ? chosen : packshot && takesPackshot(beat) ? packshot : undefined;
    let bare = false;
    let photo: Clip | null = null;
    if (shot) for (const clip of placeVideo(ctx, shot, beat, start, length, false)) clip.audio.compress = 0.3;
    else if (picture?.kind === 'video') placeVideo(ctx, picture, beat, start, length, hasVoice || otherLine);
    else if (picture?.kind === 'image') photo = placeImage(ctx, picture, beat, start, length, index);
    else {
      placeCard(ctx, beat, start, length);
      bare = true;
      if (beat.source !== 'text') shotsNeeded++;
    }

    if (shot) spoken.add(shot.id);
    else if (hasVoice) {
      const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: voice.id, at: start, from: heard!.start, to: heard!.end, part: voice.kind === 'video' ? 'sound' : 'both', role: 'voice', mode: 'overwrite', beat: beat.role }));
      clip.audio.compress = 0.3;
      spoken.add(voice.id);
    } else if (beat.vo.trim()) unspoken.push({ text: beat.vo, start, end: start + Math.min(length, speakingSeconds(beat.vo, ad.voice.speed)) });
    const say = (line: string, { preset, y, seconds: hold, size }: ReturnType<typeof overlayLook>) => {
      const style = { ...brandStyle(preset, brand, true), ...(size ? { size } : {}) };
      const text = clipOf(ctx, run(ctx, 'add_text', { text: line, at: start, duration: Math.min(length, hold ?? length), preset, y: keepSafe(y, preset === 'button' ? 0.06 : 0.12, area), beat: beat.role, style, readable: false, ...(start ? {} : { in: null }) }));
      text.beat = beat.role;
      text.transform.y = Math.min(text.transform.y, floor - textHeight(text, seq) / 2);
      if (photo) {
        const { x, y: height, width } = wordsOver(photo, assets[photo.assetId!]!, text.text!, seq, { left: area?.left ?? 0, right: 1 - (area?.right ?? 0), top: area?.top ?? 0, bottom: 0.5 + floor, wish: text.transform.y });
        Object.assign(text.transform, { x, y: height });
        text.text!.width = width;
      }
      // An opening of nothing but words is there from the first frame, and still moves.
      if (bare && !start) run(ctx, 'set_motion', { clipIds: [text.id], loop: { id: 'push-in', strength: 0.6 } });
    };
    if (beat.role !== 'cta') {
      if (beat.overlay.trim()) say(beat.overlay, overlayLook(beat));
    } else {
      const { line, button } = closingWords(beat, script, { product: ad.product, brand });
      if (line) say(line, overlayLook(beat));
      if (button) say(button, { preset: 'button', y: 0.08 });
      if (brand.logoAssetId && usable(assets[brand.logoAssetId])) {
        const logo = clipOf(ctx, run(ctx, 'add_clip', { assetId: brand.logoAssetId, at: start, duration: length, role: 'overlay', fit: 'contain' }));
        Object.assign(logo.transform, { scale: 0.26, y: -0.33 });
        run(ctx, 'set_motion', { clipIds: [logo.id], in: { id: 'fade' } });
      }
    }
    shots.push({ start, role: beat.role });
    at = start + length;
  });

  const music = ad.musicAssetId ? assets[ad.musicAssetId] : undefined;
  if (opts.music && usable(music) && music.kind !== 'image') layMusic(ctx, music, at, [...spoken].map((id) => assets[id]!));
  if (opts.captions && (spoken.size || unspoken.length)) styleCaptions(ctx, captionTrack(ctx), ad);
  if (opts.captions && spoken.size) {
    if ([...spoken].some((id) => ctx.transcripts[id]?.words.length)) run(ctx, 'add_captions', { trackIds: seq.tracks.filter((t) => t.role === 'voice' || t.clips.some((c) => c.audio.compress && spoken.has(c.assetId ?? ''))).map((t) => t.id) });
    else ctx.note(`Nobody has listened to the voiceover yet, so there are no captions. ${ctx.actor === 'ai' ? 'Transcribe it and run add_captions' : 'Have it written down in the Captions panel, then add them'}.`);
  }
  // What nobody has spoken yet is shown at speaking pace, so that an ad can be read and timed before a cent was spent on voices.
  const written = opts.captions ? unspoken.flatMap((line) => captionPages(line, look.maxWords)) : [];
  if (written.length) run(ctx, 'write_captions', { lines: written, replace: false });
  const cards = shots.flatMap(({ start, role }) => {
    const shot = shotAt(ctx.project, seq, ctx.frames(start));
    return shot && (shot.ground.kind === 'solid' || role === 'cta') ? [shot] : [];
  });
  // Captions make way for faces and for words over a film, and cards make way for them.
  seatCaptions(ctx.project, seq, new Set(cards.flatMap(shotParts).map((c) => c.id)));
  for (const card of cards) arrange(ctx, card);
  inkTitles(ctx);
  inkCaptions(ctx, captionsTrack(seq));
  startClosed(seq);
  seq.built = { from: ingredients(ctx.project, seq.variant, opts)! };
  ad.variants.push({ id: ctx.newId('var'), name: seq.name, scriptId: script.id, hookId: hook?.id ?? null, aspect, sequenceId: seq.id });
  return { sequenceId: seq.id, name: seq.name, seconds: Math.round(at * 100) / 100, shotsNeeded };
}

// ---------------------------------------------------------------------------------------------------------------------
// Clips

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
  const look = captionsFor(recipe, ctx.project.brand);
  const captions = recipe.captions ? { ...look, y: keepSafe(look.y, captionHeight(look, seq), areaFor(project, seq)) } : null;
  placeSound(project, seq, { headline, captions, back, wave });
}

export const buildCommands = [
  command({
    name: 'build_ads', title: 'Build ads', group: 'ads',
    description: 'Turns scripts into finished timelines: one new sequence for every combination of script, hook and aspect ratio. Uses the media and voice takes chosen on each beat, adds on-screen text, captions, ducked music, logo and call to action, and puts a labelled card wherever a shot is still missing. An ad that exists already gets a second version beside it: to bring one up to date use renew_ads.',
    input: z.object({
      scriptIds: z.array(z.string()).min(1).max(5).describe('Usually one. Several test different bodies or calls to action against each other.'),
      hookIds: z.array(z.string()).max(30).default([]).describe('Each replaces the first beat. Empty uses the script\'s own opening.'),
      aspects: z.array(z.enum(Object.keys(ASPECTS) as [string, ...string[]])).min(1).max(5).optional().describe('Left out: the shapes that are ticked in the studio, or 9:16.'),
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
      const aspects = input.aspects ?? (ad.aspects?.length ? ad.aspects : ['9:16']);
      const total = scripts.length * Math.max(1, hooks.length) * aspects.length;
      if (total > 60) throw new CommandError(`That would make ${total} ads at once.`, 'Choose fewer hooks, scripts or shapes: 60 is the most in one go.');
      const built = [];
      for (const script of scripts) {
        for (const hook of hooks.length ? hooks : [null]) {
          for (const aspect of aspects) built.push(buildAd(ctx, script, hook, aspect, { ...input, bodies: scripts.length }));
        }
      }
      ctx.project.activeSequenceId = built[0]!.sequenceId;
      return { sequences: built };
    },
  }),

  command({
    name: 'build_clips', title: 'Make clips', group: 'clips',
    description: 'Turns suggested moments of a long video into finished vertical clips, one new sequence each, following the clip recipe: framing, tightened speech, punch-ins, captions, headline, music and progress bar, in the look that was chosen for them or that of the brand kit. A recording that is only sound gets a background, a sound wave, and the headline for all of its length. A moment that is a clip already gets a second one beside it: to bring one up to date use renew_clips.',
    input: z.object({ candidateIds: z.array(z.string()).min(1).max(MOST_CLIPS).optional().describe('Leave out for all that were kept and are no clip yet, or for all suggested ones when none was kept') }),
    run(ctx, input) {
      const { clip: studio } = ctx.project;
      const { recipe } = studio;
      const built = [];
      const wanted = momentsToMake(ctx.project, input.candidateIds);
      if (!wanted.length) throw new CommandError('There is no moment left that is no clip yet.', ctx.actor === 'ai' ? 'Suggest more with add_candidates, or name the moments that should get another version of their clip.' : 'Find or mark another moment first.');
      for (const id of wanted) {
        const candidate = studio.candidates.find((c) => c.id === id);
        if (!candidate) throw new CommandError(`No clip suggestion "${id}".`, `Suggestions: ${studio.candidates.map((c) => c.id).join(', ') || 'none yet; use add_candidates'}.`);
        const asset = ctx.asset(candidate.assetId);
        const before = ctx.project.sequences[candidate.sequenceId ?? ''];
        // The dots of a title that goes on would look like a file name cut off.
        const seq = openSequence(ctx, before ? freeName(ctx.project, before.name) : candidate.title.replace(/…$/, '') || 'Clip', recipe.aspect);
        // The clip there was stays beside it, as another version.
        if (before && !before.madeFrom) before.madeFrom = seq.id;
        candidate.sequenceId = seq.id;
        const ranges = momentRanges(candidate, asset.scenes);
        const onlySound = asset.kind === 'audio';
        const clips = ranges.map(({ start, end }, i) => {
          const clip = clipOf(ctx, run(ctx, 'add_clip', { assetId: asset.id, from: Math.max(0, start), to: Math.min(asset.duration, end), ...(onlySound ? { role: 'voice' } : { role: 'main', fit: 'cover' }), ...(i ? { mode: 'append' } : { at: 0, mode: 'overwrite' }) }));
          Object.assign(clip.audio, { compress: 0.35, even: true });
          return clip;
        });

        let layout = onlySound ? 'fill' : recipe.layout;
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
        const people = layout === 'follow' || layout === 'split';
        if (recipe.punchIns && layout !== 'screen' && asset.hasAudio && asset.kind === 'video') run(ctx, 'punch_ins', { splitSentences: Boolean(ctx.transcripts[asset.id]), strength: people || layout === 'fill' ? 0.8 : 0.5 });
        let seconds = sequenceDuration(seq) / exactFps(seq.fps);
        // There is nothing else to look at in a clip that is only sound.
        const headline = recipe.headline && candidate.headline.trim() ? addHeadline(ctx, candidate.headline, { ...recipe.headlineLook, ...(onlySound ? { seconds: null } : {}) }) : null;
        // After the headline, because it says when there is no room for two people.
        if (people && asset.kind === 'video') {
          if (facesKnown(asset, ranges)) {
            const { together } = run(ctx, 'auto_reframe', { both: layout === 'split' ? 'always' : recipe.both !== false });
            if (layout === 'split' && !together) ctx.note(`"${candidate.title}": two people are never in the picture together, so whoever speaks fills the frame.`);
          } else ctx.note(`"${candidate.title}": nobody has looked for faces in this part of the video yet, so the crop is centred.${ctx.actor === 'ai' ? ' Use analyze_media with "people", then auto_reframe.' : ''}`);
        }
        // Last, because a crop that follows somebody moves the picture as well.
        if (recipe.smoothJumps && seq.tracks.some((t) => jumpsOn(t, ctx.project.assets, seq.fps).length)) run(ctx, 'smooth_jumps', {});
        if (onlySound) soundPicture(ctx, recipe, seconds, headline);
        else if (headline) placeHeadline(ctx, headline, recipe.headlineLook?.y);
        if (recipe.progressBar) run(ctx, 'add_shape', { shape: 'progress', at: 0, duration: seconds, y: 0.496, width: 1, height: 0.008, fill: ctx.project.brand.colors[2] ?? '#d7f64a' });
        if (recipe.captions) {
          if (ctx.transcripts[asset.id]?.words.length) {
            const track = captionTrack(ctx);
            styleCaptions(ctx, track, recipe);
            run(ctx, 'add_captions', {});
            if (recipe.speakerColors) colorBySpeaker(ctx, track, true);
            seatCaptions(ctx.project, seq);
          } else ctx.note(`"${candidate.title}": no transcript, so no captions.`);
        }
        // Behind everything else, so that zooms, captions and cuts all keep their places in what is said.
        if (recipe.pace && Math.abs(recipe.pace - 1) > 1e-3) {
          run(ctx, 'set_pace', { by: recipe.pace });
          seconds = sequenceDuration(seq) / exactFps(seq.fps);
        }
        if (recipe.musicAssetId) changeBed(ctx, ctx.project.assets[recipe.musicAssetId]);
        startClosed(seq);
        seq.built = { clip: { moment: momentMark(candidate), work: [] } };
        candidate.status = 'made';
        built.push({ candidateId: id, sequenceId: seq.id, name: seq.name, seconds: Math.round(seconds * 100) / 100 });
      }
      ctx.project.activeSequenceId = built[0]!.sequenceId;
      return { sequences: built };
    },
  }),
];
