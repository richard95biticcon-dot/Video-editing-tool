/** Who is who in a recording: a picture of every way in which it is filmed, with a name at each face. What is said here counts for all clips made of it. */
import type { AnglePerson, CameraAngle } from '@cutroom/core';
import { Check, RotateCcw, ScanFace } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from 'react';
import { create } from 'zustand';
import { lookForPeople, spokenIn, useWho, whoNow } from '../../ai/who';
import { Still, useMoments } from '../../kit';
import { clock, list, plural } from '../../lib/format';
import { closeToast, toast, useApp } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, run, undo, useProject } from '../../state/project';
import { Button, Dialog, Empty, Menu, Progress, Spinner, type MenuEntry } from '../../ui';
import { voicesIn, type Voice } from '../panels/transcript/voices';
import { nameAt, nextAsked } from './faces';
import css from './who.module.css';

const useOpen = create<{ on: { assetId: string; voice: string | null } | null }>(() => ({ on: null }));
perProject(useOpen);

/** With a voice, the next click on a face says that it is theirs. */
export const openWho = (assetId: string, voice: string | null = null): void => useOpen.setState({ on: { assetId, voice } });
const close = () => useOpen.setState({ on: null });

export function WhoHost() {
  const on = useOpen((s) => s.on);
  const there = useProject((p) => on !== null && p.assets[on.assetId] !== undefined);
  return on && there ? <WhoDialog key={on.assetId} assetId={on.assetId} first={on.voice} /> : null;
}

/** Pixels across each picture. */
const WIDTH = 640;
const HOW = { told: 'You said so', heard: 'Known by the voices', guess: 'Likely, by the side they sit on', none: 'Nobody can tell yet' };
const LEAST_SURE = ['none', 'guess', 'heard', 'told'] as const;
const quoted = ({ name }: { name: string }): string => `"${name}"`;
const howOf = ({ by }: AnglePerson): keyof typeof HOW => by ?? 'none';

function WhoDialog({ assetId, first }: { assetId: string; first: string | null }) {
  const asset = useProject((p) => p.assets[assetId]!);
  const people = useProject((p) => p.people);
  const told = useProject((p) => p.knownFaces?.[assetId]);
  const who = useWho(assetId);
  const voices = useMemo(() => voicesIn(people ? { people } : {}, spokenIn(assetId)).slice(0, 12), [who, people]);
  const [asking, ask] = useState(first);
  /** Clips that were left as they are by the last click, and a way to frame them too. It is over as soon as something else is said or taken back. */
  const [last, setLast] = useState<{ names: string[]; told: typeof told; frame: () => void } | null>(null);
  const left = last?.told === told ? last : null;
  const message = useRef(0);
  const [looking, setLooking] = useState(true);
  const job = useApp((s) => Object.values(s.jobs).find((j) => j.kind === 'analyze' && j.assetId === assetId && (j.status === 'running' || j.status === 'queued')));
  const stills = useMoments(asset, who.angles.map((a) => a.at), Math.min(WIDTH, asset.width));

  const look = () => {
    setLooking(true);
    // The task list says why it failed.
    void lookForPeople(assetId).catch(() => {}).finally(() => setLooking(false));
  };
  useEffect(look, []);

  const say = (angle: CameraAngle, face: AnglePerson, speaker: string | null, all = false) => {
    const done = run('set_face', { assetId, speaker, at: angle.at, x: face.x, y: face.y, all });
    if (!done) return;
    const { framedAgain, leftAsTheyAre = [] } = done.output;
    setLast(leftAsTheyAre.length ? { names: leftAsTheyAre.map(quoted), told: getProject().knownFaces?.[assetId], frame: () => say(angle, face, speaker, true) } : null);
    ask(nextAsked(whoNow(assetId), voices.map((v) => v.name)));
    // One message at a time: "Undo" takes back the newest step, whichever message it stands in.
    closeToast(message.current);
    message.current = toast(speaker === '' ? 'That was taken back.' : speaker ? `That is ${speaker}.` : 'That is somebody who does not speak.', {
      tone: 'ok', action: { label: 'Undo', run: undo }, ...(framedAgain.length ? { detail: `Framed again: ${list(framedAgain.map(quoted))}.` } : {}),
    });
  };
  const entries = (angle: CameraAngle, face: AnglePerson): MenuEntry[] => [
    { heading: 'Whose face is this?' },
    ...voices.map(({ name }): MenuEntry => ({ label: name, checked: face.name === name, run: () => say(angle, face, name) })),
    'line',
    { label: 'Somebody who does not speak', checked: face.by === 'told' && !face.name, run: () => say(angle, face, null) },
    face.by === 'told' && { label: 'Take back what you said', run: () => say(angle, face, '') },
  ];

  return (
    <Dialog
      open onClose={close} width={900} title="Who is who" about="Following whoever speaks, showing both, and name labels go by this, in every clip of this recording."
      footer={
        <>
          <p className={css.note}>
            {left ? `${list(left.names)} ${left.names.length === 1 ? 'was left as it is' : 'were left as they are'}: framed by hand, or before this was known.` : looking && who.angles.length > 0 && <><Spinner size={12} /> Still looking at more of the recording</>}
          </p>
          {left && <Button onClick={left.frame}>Frame {left.names.length === 1 ? 'it' : 'them'} as well</Button>}
          <Button variant="primary" onClick={close}>Done</Button>
        </>
      }
    >
      {who.angles.length > 0 ? (
        <>
          <div className={css.asked}>
            <p>{asking ? <>Click on the face of <b>{asking}</b>.</> : 'Is a name wrong or missing? Click on the face.'}</p>
            <div role="group" aria-label="Choose somebody, then click on their face">
              {voices.map((v) => <button key={v.name} type="button" aria-pressed={v.name === asking} style={{ '--c': v.color } as CSSProperties} onClick={() => ask(v.name === asking ? null : v.name)}><i />{v.name}</button>)}
            </div>
          </div>
          <div className={css.angles} data-tall={asset.height > asset.width || undefined}>
            {who.angles.map((angle) => (
              <figure key={angle.shots[0]!.start}>
                <div className={css.picture} style={{ aspectRatio: `${asset.width || 16} / ${asset.height || 9}` }}>
                  {stills.has(angle.at) ? <Still image={stills.get(angle.at)} /> : <span><Spinner size={16} /></span>}
                  {angle.people.map((face, i) => (asking
                    ? <Face key={i} face={face} voices={voices} aria-label={`This is ${asking}`} onClick={() => say(angle, face, asking)} />
                    : <Menu key={i} align="center" trigger={<Face face={face} voices={voices} />} entries={() => entries(angle, face)} />))}
                </div>
                <figcaption>
                  {HOW[LEAST_SURE.find((how) => angle.people.some((p) => howOf(p) === how))!]}
                  <small>{plural(angle.shots.length, 'shot')}, {clock(angle.shots.reduce((sum, s) => sum + s.end - s.start, 0))}</small>
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      ) : looking ? (
        <div className={css.waiting} role="status">
          <p>{job?.message ?? (job?.status === 'queued' ? 'Waiting for its turn' : 'Looking at the recording')}</p>
          <Progress value={job?.status === 'running' ? job.progress : null} tone="ai" />
          <small>Only the parts that say the most are looked at, in this browser and for free. You can close this: it goes on.</small>
        </div>
      ) : (
        <Empty icon={<ScanFace size={24} strokeWidth={1.6} />} title={asset.scenes ? 'No face was found in this recording.' : 'It could not be found out where the camera changes.'} actions={<Button icon={<RotateCcw size={13} />} onClick={look}>Look again</Button>}>
          {asset.scenes ? 'Faces that are small, turned away or half covered are missed.' : 'Without that, two people who take turns in the picture cannot be told apart.'}
        </Empty>
      )}
    </Dialog>
  );
}

/** The box around a face with the name under it, or above it where the picture ends. */
function Face({ face, voices, ...rest }: { face: AnglePerson; voices: Voice[] } & ComponentProps<'button'>) {
  const { x, y, w, h, name } = face;
  const how = howOf(face);
  const color = voices.find((v) => v.name === name)?.color;
  return (
    <button
      type="button" className={css.face} title={HOW[how]} data-how={how} data-low={y + h > 0.86 || undefined} aria-label={`${nameAt(face)} ${HOW[how]}`} {...rest}
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 140}%`, height: `${h * 130}%`, ...(color ? { '--c': color } : {}) } as CSSProperties}
    >
      <span>{how === 'told' ? <Check size={11} strokeWidth={3} /> : color && <i />}{nameAt(face)}</span>
    </button>
  );
}
