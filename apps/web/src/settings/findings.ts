/** What the comparison of the paid models found, in words, and as a piece of work for whoever brings Cutroom up to date. */
import type { ModelCheck, ModelFinding, ServiceCheck } from '@cutroom/core';
import { list, plural } from '../lib/format';

const about = (findings: ModelFinding[]): number => new Set(findings.map((f) => f.modelId)).size;

/** The result for one service in a sentence. */
export function verdict({ depth, models, findings, note = '' }: ServiceCheck): string {
  if (depth === 'nothing') return note;
  const refused = findings.filter((f) => f.level === 'refused');
  const always = refused.filter((f) => !f.when.length);
  const known = new Set(always.map((f) => f.modelId));
  const sometimes = refused.filter((f) => !known.has(f.modelId));
  const parts = [
    always.length > 0 && `${about(always)} would be refused`,
    sometimes.length > 0 && `${about(sometimes)} would be refused with some settings`,
    refused.length < findings.length && `${about(findings.filter((f) => f.level === 'look'))} should be looked at`,
  ].filter((part) => part !== false);
  const said = parts.length ? `Of ${plural(models, 'model')}, ${list(parts)}.` : models === 1 ? `Its model ${depth === 'whole' ? 'takes what Cutroom sends' : 'is still there'}.` : `All ${models} models ${depth === 'whole' ? 'take what Cutroom sends' : 'are still there'}.`;
  return [said, note].filter(Boolean).join(' ');
}

/** With what it happens: "Resolution: 4k". */
export const whenOf = ({ when }: ModelFinding): string => list(when, 'or');

/** Values come from the service, so that nothing in them may end the line or the quote they stand in. */
const quoted = (value: string): string => `\`${value.replace(/[`\s]+/g, ' ').slice(0, 200)}\``;

/** For Claude Code or anybody else who mends it: what does not fit, where it stands in the code, and how to go about it. */
export function asWork({ at, services }: ModelCheck): string {
  const line = (f: ModelFinding): string => {
    const { path, field, sent, wanted } = f.where;
    const place = [`address ${quoted(path)}`, field && `field ${quoted(field)}`, sent && `sent ${quoted(sent)}`, wanted && `wanted ${quoted(wanted)}`].filter(Boolean).join(', ');
    return `- ${f.level === 'refused' ? 'Refused' : 'To look at'}, ${f.when.length ? `with ${whenOf(f)}` : 'always'}: ${f.text}\n  ${place}`;
  };
  const parts = services.filter((s) => s.findings.length).map(({ id, name, findings }) => {
    const models = [...new Map(findings.map((f) => [f.modelId, f.name]))];
    return [`## ${name}, apps/server/src/ai/vendors/${id}.ts`, ...models.map(([modelId, model]) => [`### ${model} (${quoted(modelId)})`, ...findings.filter((f) => f.modelId === modelId).map(line)].join('\n'))].join('\n\n');
  });
  return `Some of the paid models in Cutroom no longer fit what their services publish. Compared on ${new Date(at).toISOString().slice(0, 10)}. Please bring the code up to date.

For each model: read what the service says about it today, change the file named below, change its pretend service in apps/server/src/ai/mock the same way, and note what changed in docs/research. Then run \`npx vitest run apps/server/src/ai\`. Do not start anything that costs money: Settings, Models, "Compare again" shows for free whether everything fits now.

${parts.join('\n\n')}
`;
}
