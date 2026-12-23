import { emptyProduct } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { blocksOf } from '../../../lib/docs';
import { factsOf } from './facts';
import { draftsOf, readScripts, type ReadyScript } from './ready';

const read = (text: string): ReadyScript[] => readScripts(blocksOf(text));
/** One line for each beat, with what it holds. */
const beats = (script: ReadyScript | undefined) => script?.beats.map(({ role, vo, overlay, visual, seconds, button }) => [role, seconds, vo, overlay && `T ${overlay}`, visual && `V ${visual}`, button && `B ${button}`].filter((part) => part !== '' && part !== null && part !== undefined));

describe('a script with columns', () => {
  it('is told by what stands above them', () => {
    const [script, ...others] = read(`# Halden winter, 20 seconds
Format 9:16. Talent: Anna.

Time\tVisual\tAudio (VO)\tOn-screen text
0:00–0:03\tA cold cup\t“Is your coffee cold again?”\tCold again?
0:03–0:08\tCups on a desk\tI poured it away every morning.
0:08–0:15\tSteam rises\tVO: This one keeps it hot until four.\vSFX: lid clicks\t12 hours hot

# Alternative hooks
- Stop pouring your coffee away.
- I threw away my last mug.`);
    expect(others).toEqual([]);
    expect(script).toMatchObject({ title: 'Halden winter, 20 seconds', hooks: ['Stop pouring your coffee away.', 'I threw away my last mug.'] });
    expect(beats(script)).toEqual([
      ['hook', 3, 'Is your coffee cold again?', 'T Cold again?', 'V A cold cup'],
      ['problem', 5, 'I poured it away every morning.', 'V Cups on a desk'],
      ['turn', 7, 'This one keeps it hot until four.', 'T 12 hours hot', 'V Steam rises Sound: Lid clicks.'],
    ]);
  });

  it('is told by its times or the names of its parts when nothing stands above them', () => {
    expect(beats(read('0-3s\tCold cup\tIs your coffee cold again?\n3-8s\tThe bottle\tThis one stays hot.')[0])).toEqual([['hook', 3, 'Is your coffee cold again?', 'V Cold cup'], ['turn', 5, 'This one stays hot.', 'V The bottle']]);
    expect(beats(read('Hook\tIs your coffee cold again?\nProof\tMore than 12,000 people have one.\nCTA\tGet yours.')[0])).toEqual([['hook', 'Is your coffee cold again?'], ['proof', 'More than 12,000 people have one.'], ['cta', 'Get yours.']]);
  });

  it('goes on in the next table without a head, and begins anew under a new title', () => {
    const head = 'Scene\tVideo\tAudio';
    expect(read(`# Ad 1: The cold cup\n${head}\n1\tA cup\tIt is cold.\n2\tCups\tLike every day.\n[Page 2]\n3\tThe bottle\tGet yours below.\n\n# Ad 2: The sideline\n${head}\n1\tRain\tTwo hours in the rain.\n2\tTea\tAnd it is still hot.`).map((s) => [s.title, s.beats.length])).toEqual([['The cold cup', 3], ['The sideline', 2]]);
    // The head stands on every page again.
    expect(read(`${head}\n1\tA cup\tIt is cold.\n2\tCups\tLike every day.\n[Page 2]\n${head}\n3\tThe bottle\tGet yours below.`)).toHaveLength(1);
  });

  it('is not every table', () => {
    expect(read('# Brief\nWe need six ads.\n\nFormat\tLength\tNumber\n9:16 TikTok and Reels\t15 s\t6\n4:5 Meta feed\t30 s\t3')).toEqual([]);
    expect(read('We say\tWe never say\nstill hot\trevolutionary\n24 hours cold\tgame changer')).toEqual([]);
  });
});

describe('a script with labels', () => {
  it('has its parts under headings with their times', () => {
    const [script] = read(`Halden bottle, script

HOOK (0–3s)
Visual: She holds a cup.
VO: "My coffee was cold by nine."
Text on screen: Cold by 9?

SOLUTION (3–9s)
Visual: Steam rises.
VO: Then I got this bottle.
SFX: lid clicks

CTA (9–13s)
VO: Tap below before Sunday.
Text on screen: €10 off
Button: Shop now`);
    expect(script!.title).toBe('Halden bottle, script');
    expect(beats(script)).toEqual([
      ['hook', 3, 'My coffee was cold by nine.', 'T Cold by 9?', 'V She holds a cup.'],
      ['turn', 6, 'Then I got this bottle.', 'V Steam rises. Sound: Lid clicks.'],
      ['cta', 4, 'Tap below before Sunday.', 'T €10 off', 'B Shop now'],
    ]);
  });

  it('begins a part with the label that began the first one, and goes on when a line has the same label again', () => {
    expect(beats(read('Visual: kitchen\nVO: Every morning the same.\nVisual: the bottle\nVO: Not with this one.\nVO: Twelve hours hot.')[0])).toEqual([['hook', 'Every morning the same.', 'V kitchen'], ['problem', 'Not with this one.', 'V the bottle'], ['demo', 'Twelve hours hot.']]);
  });

  it('may have scenes, and be in another language', () => {
    expect(beats(read('Szene 1\nBild: Eine Tasse\nSprecher: Dein Kaffee ist kalt?\n\nSzene 2\nBild: Es dampft\nSprecher: Diese Flasche hält ihn heiß.\nText: 12 Stunden\n\nSzene 3\nSprecher: Jetzt bestellen.')[0])).toEqual([
      ['hook', 'Dein Kaffee ist kalt?', 'V Eine Tasse'], ['demo', 'Diese Flasche hält ihn heiß.', 'T 12 Stunden', 'V Es dampft'], ['cta', 'Jetzt bestellen.'],
    ]);
    expect(beats(read('Scene 1: Kitchen, early morning.\nVO: Every morning the same.\nScene 2: Packshot.\nVO: Get yours today.')[0])).toEqual([['hook', 'Every morning the same.', 'V Kitchen, early morning.'], ['cta', 'Get yours today.', 'V Packshot.']]);
  });

  it('tells what is seen from what is said by quotation marks and by the names in a screenplay', () => {
    expect(beats(read('[0:00-0:03] "Is your tea cold again?"\n[0:03-0:08] Close-up of a cup. "Mine was."\n[0:08-0:15] End card. "Get yours."')[0])).toEqual([['hook', 3, 'Is your tea cold again?'], ['problem', 5, 'Mine was.', 'V Close-up of a cup.'], ['cta', 7, 'Get yours.', 'V End card.']]);
    expect(beats(read('INT. KITCHEN - DAY\n\nA cup stands there.\n\nANNA (V.O.)\nMy coffee was cold by nine.\n\nEXT. PITCH - DAY\n\nSteam.\n\nANNA\n(smiling)\nNot any more.')[0])).toEqual([['hook', 'My coffee was cold by nine.', 'V INT. KITCHEN - DAY. A cup stands there.'], ['cta', 'Not any more.', 'V EXT. PITCH - DAY. Steam. Smiling.']]);
  });

  it('may have several openings for one body', () => {
    const [script] = read('**Hook 1:** Stop pouring it away.\n**Hook 2:** It is cold by nine.\n**Hook 3:** I threw away my last mug.\n\n**Body:**\nThen a friend gave me this bottle. More than 12,000 people use one already.\n\n**CTA:** Get yours below.');
    expect(script!.hooks).toEqual(['It is cold by nine.', 'I threw away my last mug.']);
    expect(beats(script)).toEqual([['hook', 'Stop pouring it away.'], ['demo', 'Then a friend gave me this bottle. More than 12,000 people use one already.'], ['cta', 'Get yours below.']]);
    expect(read('Hooks:\n- One bottle for a day.\n- Two hours in the rain.\n\nBody: It keeps tea hot.\nCTA: Get yours.')[0]).toMatchObject({ hooks: ['Two hours in the rain.'], beats: [{ role: 'hook', vo: 'One bottle for a day.' }, { vo: 'It keeps tea hot.' }, { role: 'cta' }] });
  });

  it('may be one of several, and leaves the rest of the brief alone', () => {
    const scripts = read('# Halden winter\n\n## Ad 1: The cold cup\nHook: It is cold by nine.\nCTA: Get yours below.\n\n## Ad 2: The sideline\nHook: Two hours in the rain.\nBenefit: The tea is still hot.\nCTA: Get yours.\n\n## Notes\nPlease deliver by Friday.');
    expect(scripts.map((s) => [s.title, s.beats.map((b) => b.role).join(' ')])).toEqual([['The cold cup', 'hook cta'], ['The sideline', 'hook benefit cta']]);
    expect(read('# Audience\nOffice workers.\n# Offer\n€10 off.\n# Script\nHook: It is cold by nine.\nCTA: Get yours below.')[0]!.beats.map((b) => b.vo)).toEqual(['It is cold by nine.', 'Get yours below.']);
  });
});

describe('plain text', () => {
  it('is taken apart where it speaks of something else', () => {
    expect(beats(read('My coffee was cold by nine. Every single day. I poured it away and made another one. Then a friend gave me this bottle. 12,000 people use one already. It costs less than ten coffees. Tap below and get yours.')[0])).toEqual([
      ['hook', 'My coffee was cold by nine. Every single day.'], ['problem', 'I poured it away and made another one.'], ['story', 'Then a friend gave me this bottle.'], ['proof', '12,000 people use one already.'], ['offer', 'It costs less than ten coffees.'], ['cta', 'Tap below and get yours.'],
    ]);
  });

  it('is no script when there is nothing in it', () => {
    expect(read('')).toEqual([]);
    expect(read('Cold.')).toEqual([]);
    expect(read('# One\nA text.\n# Two\nAnother text.\n# Three\nA third text.')).toEqual([]);
  });
});

describe('columns', () => {
  it('knows the words of the studio itself, and the voice by its words when its name says nothing', () => {
    const rows = [['Beat', 'What is said', 'On-screen text'], ['Hook', 'Is your coffee cold again?', 'Cold again?'], ['Demo', 'This one keeps it hot until four.', ''], ['CTA', 'Get yours below.', '€34.90']];
    const [script] = readScripts([{ type: 'table', rows }]);
    expect(script!.beats.map((b) => [b.role, b.vo, b.overlay])).toEqual([['hook', 'Is your coffee cold again?', 'Cold again?'], ['demo', 'This one keeps it hot until four.', ''], ['cta', 'Get yours below.', '€34.90']]);
    const anna = readScripts([{ type: 'table', rows: [['Beat', 'Anna', 'On-screen text'], ...rows.slice(1)] }]);
    expect(anna).toEqual([script]);
  });

  it('leaves a schedule alone', () => {
    expect(readScripts([{ type: 'table', rows: [['Phase', 'Time', 'Deliverable'], ['Shoot', '2 days', 'All of the raw footage on a drive'], ['Edit', '3 days', 'Six videos in two shapes each']] }])).toEqual([]);
  });
});

describe('what the studio gets', () => {
  const facts = factsOf({ ...emptyProduct(), name: 'Halden bottle' });
  const drafts = (text: string) => draftsOf(read(text)[0]!, facts, 2.7);

  it('has a length for every beat: its own, or one for its words', () => {
    const [hook, quiet, cta] = drafts('Hook (0-3s)\nVO: Is your coffee cold again?\nProof\nText: More than 12,000 people use one\nCTA\nVO: Tap below and get yours before Sunday, with ten euros off.');
    expect(hook!.seconds).toBe(3);
    expect(quiet!.seconds).toBeGreaterThan(2.5);
    expect(cta!.seconds).toBeGreaterThan(3);
    expect(cta!.seconds).toBeLessThan(6);
  });

  it('keeps what the script says is seen, and gives an idea where it says nothing', () => {
    const [own, idea, logo] = drafts('Hook: Is it cold again?\nVisual: Close-up of a cup\nDemo: This one keeps it hot.\nCTA: Get yours.\nVisual: Logo on green');
    expect(own).toMatchObject({ visual: 'Close-up of a cup', shotId: null, source: 'footage' });
    expect(idea!.shotId).not.toBeNull();
    expect(idea!.visual.length).toBeGreaterThan(10);
    expect(logo).toMatchObject({ visual: 'Logo on green', source: 'product' });
  });
});
