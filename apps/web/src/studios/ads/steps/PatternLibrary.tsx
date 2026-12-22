import type { HookFamily } from '@cutroom/core/marketing';
import { Check, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Dialog, Input, Tip } from '../../../ui';
import { STAGES } from '../craft/angles';
import { missingSlots } from '../craft/facts';
import { fillLine, valuesFor } from '../craft/hooks';
import { conditionOf, FAMILY_NAMES, PATTERNS, ruleOfPattern, suits } from '../craft/patterns';
import { sameLine } from '../craft/wording';
import { addHooks } from '../flow';
import { contextFor, goToField, oneStep, pickedAngles, setOpen, useAd, useOpen } from '../state';
import css from './hooks.module.css';

/** What each fact is called, and where on the product page it is kept. */
const FACTS: Record<string, { name: string; field: string }> = {
  pain: { name: 'a problem they have', field: 'audiences' }, outcome: { name: 'what they want', field: 'audiences' }, audience: { name: 'who it is for', field: 'audiences' }, language: { name: 'their own words', field: 'audiences' },
  competitor: { name: 'what they use instead', field: 'competitors' }, objection: { name: 'a doubt', field: 'objections' }, price: { name: 'the price', field: 'price' }, offer: { name: 'an offer', field: 'offer' },
  ingredient: { name: 'what it is made of', field: 'features' }, benefit: { name: 'a benefit', field: 'benefits' }, guarantee: { name: 'a guarantee', field: 'proof' }, quote: { name: 'a review', field: 'proof' },
  rating: { name: 'a rating', field: 'proof' }, reviews: { name: 'the number of reviews', field: 'proof' }, number: { name: 'a real number', field: 'proof' }, time: { name: 'how long it takes', field: 'features' }, product: { name: 'the name', field: 'name' },
};

/** The whole craft behind the hooks: every pattern, why it works, when it does not, and what it would say about this product. */
export function PatternLibrary({ onClose }: { onClose: () => void }) {
  const ad = useAd();
  const angleId = useOpen((s) => s.angleId);
  const angle = ad.angles.find((a) => a.id === angleId) ?? pickedAngles(ad)[0] ?? null;
  const { facts, awareness } = contextFor(ad, angle);
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<HookFamily | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = useMemo(() => {
    const fits = (p: (typeof PATTERNS)[number]) => Number(!!angle && p.angles.includes(angle.patternId)) * 2 + Number(p.awareness.includes(awareness)) + Number(suits(p.id, facts.kind)) * 4;
    return PATTERNS.filter((p) => (!family || p.family === family) && words.every((w) => `${p.name} ${p.why} ${p.example} ${p.verbal.join(' ')}`.toLowerCase().includes(w))).sort((a, b) => fits(b) - fits(a));
  }, [query, family, angle, awareness, facts]);
  const open = shown.find((p) => p.id === openId) ?? shown[0];
  const have = new Set(ad.hooks.map((h) => sameLine(h.verbal)));
  const add = (draft: Parameters<typeof addHooks>[0][number]) => {
    const [id] = addHooks([draft], angle?.id ?? null, oneStep('Add a hook'));
    if (id) setOpen({ hookId: id });
  };
  const families = [...new Set(PATTERNS.map((p) => p.family))];
  return (
    <Dialog open onClose={onClose} width={1040} title="All patterns" about={`${PATTERNS.length} ways to open an ad, each with the reason it works. The ones that suit your product and angle come first.`}>
      <div className={css.library}>
        <div className={css.libraryList}>
          <div className={css.find}><Search size={14} /><Input placeholder="price, before and after, doubt…" aria-label="Find a pattern" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} autoFocus /></div>
          <div className={css.families}>
            {families.map((f) => <button key={f} type="button" aria-pressed={family === f} onClick={() => setFamily(family === f ? null : f)}>{FAMILY_NAMES[f]}</button>)}
          </div>
          <ul>
            {shown.map((p) => <li key={p.id}><button type="button" aria-pressed={p === open} onClick={() => setOpenId(p.id)}><b>{p.name}</b><small>{FAMILY_NAMES[p.family]}{!suits(p.id, facts.kind) && ', not for this product'}</small></button></li>)}
            {!shown.length && <li className={css.quiet}>No pattern has all of these words.</li>}
          </ul>
        </div>
        {open && (
          <div className={css.libraryOpen} key={open.id}>
            <h3>{open.name}</h3>
            <p>{open.why}</p>
            <dl>
              <dt>Not when</dt><dd>{open.avoidWhen}</dd>
              {ruleOfPattern(open.id) && <><dt>Has to be true</dt><dd>{ruleOfPattern(open.id)}</dd></>}
              <dt>Suits people at</dt><dd>{STAGES.filter((s) => open.awareness.includes(s.id)).map((s) => `"${s.name}"`).join(', ')}</dd>
              <dt>First frame</dt><dd>{open.visual[0]}</dd>
              <dt>Example</dt><dd>"{open.example.replace(/^"|"$/g, '')}"</dd>
            </dl>
            <h4>For {facts.product === 'it' ? 'your product' : facts.product}</h4>
            <ul>
              {open.verbal.map((template, line) => {
                const draft = fillLine(open, line, facts, line);
                const missing = draft ? [] : missingSlots(template, valuesFor(open, line, facts));
                const condition = conditionOf(open.id, line, facts);
                const known = draft && have.has(sameLine(draft.verbal));
                return (
                  <li key={template}>
                    <div>
                      <b>{draft ? draft.verbal : template.replace(/\{(\w+)\}/g, (_, slot: string) => `[${FACTS[slot]?.name ?? slot}]`)}</b>
                      {draft && <p>{[draft.onScreen && `"${draft.onScreen}"`, condition?.text].filter(Boolean).join(' · ')}</p>}
                      {missing.length > 0 && <p>Needs {missing.map((slot) => FACTS[slot]?.name ?? slot).join(' and ')}. <button type="button" onClick={() => { onClose(); goToField(FACTS[missing[0]!]?.field ?? 'name'); }}>Add it</button></p>}
                    </div>
                    {draft && (known ? <Tip label="Already in your list"><span className={css.have}><Check size={13} /></span></Tip> : <Button size="sm" icon={<Plus size={13} />} onClick={() => add(draft)}>Add</Button>)}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}
