import { describe, expect, it } from 'vitest';
import { CAPTION_PRESETS, captionPreset } from './captions';
import { inSpeakerColor, speakersTake } from './speakers';

describe('captions in the colour of whoever speaks', () => {
  it.each(CAPTION_PRESETS.map(({ id }) => id))('show it in "%s" and leave the rest of the look alone', (id) => {
    const style = captionPreset(id);
    const taken = speakersTake(style);
    const [maya, tom] = ['#ffd23f', '#12302b'].map((color) => inSpeakerColor(style, color));
    expect(JSON.stringify(maya)).not.toBe(JSON.stringify(tom));
    expect(JSON.stringify(maya)).toContain('#ffd23f');
    for (const key of Object.keys(style) as (keyof typeof style)[]) if (!taken.has(key)) expect(maya![key], key).toEqual(style[key]);
    // The label keeps its shape.
    expect({ ...maya!.box, color: '' }).toEqual({ ...style.box, color: '' });
  });

  it('are not written in a second colour that belongs to the style', () => {
    const written = { ...captionPreset('clean'), fillTo: '#ff00ff' };
    expect(inSpeakerColor(written, '#ffd23f')).not.toHaveProperty('fillTo');
    const marked = { ...captionPreset('punch'), fillTo: '#ff00ff' };
    expect([inSpeakerColor(marked, '#ffd23f').fillTo, [...speakersTake(marked)]]).toEqual(['#ff00ff', ['activeColor']]);
  });
});
