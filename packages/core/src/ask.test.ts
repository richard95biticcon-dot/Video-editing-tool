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

  it('says what there is to buy when the script leaves the line empty', () => {
    const bottle = { name: 'Halden bottle', price: '$34' };
    const line = 'Halden bottle\n*$34*';
    expect(words(beat('get yours'), english, bottle)).toEqual({ line, button: 'Get yours' });
    expect(words(beat(''), english, bottle)).toEqual({ line, button: 'Shop now' });
    expect(words(beat('Shop now', { button: 'shop now' }), english, bottle)).toEqual({ line, button: 'shop now' });
    expect(words(beat('Jetzt kaufen'), german, bottle)).toEqual({ line, button: 'Jetzt kaufen' });
    expect(words(beat('get yours'), english, { price: '$34' }).line).toBe('*$34*');
    // What somebody wrote is not added to, and an empty card is one that was wanted so.
    expect(words(beat('Free returns'), english, bottle).line).toBe('Free returns');
    expect(words(beat('', { button: '' }), english, bottle)).toEqual({ line: '', button: '' });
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

  it('knows the language of an ad without a voice, which has few words', () => {
    const first = (overlay: string) => beat(overlay, { role: 'hook' });
    expect(words(beat('Free shipping until Sunday'), first('Cold till morning'))).toEqual({ line: 'Free shipping until Sunday', button: 'Shop now' });
    // None of these words is in every English sentence, but the page of the product is full of such words.
    const [cold, kalt] = [{ description: 'Keeps your water cold for a whole day.' }, { description: 'Hält dein Wasser einen ganzen Tag lang kalt.' }];
    expect(words(beat('Halden bottle, big sale'), first('24 hours cold'), cold).button).toBe('Shop now');
    expect(words(beat('29 €, Versand kostenlos'), first('Kalt bis morgen'), kalt).button).toBe('');
    expect(words(beat('29 €, Versand kostenlos'), first('Kalt bis morgen'), { ...kalt, url: 'halden.de' }).button).toBe('halden.de');
    // Written in another language for people elsewhere.
    expect(words(beat('29 €, Versand kostenlos'), first('Bleibt kalt bis zum nächsten Morgen'), cold).button).toBe('');
  });

  it('keeps to what somebody wrote for the button, also when that is nothing', () => {
    expect(words(beat('$34', { button: 'Get the bottle' }))).toEqual({ line: '$34', button: 'Get the bottle' });
    expect(words(beat('$34', { button: '' }))).toEqual({ line: '$34', button: '' });
    expect(words(beat('Shop now', { button: 'Shop now' }))).toEqual({ line: '', button: 'Shop now' });
  });
});
