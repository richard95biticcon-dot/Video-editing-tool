/** npm run doctor: looks for whatever could keep Cutroom from working and says how to fix it. */
import { mkdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { INSTALL_FFMPEG, INSTALL_NODE, NODE_WANTED, forThisSystem, loadServer, nodeIsNewEnough, packagesAreInstalled } from './lib.mjs';

const GB = 1024 ** 3;
/** What each part of ffmpeg is used for. Without the first group media cannot be imported at all. */
const NEEDED = {
  encoders: { libx264: 'smooth editing and MP4 export', aac: 'sound in MP4', mjpeg: 'preview pictures', png: 'pictures with transparency', pcm_s16le: 'sound' },
  decoders: { h264: 'most videos', hevc: 'iPhone videos', aac: 'sound of most videos', mp3: 'music', png: 'pictures', mjpeg: 'photos' },
  filters: { scale: 'every copy', format: 'every copy', aresample: 'sound', fps: 'thumbnails', tile: 'thumbnails', setparams: 'correct colours', lut3d: 'HDR videos', alphaextract: 'transparency', premultiply: 'transparency' },
};
const NICE = {
  encoders: { libx265: 'H.265 export', prores_aw: 'ProRes export', 'libvpx-vp9': 'WebM export', libopus: 'sound in WebM', libmp3lame: 'MP3 export and smaller uploads to AI services', gif: 'GIF export', ffv1: 'GIF export' },
  decoders: { 'libvpx-vp9': 'transparent WebM videos', vp9: 'WebM videos', webp: 'WebP pictures', prores: 'ProRes videos' },
  filters: { bwdif: 'interlaced footage', palettegen: 'GIF export', paletteuse: 'GIF export' },
};

let problems = 0;
const say = (state, text, fix) => console.log(`${state.padEnd(8)} ${text}${fix ? `\n${' '.repeat(9)}${fix}` : ''}`);
const ok = (text) => say('ok', text);
const note = (text, fix) => say('note', text, fix);
const problem = (text, fix) => {
  problems++;
  say('PROBLEM', text, fix);
};

const absent = (list, info) => Object.entries(list).flatMap(([kind, names]) => Object.entries(names).filter(([name]) => !info[kind].has(name)));
const naming = (list) => list.map(([name, use]) => `${name} (${use})`).join(', ');

async function checkFfmpeg({ ffmpeg, ffprobe }) {
  const { Ffmpeg } = await loadServer('ffmpeg.ts');
  const info = ffmpeg ? await new Ffmpeg(ffmpeg, ffprobe).info() : null;
  if (!info) return problem(ffmpeg ? `ffmpeg at ${ffmpeg} does not start.` : 'ffmpeg was not found.', `${INSTALL_FFMPEG}. If it is installed in an unusual place, set FFMPEG_PATH to it.`);
  ok(`ffmpeg ${info.version} at ${ffmpeg}`);
  const probe = ffprobe ? await new Ffmpeg(ffprobe, ffprobe).info() : null;
  if (probe) ok(`ffprobe at ${ffprobe}`);
  else problem('ffprobe was not found. It normally comes with ffmpeg.', `${INSTALL_FFMPEG}. If it is installed in an unusual place, set FFPROBE_PATH to it.`);
  const fuller = forThisSystem({ mac: 'brew install ffmpeg has everything.', windows: 'winget install Gyan.FFmpeg has everything.', linux: 'The ffmpeg package of Ubuntu and Debian has everything; on Fedora use the one from RPM Fusion.' });
  const needed = absent(NEEDED, info);
  if (needed.length) problem(`This ffmpeg cannot do everything that importing needs: ${naming(needed)}.`, `Install a full build. ${fuller}`);
  const nice = absent(NICE, info);
  if (nice.length) note(`Some formats will not work with this ffmpeg: ${naming(nice)}.`, `Install a full build if you need them. ${fuller}`);
  if (!needed.length && !nice.length) ok('ffmpeg has every encoder, decoder and filter that is used');
}

/** iCloud copies the desktop and the documents of many Macs, and takes files off the disk when it is full. */
const mayBeInCloud = (folder) => process.platform === 'darwin' && ['Desktop', 'Documents', 'Library/Mobile Documents'].some((name) => `${folder}/`.startsWith(`${join(homedir(), name)}/`));

function checkFolder(folder) {
  const test = join(folder, `.doctor-${process.pid}`);
  try {
    mkdirSync(folder, { recursive: true });
    writeFileSync(test, 'ok');
    if (readFileSync(test, 'utf8') !== 'ok') throw new Error('what was written could not be read back');
    rmSync(test);
    ok(`Projects are stored in ${folder}`);
  } catch (error) {
    return problem(`Cutroom cannot write to ${folder} (${error.message}).`, `Give yourself access to that folder, or choose another one with CUTROOM_DATA, for example: ${forThisSystem({ mac: 'CUTROOM_DATA=~/Movies/Cutroom npm start', linux: 'CUTROOM_DATA=~/Videos/cutroom npm start', windows: 'set CUTROOM_DATA=D:\\Cutroom && npm start' })}`);
  }
  if (mayBeInCloud(folder)) note('iCloud may keep a copy of that folder, and videos would fill it up.', 'If iCloud Drive holds your Desktop and Documents, move this folder out of them, for example into your home folder.');
  const { bavail, bsize } = statfsSync(folder);
  const free = (bavail * bsize) / GB;
  const text = `${free.toFixed(free < 10 ? 1 : 0)} GB free on that disk`;
  const fix = 'An hour of footage can need 10 GB and more. Free some space, or move the folder to a larger disk with CUTROOM_DATA.';
  if (free < 2) problem(`Only ${text}.`, fix);
  else if (free < 15) note(`Only ${text}.`, fix);
  else ok(text);
}

async function checkPort(port) {
  const error = await new Promise((done) => {
    const server = createServer().once('error', done);
    server.listen(port, '127.0.0.1', () => server.close(() => done(null)));
  });
  if (!error) return ok(`Port ${port} is free`);
  const running = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2000) }).then((r) => r.json()).catch(() => null);
  if (running?.app === 'cutroom') ok(`Cutroom is running at http://localhost:${port}`);
  else note(`Port ${port} is used by another program (${error.code}).`, 'npm start takes the next free one by itself. To choose one, set CUTROOM_PORT.');
}

async function checkKeys(dataDir) {
  const { VENDORS } = await loadServer('ai/catalog.ts');
  const { anthropic } = await loadServer('ai/claude.ts');
  const vendors = [anthropic, ...VENDORS].filter((v) => v.env.length);
  const { KeyStore } = await loadServer('ai/keys.ts');
  const keys = await KeyStore.open(dataDir, Object.fromEntries(vendors.map((v) => [v.id, v.env])));
  const known = vendors.map((v) => [v, keys.status(v.id)]);
  const from = ([vendor, { source }]) => `${vendor.name}${source === 'environment' ? ` (from ${vendor.env.find((name) => process.env[name])})` : ''}`;
  const set = known.filter(([, status]) => status.hasKey);
  const unset = known.filter(([, status]) => !status.hasKey);
  if (set.length) ok(`Keys found for: ${set.map(from).join(', ')}`);
  if (unset.length) note(`No key yet for: ${unset.map(([vendor]) => vendor.name).join(', ')}.`, 'Editing works without any. Add the ones you want in Cutroom under Settings.');
}

if (nodeIsNewEnough()) ok(`Node.js ${process.versions.node}`);
else problem(`Node.js ${process.versions.node} is too old. ${NODE_WANTED} or newer is needed.`, INSTALL_NODE);
if (!packagesAreInstalled()) problem('Some parts are not installed yet.', 'Run "npm install" in this folder.');
else {
  ok('Packages are installed');
  const { readConfig } = await loadServer('config.ts');
  try {
    const config = readConfig();
    await checkFfmpeg(config);
    checkFolder(config.dataDir);
    await checkPort(config.port);
    await checkKeys(config.dataDir).catch((error) => note(`The keys could not be checked: ${error.message}`));
  } catch (error) {
    problem(error.message);
  }
}
ok('Best in a current Chrome or Edge, which can decode and encode video on the graphics card');
console.log(problems ? `\n${problems === 1 ? 'One problem has' : `${problems} problems have`} to be fixed before everything works.` : '\nEverything Cutroom needs is there.');
process.exit(problems ? 1 : 0);
