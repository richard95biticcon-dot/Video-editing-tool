import { brandedTitle, captionsFor, contrast, groundFor, nearestWeight, readableOn, type BrandKit, type Spelling } from '@cutroom/core';
import { ArrowRight, Pipette, Plus, TriangleAlert, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { UsualCaptions } from '../editor/panels/captions/UsualCaptions';
import { AssetSlot, CaptionSample, FontSelect, TextSample, VoicePicker } from '../kit';
import { cx } from '../lib/format';
import { weightOptions } from '../lib/weights';
import { YourBrands } from '../shelf';
import { showError, toast } from '../state/app';
import { endLive, getProject, liveEdit, run, useProject } from '../state/project';
import { Button, Chips, ColorField, Dialog, Field, IconButton, Input, Select, TextArea } from '../ui';
import { useTelling } from '../wording/telling';
import { useBrandKit } from './BrandButton';
import css from './brandkit.module.css';
import { brandPalette, readLogoColors } from './colors';
import { Learned } from './Learned';
import { COVER_HINT, saveShow } from './show';

const COLOUR_NAMES = ['Text', 'Background', 'Accent'];
const TONES = ['Plain and friendly, like a text from someone you know.', 'Calm and expert. Short sentences, no hype.', 'Playful and a little cheeky.', 'Bold and direct. Says the uncomfortable part out loud.'];

const save = (fields: Partial<BrandKit>) => run('set_brand', fields);
/** For typing and dragging: everything until the field is left is one undo step. */
const saveLive = (fields: Omit<Partial<BrandKit>, 'show'>) => liveEdit(`brand ${Object.keys(fields).join()}`, [{ name: 'set_brand', input: fields }]);

export function BrandKitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={() => {
        endLive();
        onClose();
      }}
      title="Brand kit"
      about="Titles, captions, end cards and everything the AI writes follow this. Changes are saved as you make them."
      width={960}
      footer={<Button variant="primary" onClick={() => { endLive(); onClose(); }}>Done</Button>}
    >
      <Kit />
    </Dialog>
  );
}

function Kit() {
  const brand = useProject((p) => p.brand);
  const [ofName, ofSite] = [useTelling(brand.name), useTelling(brand.website)];
  return (
    <div className={css.kit}>
      <div className={css.form}>
        <YourBrands />
        <Part title="Name and logo">
          <div className={css.pair}>
            <Field label="Brand name">{(id) => <Input id={id} value={brand.name} maxLength={200} placeholder="What it says above your shop" onChange={(e) => saveLive({ name: e.target.value })} {...ofName} />}</Field>
            <Field label="Website">{(id) => <Input id={id} value={brand.website} maxLength={500} placeholder="yourshop.com" onChange={(e) => saveLive({ website: e.target.value })} {...ofSite} />}</Field>
          </div>
          <AssetSlot label="Logo" kinds={['image']} role="logo" hint="A PNG or SVG with a see-through background works best" value={brand.logoAssetId} onChange={(logoAssetId) => save({ logoAssetId })} />
        </Part>
        <Colours brand={brand} />
        <Part title="Fonts">
          <div className={css.pair}>
            <Field label="Headings">{(id) => <FontSelect id={id} label="Heading font" value={brand.headingFont} onChange={(headingFont) => save({ headingFont })} />}</Field>
            <HeadingWeight brand={brand} />
            <Field label="Everything else">{(id) => <FontSelect id={id} label="Body font" value={brand.bodyFont} onChange={(bodyFont) => save({ bodyFont })} />}</Field>
          </div>
        </Part>
        <Part title="Captions" about="How new captions look. Pick a style, then set it to your letters and colours.">
          <UsualCaptions where="brand" choice={brand} words={SAMPLE} />
        </Part>
        <Part title="How it talks" about="The AI writes in this tone and never uses the words you rule out.">
          <Field label="Tone of voice">
            {(id) => <TextArea id={id} value={brand.tone} maxLength={4000} rows={2} placeholder="How you would describe it to a new copywriter" onChange={(e) => saveLive({ tone: e.target.value })} onBlur={endLive} />}
          </Field>
          {!brand.tone.trim() && <div className={css.tones}>{TONES.map((tone) => <button key={tone} type="button" onClick={() => save({ tone })}>{tone}</button>)}</div>}
          <Field label="Words and claims to avoid" hint="Press Enter after each one.">
            {(id) => <Chips id={id} label="Words and claims to avoid" placeholder="cheap, guaranteed, miracle…" values={brand.avoid} onChange={(avoid) => save({ avoid: avoid.map((word) => word.slice(0, 200)).slice(0, 100) })} />}
          </Field>
          <Field label="Voice for voiceovers">
            {() => (
              <div className={css.voice}>
                <VoicePicker value={brand.voiceId} onChange={(voice) => save({ voiceId: voice.id })} />
                {brand.voiceId && <IconButton size="sm" label="Use no fixed voice" icon={<X size={13} />} onClick={() => save({ voiceId: null })} />}
              </div>
            )}
          </Field>
        </Part>
        <Part id="learned" title="What it has learned" about="What you corrected or decided once. The AI keeps to it in everything it writes, cuts and designs.">
          <Learned />
        </Part>
        <Part title="Podcast" about="When you have one. It goes into the sound file of every episode, for the apps that play it, and the cover can close your clips.">
          <div className={css.pair}>
            <Field label="Name of the show">{(id) => <Input id={id} value={brand.show?.name ?? ''} maxLength={200} onChange={(e) => saveShow({ name: e.target.value })} onBlur={endLive} />}</Field>
            <Field label="Who makes it">{(id) => <Input id={id} value={brand.show?.by ?? ''} maxLength={200} onChange={(e) => saveShow({ by: e.target.value })} onBlur={endLive} />}</Field>
          </div>
          <AssetSlot label="Cover of the show" kinds={['image']} hint={COVER_HINT} value={brand.show?.artAssetId ?? null} onChange={(artAssetId) => run('set_brand', { show: { artAssetId } })} />
        </Part>
        <Part title="Names that get misheard" about="When a transcript writes a name wrong, captions and scripts use your spelling.">
          <Spellings value={brand.spellings} />
        </Part>
      </div>
      <Preview brand={brand} />
    </div>
  );
}

const AS_MEANT = 'as meant';
/** Nothing to choose for a font that comes in one weight. */
function HeadingWeight({ brand: { headingFont, headingWeight } }: { brand: BrandKit }) {
  const weights = weightOptions(headingFont);
  if (weights.length < 2) return null;
  return (
    <Field label="Weight of headings">
      {(id) => (
        <Select
          id={id} label="Weight of headings" value={headingWeight ? String(nearestWeight(headingFont, headingWeight)) : AS_MEANT} options={[{ value: AS_MEANT, label: 'Goes by the style' }, ...weights]}
          onChange={(weight) => run('set_brand', { headingWeight: weight === AS_MEANT ? null : Number(weight) })}
        />
      )}
    </Field>
  );
}

function Part({ id, title, about, action, children }: { id?: string; title: string; about?: string; action?: ReactNode; children: ReactNode }) {
  const wanted = useBrandKit((s) => id !== undefined && s.at === id);
  const part = useRef<HTMLElement>(null);
  useEffect(() => {
    if (wanted) part.current!.scrollIntoView({ block: 'start' });
  }, [wanted]);
  return (
    <section ref={part} className={css.part}>
      <div className={css.partHead}>
        <div>
          <h3>{title}</h3>
          {about && <p>{about}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Colours({ brand }: { brand: BrandKit }) {
  const logo = useProject((p) => (brand.logoAssetId ? p.assets[brand.logoAssetId] : undefined));
  const [reading, setReading] = useState(false);
  const { colors } = brand;
  const [text = '#ffffff', background = '#111111', accent = '#d7f64a'] = colors;
  const change = (index: number, color: string) => saveLive({ colors: colors.map((c, i) => (i === index ? color : c)) });
  const fromLogo = async () => {
    setReading(true);
    try {
      const found = await readLogoColors(logo!);
      if (!found.length) toast('No colours found in this logo.', { detail: 'It looks empty. Check the file, or set the colours by hand.' });
      else save({ colors: brandPalette(found, getProject().brand.colors) });
    } catch (error) {
      showError(error);
    } finally {
      setReading(false);
    }
  };
  const darkAccent = contrast(accent, '#ffffff') > contrast(accent, '#000000');
  const warning =
    contrast(text, background) < 4.5
      ? 'Text is hard to read on the background. Pick a lighter or darker one.'
      : contrast(accent, background) < 3
        ? `The accent is hard to see on the background. Pick a ${darkAccent ? 'lighter' : 'darker'} background, or a ${darkAccent ? 'brighter' : 'stronger'} accent.`
        : null;
  return (
    <Part
      title="Colours"
      action={<Button size="sm" icon={<Pipette size={13} />} busy={reading} disabled={!logo} title={logo ? 'Reads the main colours of your logo on this computer' : 'Add a logo first'} onClick={() => void fromLogo()}>Take from the logo</Button>}
    >
      <div className={css.colours}>
        {colors.map((color, i) => (
          <div key={i} className={css.colour}>
            <span>{COLOUR_NAMES[i] ?? `Extra ${i - 2}`}</span>
            <ColorField label={COLOUR_NAMES[i] ?? `Extra colour ${i - 2}`} value={color} alpha={false} swatches={colors} onChange={(hex) => change(i, hex)} onDone={endLive} />
            {i > 2 && <IconButton size="sm" label="Remove this colour" icon={<X size={13} />} onClick={() => save({ colors: colors.filter((_, j) => j !== i) })} />}
          </div>
        ))}
        {colors.length < 8 && <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => save({ colors: [...colors, '#808080'] })}>Add a colour</Button>}
      </div>
      {warning && <p className={css.warning}><TriangleAlert size={13} /> {warning}</p>}
    </Part>
  );
}

const SAMPLE = ['say', 'it', 'like', 'this'];

const blank = (): Spelling => ({ heard: '', write: '' });

/** Rows are kept here while they are half filled in, because the brand kit only takes complete ones. */
function Spellings({ value }: { value: Spelling[] }) {
  const [rows, setRows] = useState<Spelling[]>(() => [...value, blank()]);
  const complete = (list: Spelling[]) => list.map((r) => ({ heard: r.heard.trim(), write: r.write.trim() })).filter((r) => r.heard && r.write);
  useEffect(() => setRows((now) => (JSON.stringify(complete(now)) === JSON.stringify(value) ? now : [...value, blank()])), [value]);
  const change = (index: number, fields: Partial<Spelling>) => setRows((now) => {
    const next = now.map((row, i) => (i === index ? { ...row, ...fields } : row));
    return next.at(-1)!.heard || next.at(-1)!.write ? [...next, blank()] : next;
  });
  const commit = (list = rows) => {
    const spellings = complete(list);
    if (JSON.stringify(spellings) !== JSON.stringify(value)) save({ spellings });
  };
  return (
    <ul className={css.spellings} onBlur={() => commit()}>
      {rows.map((row, i) => (
        <li key={i}>
          <Input value={row.heard} maxLength={200} placeholder="Heard: cut room" aria-label={`Heard, line ${i + 1}`} onChange={(e) => change(i, { heard: e.target.value })} />
          <ArrowRight size={13} aria-hidden />
          <Input value={row.write} maxLength={200} placeholder="Write: Cutroom" aria-label={`Write instead, line ${i + 1}`} onChange={(e) => change(i, { write: e.target.value })} />
          <IconButton
            size="sm"
            label="Remove this name"
            icon={<X size={13} />}
            disabled={i === rows.length - 1}
            onClick={() => {
              const next = rows.filter((_, j) => j !== i);
              setRows(next);
              commit(next);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** Everything together, the way an end card would use it. */
function Preview({ brand }: { brand: BrandKit }) {
  const logo = useProject((p) => (brand.logoAssetId ? p.assets[brand.logoAssetId] : undefined));
  const caption = useMemo(() => captionsFor(brand, brand), [brand]);
  const [text = '#ffffff', background = '#111111', accent = '#d7f64a'] = brand.colors;
  const headline = brandedTitle('headline', brand);
  const button = brandedTitle('button', brand);
  const scale = 224 / 1080;
  const picture = logo?.files.original ?? logo?.files.poster;
  // As in a video: a card with the logo on it gets a colour on which the logo can be seen.
  const products = useProject((p) => p.ad);
  const ground = logo?.tones ? groundFor(logo.tones, background, { brand, ad: products }).slice(0, 7) : background;
  const letters = contrast(text, ground) >= 4.5 ? text : readableOn(ground);
  const marked = contrast(accent, ground) >= 2.5 ? accent : letters;
  return (
    <aside className={css.preview} aria-label="Preview">
      <div className={css.card} style={{ background: ground, color: letters }}>
        <span className={css.logo}>{picture ? <img src={picture} alt="" /> : <b style={{ fontFamily: `'${brand.headingFont}'`, fontWeight: headline.weight }}>{brand.name || 'Your logo'}</b>}</span>
        <TextSample style={{ ...headline, fill: letters, accent: marked, shadow: { ...headline.shadow, enabled: false } }} text={'Say it in\n*your colours*'} scale={scale} />
        <p style={{ fontFamily: `'${brand.bodyFont}'` }}>Smaller text looks like this, in the font you picked for everything else.</p>
        <TextSample style={{ ...button, size: 52, fill: readableOn(button.box.color), shadow: { ...button.shadow, enabled: false } }} text="Shop now" scale={scale} />
        {brand.website && <small style={{ fontFamily: `'${brand.bodyFont}'` }}>{brand.website.replace(/^https?:\/\//, '')}</small>}
      </div>
      {ground !== background && <p className={css.aside}>Your logo is hard to see on your background, so cards with it use another colour.</p>}
      <div className={cx(css.card, css.footage)}><CaptionSample style={caption} scale={scale} playing words={['captions', 'start', 'out', 'like', 'this']} /></div>
    </aside>
  );
}
