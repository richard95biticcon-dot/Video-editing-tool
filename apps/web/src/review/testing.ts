/** A short, finished ad without a fault, for tests that break it in one place. */
import { makeAsset, makeProject, runCommand, type Asset, type CommandInput, type CommandName, type Project, type ProjectKind, type Sequence, type Transcripts } from '@cutroom/core';
import type { Edit } from '../state/project';
import { reviewSequence } from './check';
import { ruleOf, type Finding } from './finding';

const SCRIPT = 'My pan used to burn every single egg. Then a friend lent me this one for a week. It weighs half as much and heats up in a minute. Nothing sticks to it any more. Go to halden.com and have a look for yourself.';

export const speech = (text: string, from = 0, step = 0.4) => text.split(' ').map((word, i) => ({ text: word, start: from + i * step, end: from + i * step + step * 0.85, confidence: 0.95 }));

const file = (id: string, kind: Asset['kind'], fields: Partial<Asset> = {}): Asset =>
  makeAsset({ id, kind, name: `${id}.${kind === 'audio' ? 'mp3' : kind === 'image' ? 'png' : 'mp4'}`, width: kind === 'audio' ? 0 : 1080, height: kind === 'audio' ? 0 : 1920, fps: kind === 'video' ? 30 : 0, duration: kind === 'image' ? 0 : 60, hasAudio: kind !== 'image', mime: '', files: { original: 'x', audio: 'x' }, ...fields });

export class Film {
  project: Project;
  transcripts: Transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words: speech(SCRIPT, 1) } };

  constructor(kind: ProjectKind = 'ad') {
    this.project = makeProject('Test', kind);
    this.run('add_assets', {
      assets: [
        file('talk', 'video', { role: 'talking-head', loudness: -16, hasTranscript: true }),
        file('broll', 'video', { role: 'broll', duration: 12 }),
        file('music', 'audio', { role: 'music', loudness: -14, rights: { source: 'Our own library' } }),
        file('still', 'image', { role: 'product', width: 2000, height: 3000 }),
        file('logo', 'image', { role: 'logo', width: 800, height: 800, hasAlpha: true }),
      ],
    });
  }

  /** The finished ad: a talking head with punch-ins, a headline, captions, quiet music and a call to action. */
  static finished(kind: ProjectKind = 'ad'): Film {
    const film = new Film(kind);
    const length = film.transcripts.talk!.words.at(-1)!.end - 0.9;
    film.run('add_clip', { assetId: 'talk', at: 0, from: 0.95, duration: length });
    film.run('punch_ins', { splitSentences: true });
    film.run('add_text', { text: 'My eggs kept *burning*', at: 0, duration: 3, preset: 'headline' });
    film.run('add_captions', { preset: 'punch' });
    film.run('add_clip', { assetId: 'music', at: 0, duration: length, role: 'music', volume: -10 });
    film.run('set_audio', { clipIds: film.track('music').clips.map((c) => c.id), fadeOut: 0.8 });
    film.run('add_text', { text: 'Shop now', at: length - 3, duration: 3, y: -0.1, preset: 'button', beat: 'cta' });
    return film;
  }

  get seq(): Sequence {
    return this.project.sequences[this.project.activeSequenceId]!;
  }

  track(role: string) {
    return this.seq.tracks.find((t) => t.role === role)!;
  }

  run<N extends CommandName>(name: N, input: CommandInput<N>): Record<string, unknown> {
    const result = runCommand(this.project, name, input, { actor: 'human', transcripts: this.transcripts });
    this.project = result.project;
    return result.output as Record<string, unknown>;
  }

  asset(id: string, fields: Partial<Asset>): this {
    this.project = { ...this.project, assets: { ...this.project.assets, [id]: { ...this.project.assets[id]!, ...fields } } };
    return this;
  }

  /** A file as it is before anybody has listened to what is said in it. */
  unheard(id: string): this {
    const { hasTranscript: _hasTranscript, ...asset } = this.project.assets[id]!;
    this.project = { ...this.project, assets: { ...this.project.assets, [id]: asset } };
    return this;
  }

  check(sequenceId = this.project.activeSequenceId, now?: number): Finding[] {
    return reviewSequence(this.project, sequenceId, this.transcripts, now);
  }

  found(rule: string): Finding[] {
    return this.check().filter((f) => ruleOf(f) === rule);
  }

  /** Presses the button of the first finding of a rule, and says what the rule finds afterwards. */
  fix(rule: string): Finding[] {
    const finding = this.found(rule)[0];
    if (!finding?.fix) throw new Error(`"${rule}" offers no fix: ${JSON.stringify(finding ?? this.check().map((f) => f.id))}`);
    for (const { name, input } of finding.fix.edits as Edit[]) this.run(name, input as never);
    return this.found(rule);
  }
}
