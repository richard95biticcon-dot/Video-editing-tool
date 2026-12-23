/** A video in another language, line by line, and on a timeline that is translated already: its lines, to say some of them again. */
import { languageName } from '@cutroom/core';
import { ArrowLeft, ClipboardPaste, Copy, KeyRound, Languages, Sparkles } from 'lucide-react';
import { useCallback, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { spokenAssets } from '../../ai/actions';
import { correctionRequests, forThePrice, mouthsFor, unspoken } from '../../ai/dub';
import type { MakeRequest } from '../../ai/generate';
import { useModels } from '../../ai/generate';
import { useEstimate, useVoices, type Quote } from '../../kit';
import { cx, money, plural } from '../../lib/format';
import { hasKey, openSettings, toast, useApp } from '../../state/app';
import { run, useProject, useProjectStore, useSequence } from '../../state/project';
import { LANGUAGES } from '../../studios/clips/languages';
import { Button, Dialog, Empty, Input, Progress, Select } from '../../ui';
import css from './dub.module.css';
import { Lines, Paste } from './Lines';
import { Options } from './Options';
import { dubOf, modelFor, olderThan, textsFor, voicesFor, wantsCaptions } from './plan';
import { asList, fitOf, rowsOf, rowsSpoken, type LineRow } from './rows';
import { change, closeDub, draftOf, isDubbed, layNow, makeDub, readWords, sayAgain, setTexts, shortenRows, stopWork, translateRows, useDub } from './work';

export function DubHost() {
  const open = useDub((s) => s.open);
  const dubbed = useProject((p) => isDubbed(p.sequences[p.activeSequenceId]!));
  const id = useProject((p) => p.activeSequenceId);
  return !open ? null : dubbed ? <SpokenLines key={id} /> : <NewLanguage key={id} />;
}

const useClaude = (): boolean => useApp(() => hasKey('anthropic'));

/** What a list of orders costs. Nothing to order costs nothing. */
function usePrice(requests: MakeRequest[]): Quote {
  const quote = useEstimate(requests.length ? requests : null);
  return requests.length ? quote : { usd: 0, explain: '', error: null };
}
const together = (...prices: Quote['usd'][]): Quote['usd'] => (prices.includes(undefined) ? undefined : prices.includes(null) ? null : prices.reduce<number>((sum, usd) => sum + usd!, 0));
const Price = ({ usd }: { usd: Quote['usd'] }) => (usd === undefined ? null : <span className={css.price}>{usd === null ? 'price unknown' : usd === 0 ? 'free' : money(usd)}</span>);
const known = (usd: Quote['usd']): number | undefined => usd ?? undefined;

/** Shown in the footer while something is being done. */
const BUSY = { words: 'Reading what is said', translation: 'Translating', shorter: 'Looking for shorter words', voices: 'Speaking' };
function Working({ children }: { children: ReactNode }) {
  const work = useDub((s) => s.work);
  if (!work) return children;
  const { kind, done, of } = work;
  return (
    <>
      <div className={css.working}>
        <p>{of ? `${kind === 'voices' ? 'Spoken' : 'Translated'}: ${done} of ${plural(of, 'line')}` : BUSY[kind]}{kind === 'voices' && <span>You can close this window.</span>}</p>
        <Progress tone="ai" value={of ? done / of : null} />
      </div>
      <Button onClick={stopWork}>Stop</Button>
    </>
  );
}

/** The lines that would have to hurry, and a way out. */
function Hurry({ rows, textOf, language }: { rows: readonly LineRow[]; textOf: (row: LineRow) => string; language: string }) {
  const claude = useClaude();
  if (!rows.length) return null;
  return (
    <p className={css.hurry}>
      {rows.length === 1 ? 'One line would have to hurry.' : `${rows.length} lines would have to hurry.`}
      {claude && <Button size="sm" variant="aiSoft" icon={<Sparkles size={12} />} onClick={() => void shortenRows(rows, textOf, language)}>Make {rows.length === 1 ? 'it' : 'them'} shorter</Button>}
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Into another language

const NO_TEXTS: Record<string, string> = {};

function NewLanguage() {
  const project = useProject((p) => p);
  const seq = useSequence((s) => s);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { work, failed, drafts, language: last } = useDub((s) => s);
  const draft = useMemo(() => draftOf({ drafts, language: last }, seq.id), [drafts, last, seq.id]);
  const { language } = draft;
  const claude = useClaude();
  const [pasting, setPasting] = useState(false);
  const set = (patch: Partial<typeof draft>) => change(seq.id, patch);

  const rows = useMemo(() => rowsOf(project, seq, transcripts), [project, seq, transcripts]);
  const older = useMemo(() => olderThan(project, seq, language), [project, seq, language]);
  const texts = useMemo(() => (language ? textsFor(older, rows, draft, language) : NO_TEXTS), [language, older, rows, draft.texts]);
  const textOf = (row: LineRow): string => texts[row.key] ?? '';
  const onText = useCallback((key: string, text: string) => language && setTexts(seq.id, language, { [key]: text }), [seq.id, language]);
  const silent = spokenAssets().filter((id) => !transcripts[id]);
  const spokenIn = [...new Set(spokenAssets().map((id) => languageName(transcripts[id]?.language.split('-')[0] ?? '')))];

  const ranked = useModels('voiceover');
  const favourite = useApp((s) => s.settings?.defaults.voiceover);
  const model = modelFor(ranked, draft, favourite);
  const voices = useVoices(model?.provider);
  const cast = useMemo(() => voicesFor(project, rows, draft, model, voices ?? []), [rows, model, voices, language, draft.voices, project.assets, project.voices]);
  const dub = useMemo(() => dubOf(project, seq, rows, draft, cast), [project, seq, rows, draft, cast]);
  // Typing comes first, prices a moment later.
  const calm = useDeferredValue(dub);
  const orders = useMemo(() => (calm ? forThePrice(unspoken(calm, project).map((o) => o.request)) : []), [calm, project.assets]);
  const lips = useMemo(() => (calm?.mouths ? mouthsFor(calm, calm.mouths) : []), [calm, project]);
  const [spoken, matched] = [usePrice(orders), usePrice(lips)];
  const usd = together(spoken.usd, matched.usd);

  const missing = rows.filter((row) => texts[row.key] === undefined).length;
  const given = rows.filter((row) => textOf(row).trim()).length;
  const silentLines = rows.filter((row) => row.line && !textOf(row).trim()).length;
  const speaks = draft.old !== 'stays';
  const long = speaks ? rows.filter((row) => fitOf(row, textOf(row)).is !== 'fine') : [];
  const why = !language ? 'Choose a language first' : !given ? 'Translate the lines first' : speaks && !model && rows.some((row) => row.line) ? 'A voice needs a key' : undefined;
  const copy = () => void navigator.clipboard.writeText(asList(rows)).then(
    () => toast(`${plural(rows.length, 'line')} copied.`, { tone: 'ok', detail: 'Translate them, keep the numbers, then choose "Paste a translation".' }), () => toast('Your browser did not allow copying.', { tone: 'error' }),
  );
  const name = language ? languageName(language) : 'another language';

  return (
    <Dialog
      open onClose={closeDub} width={1000} title="Another language"
      about={speaks ? `Makes a copy of "${seq.name}" in which other voices say everything. Pictures, music and effects stay where they are, and this timeline as it is.` : `Makes a copy of "${seq.name}" with captions and titles in another language. What is heard stays, and so does this timeline.`}
      footer={
        <Working>
          <div className={css.state}>
            {long.length > 0 && language ? <Hurry rows={long} textOf={textOf} language={language} />
              : given > 0 && speaks && silentLines > 0 ? <p>{silentLines === 1 ? 'One line has no translation, so nobody says it.' : `${silentLines} lines have no translation, so nobody says them.`}</p>
              : given > 0 && lips.length > 0 && usd ? <p>Voices {spoken.usd === null ? 'price unknown' : money(spoken.usd ?? 0)}, mouths {matched.usd === null ? 'price unknown' : money(matched.usd ?? 0)}</p> : null}
          </div>
          {Object.keys(failed).length > 0 && dub && <Button onClick={() => void layNow(dub, known(matched.usd))}>Make it without them</Button>}
          <Button variant={given && !orders.length && !lips.length ? 'primary' : 'ai'} icon={<Languages size={14} />} title={why ?? (spoken.error ?? matched.error)?.message ?? ([spoken.explain, matched.explain].filter(Boolean).join(' ') || undefined)} disabled={Boolean(why)} onClick={() => dub && void makeDub(dub, { voices: known(spoken.usd), mouths: known(matched.usd) })}>
            {Object.keys(failed).length ? `Try ${Object.keys(failed).length === 1 ? 'the missing line' : `the ${Object.keys(failed).length} missing lines`} again` : `Make it in ${name}`}{!why && <Price usd={usd} />}
          </Button>
        </Working>
      }
    >
      <div className={css.head}>
        <div className={css.language}><Select label="Language" value={language} placeholder="Choose a language" options={LANGUAGES.filter((l) => spokenIn.length !== 1 || l.label !== spokenIn[0])} onChange={(v) => set({ language: v, beside: null })} /></div>
        {claude ? (
          <>
            <Input aria-label="What Claude should keep in mind" placeholder="Anything to keep in mind? Informal, for Austria…" value={draft.wish} onChange={(e) => set({ wish: e.target.value })} />
            <Button variant={missing ? 'ai' : 'aiSoft'} icon={<Sparkles size={14} />} disabled={!language || Boolean(work) || !rows.length} title={language ? undefined : 'Choose a language first'} onClick={() => void translateRows(rows, language!, missing ? texts : null)}>
              {missing === 0 && rows.length ? 'Translate again' : missing < rows.length ? `Translate ${missing} more` : 'Translate'}
            </Button>
          </>
        ) : <Button variant="ai" icon={<KeyRound size={14} />} onClick={() => openSettings('keys')}>Connect Claude to translate</Button>}
        <Button icon={<Copy size={13} />} disabled={!rows.length} onClick={copy}>Copy the lines</Button>
        <Button icon={<ClipboardPaste size={13} />} disabled={!language || !rows.length || Boolean(work)} title={language ? undefined : 'Choose a language first'} onClick={() => setPasting(true)}>Paste a translation</Button>
      </div>
      {silent.length > 0 && (
        <div className={css.notice}>
          <p>{rows.some((row) => row.line) ? 'Some of what is said has not been read yet, so it is missing here.' : 'What is said has not been read yet.'}</p>
          <Button size="sm" disabled={Boolean(work)} onClick={() => void readWords()}>Read what is said</Button>
        </div>
      )}
      <div className={css.columns}>
        {pasting ? <Paste rows={rows} onCancel={() => setPasting(false)} onDone={(found) => { setTexts(seq.id, language!, found); setPasting(false); }} />
          : rows.length ? <Lines rows={rows} textOf={textOf} onText={onText} language={language} locked={work?.kind === 'translation' || work?.kind === 'shorter'} failed={(row) => failed[row.line?.id ?? '']} />
          : <div className={css.none}><Empty title={silent.length ? 'The lines appear here once they are read.' : 'Nobody speaks here, and nothing is written.'} /></div>}
        <Options rows={rows} draft={draft} onChange={set} model={model} voices={cast} captions={wantsCaptions(seq, draft)} mouths={lips.length} older={older} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Lines that are spoken already

function SpokenLines() {
  const seq = useSequence((s) => s);
  const project = useProject((p) => p);
  const state = useDub((s) => s);
  const { work, failed, clipId } = state;
  const language = seq.language!;
  const texts = draftOf(state, seq.id).texts[language] ?? NO_TEXTS;
  const [again, setAgain] = useState<ReadonlySet<string>>(new Set());
  const flip = useCallback((key: string) => setAgain((keys) => new Set(keys.has(key) ? [...keys].filter((k) => k !== key) : [...keys, key])), []);
  const onText = useCallback((key: string, text: string) => setTexts(seq.id, language, { [key]: text }), [seq.id, language]);

  const rows = useMemo(() => rowsSpoken(seq), [seq]);
  const textOf = (row: LineRow): string => texts[row.key] ?? row.now!;
  const changed = useMemo(() => rows.flatMap((row) => {
    const text = (texts[row.key] ?? row.now!).trim();
    return text && (text !== row.now || again.has(row.key)) ? [{ clipId: row.key, text }] : [];
  }), [rows, texts, again]);
  const orders = useMemo(() => forThePrice(correctionRequests(changed, project).filter((r) => !r.had).map((r) => r.request)), [changed, project]);
  const { usd, explain, error } = usePrice(orders);
  const long = rows.filter((row) => fitOf(row, textOf(row)).is !== 'fine');
  const original = project.sequences[seq.madeFrom ?? ''];
  const say = () => void sayAgain(changed, language, known(usd)).then(() => setAgain(new Set()));

  return (
    <Dialog
      open onClose={closeDub} width={820} title={`Lines in ${languageName(language) || language}`} about={`What is said in "${seq.name}". Change a line and it is said again by the same voice, in the same place.`}
      footer={
        <Working>
          <div className={css.state}><Hurry rows={long} textOf={textOf} language={language} /></div>
          <Button variant={usd === 0 ? 'primary' : 'ai'} disabled={!changed.length} title={changed.length ? (error?.message ?? (explain || undefined)) : 'Change a line first'} onClick={say}>
            {changed.length ? `Say ${plural(changed.length, 'line')} again` : 'Say again'}{changed.length > 0 && <Price usd={usd} />}
          </Button>
        </Working>
      }
    >
      {original && (
        <div className={css.head}>
          <Button icon={<ArrowLeft size={13} />} onClick={() => run('activate_sequence', { sequenceId: original.id })}>Go to the original</Button>
          <p>From there it can be translated into other languages as well.</p>
        </div>
      )}
      <div className={cx(css.columns, css.alone)}>
        <Lines rows={rows} textOf={textOf} onText={onText} language={language} locked={Boolean(work)} failed={(row) => failed[row.key]} first={clipId} again={{ keys: again, flip }} />
      </div>
    </Dialog>
  );
}
