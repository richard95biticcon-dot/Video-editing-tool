/** What is written in a brief, a script or a table, without leaving the project. */
import { endingOf, type Asset } from '@cutroom/core';
import { Check, Clapperboard, Copy, Download, ExternalLink, FileWarning, Images, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { mediaUrl, type ApiFailure } from '../lib/api';
import type { Block, Written } from '../lib/docs';
import { bytes, plural } from '../lib/format';
import { toast } from '../state/app';
import { useProject } from '../state/project';
import { bringScript } from '../studios/ads/state';
import { Button, Dialog, Empty, Spinner } from '../ui';
import css from './documents.module.css';
import { giveToCopilot, openDocument, picturesOf, takeOut, useOpenDocument, wordsOf } from './store';

const KIND: Record<string, string> = { pdf: 'PDF', docx: 'Word', pptx: 'PowerPoint', xlsx: 'Excel', odt: 'OpenDocument', odp: 'OpenDocument', ods: 'OpenDocument', rtf: 'Rich text', md: 'Markdown', markdown: 'Markdown', csv: 'Table', tsv: 'Table' };
/** A sheet can have ten thousand. */
const ROWS = 200;

export function DocumentHost() {
  const asset = useProject((p) => p.assets)[useOpenDocument((s) => s.assetId) ?? ''];
  return asset?.kind === 'document' ? <DocumentWindow key={asset.id} asset={asset} /> : null;
}

function DocumentWindow({ asset }: { asset: Asset }) {
  const [written, setWritten] = useState<Written | null>(null);
  const [failed, setFailed] = useState<ApiFailure | null>(null);
  const [pictures, setPictures] = useState<File[]>([]);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const stop = new AbortController();
    setFailed(null);
    wordsOf(asset, stop.signal).then(setWritten, (error) => stop.signal.aborted || setFailed(error as ApiFailure));
    // A document that cannot be read has said so already.
    picturesOf(asset, stop.signal).then(setPictures, () => setPictures([]));
    return () => stop.abort();
    // Only another file is read again, not one that got another name.
  }, [asset.id, asset.status, asset.sizeBytes]);

  const ending = endingOf(asset);
  const ads = useProject((p) => p.kind === 'ad');
  const url = mediaUrl(asset, 'original');
  const words = useMemo(() => written?.text.match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu)?.length ?? 0, [written]);
  const slides = ending === 'pptx' || ending === 'odp';
  const copy = () => void navigator.clipboard.writeText(written!.text).then(() => {
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  }, () => void toast('Your browser did not let us copy it.', { tone: 'error', detail: 'Mark the text and copy it by hand.' }));
  const close = () => openDocument(null);
  return (
    <Dialog
      open
      onClose={close}
      width={860}
      title={asset.name}
      about={[KIND[ending] ?? 'Text', written?.pages && plural(written.pages, slides ? 'slide' : 'page'), words > 0 && plural(words, 'word'), bytes(asset.sizeBytes)].filter(Boolean).join(' · ')}
      footer={
        <>
          <span className={css.aside}>
            <Button variant="ghost" icon={copied ? <Check size={14} /> : <Copy size={14} />} disabled={!written?.text} onClick={copy}>{copied ? 'Copied' : 'Copy the text'}</Button>
            {url && <Original url={url} name={asset.name} ending={ending} />}
            {pictures.length > 0 && <Button variant="ghost" icon={<Images size={14} />} onClick={() => { close(); void takeOut(asset, pictures); }}>Put its {pictures.length === 1 ? 'picture' : `${pictures.length} pictures`} into the library</Button>}
            {ads && !!written?.text && <Button variant="ghost" icon={<Clapperboard size={14} />} onClick={() => { close(); bringScript(asset.id); }}>Use it as a script</Button>}
          </span>
          <Button variant="ai" icon={<Sparkles size={14} />} disabled={!!failed} onClick={() => { close(); giveToCopilot([asset.id]); }}>Give it to the copilot</Button>
        </>
      }
    >
      <div className={css.window}>
        {failed ? <Empty icon={<FileWarning size={24} />} title={failed.message}>{failed.hint}</Empty>
          : !written ? <span className={css.wait}><Spinner size={20} /></span>
          : !written.text ? <Empty icon={<FileWarning size={24} />} title={written.pages ? 'Its pages are pictures.' : 'Nothing is written in it.'}>{written.pages ? 'It was scanned or drawn, so there are no words to take out. Open the original to read it. The copilot can look at the pages too.' : 'Open the original to see whether something else is in it.'}</Empty>
          : (
            <article className={css.paper}>
              {written.bare ? <p className={css.bare}>{plural(written.bare, slides ? 'slide' : 'page')} of {written.pages} {written.bare === 1 ? 'has' : 'have'} only pictures. Open the original to see {written.bare === 1 ? 'it' : 'them'}.</p> : null}
              {written.blocks.map((block, i) => <Part key={i} block={block} />)}
            </article>
          )}
      </div>
    </Dialog>
  );
}

/** Browsers show a PDF. Everything else belongs into its own program. */
function Original({ url, name, ending }: { url: string; name: string; ending: string }) {
  const how = ending === 'pdf' ? { target: '_blank', rel: 'noreferrer' } : { download: name.toLowerCase().endsWith(`.${ending}`) ? name : `${name}.${ending}` };
  return <a className={css.original} href={url} {...how}>{ending === 'pdf' ? <ExternalLink size={14} /> : <Download size={14} />}{ending === 'pdf' ? 'Open the original' : 'Save the original'}</a>;
}

function Part({ block }: { block: Block }) {
  switch (block.type) {
    case 'page': return <h3 className={css.page}>{block.text}</h3>;
    case 'heading': return <h4>{block.text}</h4>;
    case 'list': return <ul>{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
    case 'table': return <Cells rows={block.rows} />;
    case 'text': return <div className={css.lines}>{block.text.split('\n').map((line, i) => <p key={i}>{line}</p>)}</div>;
  }
}

function Cells({ rows }: { rows: string[][] }) {
  const [all, setAll] = useState(false);
  const [first, ...rest] = rows;
  // The first row names the columns when nothing in it is empty and there is something below it.
  const headed = rest.length > 0 && first!.every(Boolean);
  const columns = rows.reduce((most, row) => Math.max(most, row.length), 0);
  const shown = (headed ? rest : rows).slice(0, all ? undefined : ROWS);
  const cells = (row: string[]) => Array.from({ length: columns }, (_, i) => (row[i] ?? '').replaceAll('\v', '\n'));
  return (
    <div className={css.table}>
      <table>
        {headed && <thead><tr>{cells(first!).map((cell, i) => <th key={i} scope="col">{cell}</th>)}</tr></thead>}
        <tbody>{shown.map((row, r) => <tr key={r}>{cells(row).map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
      </table>
      {!all && rows.length > ROWS + 1 && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>Show all {rows.length.toLocaleString('en')} rows</Button>}
    </div>
  );
}
