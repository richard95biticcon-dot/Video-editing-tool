/** A page to show to someone: which finished exports go in, as they are or small, and what stands above them. */
import { aspectOf, PAGE_VIDEOS, type PageChoice } from '@cutroom/core';
import { CircleAlert } from 'lucide-react';
import { useState } from 'react';
import { ago, bytes, clock } from '../lib/format';
import { useProject } from '../state/project';
import { Button, Empty, Field, Input, Select, Spinner, TextArea } from '../ui';
import css from './export.module.css';
import { Look } from './Look';
import { Notice } from './Notice';
import { newestOf, pick, type Picked } from './page';
import type { PageForm } from './showing';
import { MoreToCome, NoVideoYet } from './UnderWay';

const AT_ONCE = 12;
const allSmall = (picks: Picked[]) => ({ picks: picks.map((p) => ({ ...p, small: true })) });

export function ClientPage({ form, onExport }: { form: PageForm; onExport: () => void }) {
  const { found, error, reload, draft: { title, words, picks }, change, weight } = form;
  const [shown, setShown] = useState(AT_ONCE);
  const timelines = useProject((p) => p.sequences);
  if (!found) {
    return error
      ? <Empty icon={<CircleAlert size={22} />} title="The list of your exports did not load" actions={<Button onClick={reload}>Try again</Button>}>{error.message}</Empty>
      : <div className={css.waiting}><Spinner size={18} /></div>;
  }
  const { videos } = found;
  if (!videos.length) return <NoVideoYet order="Export a video" onExport={onExport}>A page to show to someone holds finished videos. Export one, then come back here.</NoVideoYet>;
  const newest = newestOf(videos.filter((v) => timelines[v.sequenceId]), Object.keys(timelines)).slice(0, PAGE_VIDEOS);
  const toggle = (choice: PageChoice) => change({ picks: picks.some((p) => p.jobId === choice.jobId) ? picks.filter((p) => p.jobId !== choice.jobId) : [...picks, pick(choice)] });
  const shrink = weight.light !== null && <Button size="sm" onClick={() => change(allSmall(picks))}>Take small copies, up to {bytes(weight.light)}</Button>;
  return (
    <>
      <div className={css.head}>
        <h3>A page to show to someone</h3>
        <p>One file with the videos inside. It opens on any computer or phone, without internet. People watch, click into the picture where something should change, approve or ask for changes, and send their notes back to you.</p>
      </div>
      <section>
        <div className={css.title}>
          <h4>Videos</h4>
          <small>{picks.length > 1 ? `${picks.length} of ${videos.length}, in the order you tick them` : `${picks.length} of ${videos.length}`}</small>
          {newest.length < videos.length && <Button size="sm" variant="ghost" disabled={picks.map((p) => p.jobId).join() === newest.map((v) => v.jobId).join()} onClick={() => change({ picks: newest.map((v) => picks.find((p) => p.jobId === v.jobId) ?? pick(v)) })}>Newest of each</Button>}
          <Button size="sm" variant="ghost" disabled={picks.length >= Math.min(videos.length, PAGE_VIDEOS)} onClick={() => change({ picks: [...picks, ...videos.filter((v) => !picks.some((p) => p.jobId === v.jobId)).map(pick)].slice(0, PAGE_VIDEOS) })}>All</Button>
          <Button size="sm" variant="ghost" disabled={!picks.length} onClick={() => change({ picks: [] })}>None</Button>
        </div>
        <ul className={css.shown}>
          {videos.slice(0, shown).map((choice) => {
            const place = picks.findIndex((p) => p.jobId === choice.jobId);
            return <Video key={choice.jobId} choice={choice} picked={picks[place]} place={picks.length > 1 ? place + 1 : 0} onToggle={() => toggle(choice)} onChange={(fields) => change({ picks: picks.map((p, i) => (i === place ? { ...p, ...fields } : p)) })} />;
          })}
        </ul>
        {videos.length > shown && <button type="button" className={css.more} onClick={() => setShown(shown + AT_ONCE)}>Show {Math.min(AT_ONCE, videos.length - shown)} more</button>}
        <MoreToCome />
      </section>
      {weight.tooLarge ? <Notice action={shrink}>With these videos the page would have {bytes(weight.bytes)}. That is too much to open on a phone, and for many browsers. {!shrink && 'Make two pages of it, or leave some out.'}</Notice>
        : weight.heavy && <Notice quiet action={shrink}>Many mail programs refuse files of this size. Send it in a chat or through a shared folder instead.</Notice>}
      <Field label="Title" hint="Stands at the top of the page, and is the name of the file.">
        {(id) => <Input id={id} value={title} maxLength={200} placeholder="First round" onChange={(e) => change({ title: e.target.value })} />}
      </Field>
      <Field label="A few words for the people who open it" hint="You can leave this empty. The page holds what you see here and nothing else: not your name, not the project, nothing about this computer.">
        {(id) => <TextArea id={id} value={words} rows={3} maxLength={2000} placeholder="What it is, and what you want to hear about" onChange={(e) => change({ words: e.target.value })} />}
      </Field>
    </>
  );
}

function Video({ choice, picked, place, onToggle, onChange }: { choice: PageChoice; picked: Picked | undefined; place: number; onToggle: () => void; onChange: (fields: Partial<Picked>) => void }) {
  const { fileName, url, width, height, seconds, at, sizeBytes, smallBytes, plays } = choice;
  const facts = [aspectOf(width, height), clock(seconds), picked ? null : bytes(sizeBytes), ago(at)].filter(Boolean).join(', ');
  return (
    <li data-on={picked ? true : undefined}>
      <label>
        <input type="checkbox" checked={!!picked} onChange={onToggle} aria-label={`Put "${fileName}" on the page`} />
        <span className={css.small}>
          <Look url={url} name={fileName} />
          {place > 0 && <b>{place}</b>}
        </span>
        {!picked && <span><b title={fileName}>{fileName}</b><small>{facts}</small></span>}
      </label>
      {picked && (
        <>
          <span>
            <Input value={picked.name} maxLength={200} aria-label="Its name on the page" title={fileName} placeholder={fileName} onChange={(e) => onChange({ name: e.target.value })} />
            <small>{facts}</small>
          </span>
          <Select
            label="How it goes in"
            value={picked.small ? 'small' : 'whole'}
            onChange={(value) => onChange({ small: value === 'small' })}
            options={[
              { value: 'small', label: `Small copy, up to ${bytes(smallBytes)}`, about: 'Loads fast. Good enough to judge the cut and to read every text.' },
              { value: 'whole', label: `As it is, ${bytes(sizeBytes)}`, about: plays ? 'The file you exported.' : 'Does not play in every browser, so only a small copy can go in.', disabled: !plays },
            ]}
          />
        </>
      )}
    </li>
  );
}

/** How large it will be, and the button that makes it. */
export function StartPage({ form: { draft, change, weight, stop, busy }, formId }: { form: PageForm; formId: string }) {
  return (
    <>
      <span className={css.expect}>{draft.picks.length > 0 && !weight.tooLarge && `${weight.most ? 'Up to' : 'About'} ${bytes(weight.bytes)}. `}{stop}</span>
      {weight.tooLarge && weight.light !== null && <Button size="lg" variant="ghost" onClick={() => change(allSmall(draft.picks))}>Take small copies</Button>}
      <Button type="submit" form={formId} variant="primary" size="lg" busy={busy} disabled={!!stop}>Make the page</Button>
    </>
  );
}
