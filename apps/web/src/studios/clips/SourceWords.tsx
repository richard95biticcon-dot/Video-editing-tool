import { languageName, type Asset, type Job } from '@cutroom/core';
import { Captions, Check, Play, RotateCcw, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ensureTranscripts } from '../../ai/actions';
import type { MakeRequest } from '../../ai/generate';
import { inPlaceOf, saveFix } from '../../editor/panels/transcript/fixes';
import { isRunning, OwnTranscript, transcriptName, useLastTry, useListening, VoicesApart, WentWrong } from '../../editor/panels/transcript/Listening';
import { doubtsIn, sameElsewhere, textOf, type Span, type SpokenWord } from '../../editor/panels/transcript/text';
import { ModelSelect, useEstimate, useModel } from '../../kit';
import { money, plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { endCoalescing, run, useProject, useProjectStore } from '../../state/project';
import { cancelJob } from '../../state/tasks';
import { Button, Chips, Field, Input, Popover, Progress, Row, Select, Spinner, Tag, TextArea } from '../../ui';
import { LANGUAGES } from './languages';
import { pauseStage, playStage } from './playback';
import css from './source.module.css';

/** While somebody listens. */
function Getting({ job }: { job: Job }) {
  return (
    <div className={css.getting} role="status">
      <span><Spinner size={13} /> {job.message ?? (job.status === 'queued' ? 'Waiting for its turn' : 'Listening to the recording')}</span>
      <Button size="sm" variant="ghost" onClick={() => void cancelJob(job.id).catch(showError)}>Stop</Button>
      <Progress value={job.progress} tone="ai" />
      <small>You can go on with something else. It keeps running while this window is open.</small>
    </div>
  );
}

/** Gets the transcript: where nobody has listened to the recording yet, or once more with another model. `onStarted` also comes when a file was taken instead. */
export function GetWords({ asset, again, onStarted }: { asset: Asset; again?: boolean; onStarted?: () => void }) {
  const [modelId, setModelId] = useState<string | null>(null);
  const [language, setLanguage] = useState('auto');
  const model = useModel('transcribe', modelId);
  const { job, busy, start } = useListening([asset]);
  const ready = asset.hasAudio && asset.duration > 0;
  const request = useMemo((): MakeRequest | null => (model && ready ? { capability: 'transcribe', name: transcriptName(asset), modelId: model.id, inputs: { audio: asset.id }, ...(language === 'auto' ? {} : { params: { language } }) } : null), [model?.id, ready, asset.id, asset.name, language]);
  const { usd, error } = useEstimate(request);
  const listen = () => start(async () => {
    if (!model) return;
    onStarted?.();
    await ensureTranscripts([asset.id], { modelId: model.id, quiet: 'also failures', ...(again ? { again } : {}), ...(language === 'auto' ? {} : { language }), ...(typeof usd === 'number' ? { approvedUsd: usd } : {}) });
  });
  if (isRunning(job)) return <Getting job={job} />;
  return (
    <div className={css.form}>
      {!again && <p>With the words of the recording, moments are found for you and clips get captions.</p>}
      <WentWrong job={job} model={model} />
      <Row label="Listen with"><ModelSelect capability="transcribe" value={model?.id ?? null} onChange={setModelId} /></Row>
      <Row label="Language"><Select label="Language" value={language} onChange={setLanguage} options={[{ value: 'auto', label: 'Find out by itself' }, ...LANGUAGES]} /></Row>
      <Button variant="ai" block busy={busy} disabled={!request || !!error} icon={<Sparkles size={14} />} onClick={listen}>
        {again ? 'Listen again' : 'Get the words'}{usd !== undefined && usd !== null && <span className={css.price}>{usd === 0 ? 'free' : money(usd)}</span>}
      </Button>
      {asset.hasAudio && <OwnTranscript asset={asset} {...(onStarted ? { onDone: onStarted } : {})} />}
      <small>
        {error ? error.message : !asset.hasAudio ? 'This recording has no sound.' : !ready ? 'You can start as soon as the file is ready.'
          : model?.inBrowser ? 'Runs on this computer: nothing is uploaded and it costs nothing. It is slower, and does not tell speakers apart.'
            : `${model?.voicesApart ? 'Tells speakers apart.' : 'Does not tell speakers apart.'} Names to spell right are passed along.`}
      </small>
      <VoicesApart model={model} onPick={setModelId} />
    </div>
  );
}

/** What was heard, and the words the transcriber was unsure about. */
export function WordsCard({ asset, words }: { asset: Asset; words: SpokenWord[] | null }) {
  const transcript = useProjectStore((s) => s.transcripts[asset.id]);
  const [again, setAgain] = useState(false);
  const job = useLastTry([asset]);
  const people = useMemo(() => new Set(words?.map((w) => w.speaker).filter(Boolean)).size, [words]);
  // The same name is usually misheard the same way each time: one entry for all of them.
  const doubts = useMemo(() => {
    const seen = new Map<string, Span>();
    for (const span of words ? doubtsIn(words) : []) {
      const key = textOf(words!, span).toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (key.length > 1 && !seen.has(key)) seen.set(key, span);
    }
    return [...seen.values()];
  }, [words]);

  return (
    <section className={css.card}>
      <header>
        <h3><Captions size={14} /> Words</h3>
        {words && !isRunning(job) && <Popover open={again} onOpenChange={setAgain} align="end" width={320} trigger={<Button size="sm" variant="ghost" icon={<RotateCcw size={12} />}>Listen again</Button>}><GetWords asset={asset} again onStarted={() => setAgain(false)} /></Popover>}
      </header>
      {!words || !transcript ? <GetWords asset={asset} /> : (
        <>
          {isRunning(job) ? <Getting job={job} /> : (
            <p className={css.heard}><Check size={13} /> {words.length.toLocaleString('en')} words{people > 1 ? `, ${people} speakers` : ''}{languageName(transcript.language) && `, ${languageName(transcript.language)}`}{transcript.provider === 'file' && ', from a file'}</p>
          )}
          {transcript.provider === 'file' && !isRunning(job) && <small className={css.rough}>When each word is said was worked out from the times of the lines. Cuts are a little more exact after listening to the recording itself.</small>}
          {doubts.length > 0 && (
            <div className={css.doubts}>
              <p>Not sure about {plural(doubts.length, 'word')}. Click one to hear it and correct it.</p>
              <div>{doubts.slice(0, 24).map((span) => <Doubt key={words[span.from]!.index} words={words} span={span} />)}</div>
              {doubts.length > 24 && <small>And {doubts.length - 24} more, underlined in the transcript.</small>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Doubt({ words, span }: { words: SpokenWord[]; span: Span }) {
  const heard = textOf(words, span).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const others = sameElsewhere(words, span).length;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(heard);
  const word = (at: number) => words[Math.max(0, Math.min(words.length - 1, at))]!;
  const listen = () => playStage([{ start: word(span.from - 4).start, end: word(span.to + 2).end }]);
  const save = (next: string) => {
    saveFix(words, span, inPlaceOf(textOf(words, span), next), true);
    setOpen(false);
    toast(`Written as "${next}"${others ? ` in ${others + 1} places` : ''}.`, { tone: 'ok' });
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setText(heard);
        if (next) listen();
        else pauseStage();
      }}
      width={250}
      trigger={<button type="button" className={css.doubt}>{heard}{others > 0 && <small>{others + 1}</small>}</button>}
    >
      <form
        className={css.fixing}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) save(text.trim());
        }}
      >
        <p>{words.slice(Math.max(0, span.from - 5), span.from).map((w) => w.text).join(' ')} <b>{textOf(words, span)}</b> {words.slice(span.to + 1, span.to + 6).map((w) => w.text).join(' ')}</p>
        <Input value={text} autoFocus aria-label="What was really said" onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} />
        <footer>
          <Button size="sm" icon={<Play size={11} fill="currentColor" />} onClick={listen}>Hear it</Button>
          <Button size="sm" type="submit" variant="primary" disabled={!text.trim()}>{text.trim() === heard ? 'It is right' : others ? `Correct in ${others + 1} places` : 'Correct'}</Button>
        </footer>
      </form>
    </Popover>
  );
}

/** What the show is about, for judging moments and writing headlines. */
export function AboutCard() {
  const topic = useProject((p) => p.clip.topic);
  const spellings = useProject((p) => p.brand.spellings);
  const names = useMemo(() => [...new Set(spellings.map((s) => s.write))], [spellings]);
  const setNames = (next: string[]) => {
    const kept = spellings.filter((s) => next.includes(s.write));
    const added = next.filter((name) => !names.includes(name)).map((name) => ({ heard: name, write: name }));
    run('set_brand', { spellings: [...kept, ...added].slice(0, 300) });
  };
  return (
    <section className={css.card}>
      <header><h3>About it</h3><Tag>Optional</Tag></header>
      <Field label="Who is talking, and who should watch?" hint="Makes for better moments, headlines and post texts.">
        {(id) => (
          <TextArea
            id={id}
            rows={3}
            value={topic}
            maxLength={1000}
            placeholder="Maya interviews founders. Tom runs a bakery that sells online. For people who want to start a small business."
            onChange={(e) => run('set_clip_settings', { topic: e.target.value }, { coalesce: 'topic' })}
            onBlur={endCoalescing}
          />
        )}
      </Field>
      <Field label="Names to spell right" hint="People, companies, products. Press Enter after each.">
        {(id) => <Chips id={id} label="Names to spell right" values={names} onChange={setNames} placeholder="Okafor, Ledgerly" />}
      </Field>
    </section>
  );
}
