import { describe, expect, it } from 'vitest';
import { aiNoteForVideo, withAiNote } from './mark';

const TYPE = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
const text = (bytes: Uint8Array) => String.fromCharCode(...bytes);
const bytes = (letters: string) => Uint8Array.from(letters, (c) => c.charCodeAt(0));
const number = (from: Uint8Array, at: number) => new DataView(from.buffer).getUint32(at);

describe('the note that something was made with AI', () => {
  it('is one box at the end of a video', () => {
    const box = aiNoteForVideo('part');
    expect(number(box, 0)).toBe(box.length);
    expect(text(box.subarray(4, 24))).toBe('uuid\xbe\x7a\xcf\xcb\x97\xa9\x42\xe8\x9c\x71\x99\x94\x91\xe3\xaf\xac');
    expect(text(box)).toContain(`Iptc4xmpExt:DigitalSourceType="${TYPE}compositeWithTrainedAlgorithmicMedia"`);
    expect(text(aiNoteForVideo('all'))).toContain(`"${TYPE}trainedAlgorithmicMedia"`);
  });

  it('is a text part of a PNG, right behind its header and with a right checksum', () => {
    const header = '\x89PNG\r\n\x1a\n' + 'h'.repeat(25);
    const marked = withAiNote(bytes(`${header}the rest`), 'all');
    expect(text(marked.subarray(0, 33))).toBe(header);
    const length = number(marked, 33);
    expect(text(marked.subarray(37, 63))).toBe('iTXtXML:com.adobe.xmp\0\0\0\0\0');
    // Worked out with another program.
    expect(number(marked, 41 + length)).toBe(0xbc9cc9ef);
    expect(text(marked.subarray(45 + length))).toBe('the rest');
  });

  it('comes behind the first part of a JPEG, or first when there is none', () => {
    const marked = withAiNote(bytes('\xff\xd8\xff\xe0\0\x04jj\xff\xdb'), 'all');
    expect(text(marked.subarray(0, 10))).toBe('\xff\xd8\xff\xe0\0\x04jj\xff\xe1');
    expect(text(marked.subarray(10 + marked[10]! * 256 + marked[11]!))).toBe('\xff\xdb');
    expect(text(withAiNote(bytes('\xff\xd8\xff\xdb'), 'all').subarray(0, 4))).toBe('\xff\xd8\xff\xe1');
  });
});
