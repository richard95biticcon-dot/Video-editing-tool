/** Cutting something out of a still: click on what should stay, or take away a plain backdrop, then correct it by hand. */
import type { Asset } from '@cutroom/core';
import { Brush, Eraser, MousePointerClick, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ApiFailure } from '../lib/api';
import { cx } from '../lib/format';
import { dragPointer } from '../lib/pointer';
import { listen } from '../lib/shortcuts';
import { getProject } from '../state/project';
import { cutoutName, importFiles } from '../state/uploads';
import { Button, Dialog, IconButton, Progress, Row, Segmented, SliderNumber, Toggle } from '../ui';
import css from './cutout.module.css';
import type { Problem } from './flat';
import type { CutPoint } from './index';
import type { How } from './pictures.worker';
import { pictures, stillOf } from './run';
import { drawStroke, type Stroke } from './strokes';

type Way = 'points' | 'flat';
type Tool = 'click' | 'add' | 'erase';
type Ground = 'checker' | 'black' | 'white' | 'color';

/** What the person did to the picture, step by step, so each step can be undone. */
interface Edit {
  points: CutPoint[];
  strokes: Stroke[];
}

const NOTHING: Edit = { points: [], strokes: [] };

export default function CutOutDialog({ assetId, onDone, onClose }: { assetId: string; onDone: (made: Asset) => void; onClose: () => void }) {
  const asset = getProject().assets[assetId]!;
  const remote = useRef<ReturnType<typeof pictures>>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const original = useRef<ImageBitmap>(null);
  const cut = useRef<ImageBitmap>(null);
  const [url, setUrl] = useState('');
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [way, setWay] = useState<Way>('points');
  const [tool, setTool] = useState<Tool>('click');
  const [ground, setGround] = useState<Ground>('checker');
  const [brush, setBrush] = useState(0.03);
  const [flat, setFlat] = useState({ tolerance: 30, shadow: false });
  const [problem, setProblem] = useState<Problem | null>(null);
  const [steps, setSteps] = useState<Record<Way, Edit[]>>({ points: [], flat: [] });
  const [doing, setDoing] = useState<{ message: string; share: number | null } | null>({ message: 'Opening the picture', share: null });
  const [failure, setFailure] = useState<{ message: string; hint?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  /** Whether there is a cutout to look at. Until then the picture itself is shown. */
  const [shown, setShown] = useState(false);

  const edit = steps[way].at(-1) ?? NOTHING;
  const change = (next: Partial<Edit>) => setSteps((s) => ({ ...s, [way]: [...s[way], { ...edit, ...next }] }));
  const undo = useCallback(() => setSteps((s) => ({ ...s, [way]: s[way].slice(0, -1) })), [way]);
  useEffect(() => listen([{ id: 'app.undo', always: true, run: undo }]), [undo]);
  const fail = useCallback((error: unknown) => {
    const { name, message, hint } = error as ApiFailure;
    if (name !== 'AbortError') setFailure({ message, ...(hint ? { hint } : {}) });
    setDoing(null);
  }, []);
  const tell = useCallback((share: number | null, message?: string) => setDoing((d) => ({ share, message: message ?? d?.message ?? '' })), []);

  useEffect(() => {
    const worker = pictures();
    remote.current = worker;
    const open = async () => {
      const address = stillOf(asset);
      setUrl(address);
      setSize(await worker.call('open', [address]));
      original.current = await createImageBitmap(await (await fetch(address)).blob());
      const found = await worker.call('study', [], tell);
      setProblem(found.problem);
      setFlat((f) => ({ ...f, tolerance: found.tolerance }));
      if (!found.problem) setWay('flat');
      setDoing(null);
    };
    open().catch(fail);
    return () => worker.end();
  }, [asset, fail, tell]);

  const paint = useCallback(() => {
    const context = canvas.current?.getContext('2d');
    if (!context || !original.current) return;
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    if (cut.current) context.drawImage(cut.current, 0, 0, context.canvas.width, context.canvas.height);
    for (const stroke of edit.strokes) drawStroke(context, original.current, stroke);
  }, [edit.strokes]);
  useEffect(paint, [paint, size]);

  const how = useMemo((): How | null => {
    if (way === 'flat') return { by: 'flat', options: { ...flat, points: edit.points } };
    return edit.points.some((p) => p.keep) ? { by: 'points', points: edit.points } : null;
  }, [way, flat, edit.points]);

  // One preview at a time. When the slider moves on meanwhile, only the latest position is worked out next.
  const wanted = useRef<How | null>(null);
  const working = useRef(false);
  const latestPaint = useRef(paint);
  latestPaint.current = paint;
  const ready = !!size && !!original.current;
  useEffect(() => {
    if (!ready) return;
    wanted.current = how;
    if (!how) {
      cut.current = null;
      setShown(false);
      latestPaint.current();
      return;
    }
    if (working.current) return;
    working.current = true;
    const work = async () => {
      let done: How | null = null;
      setDoing({ message: 'Cutting out', share: null });
      while (wanted.current && wanted.current !== done) {
        done = wanted.current;
        const bitmap = await remote.current!.call('preview', [done], tell);
        if (!wanted.current) break;
        cut.current = bitmap;
        setShown(true);
        latestPaint.current();
      }
      setDoing(null);
    };
    setFailure(null);
    work().catch(fail).finally(() => (working.current = false));
  }, [how, ready, fail, tell]);

  const place = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)) };
  };
  const press = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || !ready || saving) return;
    const { x, y } = place(event);
    const { width, height } = canvas.current!;
    const context = canvas.current!.getContext('2d')!;
    if (tool === 'click') {
      // On a plain backdrop a click turns the place around: what is there goes, what is gone comes back.
      const there = context.getImageData(Math.min(width - 1, Math.floor(x * width)), Math.min(height - 1, Math.floor(y * height)), 1, 1).data[3]! > 127;
      change({ points: [...edit.points, { x, y, keep: way === 'flat' ? !there : !event.altKey }] });
      return;
    }
    const stroke: Stroke = { keep: (tool === 'add') !== event.altKey, size: brush, points: [x, y] };
    const finish = () => change({ strokes: [...edit.strokes, stroke] });
    drawStroke(context, original.current!, stroke);
    dragPointer(event, {
      threshold: 0,
      move: ({ event: at }) => {
        const next = place(at);
        stroke.points.push(next.x, next.y);
        drawStroke(context, original.current!, stroke, stroke.points.length / 2 - 2);
      },
      end: finish,
      click: finish,
      cancel: paint,
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const blob = await remote.current!.call('save', [how ?? { by: 'flat', options: flat }, edit.strokes], tell);
      const [made] = await importFiles([{ file: new File([blob], `${cutoutName(asset)}.png`, { type: 'image/png' }) }], { role: 'cutout', binId: asset.binId });
      if (made) onDone(made);
    } catch (error) {
      fail(error);
    }
    setDoing(null);
    setSaving(false);
  };

  const [wide, high] = size ? [size.width, size.height] : [asset.width || 1, asset.height || 1];
  const scale = Math.min(1, 1600 / Math.max(wide, high));
  const about = way === 'flat' ? 'Click on a place that should go, such as the gap in a handle, or on one that should come back.' : 'Click on what should stay. Alt-click on what should go. Each click makes it more exact.';

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Cut out from ${asset.name}`}
      about={about}
      width={1080}
      footer={
        <>
          <div className={css.state} role="status">
            {failure ? <span className={css.failure}><b>{failure.message}</b> {failure.hint}</span> : doing && <><span>{doing.message}</span><Progress value={doing.share} tone="ai" /></>}
          </div>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={saving} disabled={!ready || !how} title={how ? undefined : 'Click on something first'} onClick={() => void save()}>Save as a new picture</Button>
        </>
      }
    >
      <div className={css.body}>
        <div className={css.stage}>
          <div className={cx(css.picture, css[ground])} style={{ aspectRatio: `${wide} / ${high}`, '--shape': wide / high } as React.CSSProperties}>
            {url && <img src={url} alt="" className={cx(css.ghost, !shown && css.untouched)} draggable={false} />}
            <canvas ref={canvas} width={Math.round(wide * scale)} height={Math.round(high * scale)} aria-label="The picture. Click to choose what stays." data-tool={tool} onPointerDown={press} />
            {tool === 'click' && edit.points.map((p, i) => <i key={i} className={css.point} data-keep={p.keep || undefined} data-busy={(doing && i === edit.points.length - 1) || undefined} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />)}
          </div>
        </div>
        <div className={css.side}>
          <Segmented label="How to cut it out" value={way} onChange={setWay} options={[{ value: 'points', label: 'Click to select' }, { value: 'flat', label: 'Plain backdrop' }]} />
          {way === 'flat' && (
            <>
              {problem && <p className={css.hint}>{problem.message} {problem.hint}</p>}
              <Row label="Tolerance" title="How different from the backdrop something may be and still go"><SliderNumber label="Tolerance" min={1} max={100} step={1} digits={0} value={flat.tolerance} onChange={(tolerance) => setFlat((f) => ({ ...f, tolerance }))} /></Row>
              <Toggle label="Keep the shadow" checked={flat.shadow} onChange={(shadow) => setFlat((f) => ({ ...f, shadow }))} />
            </>
          )}
          <div className={css.tools}>
            <IconButton label="Click" icon={<MousePointerClick size={15} />} on={tool === 'click'} onClick={() => setTool('click')} />
            <IconButton label="Bring back with a brush" icon={<Brush size={15} />} on={tool === 'add'} onClick={() => setTool('add')} />
            <IconButton label="Erase with a brush" icon={<Eraser size={15} />} on={tool === 'erase'} onClick={() => setTool('erase')} />
            <IconButton label={steps[way].length ? 'Undo' : 'Nothing to undo'} shortcut="app.undo" icon={<Undo2 size={15} />} disabled={!steps[way].length} onClick={undo} />
          </div>
          {tool !== 'click' && <Row label="Brush size"><SliderNumber label="Brush size" min={0.004} max={0.15} step={0.002} scale={100} unit="%" digits={1} value={brush} onChange={setBrush} /></Row>}
          <Segmented label="Show it on" value={ground} onChange={setGround} options={[{ value: 'checker', label: 'Checker' }, { value: 'black', label: 'Black' }, { value: 'white', label: 'White' }, { value: 'color', label: 'Colour' }]} />
        </div>
      </div>
    </Dialog>
  );
}
