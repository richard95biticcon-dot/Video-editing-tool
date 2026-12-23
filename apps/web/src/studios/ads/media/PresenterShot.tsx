/** Somebody made with AI says the line on camera: the person in a picture, or one that a service has ready. */
import { ImagePlus, Sparkles, TriangleAlert } from 'lucide-react';
import { isSomebody, mayPerform } from '../../../casting/consent';
import { asPerson } from '../../../casting/mark';
import { openCasting } from '../../../casting/open';
import { Agreement, Faces } from '../../../casting/People';
import { ModelSelect, NeedsKey, pickAsset, PresenterPicker, PricedButton, useModel, useVoices, VoicePicker } from '../../../kit';
import { plural } from '../../../lib/format';
import { useProject } from '../../../state/project';
import { Button, Row, Segmented, TextArea, Tip } from '../../../ui';
import { canBelong, soundOf, whoIn } from '../craft/voices';
import { openCards } from '../flow';
import { openScript, useAd, useOpen } from '../state';
import type { Card } from './card';
import { voiceIn } from './requests';
import { ACTING, filmsPictures, hasPeople, haveThemSay, lastSpeaker, orderFor, pricesOf, recordingOf, soundsReal, speakersIn, untrueIn, useSpeaking, voiceOf, type Order, type Saying, type Speaker } from './speaking';
import css from './media.module.css';

const speakAs = (speaker: Speaker): void => useSpeaking.setState({ speaker });

/** Puts a picture among the people, so that it is offered again. */
function choosePerson(id: string): void {
  asPerson(id);
  speakAs({ kind: 'picture', id });
}

export function PresenterShot({ card, aspect }: { card: Card; aspect: string }) {
  const ad = useAd();
  const assets = useProject((p) => p.assets);
  const scriptId = useOpen((s) => s.scriptId);
  const { speaker: chosen, modelId, ownVoice, voices: given, acting } = useSpeaking();
  const films = { picture: useModel('avatar', modelId, filmsPictures), ready: useModel('avatar', modelId, hasPeople) };
  const voice = useModel('voiceover', ad.voice.model || null, soundsReal);
  const voices = useVoices(voice?.provider) ?? [];
  const wanted = chosen ?? lastSpeaker(assets);
  const kind: Speaker['kind'] = wanted && films[wanted.kind] ? wanted.kind : films.picture ? 'picture' : 'ready';
  const film = films[kind];
  if (!film) return <NeedsKey capability="avatar">Somebody made with AI can say this line on camera.</NeedsKey>;

  const speaker = wanted?.kind === kind && wanted.id ? wanted : null;
  const person = kind === 'picture' && speaker ? assets[speaker.id] : undefined;
  const canSay = kind === 'ready' ? !!speaker : person?.status === 'ready' && mayPerform(person, assets);
  const ads = voices.find((v) => voice && v.id === voiceIn(voice));
  // Without a recording and a service for voices, somebody ready-made can only speak with their own.
  const spoken = recordingOf(card, assets);
  const strange = !!speaker?.about && !!ads && !canBelong(whoIn(speaker.about), soundOf(ads));
  const theirOwn = kind === 'ready' && (voice || spoken ? (ownVoice ?? (strange || !(spoken || ad.voice.voiceId))) : true);
  const theirs = person && voice ? voiceOf(person, voice, voices, assets, given[person.id]) : null;
  const saying: Saying | null = canSay ? { speaker: speaker!, film, voice, voiceId: theirs?.id ?? (voice && voiceIn(voice)), ownVoice: theirOwn, acting, aspect } : null;
  const named = voices.find((v) => v.id === saying?.voiceId)?.name ?? 'the voice of the ad';
  const orders = (cards: readonly Card[]): Order[] => (saying ? cards.flatMap((c) => orderFor(c, saying, assets) ?? []) : []);
  const mine = orders([card]);
  const all = orders(openCards(ad, openScript(ad, scriptId)));
  const untrue = person && isSomebody(person, assets) ? null : untrueIn((all.length > 1 ? [card, ...all.map((o) => o.card)] : [card]), ad.platforms);
  const why = !card.vo.trim() ? 'There is nothing to say on this card yet.'
    : !speaker ? `Choose ${kind === 'ready' ? 'a presenter' : 'somebody'} first.`
      : !person && kind === 'picture' ? 'This picture is not in the library any more. Choose somebody else.'
        : !canSay ? (person!.status === 'ready' ? 'Say first that whoever is in the photo has agreed.' : 'The picture is not ready yet.')
          : !mine.length ? 'There is no recording of this line yet. Record it under Voice, or connect a service that makes voices.' : undefined;
  const choose = () => void pickAsset({ title: 'Who speaks', about: 'One adult. The whole face is turned to the camera, with nothing in front of the mouth.', kinds: ['image'], role: 'talking-head' }).then((id) => id && choosePerson(id));
  const cast = () => void openCasting().then((made) => made && choosePerson(made.id));
  return (
    <>
      {films.picture && films.ready && (
        <Segmented label="Who speaks" className={css.ways} value={kind} onChange={(next) => speakAs({ kind: next, id: (next === 'picture' && speakersIn(assets)[0]?.id) || '' })} options={[
          { value: 'picture', label: 'Your people', title: 'Somebody from a picture, made up or real, also with your product in their hands' }, { value: 'ready', label: 'Ready-made', title: 'Presenters that the service brings along' },
        ]} />
      )}
      {kind === 'picture' ? (
        <>
          <Faces people={speakersIn(assets)} value={speaker?.id ?? null} onChange={choosePerson}>
            <Tip label="Makes up somebody, or takes a photo of you, and puts your product into their hands"><button type="button" data-new="ai" onClick={cast}><Sparkles size={15} />New</button></Tip>
            <Tip label="A photo or picture that shows one person"><button type="button" data-new onClick={choose}><ImagePlus size={15} />Photo</button></Tip>
          </Faces>
          {person && <Agreement asset={person} />}
          {person && voice && theirs?.id && <Row label="Voice"><VoicePicker provider={voice.provider} modelId={voice.id} value={theirs.id} onChange={(v) => useSpeaking.setState({ voices: { ...given, [person.id]: v.id } })} /></Row>}
          {theirs?.why === 'suits' && <p className={css.quiet}>{ads?.name ?? 'This'}, the voice of the ad, can hardly belong to them, so {named} speaks what they say.</p>}
          {theirs?.why === 'doubtful' && <p className={css.warn}><TriangleAlert size={13} /><span>This voice can hardly belong to them. Choose another one, or record the line yourself.</span></p>}
        </>
      ) : (
        <>
          <Row label="Presenter"><PresenterPicker value={speaker?.id ?? ''} onChange={(p) => speakAs({ kind: 'ready', id: p.id, about: p.about })} /></Row>
          {(voice || spoken) && <Row label="Voice"><Segmented label="Voice" value={theirOwn ? 'own' : 'ad'} onChange={(v) => useSpeaking.setState({ ownVoice: v === 'own' })} options={[{ value: 'ad', label: 'The ad\'s' }, { value: 'own', label: 'Their own' }]} /></Row>}
        </>
      )}
      <Row label="Model"><ModelSelect capability="avatar" value={film.id} fits={kind === 'picture' ? filmsPictures : hasPeople} onChange={(id) => useSpeaking.setState({ modelId: id })} /></Row>
      {kind === 'picture' && (
        <details className={css.acting}>
          <summary>How they act</summary>
          <TextArea rows={4} aria-label="How they act" value={acting} placeholder={ACTING} onChange={(e) => useSpeaking.setState({ acting: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        </details>
      )}
      {untrue && <p className={css.warn}><TriangleAlert size={13} /><span>{untrue.where} says "{untrue.match}". {untrue.why} {untrue.fix}</span></p>}
      <div className={css.actions}>
        <PricedButton requests={mine.length ? pricesOf(mine) : null} why={why} start={(agreed) => haveThemSay(mine, agreed)}>{assets[card.voAssetId ?? '']?.ai?.capability === 'avatar' ? 'Say it again' : 'Let them say it'}</PricedButton>
        {all.length > 1 && <PricedButton size="sm" variant="aiSoft" requests={pricesOf(all)} start={(agreed) => haveThemSay(all, agreed)}>{`Say all ${plural(all.length, 'open line')}`}</PricedButton>}
      </div>
      {mine[0]?.voice && <p className={css.quiet}>The line is spoken by {named} first. Both are in the price.</p>}
      <p className={css.quiet}>{person && isSomebody(person, assets) ? '' : 'They can explain, but never say that they bought or used it, because nobody did. '}The ad has to be marked as made with AI.</p>
      {!speaker && kind === 'picture' && !speakersIn(assets).length && <Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} onClick={cast}>Make up somebody who holds your product</Button>}
    </>
  );
}
