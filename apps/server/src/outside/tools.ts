/** What assistants outside of the app can do without a window: find, make and open projects, and go on waiting. The rest is done by the window. */
import { quote, sameName, type Client, type OfferedTool, type OutsideAnswer, type ProjectKind } from '@cutroom/core';
import { z } from 'zod';
import type { Clients } from '../clients';
import { ServerError } from '../contracts';
import { toServerError } from '../errors';
import type { Projects } from '../projects';
import type { Desk } from './desk';

/** What another assistant reads before anything else. Some cut it off after 2,000 characters. */
export const INSTRUCTIONS = `Cutroom is a video editor running on this computer, made for short clips cut from long recordings and for ads. These tools work in the window the person has open: every edit shows there at once, is an ordinary edit they can change, and can be undone.

Begin every request with get_editor: it says which project is open, what is on the timeline, and with guide: true how to work here (do that once per conversation, before the first change). With no project open, use list_projects, then open_project or create_project. Projects can belong to clients: what you know of one client never goes into a project of another, and is not mentioned there.

Media comes in with import_files (full paths of files or folders on this computer), from stock, from the web, or from generate. A timeline from Premiere, Resolve, Final Cut or an EDL is opened with open_timeline_file. What is said in a recording is read with get_transcript after transcribe; what can be seen, with look. Look at the frames you changed before you say something is done, and run check_video at the end.

Anything that costs money is shown to the person in the window with its price, and only they can agree. A slow tool answers "Not finished yet" with a callId: call wait with it.

Files are made with export_video, which returns their place on the disk.`;

const listing = z.object({ client: z.string().min(1).max(120).optional().describe('The name of a client, as the person says it: lists the projects of that client. Left out: those of the client whose project is open, or else those that belong to no client.') }).strict();
const opening = z.object({
  projectId: z.string().min(1),
  screen: z.enum(['edit', 'ads', 'clips']).optional().describe('The timeline, the Ads studio or the Clips studio. Left out: what fits the project.'),
}).strict();
const creating = z.object({
  name: z.string().min(1).max(120),
  kind: z.enum(['ad', 'clip', 'edit']).describe('ad: ads built from a product, hooks and scripts. clip: short clips from a long recording. edit: an empty timeline.'),
  client: z.string().max(120).optional().describe('The name of the client it is for. Their brand kit comes along. Left out: the client whose project is open, if there is one. Empty: for no client.'),
}).strict();
const waiting = z.object({ callId: z.string().min(1) }).strict();

const schema = (shape: z.ZodType) => {
  const { $schema: _, ...rest } = z.toJSONSchema(shape, { io: 'input' }) as Record<string, unknown>;
  return rest;
};

export const OWN_TOOLS: OfferedTool[] = [
  { name: 'list_projects', title: 'List projects', reads: true, description: 'Lists the projects in Cutroom, the last changed first, with their ids, and says which one is open. Those of different clients are never listed together.', input_schema: schema(listing) },
  { name: 'open_project', title: 'Open a project', description: 'Opens a project in the window of the person, or opens a window when there is none. The other tools then work on it.', input_schema: schema(opening) },
  { name: 'create_project', title: 'Create a project', description: 'Makes a new project and opens it.', input_schema: schema(creating) },
  { name: 'wait', title: 'Wait for a result', reads: true, description: 'Goes on waiting for a call that answered "Not finished yet". Give its callId. Call it again when it still is not finished.', input_schema: schema(waiting) },
];

const STUDIO: Record<ProjectKind, 'edit' | 'ads' | 'clips'> = { ad: 'ads', clip: 'clips', edit: 'edit' };
const KINDS: Record<ProjectKind, string> = { ad: 'ads', clip: 'clips', edit: 'free edit' };
const OTHER_CLIENT = 'It is not made for the client whose project was open before. Nothing you know from there may go into it or be mentioned.';
/** A browser that has to start first, and a project with many files, take a while. */
const OPENING_MS = 40_000;

export interface Room {
  desk: Pick<Desk, 'seen' | 'hasWindow' | 'call' | 'shows' | 'openProject' | 'wait'>;
  projects: Pick<Projects, 'create'>;
  clients: Pick<Clients, 'list' | 'of' | 'summaries'>;
  /** The address of the app. */
  url: () => string;
  openBrowser: (url: string) => boolean;
}

export async function callOutside({ desk, projects, clients, url, openBrowser }: Room, client: string, name: string, input: unknown, signal?: AbortSignal): Promise<OutsideAnswer> {
  desk.seen(client);
  const now = desk.openProject ? await clients.of(desk.openProject) : null;
  /** The client with this name. Without a name the one whose project is open, because that is what is being talked about. */
  const whose = async (called: string | undefined): Promise<Client | null> => {
    if (called === undefined) return now;
    const wanted = called.trim() && (await clients.list()).find((c) => sameName(c.name, called));
    if (!wanted && called.trim()) throw new ServerError('not_found', `No client is called "${called}".`, 'Ask the person how it is written.', 404);
    return wanted || null;
  };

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
        const of = await whose(listing.parse(input ?? {}).client);
        const all = (await clients.summaries()).filter((p) => !p.away);
        const own = all.filter((p) => p.clientId === of?.id);
        const lines = own.slice(0, 100).map((p) => `${p.id} ${quote(p.name)} (${KINDS[p.kind]}), changed ${new Date(p.updatedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC${p.id === desk.openProject ? ', OPEN NOW' : ''}`);
        const others = all.length - own.length;
        return {
          text: [
            of ? `Projects of the client "${of.name}":` : '', lines.length ? lines.join('\n') : all.length ? 'There are none.' : 'There are no projects yet. Make one with create_project.',
            others ? `${others} more ${others === 1 ? 'is' : 'are'} not shown, because ${others === 1 ? 'it is' : 'they are'} not ${of ? 'made for this client' : 'without a client'}. If the person means one of those, ask for whom it is made and call this with that name.` : '',
          ].filter(Boolean).join('\n'),
        };
      }
      case 'open_project': {
        const { projectId, screen } = opening.parse(input);
        const project = (await clients.summaries()).find((p) => p.id === projectId);
        if (!project) return { text: `There is no project "${projectId}". list_projects shows what there is.`, failed: true };
        const { text, ...rest } = await show(projectId, screen ?? STUDIO[project.kind]);
        return { ...rest, text: project.clientId !== now?.id && now ? `${text} ${OTHER_CLIENT}` : text };
      }
      case 'create_project': {
        const { name: title, kind, client: called } = creating.parse(input);
        const of = await whose(called);
        const { project } = await projects.create({ name: title, kind, ...(of ? { client: of.id } : {}) });
        const { text, failed } = await show(project.id, STUDIO[kind]);
        return { text: `Made ${project.id} "${project.name}"${of ? ` for the client "${of.name}"` : ''}. ${text}${now && now.id !== of?.id ? ` ${OTHER_CLIENT}` : ''}`, ...(failed ? { failed } : {}) };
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
