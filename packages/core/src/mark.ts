/**
 * The note inside a finished file that says it was made with AI. It uses the words of the IPTC, which platforms and search
 * engines look for, in an XMP packet. Every kind of file has its own place for one.
 */

/** Whether AI made all of the media in a file, or some of it. */
export type AiShare = 'all' | 'part';

const SOURCE: Record<AiShare, string> = { all: 'trainedAlgorithmicMedia', part: 'compositeWithTrainedAlgorithmicMedia' };
/** Every letter of this file is one byte. */
const letters = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));

const packet = (share: AiShare): Uint8Array => letters(
  // The first three bytes say that the rest is UTF-8.
  '<?xpacket begin="\xef\xbb\xbf" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
  + `<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/${SOURCE[share]}"/>`
  + '</rdf:RDF></x:xmpmeta><?xpacket end="w"?>',
);

function joined(...parts: ArrayLike<number>[]): Uint8Array<ArrayBuffer> {
  const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
const u16 = (n: number): number[] => [(n >> 8) & 255, n & 255];
const u32 = (n: number): number[] => [...u16(n >>> 16), ...u16(n)];

/** The mark of a box that holds an XMP packet. */
const XMP_BOX = [0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac];

/** Goes to the end of an MP4 or MOV file, where it changes nothing that players look at. */
export function aiNoteForVideo(share: AiShare): Uint8Array<ArrayBuffer> {
  const body = joined(letters('uuid'), XMP_BOX, packet(share));
  return joined(u32(body.length + 4), body);
}

/** A PNG or JPEG picture with the note in it. */
export function withAiNote(picture: Uint8Array, share: AiShare): Uint8Array<ArrayBuffer> {
  const isPng = picture[0] === 0x89;
  const at = isPng ? AFTER_PNG_HEADER : afterJpegHeader(picture);
  return joined(picture.subarray(0, at), isPng ? pngPart(packet(share)) : jpegPart(packet(share)), picture.subarray(at));
}

/** Its signature, and the part with its size. */
const AFTER_PNG_HEADER = 8 + 25;

function pngPart(body: Uint8Array): Uint8Array {
  // Not packed, and without a language.
  const content = joined(letters('iTXt'), letters('XML:com.adobe.xmp'), [0, 0, 0, 0, 0], body);
  return joined(u32(content.length - 4), content, u32(crc32(content)));
}

/** Programs expect the part that says "JFIF" before all others. */
const afterJpegHeader = (picture: Uint8Array): number => (picture[2] === 0xff && picture[3] === 0xe0 ? 4 + picture[4]! * 256 + picture[5]! : 2);

function jpegPart(body: Uint8Array): Uint8Array {
  const content = joined(letters('http://ns.adobe.com/xap/1.0/\0'), body);
  return joined([0xff, 0xe1], u16(content.length + 2), content);
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
