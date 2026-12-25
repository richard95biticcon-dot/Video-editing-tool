/** Where things are kept, what this computer can do, and how to start afresh. */
import { online } from '../lib/place';
import { CircleAlert, CircleCheck, Copy } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { APP_NAME } from '../brand';
import { FORMATS, unavailable } from '../export/settings';
import { api, request } from '../lib/api';
import { bytes, plural } from '../lib/format';
import { allowMessages, usePermission, useTelling } from '../notify';
import { showError, toast, useApp } from '../state/app';
import { saveNow } from '../state/project';
import { useView } from '../state/view';
import { Button, Toggle } from '../ui';
import { downloadedModels, forgetModels, type Downloaded } from './downloads';
import css from './settings.module.css';
import { inWords } from './words';

export function General() {
  const { dataDir, ffmpeg } = useApp((s) => s.settings!);
  return (
    <div className={css.page}>
      {online ? <Door /> : <Part title="Your files" about="Projects, media, exports, your keys and these settings are all in one folder on this computer. To keep them somewhere else, close the app, move the folder, and set CUTROOM_DATA to the new place before you start it again.">
        <Code text={dataDir} />
      </Part>}
      {!online && <Ffmpeg ffmpeg={ffmpeg} />}
      <Messages />
      <Downloads />
      <Part title="Window layout" about="Puts the panels, their sizes and the zoom back to how they were at the start. Your projects stay as they are.">
        <Button onClick={() => { useView.setState(useView.getInitialState(), true); toast('The layout is back to how it was at the start.', { tone: 'ok' }); }}>Reset the layout</Button>
      </Part>
      <Version />
    </div>
  );
}

export function Part({ title, about, children }: { title: string; about: ReactNode; children?: ReactNode }) {
  return (
    <section className={css.part}>
      <h4>{title}</h4>
      <p>{about}</p>
      {children && <div>{children}</div>}
    </section>
  );
}

/** Something to paste elsewhere. */
export function Code({ text }: { text: string }) {
  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Copied.', { tone: 'ok' }), (error: unknown) => showError(error, 'It could not be copied. Select the text and copy it yourself.'));
  return (
    <div className={css.code}>
      <code>{text}</code>
      <Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={() => void copy()}>Copy</Button>
    </div>
  );
}

/** The app runs on the computer whose browser shows it, so the browser knows the system. */
const install = (): string => (/Mac/.test(navigator.platform) ? 'brew install ffmpeg' : /Win/.test(navigator.platform) ? 'winget install Gyan.FFmpeg' : 'sudo apt install ffmpeg');

function Ffmpeg({ ffmpeg }: { ffmpeg: { version: string; encoders: string[] } | null }) {
  const missing = FORMATS.filter((f) => unavailable(f, ffmpeg)).map((f) => f.name.replace(', ', ' with '));
  const title = 'Video and sound (ffmpeg)';
  if (!ffmpeg) {
    return (
      <Part title={title} about={<span className={css.answer}><CircleAlert size={14} />ffmpeg was not found. Without it no media can be brought in, and only pictures, WAV, captions and the edit itself can be exported.</span>}>
        <p>Run this in a terminal, then start {APP_NAME} again:</p>
        <Code text={install()} />
      </Part>
    );
  }
  return (
    <Part title={title} about={<span className={css.answer} data-ok><CircleCheck size={14} />Version {ffmpeg.version} is in use{missing.length ? '.' : ', with everything that is needed.'}</span>}>
      {missing.length > 0 && (
        <>
          <p>It cannot write {inWords(missing)}. If you need {missing.length > 1 ? 'one of those' : 'that'}, run this in a terminal and start {APP_NAME} again:</p>
          <Code text={install()} />
        </>
      )}
    </Part>
  );
}

/** Of a copy on the web. */
function Door() {
  const [busy, setBusy] = useState(false);
  const leave = async (everywhere: boolean) => {
    setBusy(true);
    try {
      await saveNow();
      await api.signOut(everywhere);
      location.assign('/');
    } catch (error) {
      showError(error, 'You are still signed in.');
      setBusy(false);
    }
  };
  return (
    <Part title="Your files" about="Projects, media, exports and keys are kept with this copy of Cutroom on the web. You find them on every computer where you open this address and sign in. Sign out when the computer is not yours.">
      <Button busy={busy} onClick={() => void leave(false)}>Sign out</Button>{' '}
      <Button variant="ghost" busy={busy} onClick={() => void leave(true)}>Sign out on every computer</Button>
    </Part>
  );
}

function Messages() {
  const permission = usePermission();
  const { on } = useTelling();
  const change = (wanted: boolean) => (wanted ? void allowMessages().catch(showError) : useTelling.setState({ on: false }));
  return (
    <Part title="When something is done" about="Exports, AI generations and transcripts can take minutes, and so can the copilot. While you do something else, your system shows a message when they are finished or have failed, and when an assistant waits for your answer.">
      {permission === 'missing' ? <span className={css.note}>This browser cannot show such messages.</span>
        : permission === 'denied' ? <span className={css.answer}><CircleAlert size={14} />The browser does not let this page show messages. Allow them with the icon beside the address, then come back here.</span>
        : <Toggle label="Show a message" checked={on && permission === 'granted'} onChange={change} />}
    </Part>
  );
}

function Downloads() {
  const [kept, setKept] = useState<Downloaded | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => void downloadedModels().then(setKept), []);
  const clear = async () => {
    setBusy(true);
    try {
      await forgetModels();
    } catch (error) {
      showError(error, 'They could not be deleted.');
    }
    setKept(await downloadedModels());
    setBusy(false);
  };
  return (
    <Part title="Free AI in this browser" about="Transcripts, cutting out people and products, and finding faces can run in the browser. What they need is downloaded once, the first time you use them.">
      {kept && (kept.files ? <Button busy={busy} onClick={() => void clear()}>Delete {plural(kept.files, 'downloaded file')}{kept.bytes > 0 && ` (${bytes(kept.bytes)})`}</Button> : <span className={css.note}>Nothing has been downloaded yet.</span>)}
    </Part>
  );
}

function Version() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    // Only a line of small print: without it the page is still complete.
    request('GET', '/api/health').then(async (answer) => setVersion(((await answer.json()) as { version?: string }).version ?? null)).catch(() => {});
  }, []);
  return version && <p className={css.note}>{APP_NAME} {version}</p>;
}
