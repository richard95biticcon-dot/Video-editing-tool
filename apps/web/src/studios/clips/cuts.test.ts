import { makeAsset, makeProject, runCommand, type ClipCandidate, type CommandInput, type CommandName, type Project, type Transcript } from '@cutroom/core';
import { describe, expect, it, vi } from 'vitest';
import { cutNow, endOf, goneOf, playedOf, secondOf, secondsIn, secondsToRead, shotAt, usedBy } from './cuts';
import { isBare, madeClips } from './made';

vi.mock('../../state/project', () => ({}));

const file = { status: 'ready' as const, duration: 200, hasAudio: true };
const film = { ...file, kind: 'video' as const, width: 1920, height: 1080, hasVideo: true };
const words = Array.from({ length: 400 }, (_, i) => ({ text: i % 8 === 7 ? `word${i}.` : `word${i}`, start: i * 0.5, end: i * 0.5 + 0.42 }));
const transcripts = { zoom: { assetId: 'zoom', language: 'en', provider: 'test', words } satisfies Transcript };
const edit = <N extends CommandName>(project: Project, name: N, input: CommandInput<N>): Project => runCommand(project, name, input, { transcripts }).project;
const moment = (start: number, end: number, opening: ClipCandidate['opening'] = null) => ({ assetId: 'zoom', start, end, opening }) as ClipCandidate;

/** Two cameras over a recorder: Tom until second 40, then Ruth, whose camera began ten seconds later. What was said from 60 to 70 is gone, and what lies between 100 and 100.6. */
function episode(): Project {
  let p = edit(makeProject('Show', 'clip'), 'add_assets', { assets: [makeAsset({ ...file, id: 'zoom', kind: 'audio', name: 'Zoom.wav' }), makeAsset({ ...film, id: 'tom', name: 'Tom.mp4' }), makeAsset({ ...film, id: 'ruth', name: 'Ruth.mp4' })] });
  p = edit(p, 'add_clip', { assetId: 'tom', at: 0, from: 0, to: 40, volume: -60 });
  p = edit(p, 'add_clip', { assetId: 'ruth', at: 40, from: 30, to: 150, volume: -60 });
  p = edit(p, 'add_clip', { assetId: 'zoom', role: 'voice', at: 0, from: 0, to: 160 });
  return edit(edit(p, 'delete_ranges', { ranges: [{ start: 100, end: 100.6 }] }), 'delete_ranges', { ranges: [{ start: 60, end: 70 }] });
}
const seconds = (ranges: { start: number; end: number }[]) => ranges.map((r) => [Math.round(r.start * 10) / 10, Math.round(r.end * 10) / 10]);

describe('a finished cut in the studio', () => {
  const project = episode();
  const cut = cutNow(project)!;

  it('shows the camera that is on while the recorder plays', () => {
    expect(cut.assetId).toBe('zoom');
    expect([20, 50, 65, 80].map((at) => {
      const shot = shotAt(cut.shots, at);
      return shot && [shot.assetId, Math.round(secondOf(shot, at) * 10) / 10];
    })).toEqual([['tom', 20], ['ruth', 40], undefined, ['ruth', 70]]);
    expect(Math.round(secondsToRead(project.assets.zoom!, cut))).toBe(149);
    expect(cutNow(project)).toBe(cut);
  });

  it('plays a moment without what was cut out, and over what is too short to jump', () => {
    expect(seconds(playedOf(moment(50, 80), cut))).toEqual([[50, 60], [70, 80]]);
    expect(seconds(playedOf(moment(90, 110, { start: 72, end: 75 }), cut))).toEqual([[72, 75], [90, 110]]);
    expect([goneOf(moment(90, 110), cut), Math.round(goneOf(moment(50, 80), cut)!.seconds)]).toEqual([null, 10]);
    // Of one that is mostly gone, the recording is heard, because that is what its clip will show.
    expect([seconds(playedOf(moment(60, 72), cut)), goneOf(moment(60, 72), cut)!.mostly]).toEqual([[[60, 72]], true]);
  });

  it('knows which films and sounds a clip needs', () => {
    const { films, sounds, bare } = usedBy(project, [moment(30, 50), moment(80, 90)]);
    expect([films.map((f) => f.assetId), sounds, bare]).toEqual([['tom', 'ruth'], ['zoom'], 0]);
    expect(usedBy(project, [moment(60, 71), moment(80, 90)]).bare).toBe(1);
    expect(usedBy({ ...project, clip: { ...project.clip, fromCut: null } }, [moment(30, 50)])).toEqual({ films: [], sounds: ['zoom'], bare: 1 });
  });

  it('puts copies with the clip, whose own picture is not the one that the style gives to sound', () => {
    let p = edit(project, 'add_candidates', { assetId: 'zoom', candidates: [{ ...moment(80, 96), title: 'One', hookLine: 'L', headline: '', why: '', score: 1, scores: {}, warnings: [] }], replace: false });
    p = edit(p, 'build_clips', {});
    const [first] = p.clip.candidates;
    p = edit(p, 'duplicate_sequence', { sequenceId: first!.sequenceId!, name: 'Square', aspect: '1:1' });
    const [made] = madeClips(p);
    expect([made!.versions.map((v) => v.name), isBare(p, made!)]).toEqual([['Square'], false]);
  });
});

it('finds the last seconds of what is played', () => {
  const ranges = [{ start: 0, end: 3 }, { start: 10, end: 12 }, { start: 20, end: 21 }];
  expect(endOf(ranges, 4)).toEqual([{ start: 2, end: 3 }, { start: 10, end: 12 }, { start: 20, end: 21 }]);
  expect([endOf(ranges, 1), secondsIn(endOf(ranges, 99))]).toEqual([[{ start: 20, end: 21 }], 6]);
});
