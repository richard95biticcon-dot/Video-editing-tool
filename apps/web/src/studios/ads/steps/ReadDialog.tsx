import { CAPTION_PRESETS, emptyBrand } from '@cutroom/core';
import type { Awareness } from '@cutroom/core/marketing';
import { Check, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ClaudeButton } from '../../../kit';
import { cx, plural } from '../../../lib/format';
import { useProjectStore } from '../../../state/project';
import { Button, Dialog, Spinner, Tag, TextArea } from '../../../ui';
import { examplesOf } from '../craft/examples';
import { alreadyThere, type FactField, type FoundFact } from '../craft/found';
import { hostOf } from '../craft/page';
import { StageScale } from '../parts/Stage';
import type { FoundRule } from '../craft/brief';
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
const RULES = { tone: 'Tone', avoid: 'Never say', rule: 'Rule' };
const KINDS = { testimonial: 'Review', stat: 'Number', guarantee: 'Guarantee', award: 'Award', study: 'Study', press: 'Press' };

/** What was found on the page, for the person to say yes to. Nothing gets into the ads without passing here. */
export function ReadDialog() {
  const { open, page, called, facts, people, rules, shop, pictures } = useReading();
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
          {groups.map((group) => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              <ul>{group.facts.map((fact) => <FactRow key={fact.id} fact={fact} replaces={alreadyThere(ad.product, fact).replaces} />)}</ul>
            </section>
          ))}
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
          {(rules.length > 0 || shop) && (
            <section>
              <h3>For the brand kit</h3>
              <ul>{shop && <ShopRow shop={shop} />}{rules.map((rule) => <RuleRow key={rule.id} rule={rule} />)}</ul>
            </section>
          )}
          {!facts.length && !people.length && !rules.length && !shop && !claude && <p className={css.note}>Nothing new was found in the text. {pictures.length ? 'The pictures can still be used.' : 'Type the facts in, or paste the text of the page.'}</p>}
        </div>
        <div className={css.more}>
          {asks && (
            <section className={css.ask}>
              <h3>Two things no page knows</h3>
              <label>Who is it for?<input className={css.input} value={who} placeholder={like.people} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
              <label>What bothers them today?<TextArea rows={2} value={bothers} placeholder={like.pains.slice(0, 2).join('\n')} onChange={(e) => setBothers(e.target.value)} onKeyDown={(e) => e.stopPropagation()} /></label>
              <div>How much do they know already?<StageScale value={awareness} onChange={setAwareness} /></div>
            </section>
          )}
          <section>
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
          </section>
        </div>
      </div>
    </Dialog>
  );
}

/** The shop's name, colours and typefaces, taken over together: half of a look is none. */
function ShopRow({ shop: { kit, instead, on } }: { shop: NonNullable<ReturnType<typeof useReading.getState>['shop']> }) {
  const colors = useProjectStore((s) => s.project?.brand.colors) ?? [];
  const chosen = kit.colors && String(colors) !== String(emptyBrand().colors);
  const what = [kit.name && `the name ${kit.name}`, kit.colors && 'the colours of the shop', kit.headingFont && `titles in ${kit.headingFont}${instead ? `, the closest there is here to ${instead}` : ''}`, kit.captionPreset && `captions in the style "${CAPTION_PRESETS.find((p) => p.id === kit.captionPreset)!.name}"`].filter(Boolean).join(', ');
  return (
    <li>
      <div className={css.fact} data-off={!on || undefined}>
        <button type="button" role="checkbox" aria-checked={on} aria-label="Use the look of the shop" onClick={toggleShop}>{on && <Check size={11} strokeWidth={3} />}</button>
        <span className={css.look}>
          <span>{kit.colors?.map((color, i) => <i key={i} style={{ background: color }} title={`${['Text', 'Background', 'Buttons'][i]}: ${color}`} />)}{upper(what || 'The address of the shop')}</span>
          {chosen && <small>Would replace the colours that are set now</small>}
        </span>
        <em>Look</em>
      </div>
    </li>
  );
}

function RuleRow({ rule }: { rule: FoundRule }) {
  return (
    <li>
      <div className={css.fact} data-off={!rule.on || undefined}>
        <button type="button" role="checkbox" aria-checked={rule.on} aria-label={rule.text} onClick={() => setRule(rule.id, { on: !rule.on })}>{rule.on && <Check size={11} strokeWidth={3} />}</button>
        <span><input value={rule.text} aria-label={RULES[rule.about]} onChange={(e) => setRule(rule.id, { text: e.target.value })} onKeyDown={(e) => e.stopPropagation()} /></span>
        <em>{RULES[rule.about]}</em>
      </div>
    </li>
  );
}

function FactRow({ fact, replaces }: { fact: FoundFact; replaces: string | null }) {
  const label = LABELS[fact.field] ?? (fact.field === 'proof' ? KINDS[fact.kind ?? 'testimonial'] : null);
  return (
    <li>
      <div className={css.fact} data-off={!fact.on || undefined}>
        <button type="button" role="checkbox" aria-checked={fact.on} aria-label={fact.text} onClick={() => setFact(fact.id, { on: !fact.on })}>{fact.on && <Check size={11} strokeWidth={3} />}</button>
        <span>
          <input value={fact.text} aria-label={label ?? 'Fact'} onChange={(e) => setFact(fact.id, { text: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          {replaces && <small>Would replace "{replaces}"</small>}
          {fact.evidence && <small title={fact.evidence}>From: "{fact.evidence}"</small>}
        </span>
        {label && <em>{label}</em>}
        {fact.by === 'claude' && <Tag tone="ai"><Sparkles size={10} /></Tag>}
      </div>
    </li>
  );
}
