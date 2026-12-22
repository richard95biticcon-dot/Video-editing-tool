/** What people hear. The mix is brought to its loudness and kept from clipping on export, so these rules are about balance and cuts. */
import { clipEnd, handles, positionOfSourceTime, sourceSpan, subtractRanges, type Asset } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import type { Edit } from '../../state/project';
import { appName, during, isSpeech, tracksOf, type Context, type Placed, type Rule } from '../context';
import type { Finding } from '../finding';
import { lasts, listed, quote } from '../say';

type Heard = Placed & { asset: Asset };

const isMusic = ({ track, asset }: Heard): boolean => track.role === 'music' || asset.role === 'music';
const half = (db: number): number => Math.round(db * 2) / 2;
/** Typical loudness (LUFS) of media that has not been measured. */
const USUAL = { voice: -18, music: -12 };
/** How loud a clip comes out in the mix, before the music makes way for speech. */
const levelOf = (p: Heard): number => (p.asset.loudness ?? (isMusic(p) ? USUAL.music : USUAL.voice)) + p.clip.audio.volume + p.track.volume;
const louder = ({ clip }: Heard, by: number): Edit => ({ name: 'set_audio', input: { clipIds: [clip.id], volume: Math.min(12, Math.max(-60, half(clip.audio.volume + by))) } });

const silent: Rule = (c) => {
  if (!c.heard.length && !c.uses.some((use) => use.heard)) {
    const loud = PLATFORMS.filter((p) => p.sound === 'on' && c.platforms.includes(p.id)).map(appName);
    const must = c.short && loud.length > 0;
    return [{ id: 'silent', severity: must ? 'problem' : 'tip', area: 'sound', title: 'The video has no sound', detail: must ? `On ${listed(loud)} people have the sound on. Add a voice, music, or both.` : 'Add a voice or music, unless it is meant to be silent.', at: 0 }];
  }
  return subtractRanges([{ start: 0, end: c.end }], c.uses.filter((use) => use.heard).map(({ outer }) => ({ start: outer.start, end: clipEnd(outer) })))
    .filter((r) => c.seconds(r.end - r.start) >= 0.8)
    .map((r) => ({ id: `quiet:${r.start}`, severity: 'tip', area: 'sound', title: 'The sound drops out', at: c.seconds(r.start), detail: `There is no sound at all for ${lasts(c.seconds(r.end - r.start))}. Even a quiet bed of music hides such a hole.` }));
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

/** LUFS of one clip in the mix. Above it, speech and music leave no room for their own peaks. */
const HOT = -7;

const tooHot: Rule = (c) => c.heard.filter((p) => !p.clip.keyframes['audio.volume'] && (p.asset.loudness === undefined ? p.clip.audio.volume + p.track.volume > 10 : levelOf(p) > HOT && p.clip.audio.volume + p.track.volume > 3)).map((p) => ({
  id: `hot:${p.clip.id}`, severity: 'tip', area: 'sound', title: 'A clip is turned up very far', at: c.seconds(p.clip.start), clipIds: [p.clip.id],
  detail: `${quote(p.asset.name)} is so loud in the mix that its peaks are cut off, which sounds harsh.`,
  ...c.fix('Turn it down', [louder(p, p.asset.loudness === undefined ? -(p.clip.audio.volume + p.track.volume) : -14 - levelOf(p))], [p.track]),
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
    const word = words.find((w) => w.start < at && w.end > at);
    if (!word || continues(at, edge === 'in' ? clip.start : clipEnd(clip), edge)) return [];
    const length = word.end - word.start;
    const heard = edge === 'in' ? word.end - at : at - word.start;
    const lost = length - heard;
    if (Math.min(lost, heard) < NICK || lost < length * 0.25) return [];
    // Half a word is worth completing, a snippet is not.
    const by = heard >= length / 2 ? lost + 0.02 : -(heard + 0.02);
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
  const left = c.end - clipEnd(clip);
  const base = { severity: 'tip' as const, area: 'sound' as const, clipIds: [clip.id], at: c.seconds(Math.max(clip.start, clipEnd(clip) - Math.round(c.rate))) };
  if (c.seconds(left) > 1.5 && !clip.audio.fadeOut) {
    const enough = handles(clip, asset, c.seq.fps).tail >= left && !during(track.clips.map((other) => ({ clip: other, track })), clipEnd(clip), c.end).length;
    return [{ ...base, id: 'music-short', title: 'The music stops too early', detail: `The last ${lasts(c.seconds(left))} have no music.${enough ? '' : ' The recording is not long enough. Add another piece, or fade this one out.'}`, ...(enough ? c.fix('Let it play to the end', [{ name: 'trim_clip', input: { clipId: clip.id, end: c.seconds(c.end) } }], [track]) : c.fix('Fade it out', [{ name: 'set_audio', input: { clipIds: [clip.id], fadeOut: 0.8 } }], [track])) }];
  }
  const stops = !clip.audio.fadeOut && !clip.keyframes['audio.volume'] && handles(clip, asset, c.seq.fps).tail > c.rate * 0.4;
  return stops ? [{ ...base, id: 'music-stops', title: 'The music is cut off', detail: 'It stops in the middle of the tune. A short fade sounds finished. Leave it if the video is meant to loop.', ...c.fix('Fade it out', [{ name: 'set_audio', input: { clipIds: [clip.id], fadeOut: 0.8 } }], [track]) }] : [];
};

const standIn: Rule = (c) => {
  const lines = c.heard.filter(({ asset }) => asset.ai?.provider === 'local' && asset.ai.capability === 'voiceover');
  if (!lines.length) return [];
  return [{
    id: 'stand-in-voice', severity: 'problem', area: 'sound', title: 'A stand-in voice is still in the video', at: c.seconds(lines[0]!.clip.start), clipIds: lines.map(({ clip }) => clip.id),
    detail: `${listed(lines.map(({ asset }) => quote(asset.name)))} ${lines.length === 1 ? 'is' : 'are'} read by the computer voice, which is only good for timing the edit. Use a better voice or record it yourself.`,
  }];
};

export const soundRules: Rule[] = [silent, target, musicOverVoice, unevenVoices, tooHot, cutWords, musicEnds, standIn];
