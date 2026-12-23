import type { Audience, Product, ProofPoint } from '@cutroom/core';
import type { Awareness } from '@cutroom/core/marketing';
import { ClipboardPaste, ExternalLink, FolderOpen, Link2, PenLine, Plus, Trash2, Upload, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { BrandButton } from '../../../brandkit';
import { useDrop } from '../../../kit';
import { cx } from '../../../lib/format';
import { YourProducts } from '../../../shelf';
import { endLive, liveEdit, run } from '../../../state/project';
import { MEDIA_TYPES, pickAndImport, reportImport } from '../../../state/uploads';
import { Button, Dialog, IconButton, Menu, Select, TextArea, Tip } from '../../../ui';
import { gapsIn, isProof, textsIn, type ListField, type TextField } from '../craft/fields';
import { unlocks } from '../craft/hooks';
import { asPeople, spokenName } from '../craft/wording';
import { EditText, useCursor } from '../parts/EditText';
import { Lines } from '../parts/Lines';
import { StageScale } from '../parts/Stage';
import { readLink, readText, sortIn, useReading } from '../reading';
import { factsFor, setOpen, useAd, useDoing, useOpen } from '../state';
import { EVERYTHING, Pictures } from './Pictures';
import css from './product.module.css';

const edit = (field: string, value: Partial<Product>) => liveEdit(`product.${field}`, [{ name: 'set_product', input: value }]);

export function ProductStep() {
  const ad = useAd();
  const { product } = ad;
  const [typed, setTyped] = useState(() => useOpen.getState().field !== null);
  const known = product.imageAssetIds.length || (['name', 'description', 'benefits', 'people', 'pains'] as const).some((field) => textsIn(product, field).length);
  if (!known && !typed) return <Start onType={() => setTyped(true)} />;
  return (
    <div className={css.page}>
      <div className={css.form}>
        <LinkBar product={product} />
        <Facts product={product} />
      </div>
      <aside className={css.side}>
        <Material />
        <div className={css.box}><YourProducts keep /></div>
        <Pictures />
        <section className={css.box}>
          <h3>Brand</h3>
          <p>Logo, colours, fonts and tone are used in every ad.</p>
          <BrandButton />
        </section>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The first minute

function Start({ onType }: { onType: () => void }) {
  const begin = (ids: string[]) => {
    if (!ids.length) return;
    sortIn(ids);
    onType();
  };
  const { over, target } = useDrop({ kinds: EVERYTHING, onAssets: begin });
  const choose = (folder: boolean) => void pickAndImport({ folder, multiple: true, accept: MEDIA_TYPES }).then((files) => begin(files.map((a) => a.id)), reportImport);
  return (
    <div className={cx(css.start, over && css.over)} {...target}>
      <div>
        <h1>What are you selling?</h1>
        <p>Paste the link of the product page. Price, facts, reviews and pictures are read from it, and you check them before anything is used.</p>
        <LinkField large />
        <YourProducts />
        <div className={css.ways}>
          <button type="button" onClick={onType}>
            <PenLine size={16} />
            <strong>Type it in</strong>
            <span>No page yet? A name and what it does are enough to begin.</span>
          </button>
          <Menu trigger={(
            <button type="button">
              <Upload size={16} />
              <strong>Start with what you have</strong>
              <span>Photos, films, your logo, music. Drop them anywhere here, a whole folder too, and they are sorted.</span>
            </button>
          )} entries={[
            { label: 'Choose files', icon: <Upload size={14} />, run: () => choose(false) },
            { label: 'Choose a folder', icon: <FolderOpen size={14} />, run: () => choose(true) },
          ]} />
        </div>
        <small>None of this needs a key. The page is read by this computer.</small>
      </div>
    </div>
  );
}

function LinkField({ large = false, value = '' }: { large?: boolean; value?: string }) {
  const [link, setLink] = useState(value);
  const reading = useDoing((s) => s.page);
  const failed = useReading((s) => s.failed);
  const [paste, setPaste] = useState(false);
  return (
    <>
      <form
        className={cx(css.link, large && css.large)}
        onSubmit={(e) => {
          e.preventDefault();
          void readLink(link);
        }}
      >
        <Link2 size={large ? 18 : 14} />
        <input value={link} autoFocus={large} onChange={(e) => { setLink(e.target.value); useReading.setState({ failed: null }); }} placeholder="shop.com/product" aria-label="Link of the product page" onKeyDown={(e) => e.stopPropagation()} />
        <Tip label="Paste the text of the page instead"><button type="button" className={css.paste} aria-label="Paste the text of the page instead" onClick={() => setPaste(true)}><ClipboardPaste size={large ? 16 : 14} /></button></Tip>
        <Button type="submit" variant={large ? 'primary' : 'secondary'} size={large ? 'lg' : 'md'} busy={!!reading} disabled={!link.trim()}>{reading ? 'Reading' : 'Read the page'}</Button>
      </form>
      {failed && <p className={css.failed} role="alert">{failed} <button type="button" onClick={() => setPaste(true)}>Paste the text of the page instead</button></p>}
      {paste && <PasteDialog onClose={() => setPaste(false)} />}
    </>
  );
}

/** Some shops do not let themselves be read. Then the person copies the page and pastes it here. */
function PasteDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  return (
    <Dialog
      open
      onClose={onClose}
      title="Paste the text of the page"
      about="Open the page, select everything, copy it, and paste it here. Reviews, emails and notes work too."
      width={620}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!text.trim()} onClick={() => { onClose(); readText(text); }}>Read it</Button>
        </>
      }
    >
      <TextArea autoFocus rows={14} value={text} aria-label="Text of the page" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
    </Dialog>
  );
}

function LinkBar({ product }: { product: Product }) {
  return (
    <div className={css.linkBar}>
      <LinkField key={product.url} value={product.url} />
      {product.url && <Tip label="Open the page"><a href={product.url} target="_blank" rel="noreferrer" aria-label="Open the page"><ExternalLink size={14} /></a></Tip>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The facts

/** How many more hook lines one fact opens up. */
function useWorth(): (slot: string) => number {
  const ad = useAd();
  const facts = factsFor(ad);
  return useMemo(() => {
    const counts = new Map(unlocks(facts).map(({ slot, lines }) => [slot, lines]));
    return (slot) => counts.get(slot) ?? 0;
  }, [facts]);
}

function Slot({ label, about, worth = 0, children }: { label: string; about?: ReactNode; worth?: number; children: ReactNode }) {
  return (
    <div className={css.slot}>
      <header>
        <span>{label}</span>
        {worth > 0 && <Tip label="How many more ready-made hooks this fact opens up"><em>+{worth} hooks</em></Tip>}
      </header>
      {children}
      {about && <p>{about}</p>}
    </div>
  );
}

const found = () => setOpen({ field: null });

/** One line of text. `focus`: somebody was sent here. */
function Line({ focus = false, className, ...rest }: ComponentProps<'input'> & { focus?: boolean }) {
  const cursor = useCursor<HTMLInputElement>(focus, found);
  return <input ref={cursor} className={cx(css.input, className)} onBlur={endLive} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} {...rest} />;
}

function Section({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <section className={css.section}>
      <header>
        <h2>{title}</h2>
        <p>{about}</p>
      </header>
      <div>{children}</div>
    </section>
  );
}

function Facts({ product }: { product: Product }) {
  const worth = useWorth();
  const wanted = useOpen((s) => s.field);
  const [blank] = useState(!product.name && !product.imageAssetIds.length && !wanted);
  const text = (field: TextField, label: string, placeholder: string, about?: ReactNode, slot?: string) => (
    <Slot label={label} about={about} worth={slot && !product[field] ? worth(slot) : 0}>
      <Line focus={wanted === field} autoFocus={blank && field === 'name'} value={product[field]} placeholder={placeholder} aria-label={label} onChange={(e) => edit(field, { [field]: e.target.value })} />
    </Slot>
  );
  const lines = (field: ListField, label: string, examples: string[], about: string, slot?: string) => (
    <Slot label={label} about={about} worth={slot && !product[field].length ? worth(slot) : 0}>
      <Lines values={product[field]} label={label} examples={examples} onChange={(v) => edit(field, { [field]: v })} onDone={endLive} focus={wanted === field} onFocused={found} />
    </Slot>
  );
  return (
    <>
      <Section title="The product" about="What it is, in plain words.">
        <div className={css.two}>
          {text('name', 'Name', 'Halden 26 cm carbon steel pan')}
          {text('callIt', 'Said out loud', spokenName(product.name) || 'the Halden pan', 'How a friend would say it in a sentence. Every spoken line uses this.')}
        </div>
        <div className={css.two}>
          {text('price', 'Price', '$79', undefined, 'price')}
          {text('category', 'Kind of product', 'Cookware')}
        </div>
        <Slot label="What it is and does">
          <EditText label="What it is and does" value={product.description} placeholder="One or two sentences, the way you would explain it to a neighbour." onChange={(description) => edit('description', { description })} onDone={endLive} focus={wanted === 'description'} onFocused={found} />
        </Slot>
      </Section>

      <Section title="Why people buy it" about="The effect first, then the reason it works.">
        <div className={css.two}>
          {lines('benefits', 'What it does for them', ['Eggs slide right off', 'Half the weight of cast iron', 'Heats evenly'], 'Things you could film happening.', 'benefit')}
          {lines('features', 'What makes it work', ['Made of carbon steel', 'Pre-seasoned', 'Oven safe to 260 °C'], 'Materials, parts, numbers. The answer to "why should I believe that?"')}
        </div>
      </Section>

      <Section title="What it has to beat" about="Nobody compares you with nothing. They compare you with what they have.">
        <div className={css.two}>
          {lines('competitors', 'What they use today', ['nonstick pans', 'cast iron', 'takeaway'], 'Kinds of things, not brand names: naming a brand can get an ad rejected.', 'competitor')}
          {lines('objections', 'What makes them hesitate', ["It's just an expensive pan", 'Does it rust?'], 'In their words. Look at your two-star reviews and your inbox.', 'objection')}
        </div>
      </Section>

      <People product={product} worth={worth} />
      <Proof product={product} worth={worth} />

      <Section title="The offer" about="Only what is on the page today. An offer that has ended can cost you the ad account.">
        {text('offer', 'Offer', '20% off until Sunday', 'Leave it empty when there is none. A full price is fine.', 'offer')}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// People

const NEW_PEOPLE: Omit<Audience, 'id'> = { name: '', pains: [], desires: [], language: [], awareness: 'problem' };

function People({ product, worth }: { product: Product; worth: (slot: string) => number }) {
  const wanted = useOpen((s) => s.field);
  const list: Omit<Audience, 'id'>[] = product.audiences.length ? product.audiences : [NEW_PEOPLE];
  const set = (at: number, patch: Partial<Audience>) => edit('audiences', { audiences: list.map((a, i) => (i === at ? { ...a, ...patch } : a)) as Audience[] });
  return (
    <Section title="Who it is for" about="One group at a time. An ad for everybody is an ad for nobody.">
      {list.map((person, i) => (
        <div key={i} className={css.person}>
          <header>
            <Line focus={wanted === 'people' && !i} value={person.name} aria-label="Who they are" placeholder="People who cook every evening" onChange={(e) => set(i, { name: e.target.value })} />
            {product.audiences.length > 0 && <IconButton size="sm" label="Remove this group" icon={<Trash2 size={13} />} onClick={() => run('set_product', { audiences: product.audiences.filter((_, j) => j !== i) })} />}
          </header>
          {person.name.trim() && !asPeople(person.name) && <p className={css.reword}>No hook can say this yet. Name them as people: "home cooks", "people who sit at a desk all day".</p>}
          <Slot label="How much do they know already?">
            <StageScale value={person.awareness} onChange={(awareness: Awareness) => { set(i, { awareness }); endLive(); }} />
          </Slot>
          <div className={css.two}>
            <Slot label="What bothers them today" worth={person.pains.length ? 0 : worth('pain')} about="The moment it goes wrong, not the feature they lack.">
              <Lines values={person.pains} label="What bothers them today" examples={['Eggs stick to the pan', 'Scrubbing for ten minutes', 'A new pan every two years']} onChange={(pains) => set(i, { pains })} onDone={endLive} focus={wanted === 'pains' && !i} onFocused={found} />
            </Slot>
            <Slot label="What they want instead">
              <Lines values={person.desires} label="What they want instead" examples={['Breakfast without scrubbing', 'One pan for life']} onChange={(desires) => set(i, { desires })} onDone={endLive} focus={wanted === 'desires' && !i} onFocused={found} />
            </Slot>
          </div>
          <Slot label="In their own words" worth={person.language.length ? 0 : worth('language')} about="Sentences from reviews, comments and emails, word for word. They make the best hooks, because nobody has to invent them.">
            <Lines values={person.language} label="In their own words" examples={["I just want one pan that doesn't hate me."]} onChange={(language) => set(i, { language })} onDone={endLive} focus={wanted === 'language' && !i} onFocused={found} />
          </Slot>
        </div>
      ))}
      {product.audiences.length > 0 && <Button size="sm" variant="ghost" icon={<UserPlus size={14} />} onClick={() => run('set_product', { audiences: [...product.audiences, { ...NEW_PEOPLE, name: `Group ${product.audiences.length + 1}` } as Audience] })}>Another group</Button>}
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Proof

const PROOF: { value: ProofPoint['kind']; label: string; example: string; where: string; slot?: string }[] = [
  { value: 'testimonial', label: 'Review', example: 'My eggs slide right off after a week.', where: 'Review by Anna, March 2026', slot: 'quote' },
  { value: 'stat', label: 'Number', example: '4.8 out of 5 from 2,140 reviews', where: 'Product page' },
  { value: 'guarantee', label: 'Guarantee', example: 'Free returns for 100 days', where: 'Returns page', slot: 'guarantee' },
  { value: 'award', label: 'Award', example: 'Best pan, Kitchen Awards 2026', where: 'Link to the award' },
  { value: 'study', label: 'Test or study', example: '30% less oil in a lab test', where: 'Who ran it, and when' },
  { value: 'press', label: 'Press', example: '"The last pan you buy", The Kitchen Post', where: 'Link to the article' },
];

function Proof({ product, worth }: { product: Product; worth: (slot: string) => number }) {
  const { proof } = product;
  const wanted = useOpen((s) => s.field);
  const set = (at: number, patch: Partial<ProofPoint>) => edit('proof', { proof: proof.map((p, i) => (i === at ? { ...p, ...patch } : p)) });
  /** An empty line of this kind with the cursor in it: the one that is there, or a new one. */
  const add = (kind: ProofPoint['kind']) => {
    const empty = proof.findIndex((p) => p.kind === kind && !p.text.trim());
    if (empty < 0) run('set_product', { proof: [...proof, { kind, text: '', source: '' }] });
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-proof="${empty < 0 ? proof.length : empty}"] textarea`)?.focus());
  };
  useEffect(() => {
    if (!isProof(wanted) || useOpen.getState().field !== wanted) return;
    found();
    add(wanted);
  });
  const missing = PROOF.filter((k) => !proof.some((p) => p.kind === k.value));
  return (
    <Section title="Proof" about="An ad can only claim what is here. Say where each one comes from, so you can show it when a platform asks.">
      {proof.length > 0 && (
        <ul className={css.proof}>
          {proof.map((p, i) => {
            const kind = PROOF.find((k) => k.value === p.kind)!;
            return (
              <li key={i} data-proof={i}>
                <Select className={css.kind!} label="Kind of proof" value={p.kind} options={PROOF} onChange={(v) => run('set_product', { proof: proof.map((x, j) => (j === i ? { ...x, kind: v as ProofPoint['kind'] } : x)) })} />
                <EditText label={kind.label} value={p.text} placeholder={kind.example} onChange={(text) => set(i, { text })} onDone={endLive} />
                <Line className={!p.source && p.text ? css.unsure : undefined} value={p.source} placeholder={kind.where} aria-label="Where it comes from" onChange={(e) => set(i, { source: e.target.value })} />
                <IconButton size="sm" label="Remove" icon={<Trash2 size={13} />} onClick={() => run('set_product', { proof: proof.filter((_, j) => j !== i) })} />
              </li>
            );
          })}
        </ul>
      )}
      <div className={css.addProof}>
        {missing.slice(0, 3).map((k) => <Button key={k.value} size="sm" icon={<Plus size={13} />} onClick={() => add(k.value)}>{k.label}{k.slot && worth(k.slot) > 0 && <em>+{worth(k.slot)} hooks</em>}</Button>)}
        <Menu trigger={<Button size="sm" variant="ghost" icon={<Plus size={13} />}>{missing.length === PROOF.length ? 'Other proof' : 'More proof'}</Button>} entries={PROOF.map((k) => ({ label: k.label, run: () => add(k.value) }))} />
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// How far this gets

function Material() {
  const ad = useAd();
  const facts = factsFor(ad);
  const missing = useMemo(() => gapsIn(ad.product, facts), [ad.product, facts]);
  const open = missing.reduce((n, m) => n + m.lines, 0);
  const share = Math.round((1 - Math.min(1, open / 120)) * 100);
  return (
    <section className={css.box}>
      <h3>What the ads can work with</h3>
      <div className={css.meter} role="meter" aria-label="How much is known" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}><i style={{ width: `${Math.max(4, share)}%` }} /></div>
      {missing.length ? (
        <>
          <p>Each of these opens up more hooks that are true for your product:</p>
          <ul className={css.missing}>
            {missing.slice(0, 4).map(({ title, field, lines, say }) => (
              <li key={field}><button type="button" onClick={() => setOpen({ field })}>{say ? <PenLine size={12} /> : <Plus size={12} />}<span>{title}{say && <small>No hook can take it as it is. {say}</small>}</span><em>+{lines}</em></button></li>
            ))}
          </ul>
        </>
      ) : <p>Everything a hook can ask for is here.</p>}
    </section>
  );
}
