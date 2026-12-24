/** What people do with the title styles of a project, from the Inspector, the Text panel, the menu of a clip and the command search. */
import { differsIn, followedBy, followersOf, titleStyles, type Clip, type Project, type TitleStyle } from '@cutroom/core';
import { allOf, plural } from '../lib/format';
import { toast } from '../state/app';
import { getProject, getSequence, run, runTogether, select } from '../state/project';
import { openLeft } from '../state/view';
import type { MenuEntry } from '../ui';
import { setText } from './panels/text/store';

const idsOf = (clips: Clip[]): string[] => clips.map((c) => c.id);

/** "6 titles in 2 timelines follow it." */
export function followersLine(project: Project, styleId: string): string {
  const all = followersOf(project, styleId);
  const { size } = new Set(all.map(({ seq }) => seq.id));
  return all.length ? `${plural(all.length, 'title')} in ${plural(size, 'timeline')} ${all.length === 1 ? 'follows' : 'follow'} it.` : 'No title follows it yet.';
}

/** Opens the settings of a style in the Text panel. */
export function openStyle(styleId: string): void {
  setText({ tab: 'styles', styling: styleId });
  openLeft('text');
}

/** The first of the titles gives the look, and all of them follow it. False when the name is taken, which has been said then. */
export const newStyle = (clips: Clip[], name?: string): string | null => {
  let made = '';
  const done = runTogether('New title style', (options) => {
    const { output } = run('add_text_style', { clipId: clips[0]!.id, ...(name?.trim() ? { name: name.trim() } : {}) }, options);
    made = output.styleId;
    if (clips.length > 1) run('follow_text_style', { clipIds: idsOf(clips.slice(1)), styleId: made }, options);
  });
  return done ? made : null;
};

export const follow = (clips: Clip[], styleId: string | null): void => void run('follow_text_style', { clipIds: idsOf(clips), styleId });
/** What it says on the button that gives every title of a style the look of a changed one. Where it is the only one, the next ones will get it. */
export const updates = (titles: number): string => (titles > 1 ? `Update ${allOf(titles)}` : 'Update the style');
export const updateAll = (styleId: string, clip: Clip): void => void run('set_text_style', { styleId, fromClipId: clip.id });

export function removeStyle({ id, name }: TitleStyle): void {
  const removed = run('remove_text_style', { styleId: id });
  if (removed?.output.titles) toast(`"${name}" is gone`, { detail: `${plural(removed.output.titles, 'title')} that followed it ${removed.output.titles === 1 ? 'stays' : 'stay'} as before.` });
}

export function selectFollowers(styleId: string): void {
  const here = followersOf(getProject(), styleId).filter(({ seq }) => seq.id === getSequence().id);
  select(here.map(({ clip }) => clip.id));
}

/** For the menu of one or several titles. */
export function titleEntry(clips: Clip[]): MenuEntry {
  if (!clips.length || clips.some((c) => !c.text)) return null;
  const project = getProject();
  const style = followedBy(project, clips[0]!);
  const same = style && clips.every((c) => c.text!.follows === style.id);
  const [changed] = same ? clips.filter((c) => differsIn(c, style, getSequence().fps).length) : [];
  const all = titleStyles(project);
  return { label: 'Title style', items: [
    changed && { label: updates(followersOf(project, style!.id).length), disabled: clips.length > 1, why: 'Select only the title the others should look like.', run: () => updateAll(style!.id, changed) },
    changed && { label: 'Put back what was changed', run: () => follow(clips, style!.id) },
    changed && 'line',
    ...all.map((s): MenuEntry => ({ label: `Follow "${s.name}"`, checked: !!same && s.id === style.id, run: () => follow(clips, s.id) })),
    clips.some((c) => followedBy(project, c)) && { label: 'Stop following', run: () => follow(clips, null) },
    all.length > 0 && 'line',
    { label: 'New style from this title', run: () => {
      const made = newStyle(clips);
      if (made) openStyle(made);
    } },
  ] };
}
