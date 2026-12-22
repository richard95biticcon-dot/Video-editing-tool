/**
 * The computer's own voice, as a stand-in until a real voiceover is made. The text goes to the speaking program in a file
 * and never on its command line, where a quote or a dash in a script could be taken for a command.
 */
import { spawn } from 'node:child_process';
import { rm, writeFile } from 'node:fs/promises';
import { platform } from 'node:os';
import { basename, delimiter, dirname, join } from 'node:path';
import { accessSync, constants } from 'node:fs';
import type { TranscriptWord } from '@cutroom/core';
import { ServerError } from '../../contracts';
import { fromUs, type Ffmpeg } from '../../ffmpeg';
import { estimateWords, spokenText } from '../words';
import { db } from './synth';
import { RATE, WavWriter, quietParts, readSamples } from './wav';

const LIMIT_MS = 10 * 60_000;

/** Reads the paths from its environment, so this text is the same whatever they are. */
const WINDOWS_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.SetOutputToWaveFile($env:CUTROOM_SPEECH_OUT)
$voice.Speak([IO.File]::ReadAllText($env:CUTROOM_SPEECH_TEXT, [Text.Encoding]::UTF8))
$voice.Dispose()
`;

interface Speaker {
  /** Extension of what it writes. */
  ext: string;
  speak(textFile: string, out: string, signal: AbortSignal): Promise<void>;
}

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

function run(program: string, args: string[], signal: AbortSignal, env?: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { stdio: ['ignore', 'ignore', 'pipe'], signal, timeout: LIMIT_MS, windowsHide: true, env: { ...process.env, ...env } });
    let said = '';
    child.stderr.setEncoding('utf8').on('data', (text: string) => (said = (said + text).slice(-500)));
    child.on('error', (error) => reject(signal.aborted ? signal.reason : error));
    child.on('close', (code) => (code === 0 ? resolve() : reject(new ServerError('unsupported', `The computer’s own voice did not work: ${said.trim() || `it stopped with code ${code}`}.`, 'Check that a voice is installed in the system settings, or connect a voice service.', 422))));
  });
}

async function findSpeaker(ffmpeg: Ffmpeg): Promise<Speaker | null> {
  const system = platform();
  if (system === 'darwin') return { ext: 'aiff', speak: (text, out, signal) => run('/usr/bin/say', ['-f', text, '-o', out], signal) };
  if (system === 'win32') {
    const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(WINDOWS_SCRIPT, 'utf16le').toString('base64')];
    return { ext: 'wav', speak: (text, out, signal) => run('powershell.exe', args, signal, { CUTROOM_SPEECH_TEXT: text, CUTROOM_SPEECH_OUT: out }) };
  }
  const espeak = findProgram('espeak-ng') ?? findProgram('espeak');
  if (espeak) return { ext: 'wav', speak: (text, out, signal) => run(espeak, ['-f', text, '-w', out], signal) };
  if (!(await ffmpeg.info())?.filters.has('flite')) return null;
  // Filter options have quoting rules of their own, so the file is named without its folder.
  return { ext: 'wav', speak: (text, out, signal) => ffmpeg.run(['-f', 'lavfi', '-i', `flite=textfile=${basename(text)}:voice=slt`, out], { signal, cwd: dirname(text) }) };
}

/** Curly quotes and long dashes are read out loud, or swallowed with the word beside them, by the simpler voices. */
const plain = (script: string): string =>
  spokenText(script).replace(/[‘’]/g, "'").replace(/[“”„]/g, '"').replace(/\s*[–—]\s*/g, ', ').replace(/…/g, '...');

export interface Spoken {
  words: TranscriptWord[];
  seconds: number;
}

/** Speaks `script` into the wav file `out`. `temp` names files that are removed again. */
export async function speakLocally(ffmpeg: Ffmpeg, script: string, out: string, { speed, temp, signal }: { speed: number; temp(ext: string): string; signal: AbortSignal }): Promise<Spoken> {
  const speaker = await findSpeaker(ffmpeg);
  if (!speaker) throw new ServerError('unsupported', 'This computer has no voice of its own that Cutroom can use.', 'Install the program “espeak-ng”, or connect a voice service in Settings.', 422);
  const textFile = temp('txt');
  const raw = temp(speaker.ext);
  try {
    await writeFile(textFile, plain(script));
    await speaker.speak(textFile, raw, signal);
    const sound = await readSamples(ffmpeg, [...fromUs(raw), '-af', `atempo=${speed.toFixed(3)}`], RATE, signal);
    const peak = sound.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    if (!peak) throw new ServerError('unsupported', 'The computer’s own voice said nothing.', 'It may not know this language. Connect a voice service in Settings.', 422);
    const gain = db(-3) / peak;
    const loud = sound.map((x) => x * gain);
    const writer = await WavWriter.create(out);
    try {
      await writer.write(loud, loud);
    } finally {
      await writer.close();
    }
    const seconds = sound.length / RATE;
    return { seconds, words: estimateWords(script, seconds, quietParts(sound, RATE)) };
  } finally {
    await rm(textFile, { force: true });
    await rm(raw, { force: true });
  }
}
