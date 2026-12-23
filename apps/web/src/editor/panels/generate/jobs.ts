/** What can be made in this panel, in the words of the person who wants it. */
import type { AssetKind, AssetRole, Capability, ModelInput } from '@cutroom/core';

export type Slot = Exclude<ModelInput, 'mask'>;

export interface SlotInfo {
  label: string;
  hint?: string;
  kinds: AssetKind[];
  /** Given to files uploaded into it. */
  role?: AssetRole;
  /** Only files that can be heard. */
  sound?: true;
  /** Somebody can be made up for it. */
  cast?: true;
}

export interface JobKind {
  id: string;
  label: string;
  /** With two, a picture gets the first and a video the second. */
  does: [Capability] | [picture: Capability, video: Capability];
  slots?: Partial<Record<Slot, SlotInfo>>;
  /** `names`: a list of things, with nothing in it that could be written better. */
  prompt?: { label: string; example: string; rows?: number; names?: true };
  /** Starting points, a click away: what the button says and what it writes. */
  ideas?: [name: string, text: string][];
  /** The shot library fits. */
  shots?: true;
  /** Several versions in one go make sense. */
  versions?: true;
  /** Goes on the timeline unless the person says otherwise. */
  places: boolean;
  /** Its results only go into the library. */
  shelved?: true;
  /** What the result is called, after the name of the file it was made from. */
  suffix?: string;
  /** Where else something like it is done better. */
  tip?: string;
}

const photo: Pick<SlotInfo, 'kinds'> = { kinds: ['image'] };

export const GROUPS: { id: string; label: string; jobs: JobKind[] }[] = [
  {
    id: 'video', label: 'Video', jobs: [
      {
        id: 'video-words', label: 'From words', does: ['text-to-video'], places: true, versions: true, shots: true,
        prompt: { label: 'What happens in the shot', example: 'A hand pours oat milk into an iced coffee. Slow swirl, window light from the left, close-up. The camera moves in slowly.', rows: 5 },
        slots: { references: { ...photo, label: 'Keep true to life', hint: 'Product photos the shot must match', role: 'product' } },
      },
      {
        id: 'video-picture', label: 'From a picture', does: ['image-to-video'], places: true, versions: true,
        slots: { image: { ...photo, label: 'First picture', hint: 'The video starts with this' }, endImage: { ...photo, label: 'Last picture', hint: 'If it should end on another one' } },
        prompt: { label: 'What moves', example: 'Steam rises, the camera drifts to the right. The label stays sharp.', rows: 3 },
        ideas: [['Move in', 'The camera moves in slowly and steadily'], ['Circle it', 'The camera circles slowly to the right'], ['Light', 'A band of light moves across it from left to right'], ['Steam', 'Steam rises gently, everything else stays still'], ['One turn', 'It turns once on the spot and stops facing the camera']],
      },
      {
        id: 'presenter', label: 'Presenter', does: ['avatar'], places: true,
        slots: { image: { ...photo, label: 'Picture of the person', hint: 'One adult, looking at the camera', role: 'talking-head', cast: true }, audio: { label: 'What they say', hint: 'A voiceover or a recording', kinds: ['audio', 'video'], role: 'voiceover', sound: true } },
        prompt: { label: 'How they act', example: 'Leans in, raises an eyebrow, smiles at the end.', rows: 3 },
      },
    ],
  },
  {
    id: 'image', label: 'Image', jobs: [
      {
        id: 'image-words', label: 'From words', does: ['text-to-image'], places: true, versions: true, shots: true,
        prompt: { label: 'What the picture shows', example: 'The bottle on wet slate, hard light from the left, water drops, dark background, calm space above for text.', rows: 5 },
      },
      {
        id: 'image-picture', label: 'From a picture', does: ['edit-image'], places: true, versions: true,
        slots: { image: { ...photo, label: 'Picture to change', hint: 'Your product, a person, a scene' }, references: { ...photo, label: 'Also use these', hint: 'More angles, a person, a style' } },
        prompt: { label: 'What should change', example: 'Put the bottle on a beach towel at sunset. Keep the label exactly as it is.', rows: 4 },
        ideas: [['On a counter', 'Put it on a marble kitchen counter in morning light. Keep it exactly as it is.'], ['In a hand', 'Put it in a hand that holds it up to the camera. Keep it exactly as it is.'], ['Plain colour', 'Put it on a plain coloured background with a soft shadow. Keep it exactly as it is.'], ['Outside', 'Put it on a wooden table outside with blurred trees behind. Keep it exactly as it is.']],
      },
    ],
  },
  {
    id: 'voice', label: 'Voice', jobs: [
      { id: 'voiceover', label: 'Voiceover', does: ['voiceover'], places: true, prompt: { label: 'Words to speak', example: 'I had this for a week before I got it. Now nobody else in the house may touch it.', rows: 6 } },
      { id: 'copy-voice', label: 'Copy a voice', does: ['clone-voice'], places: false },
      { id: 'other-voice', label: 'Change a voice', does: ['change-voice'], places: false, suffix: 'another voice', slots: { audio: { label: 'Recording', hint: 'Its words, pauses and feeling stay', kinds: ['audio', 'video'], sound: true } } },
    ],
  },
  {
    id: 'sound', label: 'Sound', jobs: [
      {
        id: 'music', label: 'Music', does: ['music'], places: true, versions: true,
        prompt: { label: 'What it sounds like', example: 'Warm lo-fi beat, soft piano, 85 beats per minute, no vocals', rows: 3 },
        ideas: [['Upbeat', 'Upbeat indie pop, claps, bright guitar, 118 bpm, no vocals'], ['Lo-fi', 'Warm lo-fi beat, soft piano, vinyl crackle, 85 bpm, no vocals'], ['Tense', 'Tense and minimal, low pulse, slow build, 95 bpm, no vocals'], ['Funk', 'Funky bass and dry drums, playful, 105 bpm, no vocals'], ['Acoustic', 'Calm acoustic guitar, morning mood, 90 bpm, no vocals'], ['Cinematic', 'Big cinematic build with a clear drop after ten seconds, no vocals']],
      },
      {
        id: 'sound', label: 'Sound effect', does: ['sound-effect'], places: true, versions: true,
        slots: { video: { label: 'Video it belongs to', hint: 'The sounds follow the picture', kinds: ['video'] } },
        prompt: { label: 'What makes the sound', example: 'Ice cubes dropping into a glass', rows: 2 },
        ideas: ['Whoosh', 'Soft pop', 'Camera shutter', 'Cash register', 'Ice in a glass', 'Deep impact', 'Short riser'].map((sound): [string, string] => [sound, sound]),
      },
    ],
  },
  {
    id: 'improve', label: 'Improve', jobs: [
      {
        id: 'cut-out', label: 'Cut out', does: ['remove-background', 'remove-video-background'], places: false, suffix: 'cut out',
        slots: { image: { label: 'Picture or video', hint: 'Its background is taken away', kinds: ['image', 'video'] } },
        tip: 'To keep one particular thing, such as a product or a pet, put the clip on the timeline and select it. Under "Cut out the background" on the right you can click on what stays.',
      },
      { id: 'sharpen', label: 'Sharpen', does: ['upscale-image', 'upscale-video'], places: false, suffix: 'sharper', slots: { image: { label: 'Picture or video', hint: 'Small, soft or noisy ones', kinds: ['image', 'video'] } } },
      {
        id: 'change', label: 'Change', does: ['edit-video'], places: false, suffix: 'changed', slots: { video: { label: 'Video to change', hint: 'Short ones cost less', kinds: ['video'] } },
        prompt: { label: 'What should change', example: 'Turn the grey wall into a sunny kitchen. Keep the person exactly as they are.', rows: 4 },
        ideas: [['Golden hour', 'Make it golden hour, with low warm light from the left. Change nothing else.'], ['New background', 'Replace the background with a bright kitchen. Keep the person exactly as they are.'], ['Remove', 'Remove the people in the background. Change nothing else.']],
      },
      {
        id: 'erase', label: 'Take out', does: ['erase-from-video'], places: false, suffix: 'cleared', slots: { video: { label: 'Video with something in it', hint: 'Up to 5 seconds is best', kinds: ['video'] } },
        prompt: { label: 'What should go', example: 'In a word or two: cup, cable, logo', rows: 2 },
      },
      {
        id: 'wider', label: 'Widen', does: ['outpaint-video'], places: false, suffix: 'wider', slots: { video: { label: 'Video to paint around', hint: 'Until it has another shape', kinds: ['video'] } },
        prompt: { label: 'What belongs around it', example: 'More of the counter below, a plain wall above, in the same light.', rows: 3 },
        ideas: [['More of the same', 'The same place goes on in the same light, with nobody and nothing new in it.'], ['Plain', 'A calm, plain continuation of the background, out of focus, with room for words.']],
      },
      { id: 'lips', label: 'New words', does: ['lipsync'], places: false, suffix: 'new words', slots: { video: { label: 'Video of the person', hint: 'Their lips will follow the new voice', kinds: ['video'] }, audio: { label: 'New voice', hint: 'A voiceover or a recording', kinds: ['audio', 'video'], role: 'voiceover', sound: true } } },
      { id: 'clean', label: 'Clean voice', does: ['clean-voice'], places: false, suffix: 'clean voice', slots: { audio: { label: 'Recording', hint: 'Wind, traffic, music and echo go', kinds: ['audio', 'video'], sound: true } } },
      {
        id: 'split', label: 'Split sound', does: ['split-sound'], places: false, shelved: true, slots: { audio: { label: 'Recording', hint: 'Its voice, music and effects become files of their own', kinds: ['audio', 'video'], sound: true } },
        prompt: { label: 'Its parts, if you want others', example: 'The host, the guest, the coffee machine', rows: 2, names: true },
        ideas: [['Two people', 'The first speaker, the second speaker, everything else'], ['A song', 'The singing, the music']],
      },
    ],
  },
];

export const JOBS: JobKind[] = GROUPS.flatMap((g) => g.jobs);
export const jobOf = (id: string): JobKind => JOBS.find((j) => j.id === id) ?? JOBS[0]!;
export const groupOf = (id: string) => GROUPS.find((g) => g.jobs.some((j) => j.id === id)) ?? GROUPS[0]!;
export const jobFor = (capability: Capability): JobKind | undefined => JOBS.find((j) => (j.does as Capability[]).includes(capability));
