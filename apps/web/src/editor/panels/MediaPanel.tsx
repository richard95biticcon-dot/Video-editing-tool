import { Plus, Upload, Video } from 'lucide-react';
import { useEffect, useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent, type SyntheticEvent } from 'react';
import { keysOf } from '../../keys/store';
import { hasFiles } from '../../lib/drag';
import { cx } from '../../lib/format';
import { comboOf } from '../../lib/shortcuts';
import { record } from '../../record';
import { showError } from '../../state/app';
import { useProject } from '../../state/project';
import { filesFromDrop, importFiles, reportImport } from '../../state/uploads';
import { useReveal } from '../../state/view';
import { Button, Dialog, IconButton, Menu, Splitter } from '../../ui';
import { paste as pasteClips } from '../actions';
import { addLines, currentFolder, isLink, tellFailed } from './media/actions';
import { MediaDialogs } from './media/dialogs';
import { Library, importEntries } from './media/Library';
import css from './media/media.module.css';
import { useHovering } from './media/moving';
import { SourceViewer } from './media/SourceViewer';
import { Stock } from './media/Stock';
import { openSource, setMedia, useMedia } from './media/store';
import { Uploads } from './media/Uploads';
import { Panel, PanelTabs, useSize } from './parts';

/** Below this the viewer is too small to judge a picture by, so it opens as a window. */
const NARROW = 280;
/** Below this there is no room for the viewer and the library together. */
const LOW = 400;

/** Not in a text field, and not in a window that was opened from here: those tell the panel too, but are not inside of it. */
const isInside = ({ target, currentTarget }: SyntheticEvent): boolean => currentTarget.contains(target as Node) && !(target as HTMLElement).closest('input, textarea');
/** Some sets of keys insert with it. */
const pasteCopied = (): void => pasteClips(keysOf('edit.paste-insert').includes('mod+v') ? 'insert' : 'place');

export function MediaPanel() {
  const root = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(root);
  const { tab, binId, source: sourceId, large, viewerHeight } = useMedia();
  const source = useProject((p) => (sourceId ? p.assets[sourceId] : undefined));
  const folder = useProject((p) => (binId ? p.bins[binId]?.name : undefined));
  const wanted = useReveal((s) => s.assetId);
  const [over, setOver] = useHovering();
  useEffect(() => {
    if (wanted) setMedia({ tab: 'library' });
  }, [wanted]);

  const close = () => openSource(null);
  const windowed = source && (large || (width > 0 && width < NARROW));
  const inline = source && !windowed && tab === 'library';
  const alone = inline && height < LOW;
  const max = Math.max(200, height - 150);

  const drop = {
    // On the way down, so that a folder which takes the drop itself still switches this highlight off.
    onDragOverCapture: (event: DragEvent) => setOver(hasFiles(event) && !(event.target as HTMLElement).closest('[data-folder-drop]')),
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDropCapture: () => setOver(false),
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      filesFromDrop(event.dataTransfer).then((files) => importFiles(files, { binId: currentFolder() })).catch(reportImport);
      setMedia({ tab: 'library' });
    },
  };

  const unanswered = useRef(0);
  /** The key pastes copied clips everywhere else. Here the browser is asked first: a copied picture or link belongs in the library. */
  const pasteKey = (event: KeyboardEvent) => {
    if (comboOf(event.nativeEvent) !== 'mod+v' || !isInside(event)) return;
    event.stopPropagation();
    // Safari says nothing while no text field has the focus.
    unanswered.current = window.setTimeout(pasteCopied, 150);
  };
  const paste = (event: ClipboardEvent) => {
    if (!isInside(event)) return;
    clearTimeout(unanswered.current);
    const files = [...event.clipboardData.files];
    const lines = event.clipboardData.getData('text').split('\n').map((line) => line.trim()).filter(isLink);
    event.preventDefault();
    if (files.length) void importFiles(files.map((file) => ({ file })), { binId: currentFolder() }).catch(reportImport);
    else if (!lines.length) pasteCopied();
    else addLines(lines, currentFolder()).then(({ failed, feeds }) => {
      tellFailed(failed);
      if (feeds.length) setMedia({ dialog: { type: 'link', feeds } });
    }).catch((error) => showError(error));
  };

  return (
    <Panel className={css.media} onKeyDown={pasteKey} onPaste={paste} {...drop}>
      <PanelTabs label="Media" value={tab} onChange={(next) => setMedia({ tab: next })} options={[{ value: 'library', label: 'Library' }, { value: 'stock', label: 'Free stock' }]}>
        <IconButton size="sm" label="Record camera or screen" icon={<Video size={14} />} onClick={record} />
        <Menu align="end" trigger={<Button size="sm" icon={<Plus size={13} />}>Import</Button>} entries={importEntries} />
      </PanelTabs>
      <div ref={root} className={css.views}>
        {inline && (
          <div className={css.viewerSpace} style={alone ? { flex: 1 } : { height: Math.min(viewerHeight, max) }}>
            <SourceViewer key={source.id} asset={source} onClose={close} />
          </div>
        )}
        {inline && !alone && <Splitter axis="y" label="Height of the source viewer" value={Math.min(viewerHeight, max)} min={200} max={max} onChange={(next) => setMedia({ viewerHeight: next })} onReset={() => setMedia({ viewerHeight: 300 })} />}
        {tab === 'library' ? !alone && <Library /> : <Stock />}
        <Uploads />
      </div>
      <div className={cx(css.dropHint, over && css.shown)} aria-hidden>
        <span><Upload size={14} />Drop to add {folder ? `to "${folder}"` : 'to your media'}</span>
      </div>
      <Dialog open={Boolean(windowed)} onClose={() => (width < NARROW ? close() : setMedia({ large: false }))} title={source?.name ?? ''} width={960}>
        {source && <SourceViewer key={source.id} asset={source} large onClose={close} />}
      </Dialog>
      <MediaDialogs />
    </Panel>
  );
}
