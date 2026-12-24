import type { AdScript } from '@cutroom/core';
import { beatsToTimeline, nobodySpeaks, ROLE_CRAFT, type AdStructure, type BeatRole } from '@cutroom/core/marketing';
import { FileText, Film, FileVideo, Square, Trash2, TriangleAlert, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ClaudeButton } from '../../../kit';
import { plural } from '../../../lib/format';
import { run, useProject } from '../../../state/project';
import { Button, Dialog, IconButton, Segmented, Select, Spinner, Tag, Tip } from '../../../ui';
import { chooseAd, rename, setRole, useDoubts } from '../borrow';
import { lengthFor, lengthsOf, paceOf, readingRoom, ROLE_NAMES, wordBudget } from '../craft/script';
import { scriptAngle, scriptPrice, structuresFor, writeNewScript, type ScriptOrder } from '../flow';
import { BeatBar, TONES } from '../parts/BeatBar';
import { EditText } from '../parts/EditText';
import { angleOf, bringScript, contextFor, oneStep, pickedAngles, pickedHooks, setOpen, useAd, useClaude, useDoing, useOpen, type Doing } from '../state';
import css from './script.module.css';

/** What is being written or read, and a way to stop it. */
export function Working({ of }: { of: Doing }) {
  return <p className={css.working}><Spinner size={12} /><span>{of.label}{of.count ? `, beat ${of.count}` : ''}</span><button type="button" onClick={of.stop}><Square size={9} fill="currentColor" />Stop</button></p>;
}

/** Choose how the ad is built and how long it runs, then let it be written. With `replace` it takes the place of that script. */
export function ScriptMaker({ replace, onClose }: { replace: AdScript | null; onClose: () => void }) {
  const ad = useAd();
  const claude = useClaude();
  const reading = useDoing((s) => s.structure);
  const [argues, setArgues] = useState(replace?.angleId ?? null);
  const angle = angleOf(ad, argues) ?? scriptAngle(ad);
  const hooks = pickedHooks(ad);
  const { awareness } = contextFor(ad, angle);
  const assets = useProject((p) => p.assets);
  const fits = useMemo(() => structuresFor({ ad, assets }, angle), [ad, assets, angle]);
  const openId = useOpen((s) => s.structureId);
  const maker = useOpen((s) => s.maker);
  // Only once this window is there: whatever opens first lies below.
  useEffect(() => {
    if (maker?.choose) void chooseAd();
  }, [maker]);
  const open = fits.find((f) => f.structure.id === openId) ?? fits[0]!;
  const best = fits.find((f) => !f.structure.from);
  const { structure } = open;
  const file = useProject((p) => p.assets[structure.from?.assetId ?? '']?.name);
  const doubt = useDoubts((s) => s[structure.id]);
  const lengths = lengthsOf(structure);
  const [chosen, setChosen] = useState<number | null>(replace ? (lengths.find((l) => Math.abs(l - replace.seconds) <= 3) ?? null) : null);
  const seconds = chosen !== null && lengths.includes(chosen) ? chosen : lengthFor(structure, awareness);
  const [wish, setWish] = useState('');
  const [least, most] = structure.seconds;
  const silent = nobodySpeaks(structure);
  const beats = beatsToTimeline(structure, seconds);
  const round = (n: number) => n.toFixed(n % 1 ? 1 : 0);
  const write = (how: Pick<ScriptOrder, 'by' | 'empty'>) => {
    onClose();
    void writeNewScript({ ...how, structure, seconds, ...(angle ? { angleId: angle.id } : {}), ...(wish.trim() ? { wish } : {}), ...(replace ? { scriptId: replace.id } : {}) });
  };
  return (
    <Dialog
      open onClose={onClose} width={1060}
      title={replace ? `Write "${replace.title}" again` : 'Write a script'}
      about={replace ? 'The words, pictures and voices of this script are replaced. Undo brings them back.' : `A structure decides what the viewer learns, and when. ${ad.structures?.length ? 'Your own come first, then the ones that suit your angle and proof.' : 'The ones that suit your angle and proof come first.'}`}
      footer={
        <>
          <div className={css.makerLength}>
            <Segmented label="Length" value={String(seconds)} options={lengths.map((l) => ({ value: String(l), label: `${l} s` }))} onChange={(v) => setChosen(Number(v))} />
            <small data-off={seconds < least || seconds > most || undefined}>{seconds < least ? `Tight. It usually takes ${least} s.` : seconds > most ? `Long. It usually ends by ${most} s.` : `Room for about ${silent ? `${readingRoom(beats.map((b) => b.duration))} words to read` : `${wordBudget(seconds, paceOf(ad.voice.speed))} words`}`}</small>
          </div>
          <Tip label="Voice, text and picture stay empty. Each beat says what belongs in it."><Button variant="ghost" onClick={() => write({ empty: true })}>Only the beats</Button></Tip>
          {claude && <input className={css.wish} value={wish} aria-label="What the script should be like" placeholder="Set it on a Sunday morning" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') write({ by: 'claude' }); e.stopPropagation(); }} />}
          <Button variant={claude ? 'secondary' : 'primary'} icon={<Wand2 size={14} />} onClick={() => write({ by: 'library' })}>{claude ? 'From the library' : 'Write it'}</Button>
          {claude && <ClaudeButton cost={() => scriptPrice({ structure, seconds, ...(angle ? { angleId: angle.id } : {}) })} onClick={() => write({ by: 'claude' })}>Write with Claude</ClaudeButton>}
        </>
      }
    >
      <div className={css.maker}>
        <div>
          {angle && ad.angles.length > 1 && (
            <label className={css.argues}>
              Argues
              <Select
                label="What the script argues" value={angle.id} onChange={setArgues}
                options={ad.angles.filter((a) => a.picked || a === angle).map((a) => ({ value: a.id, label: a.title, about: inTest(hooks.filter((h) => h.angleId === a.id).length) }))}
              />
            </label>
          )}
          {reading ? <Working of={reading} /> : (
            <div className={css.own}>
              <Button icon={<FileVideo size={14} />} onClick={() => void chooseAd()}>Like an ad you have…</Button>
              {!replace && <Button icon={<FileText size={14} />} onClick={() => { onClose(); bringScript(); }}>A script you have…</Button>}
            </div>
          )}
          <ul role="radiogroup" aria-label="Structure">
            {fits.map((f) => (
              <li key={f.structure.id}>
                <button type="button" role="radio" aria-checked={f === open} onClick={() => setOpen({ structureId: f.structure.id })}>
                  <span><b>{f.structure.name}</b>{nobodySpeaks(f.structure) && <Tag>No voice</Tag>}{f.structure.from ? <Tag>From a video</Tag> : f === best && <Tag tone="accent">Best fit</Tag>}</span>
                  <BeatBar beats={f.structure.beats.map((b, n) => ({ id: String(n), role: b.role, name: b.name, seconds: b.share }))} />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div key={`${structure.id} ${structure.name}`} className={css.structure}>
          {structure.from ? <OwnHead structure={structure} /> : <h3>{structure.name}</h3>}
          <p>{file && `Read from "${file}". `}{open.reason}</p>
          {doubt && <p className={css.real}><TriangleAlert size={14} />{doubt}</p>}
          {open.real && <p className={css.real}><Film size={14} />{open.real}</p>}
          <ol>
            {beats.map((b, i) => (
              <li key={i} data-tone={TONES[b.role]}>
                <time>{round(b.start)}–{round(b.start + b.duration)} s{b.counted && <small>{plural(b.counted.shots, 'shot')}<br />{b.counted.words ? plural(b.counted.words, 'word') : 'no words'}</small>}</time>
                <div>
                  {structure.from && i > 0 && <Select className={css.role!} label={`What beat ${i + 1} is there for`} value={b.role} options={ROLES} onChange={(role) => setRole(structure, i, role as BeatRole)} />}
                  {(!structure.from || !i || b.name !== ROLE_NAMES[b.role]) && <b>{b.name}</b>} {b.goal}<small>{silent ? b.overlay : b.vo}</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Dialog>
  );
}

const inTest = (hooks: number): string => (hooks ? `${plural(hooks, 'hook')} in the test` : 'No hook in the test');
/** What a beat can be there for, after the hook. */
export const ROLES = Object.entries(ROLE_CRAFT).filter(([role]) => role !== 'hook').map(([value, { name, goal }]) => ({ value, label: name, about: goal }));

/** The name of a structure that was read from an ad. */
function OwnHead({ structure }: { structure: AdStructure }) {
  const [name, setName] = useState(structure.name);
  const done = () => (name.trim() && name.trim() !== structure.name ? rename(structure, name.trim()) : setName(structure.name));
  return (
    <header>
      <EditText bare single label="Name of the structure" value={name} onChange={setName} onDone={done} />
      <IconButton size="sm" label="Remove this structure" icon={<Trash2 size={14} />} onClick={() => run('remove_ideas', { ids: [structure.id] }, oneStep('Remove a structure'))} />
    </header>
  );
}
