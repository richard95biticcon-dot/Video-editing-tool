/** Scenes that only have to be filled in, as things to click or drag. How each is laid out is in packages/core/src/readyScenes.ts. */
import { READY_SCENES, usualSeconds, type Project, type ReadyScene } from '@cutroom/core';
import type { Element } from './build';

const productPicture = ({ ad, assets }: Project): string | undefined => ad.product.imageAssetIds.find((id) => assets[id]?.kind === 'image' && assets[id].status === 'ready');

/** The picture a scene is about: the one that is selected, else one of the product, else the person chooses. */
async function choosePicture(title: string, about: string): Promise<string | null> {
  const [{ pickAsset }, { getProject, getSequence, useProjectStore }] = await Promise.all([import('../../../kit'), import('../../../state/project')]);
  const { selection } = useProjectStore.getState();
  const selected = getSequence().tracks.flatMap((t) => t.clips).filter((c) => selection.includes(c.id));
  const [only] = selected.length === 1 && selected[0]!.kind === 'image' ? selected : [];
  return only?.assetId ?? productPicture(getProject()) ?? pickAsset({ title, about, kinds: ['image', 'video'] });
}

function element(ready: ReadyScene): Element {
  const { id, name, about, words, pictures: [wanted] } = ready;
  const usual = usualSeconds(ready);
  const build = (chosen?: string): Element['build'] => (act, { at, seconds, trackId }, project) => {
    const picture = wanted && (chosen ?? productPicture(project));
    // Where no part of the timeline is marked it stays as long as its words need, and they depend on the brand and the product.
    return [act('add_ready_scene', { scene: id, at, ...(seconds === usual ? {} : { duration: seconds }), ...(picture ? { pictures: { [wanted.name]: picture } } : {}), ...(trackId ? { trackId } : {}) }).clipId];
  };
  return {
    id: `scene ${id}`, name, about, words: `scene moving motion graphic template ${words}`, seconds: usual, rest: 0.9, fills: true, build: build(),
    ...(wanted ? {
      prepare: async () => {
        const picture = await choosePicture(wanted.name, wanted.hint);
        return picture ? build(picture) : null;
      },
    } : {}),
  };
}

export const SCENES: Element[] = READY_SCENES.map(element);
