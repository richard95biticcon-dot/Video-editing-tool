/** Takes a layered file apart: what is in it, what becomes a picture, and where the pictures go. */
import type { LayerInfo, LayersOfFile } from '@cutroom/core';
import { Blend, ChevronRight, EyeOff, Folder, Image, Layers2, PaintBucket, PenTool, SquareDashed, Type, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../../lib/api';
import { plural } from '../../../../lib/format';
import { showError, toast } from '../../../../state/app';
import { getProject, undo, useProject, useSequence } from '../../../../state/project';
import { Button, Dialog, Empty, Progress, Segmented, Spinner } from '../../../../ui';
import { openFolder, setMedia } from '../store';
import css from './layers.module.css';
import { aboutLayer, begin, chosen, firstChoice, fold, only, rowsOf, stateOf, toggle, withoutTextAndBackground, type Choice, type Each } from './plan';
import { placeLayers, takeLayers, type Fit } from './work';

const ICONS: Record<LayerInfo['kind'], LucideIcon> = { group: Folder, board: SquareDashed, picture: Image, text: Type, shape: PenTool, smart: Layers2, fill: PaintBucket, adjustment: Blend, empty: Image };

const close = (): void => void setMedia({ dialog: null });

/** Opens the folder the pictures are in, with them picked. */
function showPictures(assetIds: string[]): void {
  const { assets } = getProject();
  openFolder(assets[assetIds[0]!]?.binId ?? null);
  setMedia({ picked: assetIds });
}

export function LayersDialog({ id }: { id: string }) {
  const file = useProject((p) => p.assets[id]);
  const [found, setFound] = useState<LayersOfFile | Error | null>(null);
  const [each, setEach] = useState<Each>('layer');
  const [choice, setChoice] = useState<Choice>({ open: new Set(), picked: new Set() });
  const [fit, setFit] = useState<Fit>('contain');
  const [busy, setBusy] = useState<{ done: number; of: number } | null>(null);
  const frame = useSequence((s) => s.width / s.height);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    const leaving = new AbortController();
    api.layers(getProject().id, id, leaving.signal).then((layers) => {
      const first = firstChoice(layers);
      setFound(layers);
      setEach(first);
      setChoice(begin(layers, first));
    }, (error: Error) => leaving.signal.aborted || setFound(error));
    return () => {
      leaving.abort();
      stop.current?.abort();
    };
  }, [id]);

  if (!file) return null;
  const list = found && !(found instanceof Error) && found.layers.length ? found : null;
  const wanted = list ? chosen(list.layers, choice) : [];
  const bare = list && withoutTextAndBackground(list, choice);
  const groups = list && rowsOf(list.layers, new Set()).some((r) => r.layer.layers);

  const take = async (place: boolean) => {
    const mine = (stop.current = new AbortController());
    setBusy({ done: 0, of: wanted.length });
    try {
      const { assetIds, skipped } = await takeLayers(file, wanted, { signal: mine.signal, onDone: (done) => setBusy({ done, of: wanted.length }) });
      if (assetIds.length) {
        const clips = place ? placeLayers(assetIds, fit) : null;
        showPictures(assetIds);
        if (clips) toast(`${plural(clips.length, 'layer')} of "${file.name}" on the timeline.`, { tone: 'ok', detail: clips.length > 1 ? 'They move together. Unlink them to move one by itself.' : 'It lies where it is in the design.', action: { label: 'Undo', run: undo } });
        else if (!place) toast(`${plural(assetIds.length, 'picture')} from "${file.name}".`, { tone: 'ok', detail: 'They are in a folder with the name of the file.' });
      }
      for (const { name, reason } of skipped.slice(0, 3)) toast(`"${name}" was left out.`, { detail: reason });
      close();
    } catch (error) {
      if (!mine.signal.aborted) showError(error, 'The layers could not be taken out.');
      setBusy(null);
    }
  };

  return (
    <Dialog
      open
      onClose={close}
      width={660}
      title="Take the layers apart"
      about={list ? `${file.name}, ${list.width} × ${list.height}. Each picture keeps its transparency and is cut to what is visible.` : file.name}
      footer={
        <>
          {busy ? <div className={css.working}><Progress value={busy.done / busy.of} /><span>{busy.done} of {busy.of}</span></div> : <span className={css.sum}>{list && plural(wanted.length, 'picture')}</span>}
          <Button variant="ghost" onClick={busy ? () => stop.current?.abort() : close}>{busy ? 'Stop' : list || !found ? 'Cancel' : 'Close'}</Button>
          {list && <Button disabled={!wanted.length || Boolean(busy)} onClick={() => void take(false)}>Only into the library</Button>}
          {list && <Button variant="primary" busy={Boolean(busy)} disabled={!wanted.length} onClick={() => void take(true)}>Put them on the timeline</Button>}
        </>
      }
    >
      {!found ? <div className={css.wait}><Spinner size={18} />Reading the layers</div>
        : found instanceof Error ? <Empty icon={<Layers2 size={22} />} title={found.message}>{'hint' in found ? String(found.hint ?? '') : ''}</Empty>
        : !list ? <Empty icon={<Layers2 size={22} />} title="This file has no layers.">It was saved as one picture, which is already in your library. Ask for the file with its layers, or cut the product out: "Cut out the background" is in the same menu.</Empty>
        : (
          <>
            <div className={css.bar}>
              {groups && <Segmented label="What becomes a picture" value={each} onChange={(value) => { setEach(value); setChoice(begin(list, value)); }} options={[{ value: 'layer', label: 'Each layer', title: 'Every layer becomes a picture of its own' }, { value: 'group', label: 'Each group', title: 'Every group becomes one picture' }]} />}
              <span />
              {bare && <Button size="sm" variant="ghost" onClick={() => setChoice(bare)}>Without text and background</Button>}
              <Button size="sm" variant="ghost" onClick={() => setChoice(wanted.length ? { ...choice, picked: new Set() } : begin(list, each))}>{wanted.length ? 'None' : 'All that is visible'}</Button>
            </div>
            <ul className={css.rows} aria-label="Layers" inert={Boolean(busy)}>
              {rowsOf(list.layers, choice.open).map(({ layer, depth }) => <Row key={layer.id} projectId={getProject().id} fileId={id} layer={layer} depth={depth} choice={choice} onChange={setChoice} />)}
            </ul>
            {list.notes.map((note) => <p key={note} className={css.note}>{note}</p>)}
            {Math.abs(list.width / list.height / frame - 1) > 0.02 && (
              <div className={css.shape}>
                <p>The design has another shape than the video.</p>
                <Segmented label="How the design goes into the frame" value={fit} onChange={setFit} options={[{ value: 'contain', label: 'Show all of it' }, { value: 'cover', label: 'Fill the frame', title: 'What reaches out of the frame is not seen' }]} />
              </div>
            )}
          </>
        )}
    </Dialog>
  );
}

function Row({ projectId, fileId, layer, depth, choice, onChange }: { projectId: string; fileId: string; layer: LayerInfo; depth: number; choice: Choice; onChange: (choice: Choice) => void }) {
  const state = stateOf(layer, choice);
  const open = Boolean(layer.layers) && choice.open.has(layer.id);
  // An open group can hold layers that can be pictures even when it cannot be one itself, and the other way round.
  const possible = open ? toggle(layer, { ...choice, picked: new Set() }).picked.size > 0 : !layer.reason;
  const Icon = ICONS[layer.kind];
  const box = `layer-${layer.id}`;
  return (
    <li className={css.row} data-off={!layer.shown || undefined} data-state={state} style={{ paddingLeft: 8 + depth * 18 }}>
      <input
        id={box}
        type="checkbox"
        checked={state === 'all'}
        disabled={!possible}
        ref={(input) => { if (input) input.indeterminate = state === 'some'; }}
        onChange={() => onChange(toggle(layer, choice))}
      />
      {layer.layers ? (
        <button type="button" className={css.fold} aria-expanded={open} aria-label={open ? `Make "${layer.name}" one picture` : `Show what is in "${layer.name}"`} title={open ? 'Make this group one picture' : 'Show what is in it'} onClick={() => onChange(fold(layer, choice))}><ChevronRight size={14} /></button>
      ) : <i />}
      <label htmlFor={box}>
        <span className={css.small}>{layer.reason ? <Icon size={15} /> : <img src={api.layerPicture(projectId, fileId, layer.id)} alt="" loading="lazy" decoding="async" />}</span>
        <span className={css.text}>
          <b title={layer.name}>{!layer.reason && layer.kind !== 'picture' && <Icon size={12} />}{layer.name}</b>
          <small title={layer.reason}>{layer.reason ?? aboutLayer(layer)}</small>
          {layer.lacks.length > 0 && !open && <small className={css.lacks} title={`Photoshop adds this when it shows the file. The picture will not have it: ${layer.lacks.join('; ')}.`}>Without {layer.lacks.join(', ')}</small>}
        </span>
      </label>
      {!layer.shown && <EyeOff size={13} className={css.eye} aria-label="Hidden in the file" />}
      {possible && <Button size="sm" variant="ghost" className={css.only} onClick={() => onChange(only(layer, choice))}>Only this</Button>}
    </li>
  );
}
