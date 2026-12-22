/** The scopes beside the picture. They follow it a few times a second, from a small sample, so playing it stays smooth. */
import type { Player } from '@cutroom/engine';
import { X } from 'lucide-react';
import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { SKIN } from '../../ai/numbers';
import { useSequence } from '../../state/project';
import { setView, useView } from '../../state/view';
import { IconButton, Tip } from '../../ui';
import { SCOPES, SCOPE_KINDS, VECTORS, samplesAcross, vectorAt, type Plot, type ScopeKind } from './plots';
import css from './scopes.module.css';

const PER_SECOND = 8;

export const toggleScope = (kind: ScopeKind): void => void setView(({ scopes }) => ({ notes: false, scopes: SCOPE_KINDS.filter((k) => (k === kind) !== scopes.includes(k)) }));

export function Scopes({ player }: { player: Player }) {
  const kinds = useView((s) => s.scopes);
  const aspect = useSequence((s) => s.width / s.height);
  const shows = useRef(new Map<ScopeKind, (plot: Plot) => void>());
  useEffect(
    () => player.watch(samplesAcross(aspect), PER_SECOND, (sampled) => shows.current.forEach((show, kind) => show(SCOPES[kind].plot(sampled)))),
    [player, aspect, kinds],
  );
  return <aside className={css.scopes} aria-label="Scopes">{kinds.map((kind) => <Scope key={kind} kind={kind} shows={shows} />)}</aside>;
}

function Scope({ kind, shows }: { kind: ScopeKind; shows: RefObject<Map<ScopeKind, (plot: Plot) => void>> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLOutputElement>(null);
  const note = useRef('');
  const pointing = useRef(false);
  const { name, about } = SCOPES[kind];
  useEffect(() => {
    const all = shows.current;
    all.set(kind, (plot) => {
      const el = canvas.current!;
      [el.width, el.height] = [plot.width, plot.height];
      el.getContext('2d')!.putImageData(new ImageData(plot.data, plot.width, plot.height), 0, 0);
      note.current = plot.note;
      if (!pointing.current) words.current!.textContent = plot.note;
    });
    return () => void all.delete(kind);
  }, [kind, shows]);
  // Which brightness is under the pointer.
  const point = (e: PointerEvent<HTMLElement>) => {
    if (kind === 'vectors') return;
    const box = e.currentTarget.getBoundingClientRect();
    const level = kind === 'histogram' ? (e.clientX - box.left) / box.width : 1 - (e.clientY - box.top) / box.height;
    pointing.current = true;
    words.current!.textContent = `${Math.round(Math.min(1, Math.max(0, level)) * 100)}%`;
  };
  return (
    <figure className={css.scope} data-kind={kind}>
      <figcaption>
        <Tip label={about} side="left"><b tabIndex={0}>{name}</b></Tip>
        <output ref={words} />
        <IconButton size="sm" label={`Close the ${kind === 'parade' ? name : name.toLowerCase()}`} icon={<X size={12} />} onClick={() => toggleScope(kind)} />
      </figcaption>
      <div
        className={css.plot} onPointerMove={point}
        onPointerLeave={() => {
          pointing.current = false;
          words.current!.textContent = note.current;
        }}
      >
        <canvas ref={canvas} role="img" aria-label={`${name}. ${about}`} />
        {kind === 'vectors' ? <Wheel /> : <Lines kind={kind} />}
      </div>
    </figure>
  );
}

function Lines({ kind }: { kind: ScopeKind }) {
  const marks = kind === 'histogram' ? [0, 50, 100] : [100, 75, 50, 25, 0];
  return (
    <div className={css.lines} data-across={kind === 'histogram' || undefined} aria-hidden>
      {marks.map((v) => <i key={v} style={{ [kind === 'histogram' ? 'left' : 'bottom']: `${v}%` }}>{v % 50 ? null : <span>{v}</span>}</i>)}
      {kind === 'parade' && ['R', 'G', 'B'].map((channel, i) => <em key={channel} style={{ left: `${(i * 100) / 3}%` }}>{channel}</em>)}
    </div>
  );
}

/** Where strong colours lie, three quarters as bright as they can be. */
const TARGETS = (['R', 'Y', 'G', 'C', 'B', 'M'] as const).map((name, i) => {
  const rgb = [[1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], [1, 0, 1]][i]!.map((v) => v * 0.75);
  return { name, at: vectorAt(rgb[0]!, rgb[1]!, rgb[2]!) };
});
const MID = VECTORS / 2;
/** Skin lies along one line, more or less far out, whether it is light or dark. */
const TOWARDS = (SKIN * Math.PI) / 180;

function Wheel() {
  const end = [MID + MID * Math.cos(TOWARDS), MID - MID * Math.sin(TOWARDS)] as const;
  return (
    <svg className={css.wheel} viewBox={`0 0 ${VECTORS} ${VECTORS}`} aria-hidden>
      <circle cx={MID} cy={MID} r={MID - 0.5} />
      <circle cx={MID} cy={MID} r={MID / 2} />
      <path d={`M0 ${MID}H${VECTORS}M${MID} 0V${VECTORS}`} />
      <path data-skin d={`M${MID} ${MID}L${end[0]} ${end[1]}`} />
      <text data-skin x={end[0] - 4} y={end[1] + 2} textAnchor="end">Skin</text>
      {TARGETS.map(({ name, at: [x, y] }) => (
        <g key={name}>
          <rect x={x - 5} y={y - 5} width={10} height={10} />
          <text x={x + (x > MID ? 9 : -9)} y={y + 3.5} textAnchor={x > MID ? 'start' : 'end'}>{name}</text>
        </g>
      ))}
    </svg>
  );
}
