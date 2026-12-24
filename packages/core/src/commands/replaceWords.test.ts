import { describe, expect, it } from 'vitest';
import { changesIn, holdsWork } from '../built';
import { undo } from '../history';
import { findClip } from '../timeline';
import { newsFor } from '../versions';
import { writtenPlaces, type WrittenPlace } from '../written';
import { Editor } from './testing';

/** Two shapes of an ad and a third video, with a price in many places. */
function brisk() {
  const e = new Editor({ transcripts: { ast_voice: { assetId: 'ast_voice', language: 'en', provider: 'test', words: 'A pack is $12.90 today.'.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 })) } } });
  e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 6 });
  e.run('add_clip', { assetId: 'ast_voice', at: 0, to: 4, role: 'voice' });
  e.run('add_text', { text: 'Four cans for *$12.90*', at: 1, duration: 2 });
  e.run('add_caption', { text: 'A pack is $12.90 today.', at: 0, duration: 2 });
  const first = e.seq.id;
  e.run('duplicate_sequence', { sequenceId: first, name: 'Four to five', aspect: '4:5', activate: false });
  e.run('create_sequence', { name: 'Cards', aspect: '9:16', activate: true });
  e.run('add_solid', { color: '#ffffff', at: 0, duration: 4, role: 'main', mode: 'append' });
  e.run('add_card', { template: 'price', at: 0, duration: 3, fields: { now: '$12.90' } });
  e.run('add_text', { text: 'Not $112.90 or $12.905', at: 0, duration: 2 });
  e.run('set_sequence', { posts: { facebook: { title: '$12.90 a pack', text: 'Only $12.90. Yes, $12.90.' } } });
  e.run('set_product', { price: '$12.90', offer: 'A pack for $12.90', benefits: ['No sugar', 'Costs $12.90 a week'] });
  e.run('activate_sequence', { sequenceId: first });
  return { e, first };
}
const all = (e: Editor, find = '$12.90'): WrittenPlace[] => writtenPlaces(e.project, find, e.options.transcripts ?? {});
const brief = (places: readonly WrittenPlace[]): string[] => places.map((p) => `${p.kind}${p.of ? ` ${p.of}` : ''}: ${p.text}${p.count > 1 ? ` (${p.count})` : ''}${p.fixed ? ` ${p.fixed}` : ''}`);

describe('where a wording stands', () => {
  it('is known for the pictures, the voices and everything written beside them', () => {
    const { e, first } = brisk();
    const places = all(e);
    expect(brief(places.filter((p) => p.sequenceId === first))).toEqual(['caption: A pack is $12.90 today.', 'spoken: A pack is $12.90 today. said', 'title: Four cans for *$12.90*']);
    expect(brief(places.filter((p) => p.sequenceId !== first))).toEqual([
      'caption: A pack is $12.90 today.', 'spoken: A pack is $12.90 today. said', 'title: Four cans for *$12.90*', 'graphic: $12.90',
      'post facebook: $12.90 a pack', 'post facebook: Only $12.90. Yes, $12.90. (2)', 'product price: $12.90', 'product offer: A pack for $12.90', 'product benefits: Costs $12.90 a week',
    ]);
    expect(places.find((p) => p.kind === 'title')).toMatchObject({ at: 1, sequenceId: first });
    expect(new Set(places.map((p) => p.id)).size).toBe(places.length);
    expect(all(e, '   ')).toEqual([]);
    expect(all(e, 'a PACK').length).toBeGreaterThan(5);
  });

  it('includes chapters, scripts, hooks and the headlines of moments, but no other markers', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 20 });
    e.run('add_marker', { at: 2, name: 'The Halden pan', kind: 'chapter' });
    e.run('add_marker', { at: 4, name: 'Halden again?', kind: 'note' });
    e.run('add_hooks', { hooks: [{ angleId: null, patternId: null, verbal: 'Halden made this.', onScreen: 'the *Halden* pan', visual: '', shotId: null }] } as never);
    e.run('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 1, end: 9, title: 'One', headline: 'Why Halden closed' }] });
    e.run('set_brand', { name: 'Halden', website: 'halden.example' });
    expect(brief(all(e, 'halden'))).toEqual(['chapter: The Halden pan', 'hook: Halden made this.', 'hook: the *Halden* pan', 'moment One: Why Halden closed', 'brand: Halden', 'brand: halden.example address']);
    e.run('replace_words', { find: 'Halden', replace: 'Holm', everywhere: true });
    expect(e.seq.markers.map((m) => m.name)).toEqual(['The Holm pan', 'Halden again?']);
    expect(e.project.ad.hooks[0]).toMatchObject({ verbal: 'Holm made this.', onScreen: 'the *Holm* pan' });
    expect(e.project.brand).toMatchObject({ name: 'Holm', website: 'halden.example' });
    e.run('replace_words', { find: 'halden.example', replace: 'holm.example', everywhere: true });
    expect(e.project.brand.website).toBe('holm.example');
  });
});

describe('writing it anew', () => {
  it('changes every place in one step, leaves the open timeline open, and says where a voice still says it', () => {
    const { e, first } = brisk();
    const before = e.project;
    const done = e.run('replace_words', { find: '$12.90', replace: '$13.90', everywhere: true });
    expect(done).toMatchObject({ replaced: 11, beside: 6, timelines: [{ name: e.seq.name, replaced: 2 }, { name: 'Four to five', replaced: 2 }, { name: 'Cards', replaced: 1 }] });
    expect(brief(all(e))).toEqual(['spoken: A pack is $12.90 today. said', 'spoken: A pack is $12.90 today. said']);
    expect(all(e, '$13.90')).toHaveLength(10);
    expect(e.track('captions').clips[0]!.caption!.words.map((w) => w.text).join(' ')).toBe('A pack is $13.90 today.');
    expect(e.project.ad.product).toMatchObject({ price: '$13.90', offer: 'A pack for $13.90', benefits: ['No sugar', 'Costs $13.90 a week'] });
    expect(e.lastNotes).toEqual([expect.stringMatching(/^"\$12\.90" is still said in 2 videos/)]);
    expect(e.project.activeSequenceId).toBe(first);
    // Both shapes have it, so neither is behind.
    const shape = Object.values(e.project.sequences).find((s) => s.name === 'Four to five')!;
    expect(newsFor(e.project, shape)).toEqual(newsFor(before, before.sequences[shape.id]!));
    expect(undo(e.project, e.history)!.project.ad.product).toEqual(before.ad.product);
  });

  it('changes only the places that are named', () => {
    const { e } = brisk();
    const [title, price] = [all(e).find((p) => p.kind === 'title')!, all(e).find((p) => p.of === 'price')!];
    expect(e.run('replace_words', { find: '$12.90', replace: '$13.90', everywhere: true, only: [title.id, price.id] })).toMatchObject({ replaced: 2, timelines: [{ replaced: 1 }], beside: 1 });
    expect(all(e)).toHaveLength(10);
    expect(e.track('overlay').clips[0]!.text!.text).toBe('Four cans for *$13.90*');
  });

  it('leaves locked tracks alone, and refuses when nothing can be written', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 6 });
    e.run('add_text', { text: 'Only $5', at: 1, duration: 2 });
    e.run('set_track', { trackId: e.track('overlay').id, locked: true });
    expect(brief(all(e, '$5'))).toEqual(['title: Only $5 locked']);
    expect(() => e.run('replace_words', { find: '$5', replace: '$6', everywhere: true })).toThrow('stands only where this cannot change it');
    expect(() => e.run('replace_words', { find: '$7', replace: '$6', everywhere: true })).toThrow('is not written anywhere');
  });

  it('says where a track kept it from writing, for the AI also where somebody works by hand', () => {
    const e = new Editor();
    const first = e.seq.id;
    e.run('add_text', { text: 'Halden for $5', at: 0, duration: 3 });
    for (const [name, lock] of [['Second', { locked: true }], ['Third', { aiLocked: true }]] as const) {
      e.run('create_sequence', { name, aspect: '9:16', activate: true });
      e.run('add_text', { text: 'Only $5', at: 0, duration: 3 });
      e.run('set_track', { trackId: e.track('overlay').id, ...lock });
    }
    e.run('activate_sequence', { sequenceId: first });
    const before = e.project;
    expect(e.run('replace_words', { find: '$5', replace: '$6', everywhere: true })).toMatchObject({ replaced: 2 });
    expect(e.lastNotes).toEqual(['"$5" still stands in "Second", on a track that is locked.']);
    e.project = before;
    expect(e.run('replace_words', { find: '$5', replace: '$6', everywhere: true }, { actor: 'ai' })).toMatchObject({ replaced: 1, timelines: [{ sequenceId: first }] });
    expect(e.lastNotes).toEqual(['"$5" still stands in 2 videos, on a track that is locked or protected from AI edits.']);
    expect(() => e.run('replace_words', { find: '$5', replace: '$7', everywhere: true }, { actor: 'ai' })).toThrow('stands only where this cannot change it');
  });

  it('takes a cover, an angle and what a table filled in along, and a rule of the brand only for a person', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 6 });
    e.run('set_cover', { at: 2, title: 'Only *$5*' });
    e.run('add_angles', { angles: [{ title: 'Cheaper than a coffee', premise: 'At $5 it is.' }] });
    e.run('set_brand', { website: 'five.example' });
    e.run('set_learned', { learned: [{ id: 'l1', text: 'Every ad must show "Now only $5"', at: 1 }] });
    e.run('add_text', { text: 'Now {Price}', at: 0, duration: 2 });
    const { sequences: [copy] } = e.run<{ sequences: [{ sequenceId: string }] }>('fill_table', { rows: [{ Price: '$5' }] });
    expect(brief(all(e, '$5'))).toEqual(['title: Now $5', 'cover: Only *$5*', 'cover: Only *$5*', 'angle Cheaper than a coffee: At $5 it is.', 'rule: Every ad must show "Now only $5"']);
    const before = e.project;
    expect(e.run('replace_words', { find: '$5', replace: '$6', everywhere: true }, { actor: 'ai' })).toMatchObject({ replaced: 4 });
    expect(e.project.brand.learned![0]!.text).toContain('$5');
    e.project = before;
    e.run('replace_words', { find: '$5', replace: '$6', everywhere: true });
    expect(e.project.brand.learned![0]!.text).toBe('Every ad must show "Now only $6"');
    expect(e.seq.cover!.title!.text.text).toBe('Only *$6*');
    // Updated from its original, it says the new price again.
    expect(e.project.sequences[copy.sequenceId]!.row).toEqual({ Price: '$6' });
    e.run('update_versions', { from: e.seq.id, to: [copy.sequenceId], part: 'all', anyway: true });
    expect(brief(all(e, '$6')).filter((line) => line.startsWith('title'))).toEqual(['title: Now $6']);
  });

  it('corrects a name that was misheard in the transcripts as well', () => {
    const { e } = brisk();
    const spoken = () => brief(writtenPlaces(e.project, 'pack', e.options.transcripts!)).filter((line) => line.startsWith('spoken'));
    expect(spoken()).toHaveLength(2);
    const done = e.run('replace_words', { find: 'pack', replace: 'Pac', everywhere: true, remember: true });
    expect(done).toMatchObject({ beside: expect.any(Number) });
    expect(spoken()).toEqual([]);
    expect(e.lastNotes).toEqual([]);
    expect(e.project.brand.spellings).toEqual([{ heard: 'pack', write: 'Pac' }]);

    // Also when it stands nowhere else.
    const heard = new Editor({ transcripts: e.options.transcripts! });
    heard.run('add_clip', { assetId: 'ast_wide', at: 0, to: 6 });
    expect(heard.run('replace_words', { find: 'pack', replace: 'Pac', everywhere: true, remember: true })).toEqual({ replaced: 0, timelines: [] });
    expect(heard.project.brand.spellings).toHaveLength(1);
  });

  it('does not touch what is written like that already', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 6 });
    e.run('add_text', { text: 'The Halden Pro', at: 0, duration: 2 });
    e.run('add_text', { text: 'My Halden', at: 3, duration: 2 });
    e.run('set_product', { name: 'Halden Pro', offer: 'Two Halden pans' });
    expect(brief(writtenPlaces(e.project, 'Halden', {}, 'Halden Pro'))).toEqual(['title: My Halden', 'product offer: Two Halden pans']);
    expect(e.run('replace_words', { find: 'Halden', replace: 'Halden Pro', everywhere: true })).toMatchObject({ replaced: 2 });
    expect(e.track('overlay').clips.map((c) => c.text!.text)).toEqual(['The Halden Pro', 'My Halden Pro']);
    expect(() => e.run('replace_words', { find: 'Halden', replace: 'Halden Pro', everywhere: true })).toThrow('"Halden Pro" is written everywhere already.');
  });

  it('takes away what says nothing any more', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 6 });
    e.run('add_text', { text: 'Ends *Sunday*', at: 0, duration: 2 });
    e.run('add_text', { text: 'New look. Ends Sunday', at: 3, duration: 2 });
    e.run('add_caption', { text: 'ends Sunday', at: 1, duration: 1 });
    e.run('set_cover', { at: 2, title: 'Ends Sunday' });
    e.run('set_product', { name: 'Serum', offer: 'Ends Sunday', benefits: ['No sugar', 'Ends Sunday'] });
    expect(e.run('replace_words', { find: 'ends sunday', replace: '', everywhere: true })).toMatchObject({ replaced: 6 });
    expect(e.track('overlay').clips.map((c) => c.text!.text)).toEqual(['New look.']);
    expect(e.track('captions').clips).toEqual([]);
    expect(e.seq.cover).toBeDefined();
    expect(e.seq.cover!.title).toBeUndefined();
    expect(e.project.ad.product).toMatchObject({ offer: '', benefits: ['No sugar'] });
  });

  it('leaves no black where a card with nothing else on it stood between two shots', () => {
    for (const closed of [false, true]) {
      const e = new Editor();
      e.run('keep_closed_up', { on: closed });
      e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 4 });
      e.run('add_text', { text: 'Sale', at: 4, duration: 3, trackId: e.track('main').id });
      e.run('add_clip', { assetId: 'ast_wide', at: 7, from: 10, to: 14 });
      const over = e.run<{ clipId: string }>('add_text', { text: 'Sale', at: 8, duration: 2 }).clipId;
      const after = e.run<{ clipId: string }>('add_text', { text: 'Only today', at: 8.5, duration: 1 }).clipId;
      const row = () => e.layout('main').map(([start, end]) => [start, end]);
      const before = row();
      expect(before).toHaveLength(3);
      e.run('replace_words', { find: 'sale', replace: '', everywhere: true });
      expect(row(), String(closed)).toEqual([[0, 120], [120, 240]]);
      expect(e.lastNotes).toEqual(['2 titles said nothing else and are gone.']);
      expect(findClip(e.seq, over)).toBeNull();
      expect(e.clip(after).start).toBe(165);
    }
  });

  it('takes the voice off a line that has other words, and leaves an ad up to date that got them from the plan', () => {
    const e = new Editor();
    e.run('set_product', { name: 'Serum', price: '$12.90', offer: 'Two for $12.90', imageAssetIds: ['ast_still'] });
    const { scriptId, beats } = e.run<{ scriptId: string; beats: { id: string }[] }>('add_script', { title: 'One', beats: [
      { role: 'hook', vo: 'Stop.', overlay: 'Dull skin?', seconds: 2, assetId: 'ast_tall' }, { role: 'offer', vo: 'It is $12.90 today.', overlay: 'Only $12.90', seconds: 4, assetId: 'ast_tall' }, { role: 'cta', overlay: '$12.90 until Sunday', seconds: 3 },
    ] });
    e.run('set_beat', { scriptId, beatId: beats[1]!.id, voAssetId: 'ast_voice' });
    const [{ sequenceId }] = e.run<{ sequences: [{ sequenceId: string }] }>('build_ads', { scriptIds: [scriptId] }).sequences;
    const [ad, changes] = [() => e.project.sequences[sequenceId]!, () => changesIn(e.project, e.project.sequences[sequenceId]!)];
    expect(changes()).toEqual([]);
    const before = e.project;

    e.run('replace_words', { find: '$12.90', replace: '$13.90', everywhere: true });
    expect(e.project.ad.scripts[0]!.beats[1]).toMatchObject({ vo: 'It is $13.90 today.', overlay: 'Only $13.90', voAssetId: null });
    expect(e.lastNotes).toContain('One line of the plan has no voice now: what was recorded says the old words.');
    expect(ad().tracks.flatMap((t) => t.clips.flatMap((c) => c.text?.text ?? []))).toEqual(expect.arrayContaining(['Only $13.90']));
    expect(holdsWork(ad(), 'plan')).toBe(false);
    // Only the voice is still to be made, and what is written there is there already.
    expect(changes()).toEqual(['script', 'voices']);

    e.project = before;
    const [title] = all(e).filter((p) => p.kind === 'title');
    e.run('replace_words', { find: '$12.90', replace: '$13.90', everywhere: true, only: [title!.id] });
    expect(holdsWork(ad(), 'plan')).toBe(true);
  });

  it('finds the words of a small scene once, also when it was cut in two', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', at: 0, to: 12 });
    const { clipId } = e.run<{ clipId: string }>('add_ready_scene', { scene: 'quote', at: 2, words: { Quote: 'My halden is still sharp', 'Who said it': 'Tomas' } });
    e.run('split_clip', { at: 3, clipIds: [clipId], alone: true });
    expect(brief(all(e, 'Halden'))).toEqual(['graphic: My halden is still sharp']);
    expect(e.run('replace_words', { find: 'halden', replace: 'Halden Pro', everywhere: true })).toMatchObject({ replaced: 1 });
    expect(brief(all(e, 'Halden'))).toEqual(['graphic: My Halden Pro is still sharp']);
  });
});
