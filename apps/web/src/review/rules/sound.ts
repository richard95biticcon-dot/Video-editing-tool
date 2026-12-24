/** What people hear. The mix is brought to its loudness and kept from clipping on export, so these rules are about balance and cuts. */
import { CommandError, ENDS_SENTENCE, clipEnd, handles, musicEnding, positionOfSourceTime, runCommand, sourceSpan, spokenLevels, subtractRanges, unevenIn, type Asset, type Clip } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import type { Edit } from '../../state/project';
import { appName, during, isSpeech, tracksOf, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, listed, quote } from '../say';

type Heard = Placed & { asset: Asset; gain: number; loudness: number | undefined };

const isMusic = ({ track, asset }: Heard): boolean => track.role === 'music' || asset.role === 'music';
const half = (db: number): number => Math.round(db * 2) / 2;
/** Typical loudness (LUFS) of media that has not been measured. */
const USUAL = { voice: -18, music: -12 };
/** How loud a clip comes out in the mix, before the music makes way for speech. */
const levelOf = (p: Heard): number => (p.loudness ?? (isMusic(p) ? USUAL.music : USUAL.voice)) + p.clip.audio.volume + p.gain;
const louder = ({ clip }: Heard, by: number): Edit => ({ name: 'set_audio', input: { clipIds: [clip.id], volume: Math.min(12, Math.max(-60, half(clip.audio.volume + by))) } });

/** Seconds that the card at the end may be without a sound. */
const QUIET_ENDING = 6;
/** Seconds in which the sound that brought the last words rings out. */
const RINGS = 2;
/** Whether words come up with a silence, or just before it with a sound of their own, and stay until the video is over: that is how it ends, and no hole in it. */
const isEnding = ({ shown, end, seconds }: Context, quiet: { start: number; end: number }): boolean => quiet.end >= end && shown.some(({ clip }) => {
  const before = seconds(quiet.start - clip.start);
  return clip.text && before > -0.5 && before < RINGS && seconds(end - clipEnd(clip)) < 0.5;
});

const silent: Rule = (c) => {
  if (!c.heard.length && !c.uses.some((use) => use.heard)) {
    const loud = PLATFORMS.filter((p) => p.sound === 'on' && c.platforms.includes(p.id)).map(appName);
    const must = c.short && loud.length > 0;
    return [{ id: 'silent', severity: must ? 'problem' : 'tip', area: 'sound', title: 'The video has no sound', detail: must ? `On ${listed(loud)} people have the sound on. Add a voice, music, or both.` : 'Add a voice or music, unless it is meant to be silent.', at: 0 }];
  }
  return subtractRanges([{ start: 0, end: c.end }], c.uses.filter((use) => use.heard).map(({ outer }) => ({ start: outer.start, end: clipEnd(outer) }))).flatMap((r): Finding[] => {
    const seconds = c.seconds(r.end - r.start);
    const ending = isEnding(c, r);
    if (seconds < (ending ? QUIET_ENDING : 0.8)) return [];
    const [title, detail] = ending ? ['The ending is silent for long', `There is no sound for the last ${lasts(seconds)}. Make the ending shorter, or let music run under it.`]
      : ['The sound drops out', `There is no sound at all for ${lasts(seconds)}. Even a quiet bed of music hides such a hole.`];
    return [{ id: `quiet:${r.start}`, severity: 'tip', area: 'sound', title, at: c.seconds(r.start), detail }];
  });
};

const target: Rule = ({ seq, fix }) => {
  if (seq.loudness >= -18 && seq.loudness <= -11) return [];
  const quiet = seq.loudness < -18;
  return [{
    id: 'loudness', severity: quiet ? 'problem' : 'tip', area: 'sound', title: quiet ? 'The video will sound quiet' : 'The video will sound squeezed',
    detail: quiet ? `It is set to ${seq.loudness} LUFS, which is a level for television. Feeds play videos at about -14, so this one would sound weak between the others.` : `It is set to ${seq.loudness} LUFS. Platforms turn it down to about -14 again, and only the squashed sound stays.`,
    ...fix('Use -14 LUFS', [{ name: 'set_sequence', input: { sequenceId: seq.id, loudness: -14 } }]),
  }];
};

/** Decibels a voice should be above the music. */
const CLEAR = { problem: 6, tip: 12, good: 18 };

const musicOverVoice: Rule = (c) => {
  const music = c.heard.filter((p) => isMusic(p) && !p.clip.keyframes['audio.volume']);
  const voices = c.heard.filter((p) => isSpeech(p) && !isMusic(p));
  return tracksOf(music).flatMap((track): Finding[] => {
    const clips = music.filter((p) => p.track === track);
    const { enabled, amount } = track.duck;
    const pairs = clips.flatMap((p) => during(voices, p.clip.start, clipEnd(p.clip)).map((voice) => ({ p, voice, above: levelOf(voice) - (levelOf(p) - (enabled ? amount : 0)) })));
    const worst = pairs.reduce<(typeof pairs)[number] | null>((a, b) => (!a || b.above < a.above ? b : a), null);
    if (!worst || worst.above >= CLEAR.tip) return [];
    const ducked = worst.above + (enabled ? 0 : amount);
    const down = Math.max(0, CLEAR.good - ducked);
    return [{
      id: `music-over-voice:${track.id}`, severity: worst.above < CLEAR.problem ? 'problem' : 'tip', area: 'sound', title: 'The music is too loud under the voice',
      at: c.seconds(Math.max(worst.p.clip.start, worst.voice.clip.start)), clipIds: clips.map(({ clip }) => clip.id),
      detail: `${quote(worst.p.asset.name)} ${worst.above <= 0 ? 'is as loud as' : 'comes close to'} ${quote(worst.voice.asset.name)}, so words get lost.${enabled ? '' : ' It does not make way when someone speaks.'}`,
      ...c.fix('Turn it down under speech', [
        ...(enabled ? [] : [{ name: 'set_track', input: { trackId: track.id, duck: { enabled: true } } } satisfies Edit]),
        ...(down ? clips.map((p) => louder(p, -down)) : []),
      ], [track]),
    }];
  });
};

/** Decibels between two voices before one seems to whisper. */
const UNEVEN = 6;

const unevenVoices: Rule = (c) => {
  const voices = c.heard.filter((p) => isSpeech(p) && !isMusic(p) && p.asset.loudness !== undefined && !p.clip.keyframes['audio.volume']);
  if (voices.length < 2) return [];
  const main = voices.reduce((a, b) => (b.clip.duration > a.clip.duration ? b : a));
  const reference = levelOf(main);
  const off = voices.filter((p) => Math.abs(levelOf(p) - reference) > UNEVEN && p.clip.duration >= c.rate / 2);
  return [...new Set(off.map((p) => p.asset))].map((asset): Finding => {
    const clips = off.filter((p) => p.asset === asset);
    const difference = levelOf(clips[0]!) - reference;
    return {
      id: `uneven:${asset.id}`, severity: 'problem', area: 'sound', title: 'Voices are not equally loud', at: c.seconds(clips[0]!.clip.start), clipIds: clips.map(({ clip }) => clip.id),
      detail: `${quote(asset.name)} is ${Math.round(Math.abs(difference))} dB ${difference < 0 ? 'quieter' : 'louder'} than ${quote(main.asset.name)}.`,
      ...c.fix('Match them', clips.map((p) => louder(p, reference - levelOf(p))), tracksOf(clips)),
    };
  });
};

/** Decibels between the sentences of one recording before people reach for the volume. */
const JUMP = { problem: 5, tip: 3 };

/** One person who speaks up, leans back or gets carried away. */
const unevenPassages: Rule = (c) => {
  const { assets } = c.project;
  const voices = c.heard.filter((p) => isSpeech(p) && !isMusic(p) && !p.clip.audio.even && !p.clip.keyframes['audio.volume']);
  const { passages, louder: loud, most, files } = unevenIn(assets, voices.map(({ clip }) => clip), c.seq.fps);
  if (most < JUMP.tip) return [];
  const first = Math.min(...voices.flatMap(({ clip, asset }) => (spokenLevels(assets, asset) ?? []).flatMap(({ from, to, by }) => (Math.abs(by) < JUMP.tip ? [] : (c.frameOf(clip, Math.min(to, Math.max(from, clip.sourceIn))) ?? [])))));
  const off = loud === passages ? 'louder' : loud ? 'louder or quieter' : 'quieter';
  return [{
    id: 'uneven-passages', severity: most < JUMP.problem ? 'tip' : 'problem', area: 'sound', title: 'The voice jumps in loudness', clipIds: voices.map(({ clip }) => clip.id), ...(Number.isFinite(first) && { at: c.seconds(first) }),
    detail: `${passages > 1 ? `${passages} passages` : 'A passage'} in ${listed(files.map(({ name }) => quote(name)))} ${passages > 1 ? 'are up to' : 'is'} ${most} dB ${off} than the rest.`,
    ...c.fix('Even them out', [{ name: 'set_audio', input: { clipIds: voices.map(({ clip }) => clip.id), even: true } }], tracksOf(voices)),
  }];
};

/** LUFS of one clip in the mix. Above it, speech and music leave no room for their own peaks. */
const HOT = -7;

const tooHot: Rule = (c) => c.heard.filter((p) => !p.clip.keyframes['audio.volume'] && (p.asset.loudness === undefined ? p.clip.audio.volume + p.gain > 10 : levelOf(p) > HOT && p.clip.audio.volume + p.gain > 3)).map((p) => ({
  id: `hot:${p.clip.id}`, severity: 'tip', area: 'sound', title: 'A clip is turned up very far', at: c.seconds(p.clip.start), clipIds: [p.clip.id],
  detail: `${quote(p.asset.name)} is so loud in the mix that its peaks are cut off, which sounds harsh.`,
  ...c.fix('Turn it down', [louder(p, p.asset.loudness === undefined ? -(p.clip.audio.volume + p.gain) : -14 - levelOf(p))], [p.track]),
}));

// ---------------------------------------------------------------------------------------------------------------------
// Cuts

/** Seconds of a word that may be missing. Transcripts are no more exact than this. */
const NICK = 0.08;

const cutWords: Rule = (c) => c.heard.filter((p) => isSpeech(p) && !p.clip.reversed && p.clip.speed > 0 && !p.clip.ramp?.length).flatMap((p): Finding[] => {
  const { clip, track, asset } = p;
  const words = c.transcripts[asset.id]?.words ?? [];
  const [from, to] = [clip.sourceIn, clip.sourceIn + sourceSpan(clip, c.seq.fps)];
  // The word goes on in the next clip when a clip was only split.
  const continues = (at: number, frame: number, edge: 'in' | 'out') => track.clips.some((other) => other !== clip && other.assetId === clip.assetId && other.enabled && (edge === 'in' ? clipEnd(other) === frame && Math.abs(other.sourceIn + sourceSpan(other, c.seq.fps) - at) < NICK : other.start === frame && Math.abs(other.sourceIn - at) < NICK));
  const find = (at: number, edge: 'in' | 'out'): Finding[] => {
    const i = words.findIndex((w) => w.start < at && w.end > at);
    const word = words[i];
    if (!word || continues(at, edge === 'in' ? clip.start : clipEnd(clip), edge)) return [];
    const length = word.end - word.start;
    const heard = edge === 'in' ? word.end - at : at - word.start;
    const lost = length - heard;
    if (Math.min(lost, heard) < NICK || lost < length * 0.25) return [];
    // Half a word is worth completing. A snippet is not, and neither is the only word of a sentence that the clip leaves out.
    const [starts, ends] = [i > 0 && ENDS_SENTENCE.test(words[i - 1]!.text), ENDS_SENTENCE.test(word.text)];
    const alone = starts !== ends && (edge === 'in' ? ends : starts);
    const by = heard >= length / 2 && !alone ? lost + 0.02 : -(heard + 0.02);
    const room = handles(clip, asset, c.seq.fps)[edge === 'in' ? 'head' : 'tail'] / c.rate;
    const seconds = Math.round((by / clip.speed) * 1000) / 1000;
    return [{
      id: `cut-word:${clip.id}:${edge}`, severity: 'problem', area: 'sound', title: 'A word is cut in half', clipIds: [clip.id],
      at: c.seconds(Math.max(clip.start, Math.min(clipEnd(clip) - 1, positionOfSourceTime(clip, edge === 'in' ? from : word.start, c.seq.fps)))),
      detail: `Only part of ${quote(word.text.replace(/[^\p{L}\p{N}'’-]/gu, ''))} is heard where the clip ${edge === 'in' ? 'starts' : 'ends'}.`,
      ...(seconds <= room ? c.fix(by > 0 ? 'Let it finish' : 'Cut it out', [{ name: 'trim_clip', input: { clipId: clip.id, ...(edge === 'in' ? { startBy: -seconds } : { endBy: seconds }), ripple: 'all' } }], c.seq.tracks.filter((t) => t.clips.some((other) => clipEnd(other) > clip.start))) : {}),
    }];
  };
  return [...find(from, 'in'), ...find(to, 'out')];
});

const musicEnds: Rule = (c) => {
  const music = c.heard.filter(isMusic);
  const last = music.reduce<Heard | null>((a, b) => (!a || clipEnd(b.clip) > clipEnd(a.clip) ? b : a), null);
  if (!last) return [];
  const { clip, track, asset } = last;
  const { at, own } = musicEnding(asset, clip, c.seq.fps);
  const left = c.end - at;
  const base = { severity: 'tip' as const, area: 'sound' as const, clipIds: [clip.id], at: c.seconds(Math.max(clip.start, at - Math.round(c.rate))) };
  const fade = () => c.fix('Fade it out', [{ name: 'set_audio', input: { clipIds: [clip.id], fadeOut: 0.8 } }], [track]);
  const fit = () => c.fix('Cut it to fit', [{ name: 'fit_music', input: { clipId: clip.id } }], [track]);
  if (c.seconds(left) > 1.5 && !clip.audio.fadeOut) {
    const enough = handles(clip, asset, c.seq.fps).tail >= left && !during(track.clips.map((other) => ({ clip: other, track })), clipEnd(clip), c.end).length;
    const again = canBeFitted(c, clip);
    const over = own && !!asset.repeats;
    return [{
      ...base, id: 'music-short', title: 'The music stops too early',
      detail: `The last ${lasts(c.seconds(left))} have no music.${again ? ' A part of it can be played again, so that it ends with the video.' : enough ? '' : ` The recording is not long enough. Add another piece, or ${over ? 'let this one begin later' : 'fade this one out'}.`}`,
      ...(again ? fit() : enough ? c.fix('Let it play to the end', [{ name: 'trim_clip', input: { clipId: clip.id, end: c.seconds(c.end) } }], [track]) : over ? {} : fade()),
    }];
  }
  if (own || clip.audio.fadeOut || clip.keyframes['audio.volume'] || handles(clip, asset, c.seq.fps).tail <= c.rate * 0.4) return [];
  const cut = canBeFitted(c, clip);
  return [{ ...base, id: 'music-stops', title: 'The music is cut off', detail: `It stops in the middle of the tune. ${cut ? 'It can be cut so that its own ending comes last.' : `A short fade sounds finished.${asset.repeats ? '' : ' So does its own ending: "Ends with the video" in its sound settings cuts it to fit.'}`} Leave it if the video is meant to loop.`, ...(cut ? fit() : fade()) }];
};

/** Whether somebody has listened to this music for places that sound alike, and it can be cut to this length. */
function canBeFitted({ project, seq }: Context, { id, assetId }: Clip): boolean {
  if (!project.assets[assetId ?? '']?.repeats) return false;
  try {
    runCommand({ ...project, activeSequenceId: seq.id }, 'fit_music', { clipId: id });
    return true;
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    return false;
  }
}

const standIn: Rule = (c) => {
  const lines = c.heard.filter(({ asset }) => asset.ai?.provider === 'local' && asset.ai.capability === 'voiceover');
  if (!lines.length) return [];
  return [{
    id: 'stand-in-voice', severity: 'problem', area: 'sound', title: 'A stand-in voice is still in the video', at: c.seconds(lines[0]!.clip.start), clipIds: lines.map(({ clip }) => clip.id),
    detail: `${listed(lines.map(({ asset }) => quote(asset.name)))} ${lines.length === 1 ? 'is' : 'are'} read by the computer voice, which is only good for timing the edit. Use a better voice or record it yourself.`,
  }];
};

export const soundRules: Rule[] = [silent, target, musicOverVoice, unevenVoices, unevenPassages, tooHot, cutWords, musicEnds, standIn];
