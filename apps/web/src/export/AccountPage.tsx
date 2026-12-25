/** New ads for an ad account: finished videos put into a sheet that the account made, for the person to import there. */
import { online } from '../lib/place';
import type { ProjectPages } from '@cutroom/core';
import { CircleAlert, FileSpreadsheet, FolderOpen } from 'lucide-react';
import { useState } from 'react';
import { ClaudeButton, TakeTable } from '../kit';
import { api } from '../lib/api';
import { ago, clock, list, plural } from '../lib/format';
import { showError } from '../state/app';
import { openPostingFor } from '../posting/store';
import { useProject } from '../state/project';
import { AD_PLACES } from '../studios/ads/craft/post';
import { postsPrice, writePosts } from '../studios/ads/posts';
import { useClaude } from '../studios/ads/state';
import { Button, Empty, Input, Row, Select, Spinner, Toggle, type SelectOption } from '../ui';
import css from './export.module.css';
import type { AccountForm, Row as AdRow } from './filling';
import { Look } from './Look';
import { Notice } from './Notice';
import { PARTS, pausedFor, type Into, type Part } from './pattern';
import { MoreToCome, NoVideoYet } from './UnderWay';

const AT_ONCE = 12;

export function AccountPage({ form, found, error, reload, onExport }: { form: AccountForm; found: ProjectPages | null; error: Error | null; reload: () => void; onExport: () => void }) {
  if (!found) {
    return error
      ? <Empty icon={<CircleAlert size={22} />} title="The list of your exports did not load" actions={<Button onClick={reload}>Try again</Button>}>{error.message}</Empty>
      : <div className={css.waiting}><Spinner size={18} /></div>;
  }
  if (!found.videos.length) return <NoVideoYet order="Export the ads" onExport={onExport}>The sheet says which file belongs to which ad. Export the ads, then come back here.</NoVideoYet>;
  return (
    <>
      <div className={css.head}>
        <h3>Many new ads at once in your ad account</h3>
        <p>Accounts take in ads from a sheet. Each finished video becomes a copy of an ad you have there, with its own name, texts and video, and with the same campaign, audience, budget and button. Nothing is sent from here: you import the file yourself.</p>
      </div>
      {form.brought ? <Fill form={form} /> : <Take form={form} />}
    </>
  );
}

const SOURCES = [
  { name: 'Meta', about: 'In Ads Manager, mark one ad that is set up the way you want and export it for editing. The table with the results is another file.' },
  { name: 'TikTok', about: 'In Ads Manager, export one ad for editing in bulk. The blank template works too, but then you fill in campaign, budget and audience yourself.' },
  { name: 'Others', about: 'Any sheet that your account takes in, with one ad in it. If a column is not found, you choose it.' },
];

function Take({ form: { take, text, change } }: { form: AccountForm }) {
  return (
    <>
      <TakeTable take={take} text={text} onText={(next) => change({ text: next })} rows={4} example={'Campaign Name\tAd Set Name\tAd Name\tTitle\tBody\tVideo File Name\nBottles\tWomen 25-44\tHalden H1\tCold for 24 hours\tIs your water warm by lunch?\thalden h1.mp4'}>
        <b>Drop a sheet from your account here</b>, CSV or Excel, with one ad in it that is set up the way you want.
      </TakeTable>
      <ul className={css.sources}>{SOURCES.map(({ name, about }) => <li key={name}><b>{name}</b><span>{about}</span></li>)}</ul>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What goes where

const LABELS: Record<Part, string> = { name: 'Name', video: 'Video', title: 'Headline', text: 'Text', link: 'Address' };
/** Never the number of a column. */
const NONE = 'none';

function Fill({ form }: { form: AccountForm }) {
  const { brought, change, naming, place, chosen, like, link, usualLink, astray, kept } = form;
  const { sheet, pattern } = brought!;
  const { columns, parts, own, ads } = pattern;
  const emptied = own.filter((i) => like !== null && sheet.rows[like]![i] && !Object.values(parts).includes(i)).map((i) => columns[i]);
  return (
    <>
      <div className={css.sheet}>
        <FileSpreadsheet size={15} />
        <p><b title={sheet.name}>{sheet.name || 'Pasted cells'}</b><small>{ads.length ? plural(ads.length, 'ad') : 'No ad in it yet'}, {plural(columns.length, 'column')}</small></p>
        <Button size="sm" onClick={() => change({ brought: null })}>Other sheet</Button>
      </div>
      <section className={css.settings}>
        <div>
          <h4>The new ads</h4>
          {like !== null && <Setup form={form} />}
          <Row label="Texts for"><Select label="Texts for" value={place?.id ?? null} onChange={(id) => change({ place: id })} options={AD_PLACES.map((p) => ({ value: p.id, label: p.name }))} /></Row>
          {parts.link !== null && <Row label="Leads to"><Input aria-label="Where the new ads lead" value={link ?? usualLink} maxLength={2000} placeholder={usualLink || 'https://'} onChange={(e) => change({ link: e.target.value })} /></Row>}
        </div>
        <div>
          <h4>Columns of the sheet they go into</h4>
          {PARTS.map((part) => <Column key={part} form={form} part={part} />)}
        </div>
      </section>
      {like === null && <Notice>There is no ad in this sheet to copy, so only names, texts, addresses and videos are filled in. Campaign, audience, budget and button are left to you. Export an ad from the account instead, and they come along.</Notice>}
      {like !== null && parts.video !== null && !sheet.rows[like]![parts.video] && <Notice>The ad that is copied has no video in its row. Take one with a video: ads with a picture are set up differently.</Notice>}
      {astray && <Notice action={<Button size="sm" onClick={() => change({ link: astray.link })}>Lead to {astray.to}</Button>}>The ad that is copied leads to {astray.from}, and so would the new ones. Your product is at {astray.to}.</Notice>}
      {kept.length > 0 && <Notice quiet>{list(kept.map((k) => k.column))} {kept.length > 1 ? 'keep' : 'keeps'} the words of the old ad: {list(kept.map((k) => `"${k.words}"`))}. Change that in the sheet if it is not true of the new ones.</Notice>}
      {naming.changed.length > 0 && <Notice quiet>{list(naming.changed)} {naming.changed.length > 1 ? 'name' : 'names'} the old ad. In each new row stands the name of the new one, so that its visits are counted on their own.</Notice>}
      {naming.left.length > 0 && <Notice>{list(naming.left)} still {naming.left.length > 1 ? 'hold' : 'holds'} the name of the old ad. Look whether that is right for the new ones, and change it in the sheet or in the account if not.</Notice>}
      <NoText chosen={chosen} place={AD_PLACES.find((p) => p.id === place?.id)} copied={like !== null} />
      <Ads form={form} />
      <Next form={form} emptied={emptied} />
    </>
  );
}

/** What of the copied ad the new ones share. */
function Setup({ form }: { form: AccountForm }) {
  const { brought, like, into, campaign: newCampaign, group: newGroup, paused, usualName, change } = form;
  const { sheet: { rows }, pattern: { ads, parts, campaign, group, status } } = brought!;
  const nameOf = (row: number): string => (parts.name !== null && rows[row]![parts.name]) || `Row ${row + 1}`;
  const state = status === null ? '' : rows[like!]![status]!;
  const ways: (SelectOption & { value: Into })[] = [
    { value: 'same', label: `The same ${group.word}`, about: 'Beside the ad that is copied' },
    ...(group.name === null ? [] : [{ value: 'group' as const, label: `A new ${group.word}`, about: 'In the same campaign, with the same audience and a budget of its own as large as that one' }]),
    ...(campaign.name === null ? [] : [{ value: 'campaign' as const, label: 'A new campaign', about: 'Set up the same way' }]),
  ];
  return (
    <>
      <Row label="Copy of">{ads.length > 1 ? <Select label="Copy of" value={String(like)} onChange={(row) => change({ like: Number(row) })} options={ads.map((row) => ({ value: String(row), label: nameOf(row) }))} /> : <span className={css.fixed} title={nameOf(like!)}>{nameOf(like!)}</span>}</Row>
      {ways.length > 1 && <Row label="Goes into"><Select label="Goes into" value={into} onChange={(next) => change({ into: next as Into })} options={ways} /></Row>}
      {into === 'campaign' && <Row label="Campaign"><Input aria-label="Name of the new campaign" value={newCampaign} maxLength={200} placeholder={usualName} onChange={(e) => change({ campaign: e.target.value })} /></Row>}
      {into !== 'same' && <Row label={group.word[0]!.toUpperCase() + group.word.slice(1)}><Input aria-label={`Name of the new ${group.word}`} value={newGroup} maxLength={200} placeholder={usualName} onChange={(e) => change({ group: e.target.value })} /></Row>}
      {pausedFor(state)
        ? <Row label="Start"><Toggle label="Paused at first" about={paused ? 'Nothing is spent until you switch them on there.' : 'They run as soon as the account has checked them.'} checked={paused} onChange={(next) => change({ paused: next })} /></Row>
        : state && <Row label="Start"><span className={css.fixed}>"{state}", as in the ad that is copied</span></Row>}
    </>
  );
}

function Column({ form: { brought, setPart }, part }: { form: AccountForm; part: Part }) {
  const { columns, parts } = brought!.pattern;
  return (
    <Row label={LABELS[part]}>
      <Select
        label={`Column for ${LABELS[part].toLowerCase()}`} value={parts[part] === null ? (part === 'name' ? null : NONE) : String(parts[part])} placeholder="Choose a column"
        onChange={(at) => setPart(part, at === NONE ? null : Number(at))}
        options={[...(part === 'name' ? [] : [{ value: NONE, label: 'Not in this sheet' }]), ...columns.flatMap((name, i) => (name ? [{ value: String(i), label: name }] : []))]}
      />
    </Row>
  );
}

function NoText({ chosen, place, copied }: { chosen: AdRow[]; place: (typeof AD_PLACES)[number] | undefined; copied: boolean }) {
  const project = useProject((p) => p);
  const claude = useClaude();
  const without = chosen.filter((r) => !r.ad.text);
  if (!without.length || !place) return null;
  const all = [...new Set(without.map((r) => r.choice.sequenceId))].filter((id) => project.sequences[id]);
  const ids = all.filter((id) => project.ad.variants.some((v) => v.sequenceId === id));
  const many = without.length > 1;
  // Those from the Ads studio get their texts by script, where the ads run. Any other place, and ads made by hand, have theirs in a window.
  const action = all.length > 0 && (ids.length < all.length || !project.ad.platforms.includes(place.runsOn) ? <Button size="sm" onClick={() => openPostingFor('ad', all, place.id)}>Write {many ? 'them' : 'it'}</Button> : claude
    ? <ClaudeButton size="sm" cost={() => postsPrice(ids)} onClick={() => void writePosts(ids)}>Write {many ? 'them' : 'it'}</ClaudeButton>
    : <Button size="sm" onClick={() => void writePosts(ids)}>Draft {many ? 'them' : 'it'}</Button>);
  return <Notice quiet action={action}>{plural(without.length, 'ad')} {many ? 'have' : 'has'} no text of {many ? 'their' : 'its'} own for {place.name}. {copied ? 'The text of the ad that is copied stays, which keeps a test of openings fair.' : 'The column stays empty.'}</Notice>;
}

function Ads({ form: { rows, chosen, change, toggle } }: { form: AccountForm }) {
  const [shown, setShown] = useState(AT_ONCE);
  return (
    <section>
      <div className={css.title}>
        <h4>Videos</h4>
        <small>{chosen.length} of {rows.length}</small>
        <Button size="sm" variant="ghost" disabled={chosen.length === rows.length} onClick={() => change({ picks: rows.map((r) => r.choice.jobId) })}>All</Button>
        <Button size="sm" variant="ghost" disabled={!chosen.length} onClick={() => change({ picks: [] })}>None</Button>
      </div>
      <ul className={css.shown}>
        {rows.slice(0, shown).map(({ choice, ad, on, wrong }) => (
          <li key={choice.jobId} data-on={on || undefined}>
            <label>
              <input type="checkbox" checked={on} onChange={() => toggle(choice.jobId)} aria-label={`Put "${choice.fileName}" into the sheet`} />
              <span className={css.small}><Look url={choice.url} name={choice.fileName} /></span>
              <span>
                <b title={ad.name}>{ad.name}</b>
                <small>{on ? choice.fileName : `${clock(choice.seconds)}, ${ago(choice.at)}`}</small>
                {on && (ad.title || ad.text) && <small className={css.beside} title={[ad.title, ad.text].filter(Boolean).join('\n')}>{[ad.title, ad.text].filter(Boolean).join(' · ')}</small>}
                {on && wrong.map((said) => <small key={said} className={css.warn}>{said}.</small>)}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {rows.length > shown && <button type="button" className={css.more} onClick={() => setShown(shown + AT_ONCE)}>Show {Math.min(AT_ONCE, rows.length - shown)} more</button>}
      <MoreToCome />
    </section>
  );
}

function Next({ form: { into, like, brought, paused }, emptied }: { form: AccountForm; emptied: (string | undefined)[] }) {
  const projectId = useProject((p) => p.id);
  const { status, group } = brought!.pattern;
  const stops = paused && status !== null && like !== null && pausedFor(brought!.sheet.rows[like]![status]);
  return (
    <section className={css.next}>
      <div className={css.title}><h4>Then, in the ad account</h4>{!online && <Button size="sm" icon={<FolderOpen size={13} />} onClick={() => void api.showExports(projectId).catch(showError)}>Open the folder</Button>}</div>
      <ol>
        <li>Upload the videos first, under exactly the names they have {online ? 'when you download them' : 'in the folder'}. The sheet finds them by name.</li>
        <li>Import the sheet. {emptied.length > 0 && <>{emptied.join(', ')} {emptied.length > 1 ? 'are' : 'is'} empty in the new rows, because {emptied.length > 1 ? 'they belong' : 'it belongs'} to the old ad.</>} {like !== null && into === 'same' && `It also carries what your export says about the campaign and the ${group.word}, so take a fresh export when you have changed those since.`}</li>
        <li>Look at the new ads there before {stops ? 'you switch them on' : 'they run'}.</li>
      </ol>
    </section>
  );
}

export function StartAccount({ form: { brought, chosen, stop, start, text, take } }: { form: AccountForm }) {
  if (!brought && text.trim()) return <><span className={css.expect} /><Button variant="primary" size="lg" onClick={() => take(text, '')}>Use these cells</Button></>;
  return (
    <>
      <span className={css.expect}>{stop}</span>
      <Button variant="primary" size="lg" disabled={!!stop} onClick={start}>{chosen.length && brought ? `Save the sheet with ${plural(chosen.length, 'ad')}` : 'Save the sheet'}</Button>
    </>
  );
}
