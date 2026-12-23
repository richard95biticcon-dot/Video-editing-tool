/** Reads what a font file says about itself: the family it belongs to, its weight and whether it is slanted. */
import type { FontFile } from '@cutroom/core';
import { readFile } from 'node:fs/promises';
import { brotliDecompressSync } from 'node:zlib';
import { ServerError } from './contracts';

const MAX_FONT = 60e6;
type Tables = Map<string, Buffer>;

const damaged = (): ServerError => new ServerError('unsupported', 'This font file is damaged or incomplete.', 'Get the .ttf, .otf or .woff2 file again.', 415);
const tagAt = (b: Buffer, at: number): string => b.toString('latin1', at, at + 4);

function plainTables(b: Buffer): Tables {
  return new Map(Array.from({ length: b.readUInt16BE(4) }, (_, i): [string, Buffer] => {
    const at = 12 + i * 16;
    const offset = b.readUInt32BE(at + 8);
    return [tagAt(b, at), b.subarray(offset, offset + b.readUInt32BE(at + 12))];
  }));
}

/** The tables a .woff2 file names by number, in the order of its specification. */
const TAGS = ('cmap,head,hhea,hmtx,maxp,name,OS/2,post,cvt ,fpgm,glyf,loca,prep,CFF ,VORG,EBDT,EBLC,gasp,hdmx,kern,LTSH,PCLT,VDMX,vhea,vmtx,BASE,GDEF,GPOS,GSUB,EBSC,JSTF,MATH,'
  + 'CBDT,CBLC,COLR,CPAL,SVG ,sbix,acnt,avar,bdat,bloc,bsln,cvar,fdsc,feat,fmtx,fvar,gvar,hsty,just,lcar,mort,morx,opbd,prop,trak,Zapf,Silf,Glat,Gloc,Feat,Sill').split(',');

/** A .woff2 file is a list of table sizes, then all tables one after another in a single compressed block. */
function packedTables(b: Buffer): Tables {
  let at = 48;
  const number = (): number => {
    for (let value = 0, i = 0; i < 5; i++) {
      const byte = b.readUInt8(at++);
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
    throw damaged();
  };
  const sizes = Array.from({ length: b.readUInt16BE(12) }, (): [string, number] => {
    const flags = b.readUInt8(at++);
    const known = TAGS[flags & 63];
    const tag = known ?? tagAt(b, at);
    if (!known) at += 4;
    const size = number();
    // Glyph outlines are stored rearranged unless marked otherwise, every other table only when marked.
    const rearranged = ['glyf', 'loca'].includes(tag) ? flags >> 6 !== 3 : flags >> 6 !== 0;
    return [tag, rearranged ? number() : size];
  });
  const all = brotliDecompressSync(b.subarray(at, at + b.readUInt32BE(20)), { maxOutputLength: MAX_FONT });
  let from = 0;
  return new Map(sizes.map(([tag, size]) => [tag, all.subarray(from, (from += size))]));
}

/** Bytes of a name, and in how many languages one is looked for. The entries of the table can all point at the same long stretch. */
const LONGEST_NAME = 512;
const MOST_NAMES = 200;

/** One entry of the name table, in English where there is a choice. */
function nameOf(table: Buffer, id: number): string {
  const strings = table.readUInt16BE(4);
  const found = Array.from({ length: table.readUInt16BE(2) }, (_, i) => {
    const at = 6 + i * 12;
    const [platform, , language, name, length, offset] = [0, 2, 4, 6, 8, 10].map((k) => table.readUInt16BE(at + k)) as [number, number, number, number, number, number];
    return { name, platform, from: strings + offset, length: Math.min(length, LONGEST_NAME), rank: platform === 3 ? (language === 0x409 ? 3 : 1) : 2 };
  });
  for (const { platform, from, length } of found.filter((n) => n.name === id).sort((a, b) => b.rank - a.rank).slice(0, MOST_NAMES)) {
    const bytes = table.subarray(from, from + length);
    const text = platform === 1 ? bytes.toString('latin1') : new TextDecoder('utf-16be').decode(bytes);
    if (text.trim()) return text;
  }
  return '';
}

const WEIGHT_NAME = / (thin|hairline|(extra|ultra)[ -]?light|light|medium|(semi|demi|extra|ultra)?[ -]?bold|black|heavy)$/i;
/** What some tools write into thin fonts, so that old programs do not make them bolder. */
const THIN: Record<number, number> = { 250: 100, 275: 200 };

export function fontFacts(bytes: Buffer): FontFile {
  try {
    const tables = tagAt(bytes, 0) === 'wOF2' ? packedTables(bytes) : plainTables(bytes);
    const names = tables.get('name')!;
    const os2 = tables.get('OS/2');
    const written = os2?.readUInt16BE(4) ?? 400;
    const weight = THIN[written] ?? Math.min(900, Math.max(100, Math.round(written / 100) * 100));
    // The first is the family as designers see it. The second splits it up for programs that know only four styles.
    const full = (nameOf(names, 16) || nameOf(names, 1)).replace(/["'\\,;{}<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    // A weight at the end belongs to the file and not to the family, unless a plain file has it: Archivo Black is a name.
    const family = weight === 400 && /(bold|black|heavy)$/i.test(full) ? full : full.replace(WEIGHT_NAME, '');
    if (!family) throw damaged();
    const italic = os2 ? (os2.readUInt16BE(62) & 0x201) !== 0 : /italic|oblique/i.test(nameOf(names, 2));
    const fvar = tables.get('fvar');
    for (let i = 0; fvar && i < fvar.readUInt16BE(8); i++) {
      const at = fvar.readUInt16BE(4) + i * fvar.readUInt16BE(10);
      if (tagAt(fvar, at) === 'wght') return { family, weight: Math.round(fvar.readInt32BE(at + 4) / 65536), maxWeight: Math.round(fvar.readInt32BE(at + 12) / 65536), italic };
    }
    return { family, weight, italic };
  } catch {
    // Reading past the end, a missing table and a broken block all mean the same to the person.
    throw damaged();
  }
}

export const readFontFile = async (path: string): Promise<FontFile> => fontFacts(await readFile(path));
