/** What saved things look like, on their cards and in the window that names them. */
import { makeClip, makeTrack, type Asset, type BrandKit, type CaptionStyle, type Clip, type ColorGrade, type Product, type SavedEffect, type SavedTitle, type ShelfKind } from '@cutroom/core';
import { Blend, Captions, Contrast, Layers, LayoutTemplate, ListRestart, Package, Palette, Type, type LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import { fitCaption } from '../editor/panels/captions/PresetGrid';
import { useTable } from '../editor/panels/effects/tables';
import { LivePicture } from '../editor/panels/LivePicture';
import type { Moves } from '../editor/panels/motion';
import { RATE, sceneOf, type Scene, type Still } from '../editor/panels/stage';
import { StyledTitle } from '../editor/panels/text/TitlePicture';
import { CaptionSample } from '../kit';
import { mediaUrl } from '../lib/api';
import { shownFont } from './fonts';
import css from './shelf.module.css';

interface ShownProps {
  /** The files that belong to it. */
  assets: Asset[];
  active: boolean;
}

const SAMPLE = ['this', 'is', 'how', 'it', 'looks'];

export function ShownCaptions({ style, assets, active, words = SAMPLE }: ShownProps & { style: CaptionStyle; words?: string[] }) {
  const shown = useMemo(() => ({ ...style, font: shownFont(style.font, assets) }), [style, assets]);
  const some = words.slice(0, Math.max(4, style.maxWords));
  return <CaptionSample style={shown} words={some} scale={fitCaption(style, words)} playing={active} className={css.sample} />;
}

/** Without other words it says what it said when it was saved. */
export function ShownTitle({ title, assets, active, words, fonts }: ShownProps & { title: SavedTitle; words?: string | undefined; fonts: number }) {
  const style = useMemo(() => ({ ...title.style, font: shownFont(title.style.font, assets) }), [title, assets]);
  const moves = useMemo((): Moves => ({ in: title.in, loop: title.loop }), [title]);
  return <span className={css.turned} style={title.rotation ? { rotate: `${title.rotation}deg` } : undefined}><StyledTitle style={style} wrap={title.width} moves={moves} text={words || title.text} fonts={fonts} active={active} /></span>;
}

type Table = Parameters<typeof sceneOf>[2];
const scene = (still: Still, seconds: number, fields: Partial<Clip>, look?: Table): Scene =>
  sceneOf([makeTrack('video', { id: 'track', clips: [makeClip('image', { id: 'clip', assetId: 'still', start: 0, duration: seconds * RATE, fit: 'cover', ...fields })] })], { still }, look);

export function ShownLook({ grade, assets, still }: Omit<ShownProps, 'active'> & { grade: ColorGrade; still: Still | null }) {
  const file = assets.find((a) => a.id === grade.lut);
  return file ? <WithTable grade={grade} file={file} still={still} /> : <Graded grade={grade} still={still} />;
}
function WithTable({ grade, file, still }: { grade: ColorGrade; file: Asset; still: Still | null }) {
  const table = useTable(file);
  const look = useMemo(() => (table && typeof table === 'object' ? { lut: { asset: file, table } } : undefined), [file, table]);
  return <Graded grade={grade} still={look ? still : null} look={look} />;
}
function Graded({ grade, still, look }: { grade: ColorGrade; still: Still | null; look?: Table | undefined }) {
  const shown = useMemo(() => still && scene(still, 1, { color: grade }, look), [still, grade, look]);
  return <LivePicture scene={shown} rest={0} length={0} active={false} />;
}

/** Long enough to see what moves. */
const SECONDS = 3;
export function ShownEffects({ effects, still, active }: { effects: SavedEffect[]; still: Still | null; active: boolean }) {
  const shown = useMemo(() => still && scene(still, SECONDS, {
    effects: effects.map(({ type, enabled, params }, i) => ({ id: `fx${i}`, type, enabled, params })),
    keyframes: Object.fromEntries(effects.flatMap(({ keys = {} }, i) => Object.entries(keys).map(([param, list]) => [`effects.fx${i}.${param}`, list.map(({ t, v, ease }) => ({ t: Math.round(t * RATE), v, ease }))]))),
  }), [still, effects]);
  return <LivePicture scene={shown} rest={0.6} length={SECONDS} active={active} />;
}

export function ShownBrand({ brand, assets }: Omit<ShownProps, 'active'> & { brand: BrandKit }) {
  const [text = '#ffffff', background = '#111111', accent = '#d7f64a'] = brand.colors;
  const logo = assets.find((a) => a.id === brand.logoAssetId);
  const picture = logo && (mediaUrl(logo, 'poster') ?? mediaUrl(logo, 'original'));
  return (
    <span className={css.brand} style={{ background, color: text }}>
      {picture ? <img src={picture} alt="" /> : <b style={{ fontFamily: `'${shownFont(brand.headingFont, assets)}'` }}>{brand.name || 'Aa'}</b>}
      <i aria-hidden>{[...new Set([text, accent, ...brand.colors.slice(3)])].map((color) => <s key={color} style={{ background: color }} />)}</i>
    </span>
  );
}

/** Its main picture. */
export function ShownProduct({ product, assets }: Omit<ShownProps, 'active'> & { product: Product }) {
  const [main] = product.imageAssetIds.flatMap((id) => assets.find((a) => a.id === id) ?? []);
  return <Stored kind="product" url={main && (mediaUrl(main, 'poster') ?? mediaUrl(main, 'original'))} />;
}

const SIGNS: Record<ShelfKind, LucideIcon> = { caption: Captions, title: Type, look: Contrast, effects: Blend, piece: Layers, brand: Palette, product: Package, macro: ListRestart, template: LayoutTemplate };
const Sign = ({ kind }: { kind: ShelfKind }) => {
  const Icon = SIGNS[kind];
  return <Icon size={20} className={css.sign} />;
};

/** The picture that was made when it was saved. */
export const Stored = ({ kind, url }: { kind: ShelfKind; url: string | null | undefined }) => (url ? <img className={css.stored} src={url} alt="" loading="lazy" draggable={false} /> : <Sign kind={kind} />);
