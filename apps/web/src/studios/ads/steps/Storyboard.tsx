import { beatTimes, isSilent, totalSeconds, unstarred, type AdHook, type AdScript, type AdWorkspace, type ModelInfo } from '@cutroom/core';
import { Clapperboard, Film, ImagePlus, Mic, Sparkles, Square, Type, Video } from 'lucide-react';
import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { UsualCaptionsSelect } from '../../../editor/panels/captions/UsualCaptions';
import { ClaudeButton, pickAsset, PricedButton, Thumb, useModel } from '../../../kit';
import { plural } from '../../../lib/format';
import { openSettings, showError, toast, useApp } from '../../../state/app';
import { getProject, run, useProject, useProjectStore } from '../../../state/project';
import { Button, Empty, IconButton, Popover, Segmented, Spinner, Tip } from '../../../ui';
import { MusicChoice } from '../../MusicChoice';
import { onlyStills } from '../craft/match';
import { leadingShape } from '../craft/plan';
import { SOURCE_NAMES } from '../craft/script';
import { findPictures, makeForCards, openCards, pictureOrders, shotsPrice, speakAgain, voiceOrders, writeNewScript, type Revoice } from '../flow';
import { cardOfBeat, cardOfHook, useWaiting, type Card } from '../media/card';
import { openingDraft } from '../media/draft';
import { filmCards } from '../media/film';
import { useFrames, type Moment, type Shown } from '../media/frames';
import { useRecorded } from '../media/recorded';
import { ShotPicker, Trouble } from '../media/ShotPicker';
import { FindTakes } from '../media/TakeList';
import { AdVoice, useVoiceName, VoiceTake } from '../media/VoiceTake';
import { TONES } from '../parts/BeatBar';
import { PlacesMenu } from '../parts/Places';
import { REST } from '../parts/Screen';
import { goTo, openScript, pickedHooks, setOpen, useAd, useClaude, useDoing, useOpen } from '../state';
import { ScriptTabs } from './Script';
import { AdPhone, frontHook, PhoneTools, useAdDraft, useFront } from './ScriptPanel';
import css from './storyboard.module.css';

export function StoryboardStep() {
  const ad = useAd();
  const script = openScript(ad, useOpen((s) => s.scriptId));
  if (script) return <Board ad={ad} script={script} />;
  return (
    <div className={css.none}>
      <Empty icon={<Clapperboard size={24} />} title="The storyboard needs a script." actions={<><Button variant="primary" onClick={() => void writeNewScript({ by: 'library' })}>Write one from the library</Button><Button onClick={() => goTo('script')}>Go to the script</Button></>}>
        Every beat of the script becomes a card here, with its picture and its voice.
      </Empty>
    </div>
  );
}

function Board({ ad, script }: { ad: AdWorkspace; script: AdScript }) {
  const project = useProject((p) => p);
  const { assets } = project;
  const cardId = useOpen((s) => s.cardId);
  const { hookId } = useFront();
  const aspect = leadingShape(project);
  const finding = useDoing((s) => s.storyboard);
  const claude = useClaude();
  const hooks = pickedHooks(ad);
  const hookCards = hooks.map((h) => cardOfHook(ad, h, isSilent(script)));
  const beatCards = script.beats.map((b) => cardOfBeat(script, b));
  const cards = [...hookCards, ...beatCards];
  // With hooks in the test, the script's own opening never runs.
  const inEvery = hookCards.length ? beatCards.slice(1) : beatCards;
  const toFilm = [...hookCards, ...inEvery].filter((c) => c.source !== 'text');
  const card = cards.find((c) => c.id === cardId) ?? hookCards[0] ?? beatCards[0]!;
  const front = frontHook(ad.hooks, card.scriptId ? hookId : card.id) ?? hooks[0] ?? null;
  const times = useMemo(() => beatTimes(ad, assets, script, front), [ad, assets, script, front]);
  const draft = useAdDraft(script, front);
  const frames = useFrames(draft, useMemo(() => times.map(({ id, start, seconds }) => ({ id, seconds: start + Math.min(REST, seconds / 2) })), [times]));
  const [playing, setPlaying] = useState<string | null>(null);
  const onTime = useCallback((seconds: number) => setPlaying(times.find((t) => seconds >= t.start && seconds < t.start + t.seconds)?.id ?? null), [times]);
  const [tab, setTab] = useState<'picture' | 'voice'>('picture');
  useApp((s) => s.jobs);
  const missing = openCards(ad, script).length;
  const takes = useRecorded();
  const painter = useModel('text-to-image', null);
  const toPaint = painter ? pictureOrders(project, script) : [];
  const show = (c: Card) => {
    setOpen({ cardId: c.id });
    if (!c.scriptId) useFront.setState({ hookId: c.id });
  };
  const about = (c: Card) => ({ card: c, open: c.id === card.id, takes: takes.get(c.id)?.length ?? 0, onOpen: () => show(c) });
  const look = (by: 'claude' | 'library') => void findPictures({ by }).then((n) => toast(n ? `${plural(n, 'card')} got a picture from your library.` : 'Nothing in the library fits the open cards.', n ? { tone: by === 'claude' ? 'ai' : 'ok', detail: 'Check each one, and swap what does not fit.' } : { detail: 'Add footage, or make pictures with AI.' }));
  return (
    <div className={css.page}>
      <section className={css.main}>
        <header className={css.head}>
          <ScriptTabs script={script} />
          {finding && <span className={css.finding}><Spinner size={12} />{finding.label}<button type="button" onClick={finding.stop}><Square size={9} fill="currentColor" />Stop</button></span>}
          <Tip label="Shows you the lines one by one and records you, or your screen. Every take you keep goes onto its card"><Button size="sm" disabled={!toFilm.length} icon={<Video size={13} />} onClick={() => void filmCards(toFilm)}>Film the script</Button></Tip>
          <FindTakes />
          <Tip label={missing ? 'Gives every open card the shot or product picture that suits it' : 'Every card has a picture, or one is on its way'}><Button size="sm" disabled={!missing || !!finding} icon={<Film size={13} />} onClick={() => look('library')}>{onlyStills(project) ? 'From my photos' : 'From my footage'}</Button></Tip>
          {claude && <Tip label="Claude reads the names, tags and words of your footage and chooses"><ClaudeButton size="sm" variant="aiSoft" title={undefined} cost={shotsPrice} disabled={!missing || !!finding} onClick={() => look('claude')}>Let Claude choose</ClaudeButton></Tip>}
          {painter && <PricedButton size="sm" variant="aiSoft" requests={toPaint.length ? toPaint.map((o) => o.request) : null} why={toPaint.length ? undefined : missing ? 'Say on the open cards what should be seen first' : 'Every card has a picture, or one is on its way'} start={(agreed) => makeForCards('Pictures', toPaint, agreed)}>{toPaint.length ? `Make ${plural(toPaint.length, 'picture')}` : 'Make pictures'}</PricedButton>}
        </header>
        <Sound ad={ad} script={script} seconds={totalSeconds(times)} />
        <div className={css.board} data-shape={aspect} style={{ '--shape': aspect.replace(':', ' / ') } as CSSProperties}>
          {hookCards.length > 0 && (
            <Shelf title="Hooks in the test" about="Each opens one of the ads.">
              {hooks.map((h, i) => <HookCard key={h.id} hook={h} script={script} {...about(hookCards[i]!)} playing={h === front && playing === script.beats[0]?.id} />)}
            </Shelf>
          )}
          <Shelf title={hookCards.length ? 'Then, in every ad' : 'The ad'} about={hookCards.length ? 'Made once, used behind every hook.' : 'Pick hooks for a test, and they take the first place in turn.'}>
            {inEvery.map((c) => <StoryCard key={c.id} {...about(c)} shown={frames.get(c.id)} playing={c.id === playing} />)}
          </Shelf>
        </div>
      </section>
      <aside className={css.panel}>
        <div className={css.phone}><AdPhone draft={draft} script={script} hook={front} from={times.find((t) => t.id === card.id)?.start ?? 0} times={times} onTime={onTime} /></div>
        <PhoneTools seconds={totalSeconds(times)} hook={front} onHook={(hookId) => { useFront.setState({ hookId }); if (!card.scriptId) setOpen({ cardId: hookId }); }} />
        <div className={css.line}><b>{card.name}</b><p>{lineOf(card)}</p></div>
        <Segmented label="Picture or voice" className={css.tabs} value={tab} onChange={setTab} options={[{ value: 'picture', label: 'Picture' }, { value: 'voice', label: 'Voice' }]} />
        <div key={card.id} className={css.tabBody}>{tab === 'picture' ? <ShotPicker card={card} aspect={aspect} /> : <VoiceTake card={card} />}</div>
      </aside>
    </div>
  );
}

/** What is said in a card, or read where nobody speaks in the whole ad. */
const lineOf = ({ vo, overlay, quiet }: Card): string => vo || (quiet ? unstarred(overlay) || 'Nothing to read yet' : 'No spoken line');

function Shelf({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <section className={css.shelf}>
      <h2>{title}<small>{about}</small></h2>
      <ul>{children}</ul>
    </section>
  );
}

interface StoryCardProps {
  card: Card;
  open: boolean;
  playing: boolean;
  takes: number;
  /** Its picture in the ad. */
  shown?: Shown | undefined;
  /** What takes its place in the ad while it has no picture of its own. */
  stand?: string;
  onOpen: () => void;
}

const OPENING: Moment[] = [{ id: 'opening', seconds: REST }];

/** Every hook opens an ad of its own. */
function HookCard({ hook, script, ...card }: { hook: AdHook; script: AdScript } & Omit<StoryCardProps, 'shown' | 'stand'>) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { ad, assets, brand } = project;
  const [opening, aspect] = [script.beats[0], leadingShape(project)];
  const draft = useMemo(() => openingDraft(project, transcripts, script, hook, aspect), [hook, opening, aspect, assets, brand, ad.product, ad.voice, ad.platforms, ad.captionPreset, ad.captionStyle, transcripts]);
  return <StoryCard {...card} shown={useFrames(draft, OPENING).get('opening')} stand={opening?.assetId ? "The script's shot" : 'Product photo'} />;
}

function StoryCard({ card, open, playing, takes, shown, stand = 'Product photo', onOpen }: StoryCardProps) {
  const asset = useProject((p) => (card.assetId ? p.assets[card.assetId] : undefined));
  const waiting = useWaiting(card);
  const words = card.source === 'text';
  const filmed = (card.source ?? 'footage') === 'footage';
  const filled = shown && !shown.empty;
  const state = asset ? (takes > 1 && filmed ? plural(takes, 'take') : card.source ? SOURCE_NAMES[card.source] : '')
    : words ? 'Text card' : takes && !card.voAssetId ? `${plural(takes, 'take')} found` : filled ? stand : 'Shot needed';
  return (
    <li className={css.card} data-open={open || undefined} data-playing={playing || undefined} data-tone={TONES[card.role]}>
      <button type="button" onClick={onOpen} aria-label={`${card.name}: ${card.vo || card.visual}`}>
        <span className={css.picture}>
          {filled && shown.url ? <img src={shown.url} alt="" />
            : asset ? <Thumb asset={asset} at={card.sourceIn} badge={false} className={css.thumb} />
            : <span className={css.open}>{words ? <Type size={16} /> : <Clapperboard size={16} />}<span>{words ? card.overlay || 'Text card' : card.visual || 'No picture yet'}</span></span>}
          {card.voAssetId && <i aria-label="Has a voice"><Mic size={11} /></i>}
        </span>
        <span className={css.name}><b>{card.name}</b><small>{state}</small></span>
        <span className={css.words}>{lineOf(card)}</span>
      </button>
      {waiting && <Trouble card={card} small />}
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Voice, music and captions of the whole ad

function Sound({ ad, script, seconds }: { ad: AdWorkspace; script: AdScript; seconds: number }) {
  const speaker = useModel('voiceover', ad.voice.model || null);
  // Jobs decide which lines still wait for a voice.
  useApp((s) => s.jobs);
  const assets = useProject((p) => p.assets);
  const silent = isSilent(script);
  const { missing, old, coming } = speaker ? voiceOrders(ad, script, speaker, assets) : { missing: [], old: [], coming: 0 };
  return (
    <>
      <div className={css.sound}>
        <div>
          <span>Voice</span>
          {silent ? <small>Nobody speaks in this script. Its words are read on the screen.</small>
            : speaker ? <><div className={css.voice}><AdVoice model={speaker} /></div>
              {missing.length > 0 ? <PricedButton size="sm" requests={missing.map((o) => o.request)} start={(agreed) => makeForCards('Voices', missing, agreed)}>{`Make ${plural(missing.length, 'voice')}`}</PricedButton> : (coming > 0 || !old.length) && <small>{coming > 0 ? `${plural(coming, 'voice')} on the way.` : 'Every line has a voice.'}</small>}</>
            : <small>Record or upload each line, or <button type="button" onClick={() => openSettings('keys')}>add a key</button> for a service that speaks.</small>}
        </div>
        <div>
          <span>Music</span>
          <MusicChoice use="ad" value={ad.musicAssetId} seconds={seconds} onChange={(musicAssetId) => run('set_ad_settings', { musicAssetId })} />
        </div>
        {!silent && (
          <div>
            <span>Captions</span>
            <UsualCaptionsSelect className={css.captions!} where="ads" choice={ad} />
          </div>
        )}
        <div>
          <span>Shapes</span>
          <PlacesMenu />
        </div>
      </div>
      {speaker && old.length > 0 && <OldVoices lines={old} speaker={speaker} />}
    </>
  );
}

/** Choosing a voice changes nothing about the lines that are spoken already, so it has to be said and offered. */
function OldVoices({ lines, speaker }: { lines: Revoice[]; speaker: ModelInfo }) {
  const name = useVoiceName(speaker);
  // Beside a real voice. Among those of the computer they are all alike.
  const free = useProject((p) => !speaker.free && lines.every(({ card }) => p.assets[card.voAssetId!]?.ai?.provider === 'local'));
  const [one, left] = [lines.length === 1, lines.filter((l) => !l.had)];
  const Name = `${name[0]!.toUpperCase()}${name.slice(1)}`;
  return (
    <div className={css.old}>
      <p><b>{one ? '1 line still has' : `${lines.length} lines still have`} {free ? 'the voice of this computer' : 'an earlier voice'}.</b> {!left.length ? `${Name} has said ${one ? 'it' : 'them'} before, so it costs nothing.` : free ? 'It is only for trying out.' : `${Name} only speaks what is made from now on.`}</p>
      <PricedButton size="sm" requests={left.map((l) => l.request)} start={(agreed) => speakAgain(lines, agreed)}>{`Say ${one ? 'it' : `all ${lines.length}`} again with ${name}`}</PricedButton>
    </div>
  );
}

