import { it } from 'vitest';
import { Film } from './testing';
it('speed', () => {
  const film = new Film('clip');
  const words = Array.from({ length: 6000 }, (_, i) => ({ text: i % 12 === 11 ? 'pan.' : 'word', start: i * 0.4, end: i * 0.4 + 0.3, confidence: 0.9 }));
  film.asset('talk', { duration: 2400 });
  film.transcripts = { talk: { assetId: 'talk', language: 'en', provider: 'test', words } };
  film.run('add_clip', { assetId: 'talk', at: 0, from: 0, to: 2400 });
  film.run('punch_ins', { splitSentences: true });
  film.run('add_captions', {});
  for (let i = 0; i < 4; i++) { const t = performance.now(); const n = film.check().length; console.log('check', Math.round(performance.now() - t), 'ms', n, 'findings,', film.seq.tracks.map((x) => x.clips.length).join('/')); }
});
