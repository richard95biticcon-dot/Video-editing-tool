/** Showing the two halves of a recording apart: a screen, and the small camera picture in it. */
import { CAMERA_SCREEN, cameraScreenOf, findClip, turned, type CameraScreen, type Clip } from '@cutroom/core';
import { findCamera } from '../ai/inset';
import { showError, toast } from '../state/app';
import { getProject, getSequence, liveEdit, run, type Edit } from '../state/project';
import type { MenuEntry } from '../ui';
import { openSection } from './inspector/section';

export const SECTION = 'camera-screen';
/** What a clip shows of such a recording. "recorded" is all of it, as it was filmed. */
export type Part = CameraScreen['show'] | 'recorded';
export const PARTS: { value: Part; label: string; menu: string }[] = [
  { value: 'recorded', label: 'Off', menu: 'As it was recorded' }, { value: 'both', label: 'Both', menu: 'Show both apart' },
  { value: 'camera', label: 'Camera', menu: 'Only the camera' }, { value: 'screen', label: 'Screen', menu: 'Only the screen' },
];

/** How a clip is laid out. Null while it shows the recording as it is. */
export function lookOf(clip: Clip): CameraScreen | null {
  const seq = getSequence();
  const at = findClip(seq, clip.id);
  const asset = getProject().assets[clip.assetId ?? ''];
  return at && asset ? cameraScreenOf(seq, at, asset) : null;
}

const within = (share: number): number => Math.min(0.7, Math.max(0.2, share));

/** Changes the layout of clips from one recording. What is not named stays as it is on the first of them. */
export function layOutClips(clips: Clip[], part: Part, change: Partial<CameraScreen> = {}, live = false): void {
  const now = lookOf(clips[0]!);
  const usual = turned(CAMERA_SCREEN, getSequence());
  // Around a screen that is shown whole, the camera got what was left. Nobody chose that size.
  const look = { ...usual, ...now, ...(now?.screen === 'whole' && change.screen === 'fill' ? { share: usual.share } : {}), ...change };
  const shown = part === 'recorded' ? { show: 'screen' as const, screen: 'whole' as const } : { ...look, share: within(look.share), show: part };
  const edit: Edit = { name: 'camera_and_screen', input: { clipIds: clips.map((c) => c.id), ...shown } };
  if (live) liveEdit(`${SECTION} ${clips[0]!.id}`, [edit]);
  else run('camera_and_screen', edit.input as Parameters<typeof run<'camera_and_screen'>>[1]);
}

/** Lays clips out, and looks for the camera picture first when nobody has yet. */
export async function showParts(clips: Clip[], part: Part): Promise<void> {
  const asset = getProject().assets[clips[0]!.assetId!]!;
  try {
    if (!asset.inset && part !== 'recorded' && !(await findCamera(asset.id))) {
      openSection(SECTION, true);
      toast(`No small camera picture was found in "${asset.name}".`, { detail: 'Mark it yourself in the inspector, under Camera and screen.' });
      return;
    }
    layOutClips(clips, part);
    openSection(SECTION);
  } catch (error) {
    if ((error as Error).name !== 'AbortError') showError(error);
  }
}

/** Clips of one recording that is wide enough to be a screen. */
export function screenClips(clips: Clip[]): Clip[] {
  const asset = getProject().assets[clips[0]?.assetId ?? ''];
  return asset?.kind === 'video' && asset.width > asset.height && clips.every((c) => c.kind === 'video' && c.assetId === asset.id) ? clips : [];
}

export function partEntries(ids: string[]): MenuEntry {
  const seq = getSequence();
  const clips = screenClips(ids.flatMap((id) => findClip(seq, id)?.clip ?? []));
  const now = clips.length ? (lookOf(clips[0]!)?.show ?? 'recorded') : null;
  return clips.length > 0 && { label: 'Camera and screen', items: PARTS.map(({ value, menu }) => ({ label: menu, checked: value === now, run: () => void showParts(clips, value) })) };
}
