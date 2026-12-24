/** The menu of whatever is selected in the library. */
import { isFootage, LABEL_COLORS, soundRole, type Asset, type AssetRole, type Bin } from '@cutroom/core';
import {
  ArrowRightToLine, AudioLines, Bookmark, BookOpenText, Clapperboard, Columns2, FileSearch, FileText, Film, Folder, FolderInput, FolderPlus, GitCompareArrows, Image, Info, Layers2, ListChecks, ListEnd, MicVocal, Music, Package, Palette, PencilLine, PictureInPicture2, Play, Plus, Ratio, RefreshCw, Replace, Ruler, Scissors, Sparkles, Split, Star, SwitchCamera, Tag, Trash2, Unplug,
} from 'lucide-react';
import { modelsFor } from '../../../ai/generate';
import { giveToCopilot, openDocument } from '../../../documents/store';
import { findMissing } from '../../../foreign/store';
import { placeBoth } from '../../../record';
import { getProject, useProjectStore } from '../../../state/project';
import { bringScript, writeLike } from '../../../studios/ads/state';
import { fileTakes } from '../../../takes/entries';
import type { MenuEntry } from '../../../ui';
import { openCameras } from '../../cameras/CamerasDialog';
import { openLike } from '../../inspector/Like';
import { openMontage } from '../../montage/open';
import { mayTalk } from '../../paper/lines';
import { openPaper } from '../../paper/PaperDialog';
import { replaceWith } from '../../replace';
import { showSubclip } from '../../sourceLink';
import { filesEntry } from '../../splitScreen';
import * as act from './actions';
import { hasLayers, placeLayers } from './layers/work';
import { LABELS, ROLES, binPath, binsInside, byName } from './listing';
import css from './media.module.css';
import { openFolder, openSearch, openSource, setMedia } from './store';

const pathName = (bins: Record<string, Bin>, bin: Bin): string => binPath(bins, bin.id).map((b) => b.name).join(' / ');

function moveEntries(ids: string[]): MenuEntry[] {
  const { bins, assets } = getProject();
  const inside = new Set(ids.filter((id) => bins[id]).flatMap((id) => [...binsInside(bins, id)]));
  const homes = new Set(ids.map((id) => assets[id]?.binId ?? bins[id]?.parentId ?? null));
  const places = Object.values(bins).filter((b) => !inside.has(b.id)).map((bin) => ({ id: bin.id, name: pathName(bins, bin) })).sort(byName);
  const here = homes.size === 1 ? [...homes][0]! : undefined;
  return [
    { label: 'New folder with these', icon: <FolderPlus size={14} />, run: () => act.newFolder(here ?? null, ids) },
    'line',
    { label: 'All media', checked: here === null, run: () => act.moveTo(ids, null) },
    ...places.map((p): MenuEntry => ({ label: p.name, checked: here === p.id, run: () => act.moveTo(ids, p.id) })),
  ];
}

function roleEntries(ids: string[], files: Asset[]): MenuEntry[] {
  const roles = new Set(files.map((a) => a.role));
  return [
    ...(Object.entries(ROLES) as [AssetRole, string][]).map(([role, label]): MenuEntry => ({ label, checked: roles.size === 1 && roles.has(role), run: () => act.setRole(ids, role) })),
    'line',
    { label: 'None', checked: roles.size === 1 && roles.has(undefined), run: () => act.setRole(ids, null) },
  ];
}

function labelEntries(ids: string[], files: Asset[]): MenuEntry[] {
  const labels = new Set(files.map((a) => a.label));
  const only = (label: Asset['label']) => labels.size === 1 && labels.has(label);
  return [
    ...LABEL_COLORS.map((label): MenuEntry => ({ label: LABELS[label], icon: <i className={css.dot} data-label={label} />, ...(only(label) ? { checked: true } : {}), run: () => act.setLabel(ids, label) })),
    'line',
    { label: 'None', checked: only(undefined), run: () => act.setLabel(ids, null) },
  ];
}

/** Leaves out what does not apply, and lines with nothing between them. */
const tidy = (entries: MenuEntry[]): MenuEntry[] => entries.filter(Boolean).filter((entry, i, all) => entry !== 'line' || (i > 0 && i < all.length - 1 && all[i - 1] !== 'line'));

export function entriesFor(ids: string[]): MenuEntry[] {
  const { assets, bins, searches } = getProject();
  const search = ids.length === 1 ? searches?.[ids[0]!] : undefined;
  if (search) {
    return [
      { label: 'Open', icon: <Folder size={14} />, shortcut: 'enter', run: () => openSearch(search) },
      { label: 'Rename', icon: <PencilLine size={14} />, shortcut: 'f2', run: () => setMedia({ renaming: search.id }) },
      { label: 'Delete the search', icon: <Trash2 size={14} />, tone: 'danger', shortcut: 'del', run: () => act.remove(ids) },
    ];
  }
  const inside = act.allFiles(ids);
  const files = inside.map((id) => assets[id]!);
  const folders = ids.filter((id) => bins[id]);
  if (!files.length && !folders.length) return [];
  const [first] = files;
  const single = ids.length === 1 && !folders.length ? first : undefined;
  const lost = files.filter((a) => a.status === 'error' || a.status === 'offline');
  const visual = files.filter((a) => (a.kind === 'video' || a.kind === 'image') && a.status === 'ready');
  const heard = files.filter((a) => a.hasAudio && a.status === 'ready');
  const pictures = files.filter((a) => a.kind === 'image' && a.status === 'ready');
  const papers = files.filter((a) => a.kind === 'document' && a.status === 'ready');
  const selected = useProjectStore.getState().selection.length > 0;
  const hasModel = (kind: string) => modelsFor(kind === 'image' ? 'upscale-image' : 'upscale-video').length > 0;
  const place = files.some(act.canPlace);
  const pair = ids.length === 2 && visual.length === 2 && visual.every((a) => a.kind === 'video');
  const screen = pair && visual.find((a) => a.role === 'screen-recording');
  const camera = pair && visual.find((a) => a.role !== 'screen-recording');
  const beside = folders.length ? null : filesEntry(files);

  return tidy([
    ids.length === 1 && folders.length === 1 && { label: 'Open', icon: <Folder size={14} />, shortcut: 'enter', run: () => openFolder(folders[0]!) },
    lost.some((a) => a.status === 'offline') && { label: 'Find missing files…', icon: <FileSearch size={14} />, run: findMissing },
    lost.some((a) => a.status === 'error') && { label: 'Try again', icon: <RefreshCw size={14} />, run: () => act.retry(lost.filter((a) => a.status === 'error').map((a) => a.id)) },
    single && lost.length > 0 && { label: 'Use another file instead…', icon: <Unplug size={14} />, run: () => act.relink(single) },
    lost.length > 0 && 'line',
    single?.kind === 'document' && single.status === 'ready' && { label: 'Read it', icon: <BookOpenText size={14} />, shortcut: 'enter', run: () => openDocument(single.id) },
    single?.kind === 'document' && single.status === 'ready' && getProject().kind === 'ad' && { label: 'Use it as a script…', icon: <FileText size={14} />, run: () => bringScript(single.id) },
    papers.length > 0 && { label: papers.length > 1 ? `Give ${papers.length} documents to the copilot` : 'Give it to the copilot', icon: <Sparkles size={14} />, tone: 'ai', run: () => giveToCopilot(papers.map((a) => a.id)) },
    place && { label: 'Add at the playhead', icon: <Plus size={14} />, ...(folders.length ? {} : { shortcut: 'enter' }), run: () => act.add(ids) },
    place && { label: 'Insert and push later clips', icon: <ArrowRightToLine size={14} />, run: () => act.add(ids, 'insert') },
    place && { label: 'Overwrite what is there', icon: <Replace size={14} />, run: () => act.add(ids, 'overwrite') },
    place && { label: 'Add at the end', icon: <ListEnd size={14} />, run: () => act.add(ids, 'append') },
    single && hasLayers(single) && { label: 'Take the layers apart…', icon: <Layers2 size={14} />, run: () => setMedia({ dialog: { type: 'layers', id: single.id } }) },
    files.length > 0 && files.every((a) => a.layer) && { label: single ? 'Add where it is in the design' : 'Put together as in the design', icon: <Layers2 size={14} />, run: () => placeLayers(inside) },
    beside && { icon: <Columns2 size={14} />, ...beside },
    screen && camera && { label: 'Add as screen with camera', icon: <PictureInPicture2 size={14} />, run: () => placeBoth(screen, camera) },
    heard.some(mayTalk) && { label: `First cut from ${single ? 'this' : 'these'}…`, icon: <ListChecks size={14} />, run: () => openPaper(files.filter((a) => a.status === 'ready').map((a) => a.id)) },
    (visual.length > 1 || (visual[0]?.kind === 'video' && visual[0].duration > 12)) && { label: `Cut ${visual.length > 1 ? 'these' : 'this'} to music…`, icon: <Music size={14} />, run: () => openMontage({ ids: visual.map((a) => a.id) }) },
    single?.kind === 'audio' && single.status === 'ready' && (single.role ?? soundRole(single)) === 'music' && { label: 'Cut shots to this song…', icon: <Music size={14} />, run: () => openMontage({ songId: single.id }) },
    heard.filter((a) => a.kind === 'video').length > 1 && { label: 'Cut between these cameras…', icon: <SwitchCamera size={14} />, run: () => openCameras(heard.map((a) => a.id)) },
    single?.scenes && single.scenes.length > 0 && { label: `Add shot by shot (${single.scenes.length + 1})`, icon: <Scissors size={14} />, run: () => act.addShots(single) },
    single && act.canPlace(single) && { label: selected ? 'Replace the selected clip' : 'Replace the selected clip (select one first)', icon: <Film size={14} />, disabled: !selected, run: () => void replaceWith(useProjectStore.getState().selection, single.id) },
    single?.kind === 'lut' && { label: 'Use on the selected clips', icon: <Plus size={14} />, run: () => act.add(ids) },
    single && single.status === 'ready' && isFootage(single) && { label: 'Open in the source viewer', icon: <Play size={14} />, shortcut: 'space', run: () => openSource(single.id) },
    fileTakes(files),
    single?.kind === 'video' && single.status === 'ready' && { label: 'Make this timeline like it…', icon: <GitCompareArrows size={14} />, run: () => openLike(single.id) },
    single?.kind === 'video' && single.status === 'ready' && getProject().kind === 'ad' && { label: 'Write a script built like it…', icon: <FileText size={14} />, run: () => writeLike(single.id) },
    single?.subclips?.length && single.status === 'ready' ? { label: 'Subclips', icon: <Bookmark size={14} />, items: single.subclips.map((part) => ({ label: part.name, run: () => showSubclip(single.id, part) })) } : null,
    'line',
    visual.length + heard.length > 0 && {
      label: 'With AI', icon: <Sparkles size={14} />, tone: 'ai', items: [
        heard.length > 0 && { label: heard.every((a) => a.hasTranscript) ? 'Transcribed' : 'Transcribe', icon: <FileText size={14} />, disabled: heard.every((a) => a.hasTranscript), run: () => act.transcribe(heard.filter((a) => !a.hasTranscript).map((a) => a.id)) },
        visual.length > 0 && { label: 'Cut out the background', icon: <Scissors size={14} />, run: () => act.cutOut(visual.map((a) => a.id)) },
        single && visual.length > 0 && hasModel(single.kind) && { label: 'Sharpen', icon: <Ratio size={14} />, run: () => act.sharpen(single) },
        single && heard.length > 0 && modelsFor('clean-voice').length > 0 && { label: 'Clean up the voice', icon: <AudioLines size={14} />, run: () => act.cleanVoice(single) },
        single && heard.length > 0 && modelsFor('change-voice').length > 0 && { label: 'Say it in another voice…', icon: <MicVocal size={14} />, run: () => act.changeVoice(single.id) },
        single && heard.length > 0 && modelsFor('split-sound').length > 0 && { label: 'Split voice, music and effects…', icon: <Split size={14} />, run: () => act.splitSound(single.id) },
        single?.kind === 'image' && { label: 'Bring to life as a video…', icon: <Clapperboard size={14} />, run: () => act.animate(single.id) },
      ],
    },
    visual.some((a) => a.kind === 'video') || heard.length > 0 ? {
      label: 'Measure', icon: <Ruler size={14} />, items: [
        heard.length > 0 && { label: 'Find the pauses', run: () => act.measureFiles(heard.map((a) => a.id), 'silence') },
        visual.some((a) => a.kind === 'video') && { label: 'Find the shots', run: () => act.measureFiles(visual.filter((a) => a.kind === 'video').map((a) => a.id), 'scenes') },
        heard.length > 0 && { label: 'Find the beats', run: () => act.measureFiles(heard.map((a) => a.id), 'beats') },
      ],
    } : null,
    pictures.length > 0 && {
      label: 'Use as', icon: <Image size={14} />, items: [
        { label: pictures.length === 1 ? 'Product picture' : 'Product pictures', icon: <Package size={14} />, run: () => act.useAsProduct(pictures.map((a) => a.id)) },
        single && { label: 'Logo', icon: <Tag size={14} />, run: () => act.useAsLogo(single.id) },
      ],
    },
    files.length > 0 && { label: 'What it is', icon: <Tag size={14} />, items: roleEntries(ids, files) },
    files.length > 0 && { label: 'Colour', icon: <Palette size={14} />, items: labelEntries(ids, files) },
    { label: 'Move to', icon: <FolderInput size={14} />, items: moveEntries(ids) },
    files.length > 0 && !folders.length && { label: files.every((a) => a.favorite) ? 'Remove from favourites' : 'Favourite', icon: <Star size={14} />, run: () => act.toggleFavorite(ids) },
    'line',
    ids.length === 1 && { label: 'Rename', icon: <PencilLine size={14} />, shortcut: 'f2', run: () => setMedia({ renaming: ids[0]! }) },
    files.length > 0 && !folders.length && { label: 'Details and rights…', icon: <Info size={14} />, run: () => setMedia({ dialog: { type: 'details', ids: inside } }) },
    { label: 'Delete…', icon: <Trash2 size={14} />, tone: 'danger', shortcut: 'del', run: () => act.remove(ids) },
  ]);
}
