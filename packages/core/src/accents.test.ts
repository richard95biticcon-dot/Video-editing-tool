import { describe, expect, it } from 'vitest';
import { swapper } from './accents';

const swap = (text: string, find: string, by: string) => swapper(find, by)(text);

describe('finding words between which others are coloured', () => {
  it('goes by what a person reads', () => {
    expect(swap('*20 % Rabatt* bis Sonntag', '20 % Rabatt bis Sonntag', '*−20 %* bis Sonntag')).toBe('*−20 %* bis Sonntag');
    expect(swap('*20% off* until Sunday', '20% off until sunday', 'Fill it today.')).toBe('Fill it today.');
    expect(swap('Lid on. *Cold\nin.* Always', 'cold in. always', 'Done.')).toBe('Lid on. Done.');
    // The way it stands in the text works as well.
    expect(swap('*20 % Rabatt* bis Sonntag', '*20 % Rabatt* bis', 'Rabatt bis')).toBe('Rabatt bis Sonntag');
    expect(swap('A *cold* drink', 'warm', 'x')).toBe('A *cold* drink');
  });

  it('leaves the stars in pairs, wherever the found words begin and end', () => {
    expect(swap('*20 % Rabatt* bis Sonntag', 'Rabatt', 'Nachlass')).toBe('*20 % Nachlass* bis Sonntag');
    expect(swap('*20 % Rabatt* bis Sonntag', 'Rabatt bis', 'weniger bis')).toBe('*20 %* weniger bis Sonntag');
    expect(swap('Nur *bis Sonntag*', 'nur bis', 'Noch bis')).toBe('Noch bis *Sonntag*');
    expect(swap('*Rabatt* bis Sonntag', 'Rabatt', 'Nachlass')).toBe('*Nachlass* bis Sonntag');
    expect(swap('*20% off* today', '20% off', '*Free* engraving')).toBe('*Free* engraving today');
    expect(swap('*Heute noch* oder *morgen frisch*', 'noch oder morgen', 'und')).toBe('*Heute* und *frisch*');
    expect(swap('*20 % Rabatt* sofort', 'Rabatt', '')).toBe('*20 %*  sofort');
    expect(swap('Jetzt *Rabatt*', 'Rabatt', '')).toBe('Jetzt ');
  });

  it('takes a star without a partner for a star, and finds whole words only', () => {
    expect(swap('A 5* hotel*', '5* hotel', '4* hotel')).toBe('A 4* hotel*');
    expect(swap('Results vary*', 'vary', 'differ')).toBe('Results differ*');
    expect(swap('Halden and Haldens', 'halden', 'Halden Pro')).toBe('Halden Pro and Haldens');
    expect(swap('un*believ*able', 'believ', 'x')).toBe('un*believ*able');
    expect(swap('What? (Now)', 'what? (now)', '$& now')).toBe('$& now');
  });
});
