import { describe, expect, it } from 'vitest';
import { closingWords } from './ask';
import { emptyBrand, emptyProduct } from './defaults';
import type { ScriptBeat } from './types';

const beat = (overlay: string, more: Partial<ScriptBeat> = {}): ScriptBeat => ({ id: 'b', role: 'cta', name: '', vo: '', overlay, visual: '', shotId: null, seconds: 3, source: 'product', assetId: null, sourceIn: 0, voAssetId: null, jobId: null, ...more });
const english = beat('', { role: 'hook', vo: 'This is the one thing that kept my water cold for a whole day.' });
const german = beat('', { role: 'hook', vo: 'Ich habe vierzehn Flaschen gekauft, und nur eine davon blieb wirklich kalt.' });
const words = (last: ScriptBeat, first = english, product: Partial<ReturnType<typeof emptyProduct>> = {}) => closingWords(last, { beats: [first, last] }, { product: { ...emptyProduct(), ...product }, brand: emptyBrand() });

describe('the words on a closing card', () => {
  it('puts a short request on the button and an offer above it', () => {
    expect(words(beat('get yours'))).toEqual({ line: '', button: 'Get yours' });
    expect(words(beat('$34, free returns for 60 days'))).toEqual({ line: '$34, free returns for 60 days', button: 'Shop now' });
    expect(words(beat(''))).toEqual({ line: '', button: 'Shop now' });
  });

  it('asks for nothing twice', () => {
    expect(words(beat('comment GUIDE, check your messages'))).toEqual({ line: 'comment GUIDE, check your messages', button: '' });
  });

  it('sells no app like a bottle', () => {
    expect(words(beat('€4 a month'), english, { category: 'Budgeting app' }).button).toBe('Learn more');
  });

  it('writes no English under an ad in another language', () => {
    expect(words(beat('29 €, Versand kostenlos'), german, { url: 'https://www.halden.de/flasche' })).toEqual({ line: '29 €, Versand kostenlos', button: 'halden.de' });
    expect(words(beat('29 €, Versand kostenlos'), german)).toEqual({ line: '29 €, Versand kostenlos', button: '' });
    expect(words(beat('Jetzt kaufen'), german)).toEqual({ line: '', button: 'Jetzt kaufen' });
  });

  it('keeps to what somebody wrote for the button, also when that is nothing', () => {
    expect(words(beat('$34', { button: 'Get the bottle' }))).toEqual({ line: '$34', button: 'Get the bottle' });
    expect(words(beat('$34', { button: '' }))).toEqual({ line: '$34', button: '' });
    expect(words(beat('Shop now', { button: 'Shop now' }))).toEqual({ line: '', button: 'Shop now' });
  });
});
