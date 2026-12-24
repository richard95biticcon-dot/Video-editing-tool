/** Everything the AI can do with what is selected, and how it was made if the AI made it. */
import { canReplace, exactFps, isMadeByAi, type Asset, type AssetKind, type AssetRole, type Capability, type Clip } from '@cutroom/core';
import { ArrowUp, Undo2 } from 'lucide-react';
import { useMemo, useState, type ComponentType, type KeyboardEvent } from 'react';
import { CHANGES, SUFFIX } from '../../ai/beyond';
import { followPeople } from '../../ai/framing';
import { CAPABILITY_NAMES, useModels, type Made, type MakeRequest } from '../../ai/generate';
import { clickedOut } from '../../ai/cutOut';
import { clipsHeardWith, clipsOf, stretchOf, voiceClip } from '../../ai/newSound';
import { hears, isInSound } from '../../ai/outcome';
import { AssetSlot, MakeButton, NeedsKey, priceTag, useModel } from '../../kit';
import { ago, list, money } from '../../lib/format';
import { useApp } from '../../state/app';
import { useProject, useSequence } from '../../state/project';
import { askCopilot, openGenerate } from '../../state/view';
import { chooseTake } from '../../takes/clip';
import { Button, Dialog, IconButton, Input, Toggle } from '../../ui';
import { BackgroundSound } from './Background';
import { BadSeconds } from './BadSeconds';
import { KIND_NAMES, assetOf, isMedia } from './clips';
import { CutOut } from './CutOut';
import { ChoiceRow, SliderRow, plain } from './fields';
import { MakeForm, Making, type Words } from './MakeForm';
import css from './making.module.css';
import { NextShot } from './NextShot';
import { QuickJob } from './QuickJob';
import { follow, layParts, swapIn, swapSound, swapWhenMade, useStartedJob } from './remake';
import { aimAt, nameAfter, requestAgain, shapeLike } from './requests';
import { Group, Part, Section } from './section';
import { TakeOut } from './TakeOut';
import { Wider } from './Wider';

export interface Task {
  id: string;
  title: string;
  /** Inside a sentence about what needs a key. */
  short: string;
  words: string;
  about: string;
  action: string;
  /** What does it, by the kind of media. */
  does: Partial<Record<AssetKind, Capability>>;
  prompt?: Partial<Record<AssetKind, Words>>;
  /** What the result is called, after the name of the clip. */
  suffix: string;
  role?: AssetRole;
}

const PARTS: Words = {
  label: 'What is in it, if it is more than a voice, music and effects', example: 'Leave this empty for voice, music and effects. Or name the parts: the host, the guest, the coffee machine', ideas: [
    ['Two people', 'The first speaker, the second speaker, everything else'], ['A song', 'The singing, the music'], ['Street', 'The person who talks, the street around them'],
  ],
};

const TASKS: Task[] = [
  {
    id: 'cutout', title: 'Cut out the background', short: 'cutting out', words: 'remove background transparent cutout matte rotoscope roto magic mask object select product pet person click', action: 'Cut it out', suffix: 'cut out', role: 'cutout',
    about: 'What you want stays, the rest becomes see-through. Put a colour, a blur or another clip behind it.',
    does: { image: 'remove-background', video: 'remove-video-background' },
  },
  {
    id: 'change', title: 'Change what it shows', short: 'changing the picture', words: 'restyle edit relight replace style transfer', action: 'Change it', suffix: 'changed',
    about: 'Say what should be different. Everything else stays as it is.',
    does: { image: 'edit-image', video: 'edit-video' },
    prompt: {
      image: {
        label: 'What should change', example: 'Put it on a marble counter in morning light. Keep the label exactly as it is.', ideas: [
          ['New light', 'Relight it with soft window light from the left. Keep everything else exactly as it is.'],
          ['New place', 'Put it on a marble kitchen counter in morning light. Keep it exactly as it is.'],
          ['More room', 'Show more of the surroundings on every side, as if the camera stood further back. Keep what is there exactly as it is.'],
          ['Tidy up', 'Remove everything that distracts from the main thing. Keep that exactly as it is.'],
        ],
      },
      video: {
        label: 'What should change', example: 'Turn the grey wall into a sunny kitchen. Keep the person exactly as they are.', ideas: [
          ['Golden hour', 'Make it golden hour, with low warm light from the left. Change nothing else.'],
          ['New background', 'Replace the background with a bright kitchen. Keep the person exactly as they are.'],
          ['Clear the scene', 'Remove the people and things in the background. Change nothing else.'],
        ],
      },
    },
  },
  {
    id: 'erase', title: 'Take something out', short: 'taking things out', words: 'remove object erase eraser inpaint person logo watermark sign cable microphone reflection clean plate magic', action: 'Take it out', suffix: SUFFIX.erase,
    about: 'One thing goes, and its place shows what is behind it.',
    does: CHANGES.erase,
  },
  {
    id: 'wider', title: 'Paint beyond the edges', short: 'painting beyond the edges', words: 'outpaint extend expand uncrop widen wider fill the frame black bars reframe generative surroundings', action: 'Paint the rest', suffix: SUFFIX.wider,
    about: 'Fills the frame with more of the scene, so that nothing has to be cut off.',
    does: CHANGES.wider,
  },
  {
    id: 'stretch', title: 'Make the bad seconds again', short: 'new shots for bad seconds', words: 'regenerate only part of a clip fix repair glitch artifact morph hand face wrong redo inpaint in between end frame', action: 'Make them again', suffix: 'mended',
    about: 'A new shot goes from the last good picture to the next good one, and lies exactly over the bad part.',
    does: { video: 'image-to-video' },
  },
  {
    id: 'animate', title: 'Bring it to life', short: 'moving pictures', words: 'animate still image to video', action: 'Animate it', suffix: 'moving',
    about: 'Makes a video that starts with this picture and is as long as the clip.',
    does: { image: 'image-to-video' },
    prompt: {
      image: {
        label: 'What moves', example: 'Steam rises, the camera drifts to the right. The label stays sharp.', ideas: [
          ['Move in', 'The camera moves in slowly and steadily.'], ['Circle it', 'The camera circles slowly to the right.'], ['Light', 'A band of light moves across it from left to right.'], ['One turn', 'It turns once on the spot and stops facing the camera.'],
        ],
      },
    },
  },
  {
    id: 'sharpen', title: 'Sharpen it', short: 'sharpening', words: 'upscale enhance denoise resolution enlarge', action: 'Sharpen it', suffix: 'sharper',
    about: 'Finer detail for footage that is small, soft or noisy.',
    does: { image: 'upscale-image', video: 'upscale-video' },
  },
  {
    id: 'lips', title: 'New words for this mouth', short: 'lip sync', words: 'lip sync lipsync dub voice speak', action: 'Match the lips', suffix: 'new words',
    about: 'The lips follow another voice, so a line can change without filming again.',
    does: { video: 'lipsync' },
  },
  {
    id: 'voice', title: 'Clean up this voice', short: 'cleaning voices', words: 'clean voice noise isolate denoise echo hum', action: 'Clean it up', suffix: 'clean voice',
    about: 'Takes away wind, traffic, music and echo, and leaves the voice.',
    does: { video: 'clean-voice', audio: 'clean-voice' },
  },
  {
    id: 'another', title: 'Say it in another voice', short: 'changing voices', words: 'voice changer conversion convert speech to speech swap speaker narrator anonymous disguise', action: 'Change the voice', suffix: 'another voice', role: 'voiceover',
    about: 'Somebody else says the same words, with the same pauses and the same feeling. The lips still fit.',
    does: { video: 'change-voice', audio: 'change-voice' },
  },
  {
    id: 'apart', title: 'Split voice, music and effects', short: 'splitting recordings', words: 'separate stems take apart unmix isolate vocals instrumental karaoke remove music dialogue background speakers', action: 'Split it', suffix: 'apart',
    about: 'Each gets a track of its own, so that you can turn one off and keep the others.',
    does: { video: 'split-sound', audio: 'split-sound' }, prompt: { video: PARTS, audio: PARTS },
  },
];

export interface TaskProps {
  task: Task;
  capability: Capability;
  clip: Clip;
  asset: Asset;
}
/** Those that need more than words. */
const OWN: Partial<Record<string, ComponentType<TaskProps>>> = { cutout: CutOut, stretch: BadSeconds, wider: Wider, erase: TakeOut };

const sentence = (text: string): string => text[0]!.toUpperCase() + text.slice(1);

export function AiSection({ clips }: { clips: Clip[] }) {
  const clip = clips.length === 1 ? clips[0]! : null;
  const asset = useProject((p) => (clip ? assetOf(p, clip) : undefined));
  const correctable = useProject((p) => !!asset && !!clickedOut(asset, p.assets));
  const models = useApp((s) => s.models);
  const fitting = asset?.status === 'ready' ? TASKS.flatMap((task) => {
    const able = task.does[asset.kind];
    const pointless = task.id === 'cutout' ? asset.hasAlpha && !correctable : able && hears(able) && !isInSound(able, asset);
    const capability = pointless ? undefined : able;
    const known = capability ? (models ?? []).filter((m) => m.capability === capability) : [];
    return known.length ? [{ task, capability: capability!, ready: known.some((m) => m.available) }] : [];
  }) : [];
  // Also the app's own sounds and music, which can be made again in another way.
  const made = asset?.ai && asset.ai.capability !== 'repair-video' && asset;
  const locked = fitting.filter((f) => !f.ready);
  const filmed = clips.every((c) => c.kind === 'video' && c.assetId);
  const films = models?.some((m) => m.capability === 'image-to-video' && m.available);
  return (
    <Section id="ai" title="Do it with AI" words="generate copilot" ai summary={asset && isMadeByAi(asset) ? 'Made with AI' : undefined}>
      <Ask clips={clips} />
      {clip && made && <Origin key={clip.id} clip={clip} asset={made} />}
      {clip && asset && fitting.map(({ task, capability, ready }) => {
        const Form = OWN[task.id] ?? TaskGroup;
        return ready && <Form key={`${clip.id} ${task.id}`} task={task} capability={capability} clip={clip} asset={asset} />;
      })}
      {clip && isMedia(clip) && films && <NextShot key={`${clip.id} next`} clip={clip} />}
      {clips.every(isMedia) && <BackgroundSound clips={clips} />}
      {filmed && <Follow clips={clips} />}
      {locked.length > 0 && (
        <Part words={`key ${locked.map(({ task }) => `${task.title} ${task.words}`).join(' ')}`}>
          <NeedsKey capability={locked[0]!.capability}>{sentence(list(locked.map((l) => l.task.short)))} {locked.length > 1 ? 'need' : 'needs'} a key.</NeedsKey>
        </Part>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// In words

const EXAMPLES: Partial<Record<Clip['kind'], string>> = { text: 'Shorter, with the price in it', card: 'Fill it in from the product page', caption: 'Pick out the numbers', audio: 'Lower it under the voice', image: 'Slow zoom, and warmer', video: 'Slower, and a bit warmer' };
const TITLE_IDEAS = [
  ['Shorter', 'Make the selected title shorter and punchier. Keep its meaning and its style.'],
  ['Five versions', 'Write five other versions of the selected title, each with a different idea behind it. Show me the list and let me choose.'],
  ['Translate', 'Translate the selected title. Ask me into which language.'],
] as const;

function Ask({ clips }: { clips: Clip[] }) {
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim()) return;
    askCopilot(text.trim(), true);
    setText('');
  };
  const onKey = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Enter') send();
  };
  return (
    <Part words="ask tell the ai what to change copilot rewrite translate" className={css.form}>
      <div className={css.ask}>
        <Input aria-label="Tell the AI what to change" placeholder={EXAMPLES[clips[0]!.kind] ?? 'Say what should change'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
        <IconButton label="Ask the AI" variant="ai" icon={<ArrowUp size={14} />} disabled={!text.trim()} onClick={send} />
      </div>
      {clips.length === 1 && clips[0]!.kind === 'text' && <div className={css.ideas}>{TITLE_IDEAS.map(([name, request]) => <button key={name} type="button" title={request} onClick={() => askCopilot(request, true)}>{name}</button>)}</div>}
    </Part>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// One change

/** Seconds. Most models for voices take no more in one go. */
const ONE_REQUEST = 300;
/** Media with these gets its own shape again, not that of the video. */
const KEEPS_SHAPE = new Set<Capability>(['edit-image', 'edit-video']);

function TaskGroup({ task, capability, clip, asset }: TaskProps) {
  const fps = useSequence((s) => s.fps);
  const [voiceId, setVoiceId] = useState<string | null>(null);
  const [every, setEvery] = useState<boolean | null>(null);
  const model = useModel(capability, null);
  const job = useStartedJob(`${clip.id} ${task.id}`);
  const lips = capability === 'lipsync';
  const voice = capability === 'clean-voice' || capability === 'change-voice';
  const split = capability === 'split-sound';
  const [project, seq] = [useProject((p) => p), useSequence((s) => s)];
  const { assets } = project;
  // A voice is changed where it is heard, which can be a clip of its own.
  const heard = voice ? voiceClip(project, seq, clip) : clip;
  const source = assets[heard.assetId ?? ''] ?? asset;
  const others = useMemo(() => (voice ? clipsHeardWith(seq, source.id) : split ? clipsOf(seq, assets, source.id) : []).filter((c) => c.id !== heard.id), [voice, split, seq, assets, source.id, heard.id]);
  const stretch = others.length ? stretchOf([heard, ...others], exactFps(fps)) : null;
  // A recording that is cut into many clips needs one voice. Beyond the length that models take, one clip at a time still works.
  const everywhere = stretch && (every ?? stretch.to - stretch.from <= ONE_REQUEST) ? stretch : null;
  const role = task.role ?? source.role;
  const complete = (request: MakeRequest) => aimAt(heard, source, fps, {
    ...request, name: nameAfter(clip.name, task.suffix), params: { ...request.params, ...everywhere }, ...(role ? { role } : {}), ...(lips && voiceId ? { inputs: { audio: voiceId } } : {}),
  });
  const where = everywhere ? { ...everywhere, fps: exactFps(fps), on: seq.id } : { clipId: clip.id };
  const onMade = (made: Made) => swapWhenMade(made, (result, all) => (voice ? swapSound(where, source, result, capability) : split ? layParts(where, asset, all) : swapIn(clip.id, asset, result)));
  return (
    <Group id={`ai.${task.id}`} title={task.title} words={task.words} about={task.about} summary={job ? 'Being made' : model ? priceTag(model) : undefined}>
      <Part>
        <p className={css.about}>{task.about}</p>
        <MakeForm
          id={`${task.id} ${asset.kind}`} target={clip.id} picture={asset} capability={capability} words={task.prompt?.[asset.kind]} action={task.action} complete={complete} onMade={onMade}
          {...(KEEPS_SHAPE.has(capability) ? { fitting: (m) => shapeLike(m, asset) } : {})} {...(capability === 'image-to-video' ? { seconds: clip.duration / exactFps(fps) } : {})}
          missing={lips && !voiceId ? 'Choose the new voice first' : undefined}
        >
          {stretch && <Toggle label={`All ${others.length + 1} clips of this recording`} about="One request from the first to the last of them, so that it sounds the same everywhere." checked={!!everywhere} onChange={setEvery} />}
          {lips && (
            <>
              <AssetSlot label="New voice" hint="A voiceover or a recording" kinds={['audio', 'video']} role="voiceover" fits={(a) => a.hasAudio} value={voiceId} onChange={setVoiceId} />
              {!voiceId && <div className={css.ideas}><button type="button" onClick={() => openGenerate({ capability: 'voiceover' })}>Write it and have it spoken</button></div>}
            </>
          )}
        </MakeForm>
      </Part>
    </Group>
  );
}

const PEOPLE = [{ value: '0', label: 'Main', title: 'Whoever talks, or is closest to the camera' }, { value: '1', label: '2nd' }, { value: '2', label: '3rd' }, { value: '3', label: '4th' }];

const BOTH = {
  never: { label: 'Never', title: 'One person at a time', both: false, about: '' },
  talking: { label: 'Talking', title: 'While two people talk at once or take quick turns, each of them gets half of the frame', both: true, about: ', and two who talk to each other share it' },
  always: { label: 'Always', title: 'Two people share the frame in every shot that shows both. Whoever is filmed alone fills it', both: 'always', about: ', and two who are in one shot share it all the time' },
} as const;
const BOTH_OPTIONS = (Object.keys(BOTH) as (keyof typeof BOTH)[]).map((value) => ({ value, label: BOTH[value].label, title: BOTH[value].title }));

/** Without clips: every video on the sequence. */
export function Follow({ clips, why }: { clips?: Clip[]; why?: string | undefined }) {
  const [zoom, setZoom] = useState(1);
  const [person, setPerson] = useState('0');
  const [both, setBoth] = useState<keyof typeof BOTH>('talking');
  const talk = person === '0';
  return (
    <QuickJob
      id={clips ? 'ai.follow' : 'jobs.follow'} title="Follow people" words="auto reframe track face pan crop speaker split subject object car animal movement" summary="Free" why={why} action="Follow people"
      about={`Pans with whoever is in the picture, so that they stay in the frame. The one who is talking comes first${talk ? BOTH[both].about : ''}. Where no face is seen it goes with what moves.`}
      work={(signal) => followPeople({ zoom, subject: Number(person), both: talk && BOTH[both].both, ...(clips ? { clipIds: clips.map((c) => c.id) } : {}) }, { signal })}
    >
      <SliderRow label="Closer" words="zoom" min={1} max={2.5} limits={[1, 3]} scale={100} unit="%" neutral={1} property={plain<number>(zoom, setZoom, () => {})} />
      <ChoiceRow label="Person" words="subject face" options={PEOPLE} property={plain<string>(person, setPerson, () => {})} />
      {talk && <ChoiceRow label="Show both" words="both split stack conversation" options={BOTH_OPTIONS} property={plain<keyof typeof BOTH>(both, setBoth, () => {})} />}
    </QuickJob>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Media the AI made

/** Results that replaced something, which can come back. */
const EDITS = new Set<string>(['edit-image', 'remove-background', 'upscale-image', 'edit-video', 'outpaint-video', 'erase-from-video', 'upscale-video', 'remove-video-background', 'lipsync', 'clean-voice', 'change-voice'] satisfies Capability[]);

function Origin({ clip, asset }: { clip: Clip; asset: Asset }) {
  const ai = asset.ai!;
  const [changing, setChanging] = useState(false);
  const assets = useProject((p) => p.assets);
  const models = useModels(ai.capability as Capability);
  const made = useApp((s) => (ai.jobId ? s.jobs[ai.jobId] : undefined));
  const request = useMemo(() => requestAgain(asset, made, assets, models), [asset, made, assets, models]);
  const key = `${clip.id} again`;
  const job = useStartedJob(key);
  const { video, image, audio } = request?.inputs ?? {};
  const before = EDITS.has(ai.capability) ? assets[video ?? image ?? audio ?? ''] : undefined;
  const facts = [models.find((m) => m.id === ai.model)?.name ?? ai.model, ai.costUsd ? money(ai.costUsd) : null, ago(asset.createdAt)].filter(Boolean).join(' · ');
  const take = (started: Made) => {
    follow(key, started.jobId);
    swapWhenMade(started, (result) => swapIn(clip.id, asset, result));
  };
  return (
    <Part words="made with model prompt price another like this change the prompt original" className={css.origin}>
      <p>{CAPABILITY_NAMES[ai.capability as Capability] ?? KIND_NAMES[clip.kind]} · {facts}</p>
      {ai.prompt && <blockquote>{ai.prompt}</blockquote>}
      {job ? <Making job={job} /> : (
        <div className={css.choices}>
          {request?.prompt && <MakeButton size="sm" variant="aiSoft" request={request} onMade={take}>Make another like this</MakeButton>}
          {request?.prompt && <Button size="sm" onClick={() => setChanging(true)}>{ai.capability === 'voiceover' ? 'Change the words' : 'Change the prompt'}</Button>}
          {before && canReplace(before, clip.kind === 'audio') && <Button size="sm" icon={<Undo2 size={13} />} title={`Puts "${before.name}" back into the clip`} onClick={() => chooseTake(clip.id, before.id)}>Back to the original</Button>}
        </div>
      )}
      {changing && request && (
        <Dialog open onClose={() => setChanging(false)} title={ai.capability === 'voiceover' ? 'Change the words' : 'Change the prompt'} about="The new version takes the place of this one. This one stays with the clip as another take." width={460}>
          <MakeForm
            id={`again ${asset.id}`} target={clip.id} capability={request.capability} words={{ label: 'What to make', example: '' }} start={{ modelId: request.modelId ?? null, prompt: request.prompt ?? '', values: request.params ?? {} }}
            complete={(next) => ({ ...request, ...next, params: { ...request.params, ...next.params } })} action="Make it" onMade={(started) => {
              setChanging(false);
              take(started);
            }}
          />
        </Dialog>
      )}
    </Part>
  );
}
