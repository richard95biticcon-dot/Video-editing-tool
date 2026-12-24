/** Cuts in time: onto the beat of the music, closer at every other cut of somebody who talks, and smooth where something was cut out. */
import { audibleClips, beatFrames, jumpsOn, musicOn, offBeat, PUNCH, smoothable, type Clip, type Jump } from '@cutroom/core';
import { Music, Sparkles, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ensureTranscripts } from '../../../ai/actions';
import { plural } from '../../../lib/format';
import { showError, toast } from '../../../state/app';
import { getSequence, run, undo, useProject, useProjectStore, useSequence } from '../../../state/project';
import { askCopilot, openLeft } from '../../../state/view';
import { Button, Row, Segmented, Select, SliderNumber, Toggle } from '../../../ui';
import { coverJumps, useEntrances, useJumpsToHide } from '../../cameras/actions';
import { openMontage } from '../../montage/open';
import { findBeats, useListening } from '../listen';
import { PanelBody, Section } from '../parts';
import { cutsOf, picturesOf } from './cuts';
import { setCuts, useCuts } from './store';
import css from './transitions.module.css';

const PACE = 'Look at the pace of this video. Where does it drag, which shots stay too long, and which cuts would feel better on the beat? Tell me what you would change, and change it once I say yes.';

export const Rhythm = () => (
  <PanelBody>
    <Section title="Shots to music" about="Films and photos onto the beat of a song in one go: long shots where it is quiet, short ones where it is full.">
      <Button icon={<Music size={13} />} onClick={() => openMontage()}>Cut shots to music</Button>
    </Section>
    <Beat />
    <PunchIns />
    <Jumps />
    <NewVoices />
    <Section title="Pace" about="The copilot watches the edit and says where it drags.">
      <Button variant="aiSoft" icon={<Sparkles size={13} />} onClick={() => askCopilot(PACE, true)}>Ask where it drags</Button>
    </Section>
  </PanelBody>
);

function Beat() {
  const { beatTrack, every, within } = useCuts();
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const tracks = useMemo(() => picturesOf(seq).filter((t) => cutsOf(t).length > 0), [seq]);
  // Without a choice the b-roll moves, because cuts under a voice are where they are for a reason.
  const track = tracks.find((t) => t.id === beatTrack) ?? tracks.find((t) => t.role === 'broll') ?? tracks.find((t) => t.role === 'main') ?? tracks[0];
  const music = useMemo(() => [...new Map(musicOn({ assets }, seq).map((m) => [m.asset.id, m.asset])).values()], [assets, seq]);
  const { cuts, on, near } = useMemo(() => {
    const gaps = offBeat(track ? cutsOf(track).map((c) => c.at) : [], beatFrames({ assets }, seq, Number(every))).filter((gap) => gap !== null);
    return { cuts: gaps.length, on: gaps.filter((gap) => gap <= 1).length, near: gaps.filter((gap) => gap > 1 && gap <= within * seq.fps).length };
  }, [track, assets, seq, every, within]);
  const talks = useMemo(() => !!track && audibleClips({ assets }, seq).some((c) => c.track.id === track.id), [track, assets, seq]);
  const known = music.some((asset) => asset.beats?.length);

  const move = () => {
    const done = run('snap_cuts_to_beat', { trackId: track!.id, every: Number(every), within });
    if (!done) return;
    const { moved } = done.output;
    toast(moved ? `${plural(moved, 'cut')} moved to the beat.` : 'No cut had to move.', moved ? { tone: 'ok', action: { label: 'Undo', run: undo } } : { detail: 'They are on the beat, too far from one, or there is no spare footage beside them. Let them move further, or choose fewer beats.' });
  };

  if (!music.length) {
    return (
      <Section title="On the beat" about="Moves cuts to the nearest beat of the music, so the picture changes with it.">
        <Button size="sm" icon={<Music size={13} />} onClick={() => openLeft('audio')}>Add music first</Button>
      </Section>
    );
  }
  return (
    <Section title="On the beat" about="Moves cuts to the nearest beat of the music, so the picture changes with it.">
      <ul className={css.music}>{music.map((asset) => <Tune key={asset.id} id={asset.id} name={asset.name} bpm={asset.bpm} known={!!asset.beats?.length} />)}</ul>
      {tracks.length > 1 && <Row label="Cuts on"><Select label="Track whose cuts move" value={track?.id ?? null} options={tracks.map((t) => ({ value: t.id, label: t.name, about: plural(cutsOf(t).length, 'cut') }))} onChange={(id) => setCuts({ beatTrack: id })} /></Row>}
      <Row label="Beats"><Segmented label="Which beats count" value={every} onChange={(value) => setCuts({ every: value })} options={[{ value: '1', label: 'Every', title: 'To any beat' }, { value: '2', label: '2nd', title: 'Only to every second beat' }, { value: '4', label: '4th', title: 'Only to every fourth beat, where a bar usually begins' }]} /></Row>
      <Row label="At most" title="How far a cut may move"><SliderNumber label="How far a cut may move" value={within} min={0.05} max={1.5} step={0.05} digits={2} unit="s" onChange={(value) => setCuts({ within: value })} /></Row>
      {talks && <p className={css.warn}><TriangleAlert size={13} />People talk on this track. Moving its cuts can clip a word.</p>}
      <div className={css.go}>
        <Button variant="primary" disabled={!track || !known} onClick={move}>Move the cuts</Button>
        <p>{!track ? 'There are no cuts on this timeline yet.' : !known ? 'Find the beats of the music first.' : `${on} of ${cuts} on the beat${near ? `, ${near} within reach` : ''}`}</p>
      </div>
    </Section>
  );
}

function Tune({ id, name, bpm, known }: { id: string; name: string; bpm: number | undefined; known: boolean }) {
  const busy = useListening((s) => s[id] ?? false);
  return (
    <li>
      <Music size={13} />
      <span title={name}>{name}</span>
      {known ? <small>{bpm ? `${Math.round(bpm)} BPM` : 'Beats found'}</small> : <Button size="sm" busy={busy} onClick={() => void findBeats(id)}>Find the beats</Button>}
    </li>
  );
}

function PunchIns() {
  const { strength, sentences } = useCuts();
  const [busy, setBusy] = useState(false);
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const selection = useProjectStore((s) => s.selection);
  /** The file with the voice of every shot of somebody who talks: its own, or that of a recorder which is tied to the camera. */
  const voices = useMemo(() => new Map(audibleClips({ assets }, seq).flatMap(({ clip, track }) => [[clip.id, clip.assetId!] as const, ...(track.kind === 'audio' && clip.linkId ? [[clip.linkId, clip.assetId!] as const] : [])])), [assets, seq]);
  const voiceOf = (clip: Clip): string | undefined => voices.get(clip.id) ?? voices.get(clip.linkId ?? '');
  const talking = useMemo(() => {
    const heard = picturesOf(seq).map((t) => ({ main: t.role === 'main', clips: t.clips.filter((c) => c.kind === 'video' && c.enabled && voiceOf(c)) })).filter((t) => t.clips.length);
    // Sound of the b-roll is no voice, and a shot in between would break the change from far to near.
    const story = heard.filter((t) => t.main);
    return (story.length ? story : heard).flatMap((t) => t.clips);
  }, [voices, seq]);
  const chosen = talking.filter((c) => selection.includes(c.id));
  const clips = chosen.length > 1 || (sentences && chosen.length) ? chosen : talking;
  const files = [...new Set(clips.flatMap((c) => voiceOf(c) ?? []))];
  const punched = useMemo(() => talking.filter((c) => c.motionLoop?.id === 'punch-in').map((c) => c.id), [talking]);
  const unheard = useProjectStore((s) => (sentences ? files.filter((id) => !s.transcripts[id]).length : 0));

  const punch = async () => {
    setBusy(true);
    try {
      if (sentences && !(await ensureTranscripts(files))) return;
      // Listening takes a while, and the clips may have changed since.
      const done = run('punch_ins', { strength, splitSentences: sentences, clipIds: stillThere(clips) });
      if (done && !done.output.punchedIn) toast('There was no second clip to go closer on.', { detail: 'Turn on "New sentences too", so that there are cuts to do it at.' });
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title="Punch-ins" about="Goes a little closer at every other cut. It hides jump cuts and keeps a still shot alive.">
      <Row label="Closer by"><SliderNumber label="How much closer" value={strength} min={0.04 / PUNCH} max={0.32 / PUNCH} step={0.01 / PUNCH} scale={100 * PUNCH} unit="%" onChange={(value) => setCuts({ strength: value })} /></Row>
      <Toggle checked={sentences} onChange={(on) => setCuts({ sentences: on })} label="New sentences too" about={`Also cuts where a sentence begins, to have more places for it.${unheard ? ' Listens to the recording first.' : ''}`} />
      <div className={css.go}>
        <Button busy={busy} disabled={!talking.length} onClick={() => void punch()}>Punch in</Button>
        {punched.length > 0 && <Button variant="ghost" onClick={() => run('set_motion', { clipIds: punched, loop: null })}>Take them off</Button>}
        <p>{!talking.length ? 'Nobody talks on this timeline yet.' : clips === chosen ? `On ${plural(chosen.length, 'selected clip')}` : `On ${plural(talking.length, 'clip')} with a voice`}</p>
      </div>
    </Section>
  );
}

function Jumps() {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const selection = useProjectStore((s) => s.selection);
  const all = useMemo(() => smoothable(picturesOf(seq).flatMap((t) => jumpsOn(t, assets, seq.fps))), [assets, seq]);
  const others = useJumpsToHide();
  const isChosen = ({ from, to }: Jump): boolean => selection.includes(from.id) && selection.includes(to.id);
  const chosen = all.filter(isChosen);
  const jumps = chosen.length ? chosen : all;
  const hideable = others.some(isChosen) ? others.filter(isChosen) : others;
  const smooth = all.filter((j) => j.hidden).map(({ to }) => to.id);
  return (
    <Section title="Jumps" about={`Where a pause or some words were cut out of a shot, whoever talks glides across instead of jumping. Best for calm pictures; in busy ones a punch-in hides more.${others.length ? ' Where a second or more is missing, another camera hides it best.' : ''}`}>
      <div className={css.go}>
        <Button disabled={!jumps.length} onClick={() => run('smooth_jumps', chosen.length ? { clipIds: selection } : {})}>Smooth them</Button>
        {hideable.length > 0 && <Button onClick={() => coverJumps(hideable === others ? {} : { clipIds: selection })}>Show another camera</Button>}
        {smooth.length > 0 && <Button variant="ghost" onClick={() => run('set_transition', { clipIds: smooth, type: null })}>Take them off</Button>}
        <p>{!jumps.length && !hideable.length ? 'No shot jumps on this timeline.' : [
          (jumps.length > 0 || !hideable.length) && `${plural(jumps.length, 'jump')}${hideable.length ? ' to smooth' : ''}${chosen.length ? ' in the selection' : ''}${smooth.length ? `, ${smooth.length} smooth` : ''}`,
          hideable.length > 0 && `${plural(hideable.length, 'jump')} that another camera can hide`,
        ].filter(Boolean).join(', ')}</p>
      </div>
    </Section>
  );
}

function NewVoices() {
  const { follows } = useCuts();
  const { cuts, led } = useEntrances();
  return (
    <Section title="Heard first, then seen" about="Where somebody else begins to speak, their voice comes first and their picture a moment later (J cuts). A conversation looks less like a machine cut it.">
      <Row label="Picture after" title="How long after the first word whoever says it is seen"><SliderNumber label="How long after the first word whoever says it is seen" value={follows} min={0.05} max={1} step={0.05} digits={2} unit="s" onChange={(value) => setCuts({ follows: value })} /></Row>
      <div className={css.go}>
        <Button disabled={!cuts} onClick={() => run('voice_first', { seconds: follows })}>Let the voice come first</Button>
        {led > 0 && <Button variant="ghost" onClick={() => run('voice_first', { seconds: 0 })}>Take it off</Button>}
        <p>{cuts ? `${plural(cuts, 'cut')} to somebody else who speaks${led ? `, ${led === cuts ? 'all' : led} with the voice first` : ''}` : 'Nobody else begins to speak at a cut here.'}</p>
      </div>
    </Section>
  );
}

const stillThere = (clips: Clip[]): string[] => {
  const now = new Set(getSequence().tracks.flatMap((t) => t.clips.map((c) => c.id)));
  return clips.map((c) => c.id).filter((id) => now.has(id));
};
