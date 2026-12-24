/**
 * The text about an episode, in its MP3. ffmpeg writes a comment as a note with a name of its own, which no player shows. This is the one they all look
 * for: it has no name, and says that it is in English whatever language it is in.
 */
import { createReadStream, createWriteStream } from 'node:fs';
import { open, rename } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const HEAD = 10;
/** The length of all notes takes seven bits of each of its four bytes, so that it never looks like the beginning of sound. */
const SEVENS = [21, 14, 7, 0];

function commentOf(text: string): Buffer {
  const said = Buffer.concat([Buffer.from([1]), Buffer.from('eng'), Buffer.from(`\ufeff\0\ufeff${text}`, 'utf16le')]);
  const head = Buffer.alloc(HEAD);
  head.write('COMM');
  head.writeUInt32BE(said.length, 4);
  return Buffer.concat([head, said]);
}

/** Puts it in front of the notes that are there already. They have to be of version 2.3. */
export async function addComment(path: string, text: string): Promise<void> {
  const file = await open(path);
  const head = Buffer.alloc(HEAD);
  await file.read(head, 0, HEAD, 0).finally(() => file.close());
  if (head.toString('latin1', 0, 3) !== 'ID3' || head[3] !== 3) throw new Error(`${path} has no notes of version 2.3.`);
  const comment = commentOf(text);
  const length = SEVENS.reduce((sum, by, i) => sum + ((head[6 + i]! & 127) << by), comment.length);
  SEVENS.forEach((by, i) => { head[6 + i] = (length >> by) & 127; });
  const next = `${path}.new`;
  const out = createWriteStream(next);
  out.write(Buffer.concat([head, comment]));
  await pipeline(createReadStream(path, { start: HEAD }), out);
  await rename(next, path);
}
