import { useEffect, useState } from 'react';
import { APP_NAME } from '../brand';
import { clock } from '../lib/format';
import { Button, Dialog } from '../ui';
import { closeFeed, openCamera, openMicrophone, openPerson } from './feeds';
import { plain } from './keys';
import { closeRecorder } from './open';
import css from './record.module.css';
import { Review } from './Review';
import { Side } from './Side';
import { Stage } from './Stage';
import { elapsed, getRecord, useChoices, useRecord, wanted } from './store';
import { begin, cancel, finish, goOn, hold } from './take';

/** Camera and microphone are open while they are wanted, and closed as soon as they are not: the light beside a camera means something. */
function useDevices(): void {
  const order = useRecord((s) => s.order);
  const waiting = useRecord((s) => s.waiting);
  const source = useChoices((s) => s.source);
  const person = wanted(order, source).includes('camera');
  const screen = wanted(order, source).includes('screen');
  useEffect(() => {
    const { camera, microphone } = getRecord().feeds;
    if (!screen) closeFeed('screen');
    if (!person) closeFeed('camera');
    if (waiting) return;
    if (person && camera.state === 'off') void (microphone.state === 'off' ? openPerson() : openCamera());
    else if (microphone.state === 'off') void openMicrophone();
  }, [person, screen, waiting]);
}

/** The time is in the title of the page as well, for whoever looks at another one while the screen is recorded. */
function useTitle(): void {
  const phase = useRecord((s) => s.phase);
  useEffect(() => {
    if (phase !== 'recording' && phase !== 'paused') return;
    const before = document.title;
    const tell = () => { document.title = `${phase === 'paused' ? 'Paused' : 'Recording'} ${clock(elapsed(getRecord()))} · ${APP_NAME}`; };
    tell();
    const timer = setInterval(tell, 1000);
    return () => {
      clearInterval(timer);
      document.title = before;
    };
  }, [phase]);
}

function useKeys(): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || !plain(event)) return;
      const { phase } = getRecord();
      if (event.key.toLowerCase() === 'r') void (phase === 'setup' ? begin() : phase === 'recording' || phase === 'paused' ? finish() : undefined);
      else if (event.key.toLowerCase() === 'p') (phase === 'paused' ? goOn : hold)();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
}

/** Nobody touches the computer while they read from the prompter, and it would go to sleep. */
function useAwake(): void {
  const busy = useRecord((s) => s.phase === 'counting' || s.phase === 'recording');
  useEffect(() => {
    if (!busy) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    // Browsers take it back when another tab comes to the front, and refuse it as long as that one is there.
    const hold = () => void navigator.wakeLock?.request('screen').then((got) => (over ? void got.release() : void (lock = got)), () => {});
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [busy]);
}

/** Closing the page would end the recording. */
function useGuard(): void {
  const busy = useRecord((s) => s.phase !== 'setup' || s.take !== null);
  useEffect(() => {
    if (!busy) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [busy]);
}

export function RecordWindow() {
  const order = useRecord((s) => s.order)!;
  const phase = useRecord((s) => s.phase);
  const take = useRecord((s) => s.take);
  const [leaving, setLeaving] = useState(false);
  useDevices();
  useTitle();
  useKeys();
  useAwake();
  useGuard();
  const close = () => {
    if (phase === 'counting') cancel();
    else if (phase === 'recording' || phase === 'paused') void finish();
    else if (take) setLeaving(true);
    else if (phase === 'setup') closeRecorder();
  };
  return (
    <Dialog open width="full" onClose={close} title={order.title} about={<About />}>
      <div className={css.room}>
        {phase === 'review' && take ? <Review key={take.id} take={take} /> : <Stage />}
        <Side />
      </div>
      <Dialog open={leaving && take !== null} onClose={() => setLeaving(false)} title="This take is not in the project" about={take ? `${clock(take.seconds)} will be deleted when you close.` : undefined} width={420} footer={<><Button variant="danger" onClick={closeRecorder}>Delete it and close</Button><Button variant="primary" onClick={() => setLeaving(false)}>Go back to it</Button></>}>{null}</Dialog>
    </Dialog>
  );
}

function About() {
  const order = useRecord((s) => s.order);
  const kept = useRecord((s) => s.kept);
  const lines = order?.lines ?? [];
  const about = !lines.length ? 'Everything stays on this computer.'
    : lines.length === 1 ? 'The take you keep goes onto its card.'
    : `${lines.filter((l) => l.filmed || kept[l.id]?.takes || kept[l.id]?.saving).length} of ${lines.length} lines filmed`;
  return order?.openedBy ? `${order.openedBy} opened this window. ${about}` : about;
}
