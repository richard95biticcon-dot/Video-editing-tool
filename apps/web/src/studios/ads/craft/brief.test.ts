import { describe, expect, it } from 'vitest';
import { blocksOf } from '../../../lib/docs';
import { readBrief } from './brief';

const read = (text: string) => {
  const brief = readBrief(blocksOf(text), 'brief.docx');
  if (!brief) return null;
  const facts: Record<string, string[]> = {};
  for (const { field, text: fact } of brief.facts) (facts[field] ??= []).push(fact);
  return { ...facts, people: brief.people.map((p) => p.name) };
};
const rules = (text: string) => readBrief(blocksOf(text), 'brief.docx')?.rules.map((r) => `${r.about}: ${r.text}`);

describe('a brief', () => {
  it('gives its facts by its headings, and leaves out what is about the job', () => {
    expect(read(`# Creative brief: Halden bottle, winter
We sell a steel bottle that keeps water cold for 24 hours. The winter campaign is about tea.

# Who it is for
- Office workers, 25 to 44, who forget their cup
- Parents on the sideline of a football pitch

# What to make

Format\tLength\tNumber
9:16 TikTok and Reels\t15 s\t6

# Do and don't
Do show steam. Never promise "24 hours hot". Price: €34.90 instead of €44.90 until 24 December.

# Reviews
- “Still hot at four.” Mia
- 4.8 out of 5 from 2,140 reviews
- 30 days to send it back, full refund`)).toEqual({
      name: ['Halden bottle'], callIt: [expect.stringMatching(/bottle/i)], price: ['€34.90'], offer: ['€34.90 instead of €44.90 until 24 December'],
      description: ['We sell a steel bottle that keeps water cold for 24 hours. The winter campaign is about tea.'], benefits: ['Keeps water cold for 24 hours'],
      proof: ['“Still hot at four.” Mia', '4.8 out of 5 from 2,140 reviews', '30 days to send it back, full refund'],
      people: ['Office workers, 25 to 44, who forget their cup', 'Parents on the sideline of a football pitch'],
    });
  });

  it('may be one table, or plain text with short lines as headings', () => {
    const wanted = { name: ['Halden bottle'], benefits: ['Cold for a day', 'Fits a bike'], people: ['Commuters'], competitors: ['Thermos cups'], objections: ['Is it heavy?'] };
    expect(read('Product\tHalden bottle\nTarget audience\tCommuters\nKey benefits\tCold for a day / Fits a bike\nAlternatives\tThermos cups\nObjections\tIs it heavy?\nBudget\t€2,000')).toMatchObject({ ...wanted, benefits: [expect.stringContaining('Cold for a day')] });
    expect(read('Product: Halden bottle\n\nAudience:\nCommuters\n\nBenefits:\nCold for a day.\nFits a bike.\n\nCompetitors:\nThermos cups\n\nObjections:\nIs it heavy?')).toMatchObject(wanted);
  });

  it('knows the day people buy it for, and leaves the days of the job alone', () => {
    const brief = 'Product: Halden bottle\n\nAudience:\nCommuters\n\nTimeline:\nFirst cut by 5 December.\n\n';
    expect(read(`${brief}Delivery:\nLast orders for Christmas: 18 December.`)).toMatchObject({ occasion: ['Christmas, last orders 18 December'] });
    expect(read(`${brief}Occasion: Father's Day`)).toMatchObject({ occasion: ["Father's Day"] });
    expect(read(brief)).not.toHaveProperty('occasion');
  });

  it('has rules for the brand kit: how to talk, what never to say, and why', () => {
    expect(rules(`# Brief
# Tone of voice
Calm, dry, a little funny. Short sentences.
# Do and don't
Do show steam. Don’t promise “24 hours hot”: it is 12 hours hot, 24 hours cold.
“No more lukewarm coffee” was last year’s line, please don’t use it again.
# Words to avoid
- revolutionary
- game changer`)).toEqual([
      'tone: Calm, dry, a little funny. Short sentences.', 'rule: Do show steam.', 'avoid: 24 hours hot', 'rule: Don’t promise “24 hours hot”: it is 12 hours hot, 24 hours cold.',
      'avoid: No more lukewarm coffee', 'rule: “No more lukewarm coffee” was last year’s line, please don’t use it again.', 'avoid: revolutionary', 'avoid: game changer',
    ]);
    expect(rules('# Voice\n\nWe say\tWe never say\nstill hot\trevolutionary\n24 hours cold\tgame changer\n\n# Audience\nCommuters')).toEqual(['avoid: revolutionary', 'avoid: game changer']);
    expect(rules('# Brief\n# Benefits\n- Never burns\n- No more “cold tea”\n# Audience\n- Commuters')).toEqual([]);
    expect(rules('Script\nVoice: a woman in her thirties\n\nAudience:\nCommuters')).toEqual([]);
  });

  it('is not led astray by the name of the product', () => {
    expect(read('# Creative brief: Halden burger press\nIt keeps burgers flat.\n\n# Benefits\n- Crispy edges\n\n# Audience\n- Grill owners')).toMatchObject({ name: ['Halden burger press'], description: ['It keeps burgers flat.'], benefits: ['Crispy edges'], people: ['Grill owners'] });
  });

  it('is told from a page that somebody saved, and from a list of reviews', () => {
    expect(read('Halden bottle\n\nKeeps water cold for 24 hours.\n\nAdd to cart')).toBeNull();
    expect(read('“Still hot at four.”\n\n“My son lost it twice.”')).toBeNull();
  });
});
