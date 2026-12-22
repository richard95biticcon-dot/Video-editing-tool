import { CLAUDE_MODELS } from '@cutroom/core';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../testing';
import { Patch, SettingsStore } from './settings';

describe('the settings', () => {
  it('start careful, and remember every change', async () => {
    const dir = tempDir('settings');
    const store = await SettingsStore.open(dir);
    expect(store.value).toEqual({ monthlyBudget: 50, askAbove: 0.25, defaults: {}, copilotEffort: 'medium', claudeModel: CLAUDE_MODELS[0].id });
    await store.change({ monthlyBudget: null, copilotEffort: 'high', defaults: { voiceover: 'elevenlabs/eleven_v4' } });
    await store.change({ askAbove: 1, claudeModel: CLAUDE_MODELS[1]!.id, defaults: { music: 'local/music' } });
    expect((await SettingsStore.open(dir)).value).toEqual({ monthlyBudget: null, askAbove: 1, defaults: { voiceover: 'elevenlabs/eleven_v4', music: 'local/music' }, copilotEffort: 'high', claudeModel: CLAUDE_MODELS[1]!.id });
    await store.change({ defaults: { music: null } });
    expect(store.value.defaults).toEqual({ voiceover: 'elevenlabs/eleven_v4' });
  });

  it('refuse a favourite that cannot do the job', async () => {
    const store = await SettingsStore.open(tempDir('settings'));
    await expect(store.change({ defaults: { music: 'elevenlabs/eleven_v4' } })).rejects.toThrow('is not a model for music');
    await expect(store.change({ defaults: { music: 'nobody/nothing' } })).rejects.toThrow('is not a model for music');
  });

  it.each([[{ monthlyBudget: -1 }], [{ askAbove: 'free' }], [{ copilotEffort: 'max' }], [{ claudeModel: 'claude-9' }], [{ dataDir: '/' }]])('refuse nonsense: %j', (patch) => expect(Patch.safeParse(patch).success).toBe(false));

  it('keep what still fits when a file is old or was edited by hand', async () => {
    const dir = tempDir('settings');
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ monthlyBudget: 12, askAbove: 'lots', defaults: { music: 'local/music', voiceover: 'gone/model' }, copilotEffort: 'high', claudeModel: 'claude-retired' }));
    expect((await SettingsStore.open(dir)).value).toEqual({ monthlyBudget: 12, askAbove: 0.25, defaults: { music: 'local/music' }, copilotEffort: 'high', claudeModel: CLAUDE_MODELS[0].id });
  });

  it('put a damaged file aside instead of writing over it', async () => {
    const dir = tempDir('settings');
    const path = join(dir, 'settings.json');
    writeFileSync(path, '{"monthlyBudget": 12');
    const store = await SettingsStore.open(dir);
    expect(store.value.monthlyBudget).toBe(50);
    expect(readFileSync(`${path}.damaged`, 'utf8')).toBe('{"monthlyBudget": 12');
    expect(existsSync(path)).toBe(false);
  });

  it('do not lose a change when several arrive at once', async () => {
    const dir = tempDir('settings');
    const store = await SettingsStore.open(dir);
    await Promise.all([store.change({ monthlyBudget: 1 }), store.change({ askAbove: 2 }), store.change({ defaults: { music: 'local/music' } }), store.change({ copilotEffort: 'low' })]);
    expect((await SettingsStore.open(dir)).value).toMatchObject({ monthlyBudget: 1, askAbove: 2, defaults: { music: 'local/music' }, copilotEffort: 'low' });
  });
});
