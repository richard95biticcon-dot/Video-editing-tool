import type { Client, ProjectSummary } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { byClient, hits, sorted } from './lists';

const client = (id: string, name: string, away = false): Client => ({ id, name, color: 'blue', createdAt: 0, updatedAt: 0, ...(away ? { away } : {}) });
const project = (id: string, clientId?: string, fields: Partial<ProjectSummary> = {}): ProjectSummary => ({ id, name: id, kind: 'edit', createdAt: 0, updatedAt: 0, assetCount: 0, sequenceCount: 1, posterUrl: null, ...(clientId ? { clientId } : {}), ...fields });
const ids = (list: ProjectSummary[]) => list.map((p) => p.id);

const [halden, osmo] = [client('cli_h', 'Halden'), client('cli_o', 'Osmo Tea')];
const all = [project('spring', 'cli_o'), project('launch', 'cli_h'), project('private'), project('old', 'cli_h', { away: true }), project('autumn', 'cli_o')];

describe('the projects on the home page', () => {
  it('shows those of one client, or of nobody, and keeps what is put away apart', () => {
    expect(ids(sorted(all, [halden, osmo], 'cli_h').here)).toEqual(['launch']);
    expect(ids(sorted(all, [halden, osmo], 'cli_h').away)).toEqual(['old']);
    expect(ids(sorted(all, [halden, osmo], 'none').here)).toEqual(['private']);
    expect(ids(sorted(all, [halden, osmo], 'all').here)).toEqual(['spring', 'launch', 'private', 'autumn']);
  });

  it('a client that is put away takes its projects along, until it is asked for', () => {
    const gone = [client('cli_h', 'Halden', true), osmo];
    expect(ids(sorted(all, gone, 'all').here)).toEqual(['spring', 'private', 'autumn']);
    expect(sorted(all, gone, 'all').away).toEqual([]);
    expect(ids(sorted(all, gone, 'cli_h').here)).toEqual(['launch']);
  });

  it('groups by client, whoever has the newest work first', () => {
    expect(byClient(sorted(all, [halden, osmo], 'all').here, [halden, osmo]).map((g) => [g.client?.name ?? null, ids(g.projects)])).toEqual([['Osmo Tea', ['spring', 'autumn']], ['Halden', ['launch']], [null, ['private']]]);
  });

  it('finds by the name of the project and of the client, then by what is inside', () => {
    const names = [project('Café film', 'cli_h'), project('Talk', 'cli_o'), project('Interview')];
    expect(hits(names, [halden, osmo], 'cafe', []).map((h) => h.project.id)).toEqual(['Café film']);
    expect(hits(names, [halden, osmo], 'tea talk', []).map((h) => h.project.id)).toEqual(['Talk']);
    const inside = [{ id: 'Interview', found: [{ where: 'said' as const, text: 'the best film' }] }, { id: 'Café film', found: [] }];
    expect(hits(names, [halden, osmo], 'film', inside)).toEqual([{ project: names[0], found: [] }, { project: names[2], found: inside[0]!.found }]);
  });
});
