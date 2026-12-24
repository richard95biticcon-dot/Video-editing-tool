/** What a sign-off needs before it can be built: a colour that the logo can be read on, and its sound. */
import { arrivalFor, groundFor, SIGN_OFFS, signOffGround, tonesOf, type Arrival, type CommandInput, type SignOff } from '@cutroom/core';
import { logoPixels } from '../brandkit/colors';
import { getProject, getSequence } from '../state/project';
import { builtInSound, loudestIn } from './sound';

export type SignOffParts = Pick<CommandInput<'add_sign_off'>, 'ground' | 'sound'>;

async function ground(way: SignOff['id'], arrives: Arrival | null): Promise<Pick<SignOffParts, 'ground'>> {
  const project = getProject();
  // A cover brings its own ground.
  if ((arrives ?? arrivalFor(project, getSequence())) === 'cover') return {};
  const logo = project.assets[project.brand.logoAssetId ?? ''];
  if (!logo) return {};
  try {
    return { ground: groundFor(logo.tones ?? tonesOf(await logoPixels(logo)), signOffGround(way, project), project) };
  } catch {
    // A logo that this browser cannot look into goes on the usual colour. Whoever sees it can change that.
    return {};
  }
}

async function sound(way: SignOff['id']): Promise<Pick<SignOffParts, 'sound'>> {
  const { id, name } = SIGN_OFFS.find((s) => s.id === way)!.sound;
  const asset = await builtInSound(id, name);
  return asset ? { sound: { assetId: asset.id, loudest: await loudestIn(asset) } } : {};
}

/** Both at once. The sound is made the first time, which takes a moment and costs nothing. */
export async function partsFor(way: SignOff['id'], { arrives = null, sound: heard = true, ground: chosen }: { arrives?: Arrival | null | undefined; sound?: boolean; ground?: string | undefined } = {}): Promise<SignOffParts> {
  const [colour, noise] = await Promise.all([chosen ? { ground: chosen } : ground(way, arrives), heard ? sound(way) : {}]);
  return { ...colour, ...noise };
}
