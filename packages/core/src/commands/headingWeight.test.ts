import { expect, it } from 'vitest';
import { usualHeadline } from '../headlines';
import { sceneParts } from '../readyScenes';
import { allClips } from '../timeline';
import { Editor } from './testing';

/** How heavy everything is that is set in the font for headings. */
function headings(more: { headingWeight?: number | null }) {
  const e = new Editor();
  e.run('add_clip', { assetId: 'ast_wide', at: 0, duration: 20, role: 'main' });
  e.run('set_brand', { name: 'Halden', website: 'halden.co', headingFont: 'Poppins', bodyFont: 'Inter', ...more });
  const { sequenceId } = e.run<{ sequenceId: string }>('add_ready_scene', { scene: 'chapter', at: 1, words: { Number: '2', Title: 'Better coffee' } });
  e.run('add_sign_off', { way: 'calm', duration: 3, line: 'Made to last' });
  const weights = [...allClips(e.seq).map((c) => c.clip), ...[...sceneParts(e.project.sequences[sequenceId]!).values()].map((p) => p.clip)]
    .flatMap(({ name, text }) => (text?.style.font === 'Poppins' ? [[name, text.style.weight] as const] : []));
  return { e, weights: Object.fromEntries(weights) };
}

it('sets every heading in the weight of the brand', () => {
  expect(new Set(Object.values(headings({ headingWeight: 600 }).weights))).toEqual(new Set([600]));
  const usual = headings({}).weights;
  expect(Object.keys(usual)).toEqual(expect.arrayContaining(['Number', 'Title', 'Made to last']));
  expect(Object.values(usual)).not.toContain(600);
  // Taken away again, every style is as it is meant.
  const { e } = headings({ headingWeight: 600 });
  e.run('set_brand', { headingWeight: null });
  expect(e.project.brand).not.toHaveProperty('headingWeight');
});

it('counts as a look of the brand, for the headlines of clips as well', () => {
  const { e } = headings({ headingWeight: 600 });
  expect(usualHeadline({ ...e.project.brand, headingFont: 'Montserrat' })).toBe('dark');
});
