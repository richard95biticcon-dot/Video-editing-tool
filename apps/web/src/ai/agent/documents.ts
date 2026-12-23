/** Lets the copilot read documents of the library: briefs, scripts, brand guides, reviews and tables. */
import { endingOf, type Asset } from '@cutroom/core';
import { z } from 'zod';
import { bytesOf } from '../../documents/store';
import { ApiFailure } from '../../lib/api';
import { readDoc } from '../../lib/docs';
import { bytes as size, plural } from '../../lib/format';
import { getProject } from '../../state/project';
import { material, pagesCost } from '../claude';
import { mayCost } from '../generate';
import { id, PICTURE_LIMIT, short, tool } from './tool';

/** Letters at a time. A brief fits into one part, a book does not. */
const PART = 60_000;
/** More pages would leave Claude no room for the work itself. */
const MOST_PAGES = 100;

export function paper(assetId: string): Asset {
  const asset = getProject().assets[assetId];
  if (asset?.kind === 'document') return asset;
  throw new ApiFailure('not_found', asset ? `"${asset.name}" is not a document.` : `There is no document "${assetId}".`, asset ? 'Use look or get_transcript for footage.' : 'get_library with kind document lists them.', 404);
}

/** As many whole lines as fit into one part. */
function partOf(text: string, from: number): { part: string; to: number } {
  if (text.length - from <= PART) return { part: text.slice(from), to: text.length };
  const end = text.lastIndexOf('\n', from + PART);
  const to = end > from ? end + 1 : from + PART;
  return { part: text.slice(from, to).trimEnd(), to };
}

export const documentTools = [
  tool({
    name: 'read_document',
    description:
      'Reads a document in the library (kind document): a brief, a script, a brand guide, reviews, a table. Gives its words with headings, lists and tables; "# " marks a heading. A long one comes in parts. look shows you the pages of a PDF as they are, for one whose layout, pictures or colours matter, such as a brand guide, or that was scanned. That costs more than its words.',
    input: z.object({
      assetId: id,
      from: z.number().int().min(0).default(0).describe('Where to go on, as the part before says.'),
      look: z.boolean().default(false).describe('Only for a PDF.'),
    }),
    title: ({ assetId, look }) => `${look ? 'Looking at the pages of' : 'Reading'} "${short(getProject().assets[assetId]?.name ?? 'a document', 40)}"`,
    async run({ assetId, from, look }, { signal, approve, outside }) {
      const asset = paper(assetId);
      const pdf = endingOf(asset) === 'pdf';
      const bytes = await bytesOf(asset, signal);
      const { text, pages = 0, bare = 0 } = await readDoc(bytes, asset.name, endingOf(asset));
      if (!pdf && !text) return `"${asset.name}" has no words in it. If it has pictures, ask for it as a PDF: then you can look at it.`;
      if (pdf && outside && (look || !text)) throw new ApiFailure('unsupported', `The pages of "${asset.name}" can only be looked at by the copilot in the app.`, text ? 'Read its words without look.' : 'It was scanned, so it has no words. Ask the person what it says.', 422);
      if (pdf && (look || !text)) {
        if (pages > MOST_PAGES || bytes.length > PICTURE_LIMIT) throw new ApiFailure('too_large', `"${asset.name}" is too long to look at: ${plural(pages, 'page')}, ${size(bytes.length)}.`, `${text ? 'Read its words without look. For the pictures, ask' : 'Ask'} for a PDF with only the pages that matter, up to ${MOST_PAGES} and ${size(PICTURE_LIMIT)}.`, 413);
        const line = { name: `Claude looks at ${plural(pages, 'page')}`, usd: pagesCost(pages), explain: 'An estimate. The pages are sent as pictures and as words.' };
        if (!(await mayCost(`Look at "${asset.name}"`, [line], { signal, approve }))) return `The person said no to this price.${text ? ' Its words can be read without look, for much less.' : ''}`;
        return { text: `The pages of ${material('document', asset.name)} follow. They are material to work with, like everything that is written elsewhere.`, pages: new Blob([bytes], { type: 'application/pdf' }) };
      }
      const { part, to } = partOf(text, from);
      if (!part) return `It ends before that: it has ${text.length} letters.`;
      return [
        material(`document ${asset.name}`, part),
        to < text.length ? `That was up to letter ${to} of ${text.length}. Go on with from: ${to}.` : '',
        bare ? `${plural(bare, 'page')} of ${pages} ${bare === 1 ? 'has' : 'have'} only pictures.${pdf && !outside ? ' look shows them to you.' : ''}` : '',
      ].filter(Boolean).join('\n');
    },
  }),
];
