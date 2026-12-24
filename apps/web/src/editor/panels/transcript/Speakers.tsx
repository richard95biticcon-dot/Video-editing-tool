import { isNumbered, sameName, SPEAKER_COLORS } from '@cutroom/core';
import { ChevronDown, ScanFace, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { labelSpeakers } from '../../../ai/who';
import { clock, cx, plural } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { run, runTogether, select, undo, useProject, useSequence } from '../../../state/project';
import { Button, Field, IconButton, Input, Popover, Toggle } from '../../../ui';
import { openWho } from '../../who/WhoDialog';
import { captionTrack } from '../captions/lines';
import css from './script.module.css';
import { TellAgain, TellApart } from './TellApart';
import type { Span, SpokenWord } from './text';
import { namelessIn, refsOf, voicesIn, type Voice } from './voices';
import type { WordsProps } from './Words';

const undoing = { action: { label: 'Undo', run: undo } };

/** Who can be heard, with their names, colours and labels. */
export function Speakers({ words }: { words: SpokenWord[] }) {
  const project = useProject((p) => p);
  const captions = useSequence(captionTrack);
  const [open, setOpen] = useState(false);
  /** The one whose form is unfolded: a name, or the id of a recording in which nobody has one. */
  const [chosen, setChosen] = useState<string | null>(null);
  const voices = open ? voicesIn(project, words) : [];
  const nameless = open ? namelessIn(words) : [];
  const named = voices.filter((v) => !isNumbered(v.name));
  /** With several recordings it would have to be said which one is meant. The Clips studio has the list of each. */
  const [told, ...others] = [...new Set(voices.flatMap((v) => v.files))];
  const only = told && !others.length ? project.assets[told] : undefined;
  const flip = (id: string) => setChosen(id === chosen ? null : id);
  const fold = (away = false) => {
    setChosen(null);
    if (away) setOpen(false);
  };
  const [labelling, setLabelling] = useState(false);
  const label = async () => {
    setLabelling(true);
    const done = await labelSpeakers().catch((error: unknown) => (showError(error), null));
    setLabelling(false);
    if (!done?.output.labels.length) return;
    setOpen(false);
    select(done.output.labels.map((l) => l.clipId));
    toast(`${plural(done.output.labels.length, 'name label')} added.`, { tone: 'ok', detail: done.output.labels.length === 1 ? 'It is an ordinary title. Move or change it on the timeline.' : 'They are ordinary titles. Move or change them on the timeline.', ...undoing });
  };
  return (
    <Popover open={open} onOpenChange={(now) => { setOpen(now); setChosen(null); }} width={290} trigger={<Button size="sm" variant="ghost" icon={<Users size={13} />}>Speakers</Button>}>
      <div className={css.form}>
        <ul className={css.voices}>
          {voices.map((voice) => (
            <li key={voice.name}>
              <button type="button" aria-expanded={chosen === voice.name} onClick={() => flip(voice.name)}>
                <Dot color={voice.color} /><b>{voice.name}</b><small>{clock(voice.seconds)}</small><ChevronDown size={13} />
              </button>
              {chosen === voice.name && <SpeakerForm voice={voice} others={voices.filter((v) => v !== voice)} onDone={fold} />}
            </li>
          ))}
          {nameless.map((id) => (
            <li key={id}>
              <button type="button" aria-expanded={chosen === id} onClick={() => flip(id)}>
                <Dot /><b>Who speaks in "{project.assets[id]?.name}"?</b><ChevronDown size={13} />
              </button>
              {chosen === id && <><SpeakerForm assetId={id} others={voices} onDone={fold} /><Several assetId={id} /></>}
            </li>
          ))}
        </ul>
        {only && <TellAgain asset={only} />}
        <small>Somebody has the wrong line? Select it in the script and choose "Who says this".</small>
        {captions?.clips.length ? <Toggle checked={captions.captionStyle?.speakerColors ?? false} onChange={(on) => void run('color_captions_by_speaker', { on })} label="Captions in these colours" /> : null}
        <Button block busy={labelling} disabled={!named.length} title={named.length ? undefined : 'Give somebody a name first'} onClick={() => void label()}>Add name labels</Button>
      </div>
    </Popover>
  );
}

function Several({ assetId }: { assetId: string }) {
  const asset = useProject((p) => p.assets[assetId]);
  return asset && <div className={css.several}><p>Or do several people speak in it?</p><TellApart asset={asset} /></div>;
}

const Dot = ({ color }: { color?: string }) => <i className={cx(css.dot, !color && css.nobody)} style={color ? { '--c': color } as CSSProperties : undefined} />;

/**
 * Name, line and colour of one person. Without a voice it says who speaks in a whole recording. `assetId` is the recording it was opened from, and `away`
 * says that a window with their faces opens next.
 */
export function SpeakerForm({ voice, assetId, others, onDone }: { voice?: Voice; assetId?: string; others: Voice[]; onDone: (away?: boolean) => void }) {
  const file = useProject((p) => (assetId ? p.assets[assetId]?.name : undefined));
  const [name, setName] = useState(voice && !isNumbered(voice.name) ? voice.name : '');
  const [about, setAbout] = useState(voice?.about ?? '');
  const [color, setColor] = useState(voice?.color ?? null);
  const [onlyHere, setOnlyHere] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector('input')?.select(), []);
  const typed = name.trim() || voice?.name || '';
  const joins = others.find((v) => sameName(v.name, typed));
  /** The recording in which their face can be shown: the one the form was opened from, before others in which they are heard. */
  const film = useProject((p) => voice && [assetId, ...voice.files].find((id) => p.assets[id ?? '']?.kind === 'video'));
  const save = (): boolean => {
    if (!typed) return false;
    const renamed = typed !== voice?.name;
    const done = runTogether(voice ? `Speaker: ${typed}` : `${typed} speaks`, (o) => {
      if (!voice) run('set_speaker', { words: [{ assetId: assetId! }], name: typed }, o);
      else if (renamed) run('name_speaker', { speaker: voice.name, name: typed, ...(onlyHere && assetId ? { assetId } : {}) }, o);
      // Somebody who was there before keeps their own colour and line.
      if (!joins) run('style_speaker', { speaker: typed, ...(color ? { color } : {}), about: about.trim() }, o);
    });
    if (!done) return false;
    if (voice && joins && !onlyHere) toast(`${voice.name} and ${joins.name} are one person now.`, { tone: 'ok', ...undoing });
    onDone();
    return true;
  };
  const toFace = () => {
    const changed = typed !== voice!.name || about.trim() !== voice!.about || color !== voice!.color;
    if (changed && !save()) return;
    onDone(true);
    openWho(film!, typed);
  };
  return (
    <form ref={form} className={css.person} aria-label={voice ? `Change ${voice.name}` : 'Say who speaks'} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Field label="Name" hint={joins ? `Becomes one person with ${joins.name}.` : undefined}>
        {(id) => <Input id={id} value={name} maxLength={80} placeholder={voice?.name ?? 'Maya Chen'} onChange={(e) => setName(e.target.value)} />}
      </Field>
      {others.length > 0 && (
        <p className={css.same}>The same person as {others.slice(0, 12).map((v) => <button key={v.name} type="button" aria-pressed={joins === v} onClick={() => setName(v.name)}><Dot color={v.color} />{v.name}</button>)}</p>
      )}
      {!joins && (
        <>
          <Field label="Line under the name">{(id) => <Input id={id} value={about} maxLength={120} placeholder="Dermatologist, 14 years" onChange={(e) => setAbout(e.target.value)} />}</Field>
          <div className={css.colors} role="radiogroup" aria-label="Colour">
            {[...new Set([...SPEAKER_COLORS, ...(color ? [color] : [])])].map((c, i) => <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={`Colour ${i + 1}`} style={{ '--c': c } as CSSProperties} onClick={() => setColor(c)} />)}
          </div>
        </>
      )}
      {voice && assetId && voice.files.length > 1 && <Toggle checked={onlyHere} onChange={setOnlyHere} label={`Only in "${file}"`} about="When the same number is somebody else in another recording." />}
      <footer>
        {film && <Button size="sm" variant="ghost" title="Show their face in the recording, so that the picture can follow them" className={css.toFace} icon={<ScanFace size={13} />} onClick={toFace}>Which face?</Button>}
        <Button size="sm" variant="ghost" onClick={() => onDone()}>Cancel</Button>
        <Button size="sm" type="submit" variant="primary" disabled={!typed}>Save</Button>
      </footer>
    </form>
  );
}

/** Makes the names in a transcript clickable. `names` belongs to the words, and `form` anywhere on the page: it opens at the name. */
export function useNames(words: SpokenWord[]): { voices: Voice[]; names: NonNullable<WordsProps['names']>; form: ReactNode } {
  const people = useProject((p) => p.people);
  const voices = useMemo(() => voicesIn(people ? { people } : {}, words), [people, words]);
  /** The one that was clicked: its first word, and where it stands on the page. */
  const [at, setAt] = useState<{ position: number; left: number; top: number } | null>(null);
  const names = useMemo(() => ({
    colors: new Map(voices.map((v) => [v.name, v.color])),
    onOpen: (position: number, name: HTMLElement) => {
      const { left, bottom } = name.getBoundingClientRect();
      setAt({ position, left, top: bottom });
    },
  }), [voices]);
  const word = at && words[at.position];
  const voice = word && voices.find((v) => v.name === word.speaker);
  return {
    voices, names,
    form: at && voice && (
      <Popover open width={270} onOpenChange={(open) => !open && setAt(null)} trigger={<span className={css.anchor} style={{ left: at.left, top: at.top }} />}>
        <SpeakerForm voice={voice} assetId={word.assetId} others={voices.filter((v) => v !== voice)} onDone={() => setAt(null)} />
      </Popover>
    ),
  };
}

export const saysThis = (words: SpokenWord[], span: Span, name: string): boolean => run('set_speaker', { words: refsOf(words, span), name }) !== null;

/** Asks for the name of somebody who is not on the list yet. */
export function AskWho({ onName, onClose }: { onName: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <form className={css.who} onSubmit={(e) => { e.preventDefault(); if (name.trim()) onName(name.trim()); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <Input autoFocus value={name} maxLength={80} aria-label="Who says this" placeholder="Who says this?" onChange={(e) => setName(e.target.value)} />
      <Button type="submit" variant="primary" disabled={!name.trim()}>Set</Button>
      <IconButton label="Cancel" shortcut="esc" icon={<X size={13} />} onClick={onClose} />
    </form>
  );
}
