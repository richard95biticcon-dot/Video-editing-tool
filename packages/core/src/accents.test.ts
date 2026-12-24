import { describe, expect, it } from 'vitest';
import { piecesAround, swapper } from './accents';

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
    expect(swap('*20 % Rabatt* sofort', 'Rabatt', '')).toBe('*20 %* sofort');
    expect(swap('Jetzt *Rabatt*', 'Rabatt', '')).toBe('Jetzt');
  });

  it('takes a star without a partner for a star, and finds whole words only', () => {
    expect(swap('A 5* hotel*', '5* hotel', '4* hotel')).toBe('A 4* hotel*');
    expect(swap('Results vary*', 'vary', 'differ')).toBe('Results differ*');
    expect(swap('Halden and Haldens', 'halden', 'Halden Pro')).toBe('Halden Pro and Haldens');
    expect(swap('un*believ*able', 'believ', 'x')).toBe('un*believ*able');
    expect(swap('What? (Now)', 'what? (now)', '$& now')).toBe('$& now');
  });

  it('leaves addresses alone, unless one is looked for', () => {
    let left = 0;
    const holm = swapper('halden', 'Holm', undefined, () => left++);
    expect(holm('Halden pans at *halden.example* or www.halden.example/pan, ask hello@halden.example or @halden. By Halden.')).toBe('Holm pans at *halden.example* or www.halden.example/pan, ask hello@halden.example or @halden. By Holm.');
    expect(left).toBe(4);
    expect(swap('See www.halden.example/pan', 'halden.example', 'holm.example')).toBe('See www.holm.example/pan');
    expect(swap('We are @halden', '@halden', '@holm')).toBe('We are @holm');
    expect(swap('Only $12.90 at 9.30 Uhr', '$12.90', '$13.90')).toBe('Only $13.90 at 9.30 Uhr');
  });

  it('can be shown in the text as it reads', () => {
    expect(piecesAround('Was *$12.90*, now $12 and $12', '$12')).toEqual(['Was $12.90, now ', '$12', ' and ', '$12', '']);
    expect(piecesAround('*20 % Rabatt* bis Sonntag', 'Rabatt bis')).toEqual(['20 % ', 'Rabatt bis', ' Sonntag']);
    expect(piecesAround('halden at halden.example', 'Halden')).toEqual(['', 'halden', ' at halden.example']);
    expect(piecesAround('See halden.example', 'Halden')).toEqual(['See ', 'halden', '.example']);
    expect(piecesAround('A cold drink', 'warm')).toEqual(['A cold drink']);
    expect(piecesAround('A cold drink', ' ')).toEqual(['A cold drink']);
  });

  it('closes the text up where words are taken out', () => {
    const without = (text: string, find: string) => swapper(find, '')(text);
    expect(without('New look. Ends Sunday', 'ends sunday')).toBe('New look.');
    expect(without('Ends Sunday: 20 % off', 'ends sunday')).toBe(': 20 % off');
    expect(without('Now only $5 today', 'only')).toBe('Now $5 today');
    expect(without('Now *only* $5', 'only')).toBe('Now $5');
    expect(without('Now *only $5*', 'only')).toBe('Now *$5*');
    expect(without('Now *$5 only* today', 'only')).toBe('Now *$5* today');
    expect(without('Come today, all of you', 'today')).toBe('Come, all of you');
    expect(without('Rabais aujourd’hui !', 'aujourd’hui')).toBe('Rabais !');
    expect(without('Fresh\nEnds Sunday\nCold', 'ends sunday')).toBe('Fresh\nCold');
    expect(without('Ends Sunday\nCold', 'ends sunday')).toBe('Cold');
    expect(without('Two  blanks elsewhere stay', 'warm')).toBe('Two  blanks elsewhere stay');
  });

  it('leaves what says it already', () => {
    const longer = swapper('Halden', 'Halden Pro');
    expect(longer('Halden and *Halden* Pro, halden pro and Halden Products')).toBe('Halden Pro and *Halden* Pro, Halden Pro and Halden Pro Products');
    expect(longer(longer('My Halden'))).toBe('My Halden Pro');
    expect(piecesAround('Halden Pro, once Halden', 'Halden', 'Halden Pro')).toEqual(['Halden Pro, once ', 'Halden', '']);
    expect(piecesAround('Brisk or brisk', 'brisk', '*Brisk*')).toEqual(['Brisk or ', 'brisk', '']);
  });

  it('finds names and prices where words have no spaces between them', () => {
    expect(swap('哈尔登平底锅，现在只要12元', '哈尔登', '布里斯克')).toBe('布里斯克平底锅，现在只要12元');
    expect(swap('现在只要12元，原价112元', '12元', '15元')).toBe('现在只要15元，原价112元');
    expect(swap('现在只要12元，原价120元', '12', '15')).toBe('现在只要15元，原价120元');
    expect(swap('ハルデンの*フライパン*は最高', 'フライパン', '鍋')).toBe('ハルデンの*鍋*は最高');
    expect(swap('กระทะฮาลเดนราคาพิเศษ', 'ฮาลเดน', 'บริสก์')).toBe('กระทะบริสก์ราคาพิเศษ');
    // Korean writes its endings onto the word, but the word begins after a space.
    expect(swap('할덴은 최고예요, 새할덴', '할덴', '브리스크')).toBe('브리스크은 최고예요, 새할덴');
    // A Latin name in such a text ends where the other script begins.
    expect(swap('用Halden做饭，不用Haldenia', 'Halden', 'Brisk')).toBe('用Brisk做饭，不用Haldenia');
    // An address in it does too, so that it is left alone and the name after it is not.
    expect(swap('访问halden.example购买halden锅', 'halden', 'Brisk')).toBe('访问halden.example购买Brisk锅');
  });

  it('does not take a part of a number for one', () => {
    expect(swap('Was $12.90, now $12', '$12', '$11')).toBe('Was $12.90, now $11');
    expect(swap('90 g for 12,90 €, 1.290 a year', '90', '95')).toBe('95 g for 12,90 €, 1.290 a year');
    expect(swap('Only *$12*.90. Or 12, 13 and 12.', '12', '14')).toBe('Only *$12*.90. Or 14, 13 and 14.');
    expect(swap('$12.90 is not $112.90 or $12.905', '12.90', '13.50')).toBe('$13.50 is not $112.90 or $12.905');
  });
});
