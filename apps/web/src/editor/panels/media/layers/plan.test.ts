import type { LayerInfo, LayersOfFile } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { aboutLayer, begin, chosen, firstChoice, fold, only, rowsOf, stateOf, toggle, withoutTextAndBackground } from './plan';

let next = 1;
const layer = (name: string, more: Partial<LayerInfo> = {}): LayerInfo => ({ id: next++, name, kind: more.layers ? 'group' : 'picture', shown: true, opacity: 1, width: 100, height: 100, lacks: [], ...more });
const design = (...layers: LayerInfo[]): LayersOfFile => ({ width: 1000, height: 500, layers, notes: [] });

const claim = layer('Claim', { kind: 'text' });
const price = layer('Price', { kind: 'text' });
const old = layer('Old bottle', { shown: false });
const bottle = layer('Bottle');
const shadow = layer('Shadow');
const levels = layer('Levels', { kind: 'adjustment', reason: 'It has no picture.' });
const product = layer('Product', { layers: [old, bottle, shadow] });
const words = layer('Words', { layers: [claim, price] });
const paper = layer('Paper', { width: 1000, height: 500 });
const poster = design(levels, words, product, paper);

const names = (choice: ReturnType<typeof begin>, file = poster) => {
  const all = new Map(rowsOf(file.layers, new Set([...Array(next).keys()])).map((r) => [r.layer.id, r.layer.name]));
  return chosen(file.layers, choice).map((id) => all.get(id));
};

describe('picking layers', () => {
  it('begins with everything that is seen, one by one or in groups', () => {
    expect(names(begin(poster, 'layer'))).toEqual(['Claim', 'Price', 'Bottle', 'Shadow', 'Paper']);
    expect(names(begin(poster, 'group'))).toEqual(['Words', 'Product', 'Paper']);
    expect(rowsOf(poster.layers, begin(poster, 'group').open).map((r) => r.layer.name)).toEqual(['Levels', 'Words', 'Product', 'Paper']);
    expect(rowsOf(poster.layers, begin(poster, 'layer').open).map((r) => r.depth)).toEqual([0, 0, 1, 1, 0, 1, 1, 1, 0]);
  });

  it('begins with groups in a file with very many layers', () => {
    expect(firstChoice(poster)).toBe('layer');
    const full = design(layer('All', { layers: Array.from({ length: 20 }, (_, i) => layer(`L${i}`)) }));
    expect(firstChoice(full)).toBe('group');
    expect(firstChoice(design(...Array.from({ length: 20 }, (_, i) => layer(`L${i}`))))).toBe('layer');
  });

  it('never takes several designs for one picture by itself', () => {
    const boards = design(layer('Story', { kind: 'board', layers: [layer('A', { layers: [layer('B')] })] }), layer('Square', { kind: 'board', layers: [layer('C')] }));
    expect(names(begin(boards, 'group'), boards)).toEqual(['A', 'C']);
  });

  it('opens and closes a group and keeps what was meant', () => {
    let choice = fold(product, begin(poster, 'layer'));
    expect(names(choice)).toEqual(['Claim', 'Price', 'Product', 'Paper']);
    choice = fold(product, choice);
    expect(names(choice)).toEqual(['Claim', 'Price', 'Bottle', 'Shadow', 'Paper']);
    choice = fold(product, toggle(product, choice));
    expect(names(choice)).toEqual(['Claim', 'Price', 'Paper']);
    expect(names(fold(product, choice))).toEqual(['Claim', 'Price', 'Paper']);
  });

  it('picks a heading as a whole, and leaves off what is off', () => {
    let choice = toggle(product, begin(poster, 'layer'));
    expect(stateOf(product, choice)).toBe('none');
    choice = toggle(product, choice);
    expect(names(choice)).toContain('Bottle');
    expect(names(choice)).not.toContain('Old bottle');
    expect(stateOf(product, choice)).toBe('some');
    expect(stateOf(product, toggle(old, choice))).toBe('all');
    expect(stateOf(levels, choice)).toBe('none');
    expect(toggle(levels, choice).picked).toEqual(choice.picked);
  });

  it('picks one thing alone', () => {
    expect(names(only(bottle, begin(poster, 'layer')))).toEqual(['Bottle']);
    expect(names(only(product, begin(poster, 'layer')))).toEqual(['Bottle', 'Shadow']);
    expect(names(only(product, begin(poster, 'group')))).toEqual(['Product']);
  });

  it('finds the product between the words and the background', () => {
    expect(names(withoutTextAndBackground(poster, begin(poster, 'layer'))!)).toEqual(['Bottle', 'Shadow']);
    expect(names(withoutTextAndBackground(poster, begin(poster, 'group'))!)).toEqual(['Product']);
    // Words beside a badge: the group has to be opened to leave the words out.
    const mixed = design(layer('Badge', { layers: [layer('Save 20%', { kind: 'text' }), layer('Star')] }), bottle, paper);
    expect(names(withoutTextAndBackground(mixed, begin(mixed, 'group'))!, mixed)).toEqual(['Star', 'Bottle']);
    // A bottle on nothing, or words on paper, leave no choice.
    const plain = design(bottle, shadow);
    expect(withoutTextAndBackground(plain, begin(plain, 'layer'))).toBeNull();
    const text = design(claim, paper);
    expect(withoutTextAndBackground(text, begin(text, 'layer'))).toBeNull();
  });

  it('says what a layer is', () => {
    expect(aboutLayer(layer('x', { kind: 'smart', blend: 'Multiply', opacity: 0.5, shown: false }))).toBe('Smart object, 100 × 100, Multiply, 50%, Hidden in the file');
    expect(aboutLayer(layer('x', { kind: 'smart', filters: ['Gaussian Blur', 'Sharpen'] }))).toBe('Smart object, 100 × 100, with Gaussian Blur and Sharpen');
    expect(aboutLayer(levels)).toBe('Adjustment');
  });
});
