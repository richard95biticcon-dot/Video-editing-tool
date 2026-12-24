/**
 * The voices that are installed on this computer, and the program that speaks with them. The text goes to it in a file and
 * never on its command line, where a quote or a dash in a script could be taken for a command.
 */
import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { platform } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';
import { languageIn, type Voice } from '@cutroom/core';
import { ServerError } from '../../contracts';
import type { Ffmpeg } from '../../ffmpeg';

const LIMIT_MS = 10 * 60_000;

/** `hello` is what it says about itself. */
export interface Installed extends Voice {
  languages: [string];
  hello?: string;
}

export interface Speaker {
  /** Extension of what it writes. */
  ext: string;
  /** What the voice speaks that answers when none is named. */
  own: string;
  /** For each language the best ones first. */
  voices(): Promise<Installed[]>;
  speak(textFile: string, out: string, signal: AbortSignal, voice?: string): Promise<void>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Languages

/** Names under which a program knows a language that the app calls otherwise. */
const ALSO: Record<string, string> = { nb: 'no', nn: 'no', cmn: 'zh', fil: 'tl', iw: 'he', in: 'id' };

const base = (code: string): string => code.split(/[-_]/)[0]!.toLowerCase();

/** Asks for something that throws at a code it does not know. */
const known = <T>(ask: () => T): T | undefined => {
  try {
    return ask();
  } catch {
    return undefined;
  }
};

const nameOf = (code: string): string => known(() => new Intl.DisplayNames('en', { type: 'language' }).of(code)) ?? code;
/** Where most people speak a language like that. */
const isAtHome = (code: string): boolean => known(() => new Intl.Locale(base(code)).maximize().region === new Intl.Locale(code).region) ?? false;

interface Found {
  id: string;
  name: string;
  /** Such as "de-DE", as the program writes it. */
  code: string;
  about?: (string | undefined)[];
  /** The lower the better it sounds. */
  rank?: number;
  hello?: string;
}

/** The computer's own language first, then the others by their names. */
function inOrder(found: Found[], own: string): Installed[] {
  const first = (code: string) => (base(code) === base(own) ? 0 : 1);
  return found
    .map((f) => ({ ...f, code: f.code.replace(/_/g, '-'), rank: f.rank ?? 0 }))
    .sort((a, b) => first(a.code) - first(b.code) || nameOf(base(a.code)).localeCompare(nameOf(base(b.code))) || a.rank - b.rank || Number(isAtHome(b.code)) - Number(isAtHome(a.code)) || a.code.localeCompare(b.code) || a.name.localeCompare(b.name))
    .map(({ id, name, code, about, hello }) => ({
      id, provider: 'local', name, about: [nameOf(code), ...(about ?? [])].filter(Boolean).join(', '), labels: {},
      languages: [code.replace(/^[a-z]+/, (language) => ALSO[language] ?? language)], ...(hello ? { hello } : {}),
    }));
}

/** Which of them reads a text: the one that was asked for, or one that knows its language. Nothing when the computer's usual voice does. */
export function voiceFor(text: string, voices: readonly Installed[], own: string, { voice, language }: { voice?: string; language?: string } = {}): string | undefined {
  // A project may come from another computer, with other voices.
  if (voices.some((v) => v.id === voice)) return voice;
  const wanted = language ?? languageIn(text);
  return !wanted || base(wanted) === base(own) ? undefined : voices.find((v) => base(v.languages[0]) === base(wanted))?.id;
}

// ---------------------------------------------------------------------------------------------------------------------
// What the programs tell about their voices

/** They sing, bubble or laugh whatever they are given. */
const JOKES = new Set(['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Deranged', 'Good News', 'Hysterical', 'Jester', 'Organ', 'Pipe Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox']);
/** Robots from long ago, kept for people who are used to them. */
const ROBOTS = new Set(['Eddy', 'Flo', 'Fred', 'Grandma', 'Grandpa', 'Junior', 'Kathy', 'Ralph', 'Reed', 'Rocko', 'Sandy', 'Shelley']);

/** Lines such as "Ava (Premium)       en_US    # Hello! My name is Ava." */
export const macVoices = (listing: string, own: string): Installed[] => inOrder(listing.split(/\r?\n/).flatMap((line) => {
  const [, id, code, hello] = /^(\S.*?)\s+([a-z]{2,3}(?:[_-][A-Za-z0-9]+)+)\s+#\s*(.*)$/.exec(line) ?? [];
  if (!id || !code) return [];
  const [, name = id, more] = /^(.+?)(?: \((.+)\))?$/.exec(id) ?? [];
  // "Eddy (German (Germany))" says in brackets what it speaks, "Ava (Premium)" how good it is.
  const quality = more?.includes('(') ? undefined : more?.toLowerCase();
  return JOKES.has(name) ? [] : [{ id, name, code, about: [quality], rank: ROBOTS.has(name) ? 3 : !quality ? 2 : quality === 'premium' ? 0 : 1, ...(hello ? { hello } : {}) }];
}), own);

/** Lines such as "Microsoft Zira Desktop|en-US|Female". */
export const windowsVoices = (listing: string, own: string): Installed[] => inOrder(listing.split(/\r?\n/).flatMap((line) => {
  const [id, code, gender] = line.trim().split('|');
  return id && code ? [{ id, name: id.replace(/^Microsoft /, '').replace(/ Desktop$/, ''), code, about: [gender?.toLowerCase()] }] : [];
}), own);

/** Lines such as " 5  en-gb  --/M  English_(Great_Britain)  gmw/en". One voice speaks them all, so it is called by the language. */
export const espeakVoices = (listing: string, own: string): Installed[] => inOrder(listing.split(/\r?\n/).flatMap((line) => {
  const [, code, name] = /^\s*\d+\s+([a-z][\w-]*)\s+\S+\s+(\S+)/.exec(line) ?? [];
  return code && name ? [{ id: code, name: name.replace(/_/g, ' '), code }] : [];
}), own);

const FLITE: Found[] = [
  { id: 'slt', name: 'Slt', code: 'en-US', about: ['a woman'] }, { id: 'rms', name: 'Rms', code: 'en-US', about: ['a man'], rank: 1 },
  { id: 'awb', name: 'Awb', code: 'en-GB', about: ['a Scottish man'], rank: 1 }, { id: 'kal16', name: 'Kal', code: 'en-US', about: ['a robot'], rank: 2 },
];

// ---------------------------------------------------------------------------------------------------------------------
// The programs

const failed = (said: string): ServerError => new ServerError('unsupported', `The computer’s own voice did not work: ${said}.`, 'Check that a voice is installed in the system settings, or connect a voice service.', 422);

/** What it prints. */
function run(program: string, args: string[], { signal, env }: { signal?: AbortSignal; env?: NodeJS.ProcessEnv } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'], ...(signal ? { signal } : {}), timeout: LIMIT_MS, windowsHide: true, env: { ...process.env, ...env } });
    let told = '';
    let said = '';
    child.stdout.setEncoding('utf8').on('data', (text: string) => (told += text));
    child.stderr.setEncoding('utf8').on('data', (text: string) => (said = (said + text).slice(-500)));
    child.on('error', (error) => reject(signal?.aborted ? signal.reason : error));
    child.on('close', (code) => (code === 0 ? resolve(told) : reject(failed(said.trim() || `it stopped with code ${code}`))));
  });
}

/** Both read what they need from their environment, so these texts are the same whatever it is. */
const WINDOWS_START = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
`;
const WINDOWS_SPEAK = `${WINDOWS_START}
if ($env:CUTROOM_SPEECH_VOICE) { $voice.SelectVoice($env:CUTROOM_SPEECH_VOICE) }
$voice.SetOutputToWaveFile($env:CUTROOM_SPEECH_OUT)
$voice.Speak([IO.File]::ReadAllText($env:CUTROOM_SPEECH_TEXT, [Text.Encoding]::UTF8))
$voice.Dispose()
`;
const WINDOWS_LIST = `${WINDOWS_START}
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$voice.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $i = $_.VoiceInfo; "$($i.Name)|$($i.Culture.Name)|$($i.Gender)" }
$voice.Dispose()
`;
const powershell = (script: string): string[] => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];

function findProgram(name: string): string | null {
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    const path = join(folder, name);
    try {
      if (folder) accessSync(path, constants.X_OK);
      else continue;
      return path;
    } catch {
      // Not in this folder.
    }
  }
  return null;
}

/** Null when nothing on this computer can speak. */
export async function findSpeaker(ffmpeg: Ffmpeg): Promise<Speaker | null> {
  const system = platform();
  const own = Intl.DateTimeFormat().resolvedOptions().locale;
  if (system === 'darwin') {
    return {
      ext: 'aiff', own, voices: async () => macVoices(await run('/usr/bin/say', ['-v', '?']), own),
      speak: async (text, out, signal, voice) => void (await run('/usr/bin/say', [...(voice ? ['-v', voice] : []), '-f', text, '-o', out], { signal })),
    };
  }
  if (system === 'win32') {
    return {
      ext: 'wav', own, voices: async () => windowsVoices(await run('powershell.exe', powershell(WINDOWS_LIST)), own),
      speak: async (text, out, signal, voice = '') => void (await run('powershell.exe', powershell(WINDOWS_SPEAK), { signal, env: { CUTROOM_SPEECH_TEXT: text, CUTROOM_SPEECH_OUT: out, CUTROOM_SPEECH_VOICE: voice } })),
    };
  }
  // Both speak English unless they are told otherwise.
  const espeak = findProgram('espeak-ng') ?? findProgram('espeak');
  if (espeak) {
    return {
      ext: 'wav', own: 'en', voices: async () => espeakVoices(await run(espeak, ['--voices']), own),
      speak: async (text, out, signal, voice) => void (await run(espeak, [...(voice ? ['-v', voice] : []), '-f', text, '-w', out], { signal })),
    };
  }
  if (!(await ffmpeg.info())?.filters.has('flite')) return null;
  return {
    ext: 'wav', own: 'en', voices: async () => inOrder(FLITE, own),
    // Filter options have quoting rules of their own, so the file is named without its folder.
    speak: (text, out, signal, voice = 'slt') => ffmpeg.run(['-f', 'lavfi', '-i', `flite=textfile=${basename(text)}:voice=${voice}`, out], { signal, cwd: dirname(text) }),
  };
}
