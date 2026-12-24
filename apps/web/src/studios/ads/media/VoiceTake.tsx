import { voicePart, type Asset, type ModelInfo } from '@cutroom/core';
import { Mic, Square, Upload, Volume2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ensureTranscripts } from '../../../ai/actions';
import { MakeButton, NeedsKey, PlayAsset, useModel, useVoices, VoicePicker } from '../../../kit';
import { clock } from '../../../lib/format';
import { spokenPart } from '../../../record';
import { showError } from '../../../state/app';
import { endLive, liveEdit, run, useProject } from '../../../state/project';
import { importFiles, pickAndImport, reportImport, whenUsable } from '../../../state/uploads';
import { Button, IconButton, Row, SliderNumber, Tip } from '../../../ui';
import { isEarlierVoice } from '../craft/voices';
import { useAd } from '../state';
import { follow, setCard, type Card } from './card';
import { isFilmed, measured, setSpoken } from './film';
import { voiceIn, voiceNow, voiceRequest } from './requests';
import { canSpeak, speak } from './speech';
import { HearPart, TakeList } from './TakeList';
import css from './media.module.css';

/** The voice of one line: made, recorded, or uploaded. */
export function VoiceTake({ card }: { card: Card }) {
  const ad = useAd();
  const asset = useProject((p) => (card.voAssetId ? p.assets[card.voAssetId] : undefined));
  const model = useModel('voiceover', ad.voice.model || null);
  const words = card.vo.trim();
  const request = words && model ? voiceRequest(words, `${card.name}: ${words}`, model) : null;
  const free = asset?.ai?.provider === 'local';
  const earlier = asset && model && isEarlierVoice(asset, voiceNow(model));
  const name = useVoiceName(model);
  // Out of a longer recording, only what is used of it is played and counted.
  const part = asset && asset.duration > 0 ? (isFilmed(card) ? { start: card.sourceIn, end: card.sourceOut ?? asset.duration } : voicePart(card, asset)) : null;
  const take = async (made: Asset) => {
    const asset = (await measured(made.id)) ?? made;
    const { start, end } = spokenPart(asset.duration, asset.silences);
    setCard(card, { voAssetId: asset.id, voPart: start > 0 || end < asset.duration ? { assetId: asset.id, start, end } : null });
    // Captions and the timing of the picture come from the words in the recording.
    void ensureTranscripts([asset.id]).catch(showError);
  };
  // A voice for this line alone would never be heard: whether the script has one is decided by its own lines.
  if (card.quiet && !card.scriptId) return <p className={css.quiet}>Nobody speaks in this script, so this line is read on the screen. It is said as soon as one line of the script is spoken.</p>;
  return (
    <div className={css.voice}>
      {asset ? (
        <div className={css.take}>
          {asset.status === 'ready' && part ? <HearPart part={{ id: `voice ${card.id}`, asset, ...part }} /> : <PlayAsset asset={asset} />}
          <span><b title={asset.name}>{asset.name}</b><small>{isFilmed(card) ? 'Spoken in the shot' : part ? [`${(part.end - part.start).toFixed(1)} s${part.start > 0 ? ` from ${clock(part.start)}` : ''}`, free ? `${earlier && model.free ? 'another' : 'this computer\'s'} voice, only for trying out` : earlier ? 'an earlier voice' : ''].filter(Boolean).join(', ') : 'Still being prepared'}</small></span>
          <IconButton size="sm" label={isFilmed(card) ? 'Use only the picture of the shot' : 'Take the voice off'} icon={<X size={13} />} onClick={() => (isFilmed(card) ? setSpoken(card, asset, false) : setCard(card, { voAssetId: null }))} />
        </div>
      ) : <p className={css.quiet}>{words ? 'No voice yet. With one, the picture and the captions follow its timing.' : card.quiet ? 'Nobody speaks in this script. Write a spoken line on the Script step, or bring a recording, and somebody does.' : 'Write the spoken line first.'}</p>}
      <TakeList card={card} as="voice" />
      {!model ? <NeedsKey capability="voiceover">A made voice needs a key.</NeedsKey> : (
        <div className={css.actions}>
          <MakeButton request={request} why={words ? undefined : 'Write the spoken line first'} onMade={(made) => follow(card, made, 'voice')}>{isFilmed(card) ? 'Lay a made voice over it' : earlier ? `Again with ${name}` : asset ? 'Another take' : 'Make the voice'}</MakeButton>
        </div>
      )}
      <div className={css.actions}>
        <Recorder disabled={!words} name={`${card.name} take`} onTake={take} />
        <Button size="sm" variant="ghost" icon={<Upload size={13} />} onClick={() => void pickAndImport({ accept: 'audio/*,video/*', role: 'voiceover' }).then(([a]) => a && take(a)).catch(reportImport)}>Upload</Button>
        {canSpeak() && words && <Tip label="With this computer's own voice. Free, only for listening, never in the ad."><Button size="sm" variant="ghost" icon={<Volume2 size={13} />} onClick={() => speak(words, ad.voice.speed)}>Read it to me</Button></Tip>}
      </div>
    </div>
  );
}

/** What the voice is called that speaks from now on. */
export function useVoiceName(model: ModelInfo | null): string {
  useAd();
  const voices = useVoices(model?.provider);
  const id = model && voiceIn(model);
  return voices?.find((v) => v.id === id && (!v.labels.model || v.labels.model === model?.id))?.name ?? (model?.free && !id ? 'this computer\'s voice' : 'the chosen voice');
}

/** Who speaks in the ads. Shows the voice a line would really get, also before one is chosen. */
export function AdVoice({ model }: { model: ModelInfo }) {
  useAd();
  return <VoicePicker provider={model.provider} modelId={model.id} value={voiceIn(model)} onChange={(v) => run('set_ad_settings', { voice: { provider: v.provider, voiceId: v.id } })} />;
}

/** The voice of the whole ad. Every line made from now on uses it. */
export function VoiceChoice() {
  const { voice } = useAd();
  const model = useModel('voiceover', voice.model || null);
  const speed = model?.params.find((p) => p.key === 'speed');
  if (!model) return null;
  return (
    <div className={css.choice}>
      <Row label="Voice"><AdVoice model={model} /></Row>
      {speed && <Row label="Speed" changed={voice.speed !== 1} onReset={() => run('set_ad_settings', { voice: { speed: 1 } })}><SliderNumber label="Speed" min={speed.min ?? 0.7} max={speed.max ?? 1.2} step={0.05} digits={2} unit="×" value={voice.speed} onChange={(value) => liveEdit('voice speed', [{ name: 'set_ad_settings', input: { voice: { speed: value } } }])} onDone={endLive} /></Row>}
    </div>
  );
}

/** Records the microphone. The browser asks for permission the first time. */
export function Recorder({ name, disabled, onTake }: { name: string; disabled?: boolean; onTake: (asset: Asset) => Promise<void> }) {
  const [state, setState] = useState<'idle' | 'recording' | 'saving'>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  useEffect(() => {
    if (state !== 'recording') return;
    const from = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - from) / 1000), 100);
    return () => clearInterval(timer);
  }, [state]);
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const parts: Blob[] = [];
      const made = new MediaRecorder(stream);
      recorder.current = made;
      made.ondataavailable = (e) => parts.push(e.data);
      made.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setState('saving');
        const type = made.mimeType || 'audio/webm';
        importFiles([{ file: new File(parts, `${name}.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`, { type }) }], { role: 'voiceover' })
          .then(async ([asset]) => asset && onTake(await whenUsable(asset.id)))
          .catch(reportImport)
          .finally(() => setState('idle'));
      };
      setSeconds(0);
      made.start();
      setState('recording');
    } catch (error) {
      const refused = (error as DOMException).name === 'NotAllowedError';
      showError(new Error(refused ? 'The microphone is blocked for this page. Allow it in the address bar of the browser, then try again.' : 'No microphone was found. Connect one, or upload a recording.'));
    }
  };
  return state === 'recording'
    ? <Button size="sm" variant="danger" icon={<Square size={11} fill="currentColor" />} onClick={() => recorder.current?.stop()}>Stop, {seconds.toFixed(1)} s</Button>
    : <Button size="sm" variant="ghost" busy={state === 'saving'} disabled={!!disabled} icon={<Mic size={13} />} onClick={() => void start()}>Record</Button>;
}
