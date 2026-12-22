/** Made-up footage with recognisable pictures and sound. */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { promisify } from 'node:util';
import { findTools } from '../../apps/server/src/locate';

export async function makeMedia(folder: string): Promise<void> {
  if (existsSync(`${folder}/voice.pcm`)) return;
  mkdirSync(folder, { recursive: true });
  const { ffmpeg } = findTools();
  if (!ffmpeg) throw new Error('ffmpeg was not found. On a Mac: brew install ffmpeg');
  const run = (...args: string[]) => promisify(execFile)(ffmpeg, ['-y', '-loglevel', 'error', ...args], { cwd: folder });
  const video = ['-c:v', 'libx264', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-shortest'];
  await Promise.all([
    run('-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=24', '-f', 'lavfi', '-i', "sine=f=220:d=24,volume='0.6*abs(sin(2*PI*t/1.7))':eval=frame", ...video, 'wide.mp4'),
    run('-f', 'lavfi', '-i', 'gradients=s=720x1280:c0=0x2b5876:c1=0xe96443:x0=0:y0=0:x1=720:y1=1280:d=12:r=30:speed=0.03', '-f', 'lavfi', '-i', "sine=f=330:d=12,volume='0.5*abs(sin(2*PI*t/0.9))':eval=frame", ...video, 'tall.mp4'),
    run('-f', 'lavfi', '-i', 'color=0xf3efe6:s=1200x1200:d=1,drawbox=x=440:y=240:w=320:h=720:color=0x2f6b4f:t=fill,drawbox=x=490:y=160:w=220:h=90:color=0x1d1d1d:t=fill', '-frames:v', '1', 'product.png'),
    run('-f', 'lavfi', '-i', "aevalsrc='0.35*sin(2*PI*110*t)*exp(-3*mod(t,0.5))+0.2*sin(2*PI*440*t)*exp(-6*mod(t,0.25))':s=48000:d=30", '-c:a', 'libmp3lame', 'music.mp3'),
    run('-f', 'lavfi', '-i', "sine=f=180:d=9,volume='0.7*abs(sin(2*PI*t/0.8))*gt(mod(t,3),0.5)':eval=frame", '-c:a', 'libmp3lame', 'voice.mp3'),
  ]);
  await Promise.all([
    ...['wide', 'tall'].flatMap((name) => [
      run('-i', `${name}.mp4`, '-vf', 'fps=1,scale=160:-2,tile=8x8', '-frames:v', '1', '-q:v', '5', `${name}.sheet.jpg`),
      run('-ss', '1', '-i', `${name}.mp4`, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', `${name}.poster.jpg`),
    ]),
    run('-i', 'product.png', '-vf', 'scale=480:-2', '-q:v', '4', 'product.poster.jpg'),
    ...['wide.mp4', 'tall.mp4', 'music.mp3'].map((name) => run('-i', name, '-ac', '1', '-ar', '48000', '-f', 'f32le', `${name.split('.')[0]}.pcm`)),
  ]);
  // Last, because its presence means everything is there.
  await run('-i', 'voice.mp3', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'voice.pcm');
}
