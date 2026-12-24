import { describe, expect, it } from 'vitest';
import { describeClip } from '../describe';
import { redo, undo } from '../history';
import type { Asset, SpokenLevel } from '../types';
import type { CommandInput } from './index';
import { Editor } from './testing';

type Levels = CommandInput<'balance_mix'>['levels'];

describe('balance_mix', () => {
  /** Two recordings of voices, music under them, and an effect, as they come out of a rough cut. */
  function rough() {
    const e = new Editor();
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets['ast_wide']!, voiced: 0.9 } } };
    const loud = e.run('add_clip', { assetId: 'ast_wide', to: 6 }).clipId;
    const loudToo = e.run('add_clip', { assetId: 'ast_wide', from: 20, to: 24 }).clipId;
    const quiet = e.run('add_clip', { assetId: 'ast_voice', at: 11, role: 'voice' }).clipId;
    const music = e.run('add_clip', { assetId: 'ast_music', at: 0, role: 'music' }).clipId;
    const whoosh = e.run('add_clip', { assetId: 'ast_tall', at: 5, to: 1, role: 'sfx' }).clipId;
    e.project = { ...e.project, assets: { ...e.project.assets, ast_tall: { ...e.project.assets['ast_tall']!, role: 'sfx' } } };
    const levels: Levels = [
      { clipIds: [loud, loudToo], loudness: -12, loudest: -8 },
      { clipIds: [quiet], loudness: -27.3, loudest: -22 },
      { clipIds: [music], loudness: -10, loudest: -7 },
      { clipIds: [whoosh], loudness: -9, loudest: -6 },
    ];
    const volume = (id: string) => e.clip(id).audio.volume;
    return { e, levels, volume, loud, loudToo, quiet, music, whoosh };
  }

  it('makes voices equally loud, piece by piece of a recording alike', () => {
    const { e, levels, volume, loud, loudToo, quiet } = rough();
    e.run('balance_mix', { levels });
    expect(volume(loud)).toBeCloseTo(-4, 5);
    expect(volume(loudToo)).toBe(volume(loud));
    expect(-27.3 + volume(quiet)).toBeCloseTo(-16, 5);
  });

  it('brings the others down to a voice that cannot be turned up far enough', () => {
    const { e, levels, volume, loud, quiet, music } = rough();
    levels[1]!.loudness = -32;
    e.run('balance_mix', { levels });
    expect([volume(loud), volume(quiet)]).toEqual([-8, 12]);
    // -20 for the voices, and the music six below.
    expect(-10 + volume(music)).toBeCloseTo(-26, 5);
    levels[1]!.loudness = -52;
    e.run('balance_mix', { levels });
    expect(e.lastNotes.join(' ')).toContain('"voice.mp3" is so quiet that it could not be raised enough.');
  });

  describe('with a shot in which only wind is heard', () => {
    /** Four quiet seconds in front of the first voice. */
    function windy(more: Partial<Asset>) {
      const film = rough();
      const { e } = film;
      e.project = { ...e.project, assets: { ...e.project.assets, hill: { ...e.project.assets['ast_wide']!, id: 'hill', name: 'hill.mp4', voiced: undefined, ...more } as Asset } };
      const wind = e.run('add_clip', { assetId: 'hill', at: 0, to: 4, mode: 'insert' }).clipId;
      const balance = (loudness: number) => e.run<{ effects: { clipId: string }[] }>('balance_mix', { levels: [...film.levels, { clipIds: [wind], loudness, loudest: loudness + 3 }] });
      return { ...film, wind, balance };
    }

    it('it stays as quiet as it is, and the voices as loud as they were to be', () => {
      const { e, volume, wind, loud, quiet, balance } = windy({ voiced: 0 });
      balance(-46);
      expect(volume(wind)).toBe(0);
      expect(-12 + volume(loud)).toBeCloseTo(-16, 5);
      expect(-27.3 + volume(quiet)).toBeCloseTo(-16, 5);
      expect(e.lastNotes.join(' ')).not.toContain('hill.mp4');
      // Howling is turned down like any other noise.
      expect(balance(-9).effects.map((c) => c.clipId)).toContain(wind);
      expect(-6 + volume(wind)).toBeCloseTo(-17, 5);
    });

    it('that nobody has listened to, the same, and it says why', () => {
      const { e, volume, wind, loud, balance } = windy({});
      balance(-46);
      expect([volume(wind), volume(loud)]).toEqual([0, -4]);
      expect(e.lastNotes[1]).toContain('"hill.mp4" was not turned up, because nobody knows yet whether somebody speaks in it. If somebody does, choose that in the library under "What it is", then balance once more.');
      expect(e.clip(wind).audio.balanced).toBeDefined();
      balance(-9);
      expect(-9 + volume(wind)).toBeCloseTo(-16, 5);
      e.run('set_asset', { assetIds: ['hill'], role: 'talking-head' });
      e.run('set_audio', { clipIds: [wind], volume: 0 });
      balance(-22);
      expect(volume(wind)).toBeCloseTo(6, 5);
    });

    it('is one of the voices when nobody knows of any other', () => {
      const e = new Editor();
      const { clipId } = e.run('add_clip', { assetId: 'ast_wide', to: 6 });
      e.run('balance_mix', { levels: [{ clipIds: [clipId], loudness: -25, loudest: -20 }] });
      expect(e.clip(clipId).audio.volume).toBeCloseTo(9, 5);
    });
  });

  it('counts the level of the track, and leaves it as it is', () => {
    const { e, levels, volume, quiet } = rough();
    e.run('set_track', { trackId: e.track('voice').id, volume: 5 });
    e.run('balance_mix', { levels });
    expect(-27.3 + volume(quiet) + 5).toBeCloseTo(-16, 5);
    expect(e.track('voice').volume).toBe(5);
  });

  it('puts music 18 dB or more under speech, and makes it make way', () => {
    for (const amount of [3, 8, 14, 20]) {
      const { e, levels, volume, music } = rough();
      e.run('set_track', { trackId: e.track('music').id, duck: { enabled: amount !== 14, amount } });
      e.run('balance_mix', { levels });
      const { duck } = e.track('music');
      expect(duck.enabled).toBe(true);
      const [alone, under] = [-10 + volume(music), -10 + volume(music) - duck.amount];
      expect(under).toBeLessThanOrEqual(-16 - 18);
      expect(alone).toBeGreaterThanOrEqual(-16 - 12);
      expect(alone).toBeLessThanOrEqual(-16 - 6);
    }
  });

  it('turns an effect down only when it is louder than a voice', () => {
    const { e, levels, volume, whoosh } = rough();
    e.run('balance_mix', { levels });
    expect(-6 + volume(whoosh)).toBeCloseTo(-17, 5);
    e.run('set_audio', { clipIds: [whoosh], volume: -25 });
    e.run('balance_mix', { levels });
    expect(volume(whoosh)).toBe(-25);
  });

  it('puts sound that goes on under a voice further down than an accent', () => {
    const { e, volume } = rough();
    const street = e.run('add_clip', { assetId: 'ast_tall', at: 0, to: 6, role: 'broll' }).clipId;
    const levels = e.seq.tracks.flatMap((t) => t.clips).map((c) => ({ clipIds: [c.id], loudness: -16, loudest: -16 }));
    e.run('balance_mix', { levels });
    expect(-16 + volume(street)).toBeCloseTo(-34, 5);
  });

  it('keeps the shape of an animated level', () => {
    const { e, levels, loud } = rough();
    e.run('set_keyframes', { clipId: loud, path: 'audio.volume', keys: [{ t: 0, v: -12 }, { t: 2, v: 0 }, { t: 4, v: -3 }] });
    e.run('balance_mix', { levels });
    expect(e.clip(loud).keyframes['audio.volume']!.map((k) => k.v)).toEqual([-16, -4, -7]);
  });

  it('says what it changed, does nothing the second time, and is one step to take back', () => {
    const { e, levels } = rough();
    const before = JSON.stringify(e.seq);
    e.run('balance_mix', { levels });
    expect(e.lastNotes[0]).toBe('The sound is balanced.');
    expect(e.lastNotes[1]).toContain('"voice.mp3" 11.3 dB louder');
    expect(e.lastNotes[1]).toContain('"wide.mp4" 4 dB quieter');
    expect(e.lastNotes[1]).toContain('Music: "music.mp3" 12 dB quieter.');
    const after = JSON.stringify(e.seq);
    expect(e.run<{ changed: string[] }>('balance_mix', { levels }).changed).toEqual([]);
    expect(e.lastNotes).toEqual(['The sound was balanced already. Nothing had to change.']);
    expect(JSON.stringify(e.seq) === after).toBe(true);
    const back = undo(e.project, e.history)!;
    expect(JSON.stringify(back.project.sequences[e.seq.id]) === before).toBe(true);
    expect(JSON.stringify(redo(back.project, back.history)!.project.sequences[e.seq.id]) === after).toBe(true);
  });

  describe('passages of a recording', () => {
    /** The first recording is loud from second 3 to 5 and quiet from 21 to 22, both of them in its two clips. The other one is even. */
    function uneven() {
      const film = rough();
      const { e } = film;
      const passages: SpokenLevel[] = [{ from: 0, to: 2.9, by: 0 }, { from: 3, to: 5, by: -5.2 }, { from: 5.1, to: 20.9, by: 0 }, { from: 21, to: 22, by: 3 }, { from: 22.1, to: 40, by: 0 }, { from: 40.1, to: 41, by: -8 }];
      e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets['ast_wide']!, levels: passages }, ast_voice: { ...e.project.assets['ast_voice']!, levels: [] } } };
      return { ...film, levels: film.levels.map((level, i) => (i < 2 ? { ...level, even: !i } : level)) };
    }

    it('come out equally loud, and it says how many of them stood out where they are heard', () => {
      const { e, levels, volume, loud, loudToo, quiet } = uneven();
      const { evened } = e.run<{ evened: string[] }>('balance_mix', { levels });
      expect(evened).toEqual([loud, loudToo]);
      expect([loud, loudToo, quiet].map((id) => e.clip(id).audio.even)).toEqual([true, true, undefined]);
      expect(volume(loud)).toBeCloseTo(-4, 5);
      expect(e.lastNotes[1]).toMatch(/^Evened out 2 passages in "wide.mp4" that were up to 5.2 dB louder or quieter than the rest\. Voices are equally loud now/);
      const after = JSON.stringify(e.seq);
      expect(e.run<{ evened: string[] }>('balance_mix', { levels }).evened).toEqual([]);
      expect(e.lastNotes).toEqual(['The sound was balanced already. Nothing had to change.']);
      expect(JSON.stringify(e.seq)).toBe(after);
    });

    it('a single one', () => {
      const { e, levels, loudToo } = uneven();
      e.run('delete_clips', { clipIds: [loudToo] });
      e.run('balance_mix', { levels });
      expect(e.lastNotes[1]).toMatch(/^Evened out a passage in "wide.mp4" that was 5.2 dB louder than the rest\./);
    });

    it('are not known for a voice that nobody has listened to, and it says so when that one speaks for long', () => {
      const { e, levels } = rough();
      e.run('balance_mix', { levels });
      expect(e.lastNotes.join(' ')).not.toContain('passages');
      levels[0]!.clipIds.push(e.run('add_clip', { assetId: 'ast_wide', from: 30, to: 40 }).clipId);
      e.run('balance_mix', { levels });
      expect(e.lastNotes.at(-1)).toBe('Loud and quiet passages in "wide.mp4" stay, because nobody knows yet what is said in it. Choose "Get the words" in the Script panel, then balance once more.');
      e.run('balance_mix', { levels }, { actor: 'ai' });
      expect(e.lastNotes.at(-1)).toContain('Call transcribe for it');
    });

    it('stay as they are on a locked track', () => {
      const { e, levels, loud } = uneven();
      e.run('set_track', { trackId: e.track('main').id, locked: true });
      e.run('balance_mix', { levels });
      expect(e.clip(loud).audio).not.toHaveProperty('even');
      expect(e.clip(loud).audio).not.toHaveProperty('balanced');
    });

    it('are even in a clip from the Clips studio without anybody asking for it', () => {
      const e = new Editor({});
      e.run('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 4, end: 24, title: 'Eleven pounds' }] });
      e.run('build_clips', { candidateIds: [e.project.clip.candidates[0]!.id] });
      expect(e.track('main').clips.map((c) => c.audio.even)).toEqual([true]);
    });

    it('are set by hand too, which says when nothing comes of it', () => {
      const { e, loud, quiet, music } = uneven();
      e.run('set_audio', { clipIds: [loud], even: true });
      expect([e.clip(loud).audio.even, e.lastNotes]).toEqual([true, []]);
      expect(describeClip(e.clip(loud), 30).audio).toMatchObject({ even: true });
      e.run('set_audio', { clipIds: [loud], even: false });
      expect(e.clip(loud).audio).not.toHaveProperty('even');
      e.run('set_audio', { clipIds: [quiet], even: true });
      expect(e.lastNotes).toEqual(['All passages in it are equally loud already, so nothing changes.']);
      e.run('set_audio', { clipIds: [music], even: true });
      expect(e.lastNotes[0]).toBe('Nobody knows yet what is said in "music.mp3", so its passages stay as they were recorded. Choose "Get the words" in the Script panel first.');
      e.run('set_audio', { clipIds: [music], even: true }, { actor: 'ai' });
      expect(e.lastNotes[0]).toContain('Call transcribe for it first.');
    });
  });

  describe('what comes into a finished mix', () => {
    /** The rough cut, how loud its files are, and two more: a film 9 dB quieter than the first one, and a song 6 dB quieter. */
    function mixed() {
      const film = rough();
      const { e } = film;
      const loudness: Record<string, number> = { ast_wide: -12, ast_voice: -27.3, ast_music: -10, ast_tall: -22 };
      const assets = Object.fromEntries(Object.entries(e.project.assets).map(([id, a]) => [id, { ...a, ...(loudness[id] !== undefined && { loudness: loudness[id] }) }]));
      e.project = { ...e.project, assets: { ...assets, ast_quiet: { ...assets['ast_wide']!, id: 'ast_quiet', name: 'second.mp4', loudness: -21 }, ast_song: { ...assets['ast_music']!, id: 'ast_song', name: 'song.mp3', loudness: -16 } } };
      return { ...film, before: () => e.run('balance_mix', { levels: film.levels }) };
    }

    it('is a voice as loud as the others, and says so', () => {
      const { e, volume, before } = mixed();
      const early = e.run('add_clip', { assetId: 'ast_quiet', to: 4 }).clipId;
      expect(volume(early)).toBe(0);
      expect(e.lastNotes).toEqual([]);
      before();
      const late = e.run('add_clip', { assetId: 'ast_quiet', from: 10, to: 14 }).clipId;
      expect(volume(late)).toBeCloseTo(5, 5);
      expect(e.lastNotes).toEqual(['Turned up by 5 dB, so that it is as loud as the other voices.']);
      expect(e.clip(late).audio.balanced).toEqual({ assetId: 'ast_quiet', volume: 5 });
      // Whoever names a volume gets that.
      expect(volume(e.run('add_clip', { assetId: 'ast_quiet', from: 20, to: 24, volume: -3 }).clipId)).toBe(-3);
    });

    it('is more of a recording set like the rest of it', () => {
      const { e, volume, loud, before } = mixed();
      before();
      e.run('set_audio', { clipIds: [loud], even: true });
      const more = e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 44 }).clipId;
      expect(volume(more)).toBe(volume(loud));
      expect(e.clip(more).audio.even).toBe(true);
    });

    it('is no reason to touch music and effects, or a track that is turned down itself', () => {
      const { e, volume, before } = mixed();
      before();
      expect(volume(e.run('add_clip', { assetId: 'ast_song', at: 30, role: 'music' }).clipId)).toBe(0);
      expect(volume(e.run('add_clip', { assetId: 'ast_tall', at: 30, role: 'sfx' }).clipId)).toBe(0);
      e.run('set_track', { trackId: e.track('main').id, volume: -3 });
      expect(volume(e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 44 }).clipId)).toBeCloseTo(-4, 5);
    });

    it('fits into the clips of the Clips studio too, where nobody had to balance anything', () => {
      const { e } = mixed();
      e.run('add_candidates', { assetId: 'ast_wide', candidates: [{ start: 4, end: 24, title: 'Eleven pounds' }] });
      const { sequences } = e.run<{ sequences: { sequenceId: string }[] }>('build_clips', { candidateIds: [e.project.clip.candidates[0]!.id] });
      e.run('activate_sequence', { sequenceId: sequences[0]!.sequenceId });
      const [first] = e.track('main').clips;
      const more = e.run('add_clip', { assetId: 'ast_wide', from: 40, to: 44, role: 'main', mode: 'append' }).clipId;
      expect(e.clip(more).audio).toMatchObject({ volume: first!.audio.volume, even: true });
      expect(e.clip(e.run('add_clip', { assetId: 'ast_quiet', to: 4, role: 'main', mode: 'append' }).clipId).audio.volume).toBeCloseTo(first!.audio.volume + 9, 5);
    });

    describe('and is no voice, or nobody knows', () => {
      /** With a windy hill, 30 dB quieter than the first film, and a street that is louder than it. Nobody speaks there, or has listened yet. */
      function outside(voiced?: number) {
        const film = mixed();
        const { e } = film;
        const place = (id: string, loudness: number) => ({ ...e.project.assets['ast_wide']!, id, name: `${id}.mp4`, loudness, voiced }) as Asset;
        e.project = { ...e.project, assets: { ...e.project.assets, hill: place('hill', -42), street: place('street', -9) } };
        film.before();
        return film;
      }

      it('it is not turned up like one', () => {
        for (const voiced of [0, undefined]) {
          const { e, volume } = outside(voiced);
          expect(volume(e.run('add_clip', { assetId: 'hill', to: 4 }).clipId)).toBe(0);
          expect(e.lastNotes).toEqual([]);
        }
        const { e, volume } = outside();
        expect(volume(e.run('add_clip', { assetId: 'street', to: 4 }).clipId)).toBeCloseTo(-7, 5);
      });

      it('it does not get what was done for the voice that was there', () => {
        for (const [voiced, why] of [[0, 'nobody speaks in it'], [undefined, 'nobody knows yet whether somebody speaks in it']] as const) {
          const { e, volume, quiet, loud } = outside(voiced);
          e.run('set_asset', { assetIds: ['ast_voice'], role: 'voiceover' });
          const more = e.run('add_clip', { assetId: 'ast_quiet', to: 4 }).clipId;
          expect([volume(more), volume(loud), volume(quiet)]).toEqual([5, -4, 11.3]);
          e.run('replace_media', { clipIds: [more], assetId: 'hill' });
          expect(volume(more)).toBe(0);
          expect(e.lastNotes).toContain(`Turned down by 5 dB, because ${why}.`);
          e.run('replace_media', { clipIds: [loud], assetId: 'hill' });
          expect(volume(loud)).toBe(-4);
          // But it goes down as far as it has to.
          e.run('replace_media', { clipIds: [loud], assetId: 'street' });
          expect(volume(loud)).toBe(-4 - 33);
        }
      });

      it('a voice that comes where it was is set like the others', () => {
        const { e, volume } = outside(0);
        const { clipId } = e.run('add_clip', { assetId: 'hill', to: 4 });
        e.run('replace_media', { clipIds: [clipId], assetId: 'ast_quiet' });
        expect(volume(clipId)).toBeCloseTo(5, 5);
        expect(e.lastNotes).toContain('Turned up by 5 dB, so that it is as loud as the other voices.');
      });
    });

    it('is as loud as what it takes the place of', () => {
      const { e, volume, loud, music, before } = mixed();
      e.run('replace_media', { clipIds: [loud], assetId: 'ast_quiet' });
      expect(volume(loud)).toBe(0);
      e.run('replace_media', { clipIds: [loud], assetId: 'ast_wide' });
      before();
      const was = volume(music);
      e.run('replace_media', { clipIds: [loud], assetId: 'ast_quiet' });
      expect(volume(loud)).toBeCloseTo(5, 5);
      expect(e.lastNotes).toContain('Turned up by 9 dB, so that it is as loud as what was there.');
      expect(e.clip(loud).audio.balanced).toEqual({ assetId: 'ast_quiet', volume: 5 });
      e.run('replace_media', { clipIds: [music], assetId: 'ast_song' });
      expect(volume(music)).toBeCloseTo(was + 6, 5);
      e.run('replace_media', { insteadOf: 'ast_song', assetId: 'ast_music' });
      expect(volume(music)).toBeCloseTo(was, 5);
    });

    it('says by how much it stays quieter where it cannot be turned up that far', () => {
      const { e, volume, loud, before } = mixed();
      before();
      const louder = e.project.assets.ast_wide!.loudness! - e.project.assets.ast_quiet!.loudness!;
      for (const [now, up] of [[12 - louder, louder], [10, 2], [12, 0]] as const) {
        e.run('set_audio', { clipIds: [loud], volume: now });
        e.run('replace_media', { clipIds: [loud], assetId: 'ast_quiet' });
        expect(volume(loud)).toBe(12);
        expect(e.lastNotes[0]).toBe(up === louder ? `Turned up by ${louder} dB, so that it is as loud as what was there.`
          : up ? `Turned up by ${up} dB, which is as far as it goes: it is still ${louder - up} dB quieter than what was there.` : `It is ${louder} dB quieter than what was there, and cannot be turned up any further.`);
        e.run('replace_media', { clipIds: [loud], assetId: 'ast_wide' });
      }
      // What is silent stays silent, and nobody has to be told.
      e.run('set_audio', { clipIds: [loud], volume: -60 });
      e.run('replace_media', { clipIds: [loud], assetId: 'ast_quiet' });
      expect([volume(loud), e.lastNotes]).toEqual([-60, []]);
    });
  });

  it('leaves muted clips and locked tracks alone, and says so', () => {
    const { e, levels, volume, quiet, music } = rough();
    e.run('set_audio', { clipIds: [quiet], muted: true });
    e.run('set_track', { trackId: e.track('music').id, locked: true });
    e.run('balance_mix', { levels });
    expect([volume(quiet), volume(music)]).toEqual([0, 0]);
    expect(e.lastNotes.join(' ')).toContain('Locked tracks stayed as they were.');
  });

  it('aims at the loudness of feeds, unless podcasts or television were chosen', () => {
    for (const [set, becomes] of [[-14, -14], [-9, -14], [-23, -23], [-16, -16]] as const) {
      const { e, levels } = rough();
      e.run('set_sequence', { loudness: set, masterVolume: -5 });
      e.run('balance_mix', { levels });
      expect([e.seq.loudness, e.seq.masterVolume]).toEqual([becomes, 0]);
    }
  });

  it('without a voice the music is what people came for', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_music', role: 'music' });
    e.run('balance_mix', { levels: [{ clipIds: [clipId], loudness: -10, loudest: -7 }] });
    expect(e.clip(clipId).audio.volume).toBeCloseTo(-6, 5);
  });
});

describe('sound_on_cuts', () => {
  /** Three pictures of two seconds at 30 fps, so cuts at 2 and 4, and two sounds of 0.6 seconds: one that swells, one that begins loud. */
  function film() {
    const e = new Editor();
    for (const from of [0, 10, 20]) e.run('add_clip', { assetId: 'ast_wide', from, to: from + 2 });
    const sound = (id: string) => ({ ...e.project.assets['ast_voice']!, id, name: id, role: 'sfx' as const, duration: 0.6 });
    e.project = { ...e.project, assets: { ...e.project.assets, swells: sound('swells'), knocks: sound('knocks') } };
    return e;
  }
  const loudest = { swells: 0.35, knocks: 0 };

  it('lets the loudest moment fall on the cut', () => {
    const e = film();
    const { clipIds } = e.run<{ clipIds: string[] }>('sound_on_cuts', { at: [2, 4], assetId: 'swells', loudest });
    // 0.35 s are 10.5 frames.
    expect(clipIds.map((id) => e.clip(id).start)).toEqual([50, 110]);
    expect(e.track('sfx').clips.map((c) => c.audio.volume)).toEqual([-8, -8]);
    expect(e.layout('main')).toEqual([[0, 60], [60, 120], [120, 180]]);
  });

  it('replaces the sound that is there, and only that one', () => {
    const e = film();
    e.run('sound_on_cuts', { at: [2, 4], assetId: 'swells', loudest });
    const other = e.run('add_clip', { assetId: 'ast_music', at: 1.9, to: 1, role: 'sfx' }).clipId;
    e.run('sound_on_cuts', { at: [2], assetId: 'knocks', loudest });
    const there = e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => [c.assetId, c.start]));
    expect(there.sort()).toEqual([['ast_music', 57], ['knocks', 60], ['swells', 110]]);
    e.run('sound_on_cuts', { at: [2, 4], assetId: null, loudest });
    expect(e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => c.id))).toEqual([other]);
    for (let i = 0; i < 2; i++) ({ project: e.project, history: e.history } = undo(e.project, e.history)!);
    expect(e.seq.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => c.assetId)).sort()).toEqual(['ast_music', 'swells', 'swells']);
  });

  it('leaves out the beginning of a sound when the cut comes too early for it', () => {
    const e = film();
    const { clipIds: [id] } = e.run<{ clipIds: string[] }>('sound_on_cuts', { at: [0.1], assetId: 'swells', loudest });
    expect(e.clip(id!).start).toBe(0);
    expect(e.clip(id!).sourceIn).toBeCloseTo(0.25, 5);
  });

  it('does not touch a locked track', () => {
    const e = film();
    e.run('sound_on_cuts', { at: [2], assetId: 'swells', loudest });
    e.run('set_track', { trackId: e.track('sfx').id, locked: true });
    e.run('sound_on_cuts', { at: [2], assetId: null, loudest });
    expect(e.track('sfx').clips).toHaveLength(1);
    expect(e.lastNotes).toEqual(['"SFX" is locked, so the sound there stayed.']);
  });
});
