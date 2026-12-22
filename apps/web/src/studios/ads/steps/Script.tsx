import type { AdScript, AdWorkspace } from '@cutroom/core';
import { Clock, Copy, MoreHorizontal, Plus, RefreshCw, Sparkles, Square, Trash2, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { openSettings } from '../../../state/app';
import { run, useProject } from '../../../state/project';
import { Button, IconButton, Menu, Spinner, Tip } from '../../../ui';
import { concernsIn } from '../craft/check';
import { fitStructures, LENGTHS, paceOf, structureOf, wordBudget } from '../craft/script';
import { beatTimes, totalSeconds } from '../craft/timing';
import { countWords } from '../craft/wording';
import { fitTimes, writeNewScript } from '../flow';
import { BeatBar } from '../parts/BeatBar';
import { EditText, typing } from '../parts/EditText';
import { angleOf, contextFor, goTo, oneStep, openScript, pickedAngles, pickedHooks, setOpen, useAd, useClaude, useDoing, useOpen } from '../state';
import { BeatRow } from './BeatRow';
import { ScriptMaker } from './ScriptMaker';
import { frontHook, ScriptPanel, useFront } from './ScriptPanel';
import css from './script.module.css';

export function ScriptStep() {
  const ad = useAd();
  const script = openScript(ad, useOpen((s) => s.scriptId));
  const writing = useDoing((s) => s.script);
  const [maker, setMaker] = useState<{ replace: AdScript | null } | null>(null);
  return (
    <div className={css.step}>
      {writing && <p className={css.working}><Spinner size={12} /><span>{writing.label}{writing.count ? `, beat ${writing.count}` : ''}</span><button type="button" onClick={writing.stop}><Square size={9} fill="currentColor" />Stop</button></p>}
      {script ? <Editor ad={ad} script={script} onWrite={(replace) => setMaker({ replace })} /> : !writing && <NoScript onChoose={() => setMaker({ replace: null })} />}
      {maker && <ScriptMaker replace={maker.replace} onClose={() => setMaker(null)} />}
    </div>
  );
}

function NoScript({ onChoose }: { onChoose: () => void }) {
  const ad = useAd();
  const claude = useClaude();
  const angle = angleOf(ad, pickedHooks(ad)[0]?.angleId ?? pickedAngles(ad)[0]?.id ?? null);
  const { facts } = contextFor(ad, angle);
  const best = useMemo(() => fitStructures(facts, angle).slice(0, 3), [facts, angle]);
  return (
    <div className={css.empty}>
      <div>
        <h1>What happens after the hook</h1>
        <p>One script runs behind all of your hooks. Each of these has worked for many products. They differ in what the viewer learns, and when.</p>
        <div className={css.fits}>
          {best.map(({ structure, reason, real }, i) => (
            <article key={structure.id}>
              <h2>{structure.name}</h2>
              <BeatBar beats={structure.beats.map((b, n) => ({ id: String(n), role: b.role, name: b.name, seconds: b.share }))} />
              <p>{reason}{real && ` ${real}`}</p>
              <Button variant={i ? 'secondary' : claude ? 'ai' : 'primary'} icon={claude ? <Sparkles size={14} /> : <Wand2 size={14} />} onClick={() => void writeNewScript({ structure })}>Write this one</Button>
            </article>
          ))}
        </div>
        <small><button type="button" onClick={onChoose}>All structures and lengths</button>{!ad.product.name && <> The lines stay general until the product is filled in. <button type="button" onClick={() => goTo('product')}>Add your product</button></>}{!claude && <> Written from proven lines with your facts. With a Claude key it is written for you. <button type="button" onClick={() => openSettings('keys')}>Add a key</button></>}</small>
      </div>
    </div>
  );
}

/** The scripts of this project as tabs. More than one is for testing the body or the ending. */
export function ScriptTabs({ script, onAdd }: { script: AdScript; onAdd?: () => void }) {
  const ad = useAd();
  return (
    <nav className={css.scripts} aria-label="Scripts">
      {ad.scripts.map((s) => <button key={s.id} type="button" aria-current={s === script || undefined} title={s.title} onClick={() => setOpen({ scriptId: s.id, cardId: null })}>{s.title}</button>)}
      {onAdd && <IconButton size="sm" label="Write another script, to test the body or the ending" icon={<Plus size={14} />} onClick={onAdd} />}
    </nav>
  );
}

function Editor({ ad, script, onWrite }: { ad: AdWorkspace; script: AdScript; onWrite: (replace: AdScript | null) => void }) {
  const assets = useProject((p) => p.assets);
  const cardId = useOpen((s) => s.cardId);
  const { hookId } = useFront();
  const writing = useDoing((s) => s.script);
  const claude = useClaude();
  const beat = script.beats.find((b) => b.id === cardId) ?? script.beats[0]!;
  const pace = paceOf(ad.voice.speed);
  const hooks = pickedHooks(ad).length;
  const concerns = useMemo(() => concernsIn(script, ad.product, ad.platforms, pace), [script, ad.product, ad.platforms, pace]);
  const times = useMemo(() => beatTimes(ad, assets, script, frontHook(ad.hooks, hookId)), [ad, assets, script, hookId]);
  const [playing, setPlaying] = useState<string | null>(null);
  const onTime = useCallback((seconds: number) => setPlaying(times.find((t) => seconds >= t.start && seconds < t.start + t.seconds)?.id ?? null), [times]);
  useEffect(() => void document.querySelector(`[data-beat="${cardId}"]`)?.scrollIntoView({ block: 'nearest' }), [cardId]);
  const words = script.beats.reduce((n, b) => n + countWords(b.vo), 0);
  const total = totalSeconds(times);
  const target = LENGTHS.reduce((best: number, l) => (Math.abs(l - total) < Math.abs(best - total) ? l : best), 30);
  const structure = structureOf(script.structureId);
  const copy = () => {
    const beats = script.beats.map(({ role, name, vo, overlay, visual, shotId, seconds, source }) => ({ role, name, vo, overlay, visual, shotId, seconds, source }));
    const made = run('add_script', { title: `${script.title}, copy`, structureId: script.structureId, angleId: script.angleId, beats }, oneStep('Copy a script'));
    if (made) setOpen({ scriptId: made.output.scriptId, cardId: null });
  };
  return (
    <div className={css.page}>
      <section className={css.main}>
        <header className={css.head}>
          <ScriptTabs script={script} onAdd={() => onWrite(null)} />
          <Button size="sm" busy={!!writing} variant={claude ? 'aiSoft' : 'secondary'} icon={claude ? <Sparkles size={13} /> : <RefreshCw size={13} />} onClick={() => onWrite(script)}>Write it again</Button>
          <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={[{ label: 'Copy this script', icon: <Copy size={14} />, run: copy }, { label: 'Delete this script', icon: <Trash2 size={14} />, tone: 'danger', run: () => run('remove_ideas', { ids: [script.id] }) }]} />
        </header>
        <div className={css.title}>
          <EditText bare single label="Name of the script" value={script.title} {...typing(`title ${script.id}`, (title) => [{ name: 'set_script', input: { scriptId: script.id, title } }])} />
          <p>
            <b>{total.toFixed(1)} s</b>
            <Tip label={`At ${pace.toFixed(1)} words a second, with some of the time left to the picture`}><span data-over={words > wordBudget(total, pace) * 1.12 || undefined}>{words} of {wordBudget(total, pace)} words</span></Tip>
            {structure && <Tip label={structure.summary}><span>{structure.name}</span></Tip>}
            {Math.abs(total - target) > 0.4 && <button type="button" onClick={() => fitTimes(script, target)}><Clock size={11} />Fit to {target} s</button>}
          </p>
          <BeatBar beats={script.beats.map((b, i) => ({ id: b.id, role: b.role, name: b.name, seconds: times[i]!.seconds }))} openId={beat.id} playingId={playing} onOpen={(id) => setOpen({ cardId: id })} />
        </div>
        <div className={css.columns} aria-hidden><span>Beat</span><span>Voice</span><span>Text on screen</span><span>What we see</span></div>
        <ol className={css.beats}>
          {script.beats.map((b, i) => <BeatRow key={b.id} script={script} beat={b} index={i} pace={pace} open={b === beat} playing={playing === b.id} hooks={i === 0 ? hooks : 0} concerns={concerns.filter((c) => c.beatId === b.id)} />)}
        </ol>
      </section>
      <ScriptPanel script={script} beat={beat} concerns={concerns} times={times} onTime={onTime} />
    </div>
  );
}
