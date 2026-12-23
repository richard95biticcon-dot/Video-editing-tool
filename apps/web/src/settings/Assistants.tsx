/** Lets Claude Code, the Claude app and other assistants on this computer work in the open project. */
import type { OutsideStatus } from '@cutroom/core';
import { useState } from 'react';
import { allowOutside, useOutside } from '../ai/agent/outside';
import { APP_NAME } from '../brand';
import { ago } from '../lib/format';
import { allowMessages, usePermission } from '../notify';
import { showError } from '../state/app';
import { Button, Toggle } from '../ui';
import { Code, Part } from './General';
import css from './settings.module.css';

const isWindows = /Win/.test(navigator.platform);
/** Quoted when it has to be, the way the terminal of this computer wants it. */
const quoted = (text: string): string => (/^[\w@%+=:,./-]+$/.test(text) ? text : isWindows ? `"${text}"` : `'${text.replaceAll("'", `'\\''`)}'`);

const forTerminal = ({ program, args, env }: OutsideStatus['command']): string =>
  ['claude mcp add', ...Object.entries(env).map(([name, value]) => `--env ${name}=${quoted(value)}`), '--scope user cutroom --', ...[program, ...args].map(quoted)].join(' ');

const forConfig = ({ program, args, env }: OutsideStatus['command']): string =>
  JSON.stringify({ mcpServers: { cutroom: { command: program, args, ...(Object.keys(env).length ? { env } : {}) } } }, null, 2);

const CONFIG = isWindows ? '%APPDATA%\\Claude\\claude_desktop_config.json' : '~/Library/Application Support/Claude/claude_desktop_config.json';

export function Assistants() {
  const status = useOutside((s) => s.status);
  const [busy, setBusy] = useState(false);
  const allow = (on: boolean) => {
    setBusy(true);
    allowOutside(on).catch((error: unknown) => showError(error)).finally(() => setBusy(false));
  };
  const permission = usePermission();
  if (!status) return <p className={css.lead}>The server has not answered yet.</p>;
  return (
    <div className={css.page}>
      <Part title="Other assistants on this computer" about={`Claude Code or the Claude app can work in the project that is open here, with the same tools as the copilot. They do their own thinking, on the plan you use them with, so this needs no key in ${APP_NAME}. You see every step, can stop it and undo it, and anything that costs money is still asked here.`}>
        <Toggle checked={status.on} onChange={(on) => !busy && allow(on)} label="Let them work here" about="Only programs that run under your name on this computer can connect. Web pages cannot." />
        {status.on && permission === 'default' && (
          <p className={css.note}>When one of them asks about a price, the question is in this window. <Button size="sm" onClick={() => void allowMessages().catch(showError)}>Show a message then</Button></p>
        )}
      </Part>
      {status.on && (
        <>
          <Part title="Claude Code" about="Run this once in a terminal. After that, ask for something in any Claude Code session, for example: open my launch project in Cutroom and make the first three seconds faster.">
            <Code text={forTerminal(status.command)} />
          </Part>
          <Part title="Claude app" about={<>Open its Settings, then Developer, then Edit Config, and add this to <code>{CONFIG}</code>. Quit the app and open it again. If the file already names other servers, add only the part called "cutroom".</>}>
            <Code text={forConfig(status.command)} />
          </Part>
          <Part title="Other programs" about="Anything that can start a local MCP server works the same way: the command and its arguments are the ones above." />
          <p className={css.note}>{status.last ? `${status.last.client} was here ${ago(status.last.at)}.` : 'Nobody has connected yet.'} Keep {APP_NAME} running while they work.</p>
        </>
      )}
    </div>
  );
}
