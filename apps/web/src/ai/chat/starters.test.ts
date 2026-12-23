import { makeAsset, makeProject, runCommand, type Asset, type CommandInput, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { starters } from './starters';

const film = (id: string, more: Partial<Asset> = {}): Asset => makeAsset({ id, name: `${id}.mp4`, kind: 'video', status: 'ready', duration: 12, width: 1080, height: 1920, fps: 30, hasAudio: true, ...more });
const song = makeAsset({ id: 'ast_song', name: 'Summer.mp3', kind: 'audio', status: 'ready', duration: 60, hasAudio: true });

const edit = (project: Project, name: 'add_assets' | 'add_clip' | 'set_audio', input: object): Project => runCommand(project, name, input as CommandInput<typeof name>).project;
const holding = (...assets: Asset[]): Project => edit(makeProject('Trip', 'edit'), 'add_assets', { assets });
const placed = (project: Project, ...ids: string[]): Project => ids.reduce((p, assetId) => edit(p, 'add_clip', { assetId, ...(assetId === song.id ? { role: 'music', at: 0 } : {}) }), project);
const labels = (project: Project): string[] => starters(project).map((s) => s.label);

describe('What the copilot offers to do', () => {
  const films = ['ast_a', 'ast_b', 'ast_c', 'ast_d', 'ast_e'];
  it('speaks of the beat when many films lie over a song, though each has a sound of its own', () => {
    const montage = placed(holding(...films.map((id) => film(id)), song), ...films, song.id);
    expect(labels(montage)).toEqual(['Put the cuts on the beat', 'Find a stronger first shot', 'Judge this edit']);
  });

  it('speaks of pauses and captions when somebody talks, also with music under it', () => {
    const talk = placed(holding(film('ast_talk'), song), 'ast_talk', song.id);
    expect(labels(talk)).toContain('Take out pauses and filler words');
    const between = placed(holding(...films.map((id) => film(id, id === 'ast_c' ? { hasTranscript: true } : {})), song), ...films, song.id);
    expect(labels(between), 'one of many films is known to hold words').toContain('Add captions');
  });

  it('offers music where nothing can be heard, and to cut to a song that waits in the library', () => {
    expect(labels(placed(holding(film('ast_quiet', { hasAudio: false })), 'ast_quiet'))).toEqual(['Add music and sound', 'Judge this edit']);
    expect(labels(holding(film('ast_a'), song))[0]).toBe('Cut it to the music');
    expect(labels(holding(film('ast_a')))[0]).toBe('Make a rough cut');
    const jingle = { ...song, duration: 4 };
    expect(labels(holding(film('ast_a'), jingle))[0]).toBe('Make a rough cut');
  });
});
