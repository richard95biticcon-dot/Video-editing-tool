/** What assistants outside of the app can do without a window: find, make and open projects, and go on waiting. The rest is done by the window. */
import type { OfferedTool, OutsideAnswer, ProjectKind } from '@cutroom/core';
import { z } from 'zod';
import { toServerError } from '../errors';
import type { Projects } from '../projects';
import type { Desk } from './desk';

/** What another assistant reads before anything else. Some cut it off after 2,000 characters. */
export const INSTRUCTIONS = `Cutroom is a video editor running on this computer, made for short clips cut from long recordings and for ads. These tools work in the window the person has open: every edit shows there at once, is an ordinary edit they can change, and can be undone.

Begin every request with get_editor: it says which project is open, what is on the timeline, and with guide: true how to work here (do that once per conversation, before the first change). With no project open, use list_projects, then open_project or create_project.

Media comes in with import_files (full paths of files or folders on this computer), from stock, from the web, or from generate. What is said in a recording is read with get_transcript after transcribe; what can be seen, with look. Look at the frames you changed before you say something is done, and run check_video at the end.

Anything that costs money is shown to the person in the window with its price, and only they can agree. A slow tool answers "Not finished yet" with a callId: call wait with it.

Files are made with export_video, which returns their place on the disk.`;

const nothing = z.object({}).strict();
const opening = z.object({
  projectId: z.string().min(1),
  screen: z.enum(['edit', 'ads', 'clips']).optional().describe('The timeline, the Ads studio or the Clips studio. Left out: what fits the project.'),
}).strict();
const creating = z.object({
  name: z.string().min(1).max(120),
  kind: z.enum(['ad', 'clip', 'edit']).describe('ad: ads built from a product, hooks and scripts. clip: short clips from a long recording. edit: an empty timeline.'),
}).strict();
const waiting = z.object({ callId: z.string().min(1) }).strict();

const schema = (shape: z.ZodType) => {
  const { $schema: _, ...rest } = z.toJSONSchema(shape, { io: 'input' }) as Record<string, unknown>;
  return rest;
};

export const OWN_TOOLS: OfferedTool[] = [
  { name: 'list_projects', title: 'List projects', reads: true, description: 'Lists the projects in Cutroom, the last changed first, with their ids, and says which one is open.', input_schema: schema(nothing) },
  { name: 'open_project', title: 'Open a project', description: 'Opens a project in the window of the person, or opens a window when there is none. The other tools then work on it.', input_schema: schema(opening) },
  { name: 'create_project', title: 'Create a project', description: 'Makes a new project and opens it.', input_schema: schema(creating) },
  { name: 'wait', title: 'Wait for a result', reads: true, description: 'Goes on waiting for a call that answered "Not finished yet". Give its callId. Call it again when it still is not finished.', input_schema: schema(waiting) },
];

const STUDIO: Record<ProjectKind, 'edit' | 'ads' | 'clips'> = { ad: 'ads', clip: 'clips', edit: 'edit' };
const KINDS: Record<ProjectKind, string> = { ad: 'ads', clip: 'clips', edit: 'free edit' };
/** A browser that has to start first, and a project with many files, take a while. */
const OPENING_MS = 40_000;

export interface Room {
  desk: Desk;
  projects: Projects;
  /** The address of the app. */
  url: () => string;
  openBrowser: (url: string) => boolean;
}

export async function callOutside({ desk, projects, url, openBrowser }: Room, client: string, name: string, input: unknown, signal?: AbortSignal): Promise<OutsideAnswer> {
  desk.seen(client);

  const show = async (projectId: string, screen: 'edit' | 'ads' | 'clips'): Promise<OutsideAnswer> => {
    if (desk.hasWindow) return desk.call(client, 'open_project', { projectId, screen }, signal);
    const address = `${url()}/p/${projectId}/${screen}`;
    const asked = openBrowser(address);
    if (await desk.shows(projectId, asked ? OPENING_MS : 1_000, signal)) return { text: `The project is open. Go on with get_editor.` };
    return { text: `No window has opened the project yet. Ask the person to open ${address} in their browser, then call get_editor.`, failed: true };
  };

  try {
    switch (name) {
      case 'list_projects': {
        nothing.parse(input ?? {});
        const all = await projects.list();
        const lines = all.slice(0, 100).map((p) => `${p.id} "${p.name}" (${KINDS[p.kind]}), changed ${new Date(p.updatedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC${p.id === desk.openProject ? ', OPEN NOW' : ''}`);
        return { text: lines.length ? lines.join('\n') : 'There are no projects yet. Make one with create_project.' };
      }
      case 'open_project': {
        const { projectId, screen } = opening.parse(input);
        const project = (await projects.list()).find((p) => p.id === projectId);
        if (!project) return { text: `There is no project "${projectId}". list_projects shows what there is.`, failed: true };
        return await show(projectId, screen ?? STUDIO[project.kind]);
      }
      case 'create_project': {
        const { name: title, kind } = creating.parse(input);
        const { project } = await projects.create({ name: title, kind });
        const { text, failed } = await show(project.id, STUDIO[kind]);
        return { text: `Made ${project.id} "${project.name}". ${text}`, ...(failed ? { failed } : {}) };
      }
      case 'wait':
        return await desk.wait(waiting.parse(input).callId, signal);
      default:
        return await desk.call(client, name, input, signal);
    }
  } catch (error) {
    const { message, hint } = toServerError(error);
    return { text: [message, hint].filter(Boolean).join(' '), failed: true };
  }
}
