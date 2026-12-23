/** Turns a rough idea into a description a generator can work with. Needs Claude; without it there is the shot library. */
import { timelineWords, type Capability, type ModelInfo } from '@cutroom/core';
import { z } from 'zod';
import { getProject, getSequence, useProjectStore } from '../state/project';
import { currentSeconds } from '../state/transport';
import { ask, material } from './claude';
import { resultKind, type Params } from './outcome';

const SYSTEM = `You write the text that goes into a generator of pictures, video, music, sounds or voices. Another model turns it into media exactly as written, so it has to be complete and concrete.

What each needs
- Video shot: one continuous shot in two to five sentences, in this order: subject, action, place, light, lens and distance, one camera move, mood. One action that fits the length. Only what can be seen or heard.
- Picture: subject, place, light, lens, composition. For an ad, leave calm space where the on-screen text will go.
- Animating a picture: only what moves and how the camera moves. The picture shows the rest already, so do not describe it again.
- Changing a picture or video: what changes, and what must stay exactly as it is, such as the label, the face or the pose.
- Painting around a video: what belongs beyond its edges, in one or two sentences. The same place goes on in the same light, with nobody and nothing new unless the person wants it.
- Taking something out of a video: only the name of the thing, one or two plain words such as "cup" or "wall sign". No place, colour, action or reason.
- Presenter: how the person acts, in one or two sentences.
- Music: genre, mood, instruments, tempo in beats per minute, how it develops. Say "no vocals" unless singing is wanted. Never name an artist or a song.
- Sound effect: what makes it, on what, how close, how it ends. One sound, one sentence.
- Words to be spoken: the words alone, the way one person says them to another. Keep the meaning and every fact, shorten what is long.

Rules
- Keep what the person already decided. When they wrote something, make it better instead of replacing the idea. When they wrote nothing, propose the one that would help their video most.
- Words in [square brackets] are gaps. Fill them with something that fits.
- Never ask for words, letters or logos inside a picture unless the person did. On-screen text is added in the edit.
- Call a real product "the product in the reference picture" when there is one, otherwise by its plain name. Do not make up what it looks like.
- No invented customers, results, certificates, or bodies before and after.
- Write in English for pictures, video, music and sounds, whatever language the person uses. Words to be spoken stay in the person's language.`;

const NAMES: Partial<Record<Capability, string>> = {
  'text-to-video': 'video shot', 'image-to-video': 'animating a picture', 'text-to-image': 'picture', 'edit-image': 'changing a picture', 'edit-video': 'changing a video', 'outpaint-video': 'painting around a video', 'erase-from-video': 'taking something out of a video', avatar: 'presenter', music: 'music', 'sound-effect': 'sound effect', voiceover: 'words to be spoken',
};

const answer = z.object({ prompt: z.string().describe('The finished text, ready to send. Nothing around it.') });

/** What is said around the playhead, so that a shot can show it. */
function heardHere(): string {
  const now = currentSeconds();
  return timelineWords(getProject(), getSequence(), useProjectStore.getState().transcripts).filter((w) => w.end > now - 3 && w.start < now + 8).map((w) => w.text).join(' ');
}

export async function writePrompt({ model, prompt, params, signal }: { model: ModelInfo; prompt: string; params: Params; signal?: AbortSignal }): Promise<string> {
  const { ad, clip, kind, brand } = getProject();
  const { product } = ad;
  const said = model.capability === 'voiceover' || model.script ? '' : heardHere();
  const facts = [
    kind === 'ad' && product.name ? `An ad for ${product.name}${product.category ? ` (${product.category})` : ''}. ${product.description}`.slice(0, 600) : '',
    kind === 'clip' && clip.topic ? `A clip about: ${clip.topic}` : '',
    brand.tone ? `The brand sounds like this: ${brand.tone}` : '',
  ].filter(Boolean).join('\n');
  const { prompt: better } = await ask({
    purpose: 'prompt', system: SYSTEM, schema: answer, effort: 'low', ...(signal ? { signal } : {}),
    prompt: [
      `Write the text for: ${model.script ? 'words to be spoken' : (NAMES[model.capability] ?? resultKind(model.capability))}.`,
      `It goes to ${model.name}. ${model.about}`,
      [params.seconds && `Length: ${params.seconds} seconds.`, params.aspect && `Shape: ${params.aspect}.`].filter(Boolean).join(' '),
      facts && material('about the video', facts),
      said && `At this moment the video says the following. ${resultKind(model.capability) === 'audio' ? 'Fit the mood to it.' : 'Show what is being said.'}\n${material('spoken words', said)}`,
      prompt.trim() ? `What the person wrote:\n${material('their idea', prompt.trim())}` : 'The person has not written anything yet.',
    ].filter(Boolean).join('\n\n'),
  });
  return better.trim();
}
