/** The marketing library in the words Claude reads. Built once: this is the part of every request that never changes. */
import type { BeatSource, Project } from '@cutroom/core';
import { ANGLES, COMPLIANCE, getStructure, PLAYBOOK, SHOTS, STRUCTURES, type AdStructure } from '@cutroom/core/marketing';
import { material } from '../../../ai/claude';
import { stageOf } from '../craft/angles';
import { NEEDS_REAL } from '../craft/lines';
import { FAMILY_NAMES, PATTERNS, ruleOfPattern } from '../craft/patterns';

export const PATTERN_LIST = PATTERNS.map((p) => `- ${p.id} [${FAMILY_NAMES[p.family]}] ${p.name}. ${p.why} Example: ${p.example} Not when: ${p.avoidWhen}${ruleOfPattern(p.id) ? ` Truth: ${ruleOfPattern(p.id)}` : ''}`).join('\n');
export const SHOT_LIST = SHOTS.map((s) => `- ${s.id}: ${s.description}`).join('\n');
export const ANGLE_LIST = ANGLES.map((a) => `- ${a.id}: ${a.name}. ${a.idea} When: ${a.when} Stands on: ${a.proof.join('; ')}`).join('\n');
export const STRUCTURE_LIST = STRUCTURES.map((s) => `- ${s.id}: ${s.name}, ${s.seconds[0]} to ${s.seconds[1]} s. ${s.summary}${NEEDS_REAL[s.id] ? ` Needs: ${NEEDS_REAL[s.id]}` : ''}`).join('\n');
/** What gets ads rejected, as short as it can be said. */
export const RULE_LIST = COMPLIANCE.filter((r) => r.severity === 'block').map((r) => `- ${r.why} Instead: ${r.fix}`).join('\n');

export const structureText = (s: AdStructure): string => s.beats.map((b, i) => `${i + 1}. ${b.role} "${b.name}" (${Math.round(b.share * 100)}% of the time). Job: ${b.goal} Voice: ${b.vo} Text: ${b.overlay} Shots: ${b.shots.join(', ')}`).join('\n');
export const structureById = (id: string): AdStructure | undefined => getStructure(id);

export const SOURCE_LIST: Record<BeatSource, string> = {
  footage: 'filmed on a phone: people, hands, the product in use, anything that has to be believed',
  product: 'a picture of the product itself, for the moment it appears, the offer and the ask',
  'ai-image': 'a generated still, for places, textures and things that need no proof',
  'ai-video': 'a generated moving shot, for places, metaphors and impossible angles. Never for customers, doctors or results',
  stock: 'a stock clip, for ordinary scenes anybody could have filmed',
  avatar: 'a computer-made presenter who explains something, and never says they used the product',
  text: 'words on a plain card',
};

export const { hookCraft, angleCraft, scriptCraft, bodyCraft, ctaCraft, visualCraft, awarenessGuide } = PLAYBOOK;

/** Everything the person has confirmed about the product, the people and the brand. */
export function factSheet({ ad, brand }: Pick<Project, 'ad' | 'brand'>, audienceId: string | null = null): string {
  const { product } = ad;
  const lines: string[] = [];
  const add = (label: string, value: string | string[]) => {
    const list = (Array.isArray(value) ? value : [value]).filter((v) => v.trim());
    if (list.length === 1) lines.push(`${label}: ${list[0]}`);
    else if (list.length) lines.push(`${label}:`, ...list.map((v) => `- ${v}`));
  };
  add('Name', product.name);
  add('Called in speech', product.callIt);
  add('Kind', product.category);
  add('What it is', product.description);
  add('Price', product.price);
  add('Offer running now', product.offer);
  add('What it does for people', product.benefits);
  add('What makes it work', product.features);
  add('What people use today', product.competitors);
  add('What makes them hesitate', product.objections);
  add('Proof', product.proof.map((p) => `${p.kind}: ${p.text}${p.source ? ` (source: ${p.source})` : ' (no source given)'}`));
  const people = [...product.audiences].sort((a, b) => Number(b.id === audienceId) - Number(a.id === audienceId));
  for (const a of people) {
    add('People', a.name);
    add('What bothers them today', a.pains);
    add('What they want', a.desires);
    add('Their own words', a.language.map((l) => `"${l}"`));
  }
  add('Brand', brand.name);
  add('Tone of voice', brand.tone);
  add('Never use these words', brand.avoid);
  return material('product', lines.length ? lines.join('\n') : 'Nothing is known about the product yet. Write lines that work without naming it.');
}

export const stageText = (stage: Parameters<typeof stageOf>[0]): string => {
  const { name, about } = stageOf(stage);
  return `How much they know: ${name.toLowerCase()}. ${about}`;
};

export const angleText = (angle: { title: string; premise: string; proof: string } | null): string => (angle ? `The argument of the ad: ${angle.title}. ${angle.premise}${angle.proof ? ` It stands on: ${angle.proof}` : ''}` : 'No angle has been chosen. Use several different arguments.');
