/** Filming the lines of an ad. Every take that is kept goes onto the card whose words it says, with its own sound. */
import { isSpokenInShot, speakingSeconds, type Asset } from '@cutroom/core';
import { ensureTranscripts } from '../../../ai/actions';
import { onlyQuiet, openRecorder, spokenPart, type Kept } from '../../../record';
import { showError, toast } from '../../../state/app';
import { run, useProjectStore, type RunOptions } from '../../../state/project';
import { sourceOf } from '../craft/match';
import { getAd, oneStep } from '../state';
import { findCard, setCard, type Card } from './card';

/** The line is spoken in the shot itself. */
export const isFilmed = isSpokenInShot;

/** The captions come from the words in the recordings. */
const writeDown = (assetIds: string[]): void => { if (assetIds.length) void ensureTranscripts(assetIds).catch(showError); };

/** For footage from elsewhere: whether its own sound says the line. Where the line ends follows from the number of its words, until somebody sets it. */
export function setSpoken(card: Card, asset: Asset, spoken: boolean): void {
  if (!spoken) {
    setCard(card, { voAssetId: null, sourceOut: null });
    return;
  }
  setCard(card, { voAssetId: asset.id, sourceOut: Math.min(asset.duration, card.sourceIn + speakingSeconds(card.vo, getAd().voice.speed)) });
  writeDown([asset.id]);
}

/** Oldest first. */
export const takesOf = (cardId: string, assets: Readonly<Record<string, Asset>>): Asset[] => Object.values(assets).filter((a) => a.filmedFor === cardId).sort((a, b) => a.createdAt - b.createdAt);

/** Puts a take on its card, from the first word to the last. True when somebody speaks in it: then it brings its own voice. */
function putTake(card: Card, asset: Asset, options?: RunOptions): boolean {
  const speaks = asset.hasAudio && Boolean(card.vo.trim()) && !onlyQuiet(asset.duration, asset.silences);
  const { start, end } = spokenPart(asset.duration, speaks ? asset.silences : []);
  setCard(card, { assetId: asset.id, sourceIn: start, source: sourceOf(asset), jobId: null, ...(speaks ? { voAssetId: asset.id, sourceOut: end } : {}) }, options);
  return speaks;
}

export function chooseTake(card: Card, asset: Asset): void {
  if (putTake(card, asset)) writeDown([asset.id]);
}

/** Waits until the pauses in its sound are known. Without them, after half a minute, the whole take is used. */
export function measured(assetId: string): Promise<Asset | null> {
  const now = () => useProjectStore.getState().project?.assets[assetId] ?? null;
  const ready = (asset: Asset | null) => !asset || asset.silences !== undefined || asset.status !== 'processing';
  return new Promise((resolve) => {
    const settle = () => {
      off();
      clearTimeout(timer);
      resolve(now());
    };
    const off = useProjectStore.subscribe(() => ready(now()) && settle());
    const timer = setTimeout(settle, 30_000);
    if (ready(now())) settle();
  });
}

/** What the filming left on a card. */
export interface Filmed {
  card: Card;
  asset: Asset;
  /** The take says the line of the card itself. */
  speaks: boolean;
}

/** Opens the recording window with these lines, and puts every take that is kept on its card. Resolves when the window is closed. */
export async function filmLines(cards: Card[], by?: { how: RunOptions; openedBy: string }): Promise<Filmed[]> {
  const filmed = new Map<string, Filmed>();
  const kept = async ({ files, line }: Kept): Promise<void> => {
    const made = files.camera ?? files.screen;
    const asset = made && (await measured(made.id));
    if (!asset || !line) return;
    // Where nobody speaks, what can be heard while the product is filmed is no line.
    const card = findCard(line.id, cards.find((c) => c.id === line.id)?.quiet);
    if (!card) {
      toast(`The card of "${asset.name}" is gone.`, { detail: 'The take is in your library.' });
      return;
    }
    const step = by?.how ?? oneStep('Film a line');
    run('set_asset', { assetIds: [asset.id], filmedFor: card.id }, step);
    filmed.set(card.id, { card, asset, speaks: putTake(card, asset, step) });
  };
  const lines = cards.map((c) => ({ id: c.id, name: c.name, text: c.vo, scene: c.visual, filmed: isFilmed(c) }));
  await openRecorder({ title: cards.length > 1 ? 'Film the script' : `Film ${cards[0]!.name}`, shape: 9 / 16, lines, kept, openedBy: by?.openedBy });
  return [...filmed.values()];
}

export async function filmCards(cards: Card[]): Promise<void> {
  const filmed = await filmLines(cards);
  if (!filmed.length) return;
  const spoken = filmed.filter((f) => f.speaks).map((f) => f.asset.id);
  toast(filmed.length > 1 ? `${filmed.length} cards are filmed.` : `"${filmed[0]!.asset.name}" is on its card.`, { tone: 'ok', detail: spoken.length ? 'The takes keep their own sound. The captions follow once the words are written down.' : 'Every take is in your library too, under Recordings.' });
  // One question about the price for all of them, and none for takes that were replaced.
  writeDown(spoken);
}
