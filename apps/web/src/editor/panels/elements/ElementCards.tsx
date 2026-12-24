/** Elements as cards. Each is drawn by the engine, in the brand of the project and in the shape of its video. */
import { logoOn, showArt, type Asset } from '@cutroom/core';
import { loadFonts } from '@cutroom/engine';
import { useEffect, useMemo, useState } from 'react';
import { mediaUrl } from '../../../lib/api';
import { useProject, useSequence } from '../../../state/project';
import type { Shown } from '../effects/scenes';
import { LivePicture } from '../LivePicture';
import { Card, Cards } from '../parts';
import { add, drag } from './apply';
import { cardColor, type Element } from './build';
import { elementScene, type Logo, type Look } from './scene';

interface ElementCardsProps {
  all: Element[];
  look: Look;
  /** The picture under it on its card. */
  over: 'picture' | 'nothing';
  /** The narrowest a card may get, in pixels. */
  least?: number;
}

export function ElementCards({ all, look, over, least }: ElementCardsProps) {
  const { width, height } = look;
  return (
    <Cards least={least ?? (width > height ? 128 : width === height ? 68 : 82)} ratio={`${width} / ${height}`}>
      {all.map((element) => (
        <Card key={element.id} name={element.name} about={element.about} on={!!element.made} onUse={() => void add(element)} drag={() => drag(element)}>
          {(active) => <Preview element={element} look={look} over={over} active={active} />}
        </Card>
      ))}
    </Cards>
  );
}

/** Null when it cannot be put together, for example because the brand's font was deleted. A click then says what is wrong. */
function sceneFor(element: Element, look: Look, over: 'picture' | 'nothing'): Shown | null {
  try {
    return elementScene(element, look, over);
  } catch {
    return null;
  }
}

function Preview({ element, look, over, active }: { element: Element; look: Look; over: 'picture' | 'nothing'; active: boolean }) {
  const shown = useMemo(() => sceneFor(element, look, over), [element, look, over]);
  const [ready, setReady] = useState<Shown | null>(null);
  useEffect(() => {
    if (!shown) return setReady(null);
    let live = true;
    // Without its fonts a text would be drawn in another one. If they cannot be had, that is better than nothing.
    void loadFonts(shown.scene.project, 'card').catch(() => {}).then(() => live && setReady(shown));
    return () => { live = false; };
  }, [shown]);
  return <LivePicture scene={ready && ready.scene} rest={ready?.rest ?? 0} length={ready?.length ?? 0} active={active} />;
}

export function useLook(): Look {
  const brand = useProject((p) => p.brand);
  const product = useProject((p) => p.ad.product);
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const own = useProject((p) => p.assets[p.brand.logoAssetId ?? '']);
  const onCard = useProject((p) => logoOn(p, cardColor(p.brand)));
  const logo = useLogo(own);
  const other = useLogo(onCard === own ? undefined : onCard);
  const cover = useLogo(useProject((p) => showArt(p) ?? undefined));
  const assets = useProject((p) => p.assets);
  // Media comes and goes all the time; only a change of the fonts is a reason to draw everything again.
  const key = Object.values(assets).filter((a) => a.kind === 'font').map((a) => a.id).join();
  const fonts = useMemo(() => Object.fromEntries(key.split(',').filter(Boolean).map((id) => [id, assets[id]!])), [key]);
  return useMemo(() => ({ brand, product, width, height, logo, other, cover, fonts }), [brand, product, width, height, logo, other, cover, fonts]);
}

/** Null until its picture is there. */
function useLogo(asset: Asset | undefined): Logo | null {
  const still = usePicture(asset);
  return useMemo(() => (asset && still ? { asset, still } : null), [asset, still]);
}

const SIDE = 640;
/** A picture of the library, small. Null until it is there. */
function usePicture(asset: Asset | undefined): OffscreenCanvas | null {
  const [still, setStill] = useState<OffscreenCanvas | null>(null);
  const url = asset && mediaUrl(asset, 'original');
  useEffect(() => {
    setStill(null);
    if (!url) return;
    let live = true;
    const image = new Image();
    image.src = url;
    image.decode().then(() => {
      if (!live) return;
      const size = SIDE / Math.max(image.naturalWidth, image.naturalHeight, 1);
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.naturalWidth * size)), Math.max(1, Math.round(image.naturalHeight * size)));
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      setStill(canvas);
    }, () => {});
    return () => { live = false; };
  }, [url]);
  return still;
}
