import { CAPTION_PRESETS, emptyBrand, nearestWeight } from '@cutroom/core';
import type { Awareness } from '@cutroom/core/marketing';
import { Check, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ClaudeButton } from '../../../kit';
import { cx, plural } from '../../../lib/format';
import { weightName } from '../../../lib/weights';
import { useProjectStore } from '../../../state/project';
import { Button, Dialog, Spinner, Tag, TextArea } from '../../../ui';
import { examplesOf } from '../craft/examples';
import { alreadyThere, type FactField, type FoundFact } from '../craft/found';
import { hostOf } from '../craft/page';
import { StageScale } from '../parts/Stage';
import type { FoundRule } from '../craft/brief';
import type { PaperKind } from '../craft/papers';
import { upper } from '../craft/wording';
import { closeReading, factsPrice, readWithClaude, setFact, setPeople, setRule, takeFound, togglePicture, toggleShop, useReading } from '../reading';
import { useAd, useClaude, useDoing } from '../state';
import css from './product.module.css';

const GROUPS: { title: string; fields: FactField[] }[] = [
  { title: 'The product', fields: ['name', 'callIt', 'price', 'category', 'description'] },
  { title: 'The offer', fields: ['offer', 'occasion'] },
  { title: 'What it does for people', fields: ['benefits'] },
  { title: 'What makes it work', fields: ['features'] },
  { title: 'What they use today', fields: ['competitors'] },
  { title: 'What makes them hesitate', fields: ['objections'] },
  { title: 'Proof', fields: ['proof'] },
  { title: 'About the people', fields: ['pains', 'desires', 'language'] },
];
const LABELS: Partial<Record<FactField, string>> = { name: 'Name', callIt: 'Said out loud', price: 'Price', category: 'Kind', description: 'Description', occasion: 'What people buy it for', pains: 'Bothers them', desires: 'They want', language: 'In their words' };
const RULES: Record<FoundRule['about'], string> = { tone: 'Tone', avoid: 'Never say', rule: 'Rule', hook: 'Hook', names: 'File names' };
/** What a rule is for. An opening goes to the hooks, and the names to the export window. */
const PLACES: { title: string; about: FoundRule['about'][] }[] = [{ title: 'For the brand kit', about: ['tone', 'avoid', 'rule'] }, { title: 'For the ads', about: ['hook', 'names'] }];
const TAKEN: Record<PaperKind, string> = {
  brief: 'The brief', guide: 'The brand guide', prices: 'The price list. "Fill from a table" in the editor makes one video for each of its rows.',
  account: 'An export of an ad account. Nothing is taken from it here: it is for Export, "For your ad account".', notes: 'Notes on videos, not facts. Nothing is taken from them.', other: 'Only reviews and ratings are taken from it.',
};
const KINDS = { testimonial: 'Review', stat: 'Number', guarantee: 'Guarantee', award: 'Award', study: 'Study', press: 'Press' };

/** The paper most of a group comes from. It stands beside the title, and any other one below its own line. */
const mainPaper = (items: readonly { paper?: string }[]): string | undefined => {
  const times = (paper: string | undefined) => items.filter((i) => i.paper === paper).length;
  return items.map((i) => i.paper).reduce((most, paper) => (times(paper) > times(most) ? paper : most), items[0]?.paper);
};

/** What was found on the page, for the person to say yes to. Nothing gets into the ads without passing here. */
export function ReadDialog() {
  const { open, page, called, papers, facts, people, rules, shop, pictures } = useReading();
  const ad = useAd();
  const claude = useDoing((s) => s.product);
  const hasClaude = useClaude();
  const [who, setWho] = useState('');
  const [bothers, setBothers] = useState('');
  const [awareness, setAwareness] = useState<Awareness>('problem');
  const groups = useMemo(() => GROUPS.map((g) => ({ ...g, facts: facts.filter((f) => g.fields.includes(f.field)) })).filter((g) => g.facts.length), [facts]);
  if (!open || !page) return null;
  const read = Object.fromEntries((['name', 'category', 'description', 'price'] as const).flatMap((field) => { const found = facts.find((f) => f.field === field); return found ? [[field, found.text]] : []; }));
  const like = examplesOf({ ...ad.product, ...read });
  const chosen = facts.filter((f) => f.on).length + people.filter((p) => p.on).length + rules.filter((r) => r.on).length;
  const shots = pictures.filter((p) => p.on).length;
  const asks = !ad.product.audiences.length && !people.length;
  return (
    <Dialog
      open
      onClose={closeReading}
      title={called ? `What ${/^\d+ documents$/.test(called) ? `the ${called} say` : `"${called}" says`}` : page.url ? `What ${hostOf(page.url)} says` : 'What the text says'}
      about="Untick what is wrong or old. An ad may only say what is ticked here, so it is worth a minute."
      width={1040}
      footer={
        <>
          <Button variant="ghost" onClick={closeReading}>Cancel</Button>
          <Button variant="primary" disabled={!chosen && !shots && !shop?.on && !who.trim()} onClick={() => void takeFound({ who, bothers, awareness })}>
            Use {[chosen && plural(chosen, 'fact'), shots && plural(shots, 'picture')].filter(Boolean).join(' and ') || 'this'}
          </Button>
        </>
      }
    >
      <div className={css.found}>
        <div className={css.facts}>
          {claude ? <p className={css.reading}><Spinner size={12} />{claude.label}{claude.count ? `, ${plural(claude.count, 'fact')} so far` : ''}</p> : hasClaude && !people.length && !facts.some((f) => f.by === 'claude') && <p className={css.reading}><ClaudeButton size="sm" cost={factsPrice} onClick={() => void readWithClaude()}>Read it for me</ClaudeButton>Claude also finds doubts, what people use instead and their own words.</p>}
          {groups.map((group) => {
            const main = mainPaper(group.facts);
            return (
              <section key={group.title}>
                <h3>{group.title}{main && <span>{main}</span>}</h3>
                <ul>{group.facts.map((fact) => <FactRow key={fact.id} fact={fact} main={main} replaces={alreadyThere(ad.product, fact).replaces} />)}</ul>
              </section>
            );
          })}
          {people.map((person, i) => (
            <section key={person.name}>
              <h3>{i ? 'Another group' : 'Who it is for'}</h3>
              <button type="button" className={cx(css.fact, css.foundPerson)} aria-pressed={person.on} onClick={() => setPeople(i, !person.on)}>
                <i>{person.on && <Check size={11} strokeWidth={3} />}</i>
                <span>
                  <strong>{person.name}</strong>
                  {person.pains.length > 0 && <small>Bothered by: {person.pains.join('; ')}</small>}
                  {person.desires.length > 0 && <small>Want: {person.desires.join('; ')}</small>}
                  {person.language.length > 0 && <small>Say: "{person.language.join('", "')}"</small>}
                  <small>{person.why}</small>
                </span>
              </button>
            </section>
          ))}
          {PLACES.map(({ title, about }, i) => {
            const these = about.flatMap((a) => rules.filter((r) => r.about === a));
            const look = i === 0 ? shop : null;
            const main = mainPaper(these);
            return (these.length > 0 || look) && (
              <section key={title}>
                <h3>{title}{main && <span>{main}</span>}</h3>
                <ul>{look && <ShopRow shop={look} guide={!!called} />}{these.map((rule) => <RuleRow key={rule.id} rule={rule} main={main} />)}</ul>
              </section>
            );
          })}
          {!facts.length && !people.length && !rules.length && !shop && !claude && <p className={css.note}>Nothing new was found in the text. {pictures.length ? 'The pictures can still be used.' : 'Type the facts in, or paste the text of the page.'}</p>}
        </div>
        <div className={css.more}>
          {papers.length > 1 && (
            <section>
              <h3>What they are</h3>
              <ul className={css.papers}>{papers.map(({ name, as }) => <li key={name} data-aside={as === 'account' || as === 'notes' || undefined}><b>{name}</b>{TAKEN[as]}</li>)}</ul>
            </section>
          )}
          {asks && (
            <section className={css.ask}>
              <h3>Two things no page knows</h3>
              <label>Who is it for?<input className={css.input} value={who} placeholder={like.people} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
              <label>What bothers them today?<TextArea rows={2} value={bothers} placeholder={like.pains.slice(0, 2).join('\n')} onChange={(e) => setBothers(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
              <div>How much do they know already?<StageScale value={awareness} onChange={setAwareness} /></div>
            </section>
          )}
          {(pictures.length > 0 || !ad.product.imageAssetIds.length) && <section>
            <h3>Pictures{pictures.length > 0 && <span>{shots} of {pictures.length}</span>}</h3>
            {pictures.length ? (
              <div className={css.pictures}>
                {pictures.map((p) => (
                  <button key={p.url} type="button" aria-pressed={p.on} aria-label={p.on ? 'Leave this picture out' : 'Use this picture'} onClick={() => togglePicture(p.url)}>
                    <img src={p.url} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    {p.on && <i><Check size={11} strokeWidth={3} /></i>}
                  </button>
                ))}
              </div>
            ) : <p className={css.note}>{page.url && !called ? 'The page gave no pictures. Save one from it and drop it on the product page.' : 'There are none in it. Drop some on the product page afterwards.'}</p>}
          </section>}
        </div>
      </div>
    </Dialog>
  );
}

/** The name, colours and typefaces of the shop or the brand guide, taken over together: half of a look is none. */
function ShopRow({ shop: { kit, instead, captions, on }, guide }: { shop: NonNullable<ReturnType<typeof useReading.getState>['shop']>; guide: boolean }) {
  const colors = useProjectStore((s) => s.project?.brand.colors) ?? [];
  const chosen = kit.colors && String(colors) !== String(emptyBrand().colors);
  const what = [
    kit.name && `the name ${kit.name}`, guide && kit.website && `the address ${kit.website}`, kit.colors && (guide ? 'these colours' : 'the colours of the shop'), kit.headingFont && `titles in ${kit.headingFont}${kit.headingWeight ? ` ${weightName(nearestWeight(kit.headingFont, kit.headingWeight))}` : ''}${instead ? `, the closest there is here to ${instead}` : ''}`,
    guide && kit.bodyFont && `small text in ${kit.bodyFont}`, captions ? `captions in ${captions.said}` : kit.captionPreset && `captions in the style "${CAPTION_PRESETS.find((p) => p.id === kit.captionPreset)!.name}"`,
  ].filter(Boolean).join(', ');
  return (
    <li>
      <div className={css.fact} data-off={!on || undefined}>
        <button type="button" role="checkbox" aria-checked={on} aria-label={guide ? 'Use this look' : 'Use the look of the shop'} onClick={toggleShop}>{on && <Check size={11} strokeWidth={3} />}</button>
        <span className={css.look}>
          <span>{kit.colors?.map((color, i) => <i key={i} style={{ background: color }} title={`${['Text', 'Background', 'Buttons'][i] ?? 'Another one'}: ${color}`} />)}{upper(what || 'The address of the shop')}</span>
          {chosen && <small>Would replace the colours that are set now</small>}
        </span>
        <em>Look</em>
      </div>
    </li>
  );
}

function RuleRow({ rule, main }: { rule: FoundRule; main: string | undefined }) {
  return (
    <li>
      <div className={css.fact} data-off={!rule.on || undefined}>
        <button type="button" role="checkbox" aria-checked={rule.on} aria-label={rule.text} onClick={() => setRule(rule.id, { on: !rule.on })}>{rule.on && <Check size={11} strokeWidth={3} />}</button>
        <span>
          <input value={rule.text} aria-label={RULES[rule.about]} onChange={(e) => setRule(rule.id, { text: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          {rule.paper !== main && <small>{rule.paper}</small>}
        </span>
        <em>{RULES[rule.about]}</em>
      </div>
    </li>
  );
}

function FactRow({ fact, main, replaces }: { fact: FoundFact; main: string | undefined; replaces: string | null }) {
  const label = LABELS[fact.field] ?? (fact.field === 'proof' ? KINDS[fact.kind ?? 'testimonial'] : null);
  return (
    <li>
      <div className={css.fact} data-off={!fact.on || undefined}>
        <button type="button" role="checkbox" aria-checked={fact.on} aria-label={fact.text} onClick={() => setFact(fact.id, { on: !fact.on })}>{fact.on && <Check size={11} strokeWidth={3} />}</button>
        <span>
          <input value={fact.text} aria-label={label ?? 'Fact'} onChange={(e) => setFact(fact.id, { text: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          {replaces && <small>Would replace "{replaces}"</small>}
          {fact.evidence && <small title={fact.evidence}>From: "{fact.evidence}"</small>}
          {fact.paper !== main && <small>{fact.paper}</small>}
        </span>
        {label && <em>{label}</em>}
        {fact.by === 'claude' && <Tag tone="ai"><Sparkles size={10} /></Tag>}
      </div>
    </li>
  );
}
