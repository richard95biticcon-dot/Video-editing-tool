import { useMemo, useState } from 'react';
import { Button, Dialog } from '../../../ui';
import type { HookDraft } from '../craft/hooks';
import { scoreHook } from '../craft/score';
import { addHooks } from '../flow';
import { angleOf, contextFor, hookNumber, oneStep, scoreIn, setOpen, useAd, useOpen } from '../state';
import { Score } from './HookRow';
import css from './hooks.module.css';

const LAYERS = [
  { field: 'verbal', name: 'Voice', about: 'What is said' },
  { field: 'onScreen', name: 'Text on screen', about: 'What is read' },
  { field: 'visual', name: 'First frame', about: 'What is seen' },
] as const;
type Field = (typeof LAYERS)[number]['field'];

/** A new hook from the voice of one, the text of another and the picture of a third. */
export function Mixer({ onClose }: { onClose: () => void }) {
  const ad = useAd();
  const openId = useOpen((s) => s.hookId);
  const ranked = useMemo(() => [...ad.hooks].sort((a, b) => scoreIn(ad, b).total - scoreIn(ad, a).total), []);
  const first = ranked.find((h) => h.id === openId) ?? ranked[0]!;
  const [from, setFrom] = useState<Record<Field, string>>({ verbal: first.id, onScreen: first.id, visual: first.id });
  const of = (field: Field) => ad.hooks.find((h) => h.id === from[field]) ?? first;
  const [voice, text, picture] = [of('verbal'), of('onScreen'), of('visual')];
  const draft: HookDraft = { patternId: voice.patternId, verbal: voice.verbal, onScreen: text.onScreen, visual: picture.visual, shotId: picture.shotId };
  const score = scoreHook(draft, contextFor(ad, angleOf(ad, voice.angleId)));
  const same = voice === text && text === picture;
  const add = () => {
    const [id] = addHooks([draft], voice.angleId, oneStep('Mix a hook'));
    if (id) setOpen({ hookId: id });
    onClose();
  };
  return (
    <Dialog
      open onClose={onClose} width={980} title="Mix hooks" about="Take the voice of one, the text of another and the picture of a third. A strong line often only lacks the right first frame."
      footer={
        <>
          <div className={css.mixScore}><Score score={score} /><p>{score.reason}</p></div>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={same} title={same ? 'All three come from the same hook' : undefined} onClick={add}>Add this hook</Button>
        </>
      }
    >
      <div className={css.mixer}>
        {LAYERS.map(({ field, name, about }) => (
          <section key={field}>
            <header><h3>{name}</h3><small>{about}</small></header>
            <ul role="radiogroup" aria-label={name}>
              {ranked.filter((h) => h[field].trim()).map((h) => (
                <li key={h.id}><button type="button" role="radio" aria-checked={from[field] === h.id} onClick={() => setFrom((f) => ({ ...f, [field]: h.id }))}><i>{hookNumber(ad, h.id)}</i><span>{h[field]}</span></button></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
