/** Made-up footage with recognisable pictures and sound. */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import { findTools } from '../../apps/server/src/locate';

export async function makeMedia(folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  const { ffmpeg } = findTools();
  if (!ffmpeg) throw new Error('ffmpeg was not found. On a Mac: brew install ffmpeg');
  const run = (...args: string[]) => promisify(execFile)(ffmpeg, ['-y', '-loglevel', 'error', ...args], { cwd: folder });
  if (!existsSync(`${folder}/person.poster.jpg`)) await somebody(run);
  if (existsSync(`${folder}/tutorial.pcm`)) return;
  // Somebody in a room, small in the corner of an editor whose text changes now and then.
  const inside = (x: string, y: string, r: number) => `lt(hypot(X-${x},Y-${y}),${r})`;
  const [head, body] = [inside('(80+5*sin(T*1.7))', '(52+2*sin(T*2.3))', 25), inside('(80+3*sin(T*1.7))', '131', 46)];
  const person = (skin: number, shirt: number, wall: number) => `if(${head},${skin}+20*sin(Y/5),if(${body},${shirt}+14*sin(X/4),${wall}+34*sin(X/12+T/3)*cos(Y/16)))`;
  const lines = [0, 7, 14].flatMap((from, page) => Array.from({ length: 13 }, (_, i) => `drawbox=x=${250 + ((i * 37) % 3) * 30}:y=${96 + i * 44}:w=${220 + ((i * 131 + page * 71) % 420)}:h=14:color=${['0x8fb573', '0xc7ccd8', '0x7aa2f7'][(i + page) % 3]}:t=fill:enable='between(t,${from},${from + 7})'`)).join(',');
  const video = ['-c:v', 'libx264', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-shortest'];
  await Promise.all([
    run('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=24', '-f', 'lavfi', '-i', "sine=f=220:d=24,volume='0.6*abs(sin(2*PI*t/1.7))':eval=frame", ...video, 'wide.mp4'),
    run('-f', 'lavfi', '-i', 'gradients=s=720x1280:c0=0x2b5876:c1=0xe96443:x0=0:y0=0:x1=720:y1=1280:d=12:r=30:speed=0.03', '-f', 'lavfi', '-i', "sine=f=330:d=12,volume='0.5*abs(sin(2*PI*t/0.9))':eval=frame", ...video, 'tall.mp4'),
    run(
      '-f', 'lavfi', '-i', `color=0x1a1b26:s=1280x720:r=30:d=20,drawbox=w=1280:h=44:color=0x2a2c3a:t=fill,drawbox=y=44:w=210:h=676:color=0x222433:t=fill,${lines}`,
      '-f', 'lavfi', '-i', `nullsrc=s=160x120:r=8:d=20,format=gbrp,geq=r='${person(214, 38, 92)}':g='${person(160, 74, 78)}':b='${person(130, 120, 66)}',fps=30,scale=320:240,pad=328:248:4:4:color=white`,
      '-f', 'lavfi', '-i', "sine=f=170:d=20,volume='0.6*abs(sin(2*PI*t/1.1))':eval=frame", '-filter_complex', '[0][1]overlay=W-w-28:H-h-28', ...video, 'tutorial.mp4',
    ),
    run('-f', 'lavfi', '-i', 'color=0xf3efe6:s=1200x1200:d=1,drawbox=x=440:y=240:w=320:h=720:color=0x2f6b4f:t=fill,drawbox=x=490:y=160:w=220:h=90:color=0x1d1d1d:t=fill', '-frames:v', '1', 'product.png'),
    run('-f', 'lavfi', '-i', "aevalsrc='0.35*sin(2*PI*110*t)*exp(-3*mod(t,0.5))+0.2*sin(2*PI*440*t)*exp(-6*mod(t,0.25))':s=48000:d=30", '-c:a', 'libmp3lame', 'music.mp3'),
    run('-f', 'lavfi', '-i', "sine=f=180:d=9,volume='0.7*abs(sin(2*PI*t/0.8))*gt(mod(t,3),0.5)':eval=frame", '-c:a', 'libmp3lame', 'voice.mp3'),
  ]);
  await Promise.all([
    ...['wide', 'tall', 'tutorial'].flatMap((name) => [
      run('-i', `${name}.mp4`, '-vf', 'fps=1,scale=160:-2,tile=8x8', '-frames:v', '1', '-q:v', '5', `${name}.sheet.jpg`),
      run('-ss', '1', '-i', `${name}.mp4`, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', `${name}.poster.jpg`),
    ]),
    run('-i', 'product.png', '-vf', 'scale=480:-2', '-q:v', '4', 'product.poster.jpg'),
    ...['wide.mp4', 'tall.mp4', 'music.mp3'].map((name) => run('-i', name, '-ac', '1', '-ar', '48000', '-f', 'f32le', `${name.split('.')[0]}.pcm`)),
  ]);
  // Last, because its presence means everything is there.
  await run('-i', 'voice.mp3', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'voice.pcm');
  await run('-i', 'tutorial.mp4', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'tutorial.pcm');
}

/** Somebody who holds the green bottle up next to their face. */
async function somebody(run: (...args: string[]) => Promise<unknown>): Promise<void> {
  const inside = (x: number, y: number, w: number, h: number) => `lt(hypot((X-${x})/${w},(Y-${y})/${h}),1)`;
  const layers: [string, [number, number, number]][] = [
    [`${inside(292, 420, 13, 15)}+${inside(392, 420, 13, 15)}`, [40, 30, 26]], [`${inside(342, 548, 46, 14)}`, [170, 74, 70]], [`${inside(556, 640, 62, 46)}`, [224, 172, 140]],
    ['between(X,500,612)*between(Y,340,640)', [47, 107, 79]], ['between(X,524,588)*between(Y,296,340)', [29, 29, 29]], [`${inside(342, 440, 128, 168)}`, [224, 172, 140]],
    [`${inside(342, 380, 168, 196)}`, [70, 46, 36]], [`${inside(342, 1130, 300, 440)}+${inside(560, 960, 80, 340)}`, [120, 126, 138]],
  ];
  const color = (channel: 0 | 1 | 2) => layers.reduceRight((under, [where, rgb]) => `if(${where},${rgb[channel]},${under})`, `${[214, 206, 190][channel]}+18*sin(X/90)*cos(Y/140)`);
  await run('-f', 'lavfi', '-i', `nullsrc=s=720x1280:d=1,format=gbrp,geq=r='${color(0)}':g='${color(1)}':b='${color(2)}'`, '-frames:v', '1', 'person.png');
  await run('-i', 'person.png', '-vf', 'scale=480:-2', '-q:v', '4', 'person.poster.jpg');
}
