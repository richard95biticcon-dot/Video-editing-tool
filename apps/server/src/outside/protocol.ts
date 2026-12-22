/**
 * The Model Context Protocol, as far as an editor needs it: a handshake, a list of tools, and calls. Newer programs first ask
 * for a version without a handshake; they get "method not found", which is how they learn to use this one.
 */
import type { OfferedTool, OutsideAnswer } from '@cutroom/core';
import { INSTRUCTIONS } from './tools';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const NOT_VALID = -32600;
const NO_METHOD = -32601;
const NO_PARAMS = -32602;
const INTERNAL = -32603;

export interface Host {
  version: string;
  tools: () => Promise<OfferedTool[]>;
  call: (client: string, name: string, input: unknown, signal: AbortSignal) => Promise<OutsideAnswer>;
}

interface Message {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

class Refusal extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
  }
}

const describeTool = ({ name, title, description, input_schema, reads = false }: OfferedTool) => ({
  // Everything can be undone in the app, so nothing here is destructive in the sense of the protocol.
  name, title, description, inputSchema: input_schema, annotations: { title, readOnlyHint: reads, destructiveHint: false },
});

const describeAnswer = ({ text, pictures = [], failed }: OutsideAnswer) => ({
  content: [{ type: 'text', text }, ...pictures.map(({ type, data }) => ({ type: 'image', data, mimeType: type }))], ...(failed ? { isError: true } : {}),
});

/** One connection. What it returns takes a message and gives the reply, or null when none is due. */
export function createSession(host: Host): (message: unknown) => Promise<object | null> {
  let client = 'Another assistant';
  const running = new Map<string | number, AbortController>();

  const answer = async (method: string, params: Record<string, unknown>, id: string | number): Promise<object> => {
    if (method === 'initialize') {
      const { protocolVersion, clientInfo } = params as { protocolVersion?: string; clientInfo?: { name?: string; title?: string } };
      client = nameOf(clientInfo);
      return {
        protocolVersion: VERSIONS.includes(protocolVersion ?? '') ? protocolVersion : VERSIONS[0],
        capabilities: { tools: {} }, serverInfo: { name: 'cutroom', title: 'Cutroom', version: host.version }, instructions: INSTRUCTIONS,
      };
    }
    if (method === 'ping') return {};
    if (method === 'tools/list') return { tools: (await host.tools()).map(describeTool) };
    if (method === 'tools/call') {
      const { name, arguments: input } = params;
      if (typeof name !== 'string') throw new Refusal(NO_PARAMS, 'Say which tool to call.');
      const stop = new AbortController();
      running.set(id, stop);
      try {
        return describeAnswer(await host.call(client, name, input ?? {}, stop.signal));
      } finally {
        running.delete(id);
      }
    }
    throw new Refusal(NO_METHOD, 'Method not found');
  };

  return async (given) => {
    const { id, method, params = {} } = (given && typeof given === 'object' ? given : {}) as Message;
    const reply = (rest: object) => ({ jsonrpc: '2.0', id: id ?? null, ...rest });
    // An answer to something that was never asked.
    if (method === undefined && given && typeof given === 'object' && ('result' in given || 'error' in given)) return null;
    if (typeof method !== 'string') return reply({ error: { code: NOT_VALID, message: 'This is not a request.' } });
    if (id === undefined || id === null) {
      if (method === 'notifications/cancelled') running.get(params.requestId as string | number)?.abort();
      return null;
    }
    try {
      return reply({ result: await answer(method, params, id) });
    } catch (error) {
      return reply({ error: { code: error instanceof Refusal ? error.code : INTERNAL, message: (error as Error).message } });
    }
  };
}

/** Programs call themselves "claude-code" or "claude-ai". People know them under other names. */
const NAMES: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-ai': 'Claude', claude: 'Claude', 'claude-desktop': 'Claude' };
function nameOf(info: { name?: unknown; title?: unknown } | undefined): string {
  const name = typeof info?.name === 'string' ? info.name : '';
  const title = typeof info?.title === 'string' ? info.title : '';
  return (NAMES[name.toLowerCase()] ?? (title || name || 'Another assistant')).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40);
}
