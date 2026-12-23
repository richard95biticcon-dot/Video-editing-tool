import { makeProject, type Project } from '@cutroom/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  Object.assign(globalThis, { window: globalThis, addEventListener() {}, document: { hidden: false, addEventListener() {} }, location: { pathname: '/p/x/ads', search: '' }, history: {} });
});
vi.mock('../lib/events', () => ({ onServerEvent() {}, tellServer() {}, connect() {} }));

const { api } = await import('../lib/api');
const { closeProject, getProject, openProject, run } = await import('../state/project');
const { beginVisit, endVisit, openTimeline } = await import('./visit');

const project: Project = makeProject('Spring', 'ad');
const own = project.activeSequenceId;
const open = () => getProject().activeSequenceId;
let [one, two] = ['', ''];

beforeEach(async () => {
  vi.spyOn(api, 'openProject').mockResolvedValue({ project, rev: 1, jobs: [] });
  vi.spyOn(api, 'saveProject').mockResolvedValue({ rev: 2 });
  await openProject(project.id);
  run('add_text', { text: 'My own cut', at: 0 });
  [one, two] = ['Ad 1', 'Ad 2'].map((name) => run('create_sequence', { name, activate: false })!.output.sequenceId) as [string, string];
});
afterEach(async () => {
  await closeProject();
  vi.restoreAllMocks();
});

it('gives back the timeline from before when a studio was only looked at', () => {
  beginVisit(one);
  expect(open()).toBe(one);
  endVisit();
  expect(open()).toBe(own);
  // Nothing is left of it for the next one who goes.
  run('activate_sequence', { sequenceId: one });
  endVisit();
  expect(open()).toBe(one);
});

it('leaves open what was chosen, also when it was shown already', () => {
  for (const chosen of [one, two]) {
    run('activate_sequence', { sequenceId: own });
    beginVisit(one);
    openTimeline(chosen);
    endVisit();
    expect(open()).toBe(chosen);
  }
});

it('leaves open what was worked on', () => {
  beginVisit(one);
  run('add_text', { text: 'Hello', at: 0 });
  endVisit();
  expect(open()).toBe(one);
});

it('never brings back an empty timeline, nor one that is gone', () => {
  run('activate_sequence', { sequenceId: two });
  beginVisit(one);
  endVisit();
  expect(open()).toBe(one);
  run('activate_sequence', { sequenceId: own });
  beginVisit(one);
  run('delete_sequence', { sequenceId: own });
  endVisit();
  expect(open()).toBe(one);
});
