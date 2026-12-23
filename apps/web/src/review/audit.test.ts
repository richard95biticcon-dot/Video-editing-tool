import { describe, expect, it } from 'vitest';
import { auditRecord } from './audit';
import { Film } from './testing';

describe('the record beside an export', () => {
  it('lists what was made with AI, what came from others and what is unknown', () => {
    const film = Film.finished();
    film.run('add_clip', { assetId: 'broll', at: 4, duration: 2, role: 'broll' });
    film.run('add_clip', { assetId: 'still', at: 8, duration: 2, role: 'broll' });
    film.asset('talk', { syntheticPerson: true, ai: { provider: 'heygen', model: 'heygen/avatar-v', capability: 'avatar', prompt: 'A friendly cook', sourceAssetIds: ['still', 'gone'] } });
    film.asset('broll', { rights: { source: 'Pexels', author: 'Kim Lee', license: 'Pexels License', limits: 'Not on TV', expires: '2030-01-01' } });
    const text = auditRecord(film.project, film.seq.id, (id) => (id === 'heygen/avatar-v' ? 'Avatar V' : id), new Date('2026-06-15T12:00:00Z'));
    const part = (title: string) => text.split(`${title}\n`)[1]!.split('\n\n')[0]!;
    expect(part('MADE WITH AI')).toContain('talk.mp4 (video), made with Avatar V, at 0:00');
    expect(part('MADE WITH AI')).toContain('Shows a person who does not exist');
    expect(part('MADE WITH AI')).toContain('Made from: still.png and a file that was deleted');
    expect(part('SENTENCE FOR VIEWERS')).toBe('The person in this video was made with AI, and so was the voice.');
    expect(part('MEDIA FROM OTHERS')).toContain('- broll.mp4 by Kim Lee (Pexels, Pexels License), at 0:04 to 0:06\n  Limits: Not on TV\n  May be used until 2030-01-01');
    expect(part('OWN MEDIA, OR MEDIA WITHOUT A NOTED SOURCE')).toBe('- still.png (picture), at 0:08 to 0:10');
    expect(text).toContain('15 June 2026');
  });

  it('does not call the sounds of the app itself made with AI', () => {
    const film = Film.finished();
    film.asset('music', { name: 'Warm bed', rights: undefined as never, ai: { provider: 'local', model: 'local/music', capability: 'music' } });
    const text = auditRecord(film.project, film.seq.id);
    expect(text).toContain('MADE WITH AI\n- No picture, video or sound');
    expect(text).toMatch(/SOUNDS AND MUSIC OF .+, FREE TO USE\n- Warm bed \(sound\), at 0:00/);
    expect(film.asset('music', { ai: { provider: 'elevenlabs', model: 'elevenlabs/music', capability: 'music' } }).project.assets.music!.ai!.provider).toBe('elevenlabs');
    expect(auditRecord(film.project, film.seq.id)).toContain('MADE WITH AI\n- Warm bed (sound), made with elevenlabs/music');
  });

  it('is plain about an edit without AI', () => {
    const film = Film.finished();
    expect(auditRecord(film.project, film.seq.id)).toContain('- No picture, video or sound');
    expect(auditRecord(film.project, 'nope')).toBe('');
  });
});
