/** The look that captions get when they are made: a ready-made style, a saved one, or a look of its own that came from a timeline or the copilot. */
import { CAPTION_PRESETS, captionPreset, captionsFor, type CaptionChoice, type CaptionStyle } from '@cutroom/core';
import { setUsualCaptions, useShelf, wearsCaptions, YourCaptions } from '../../../shelf';
import type { CaptionPlace } from '../../../shelf/use';
import { liveEdit, run, useProject } from '../../../state/project';
import { Select } from '../../../ui';
import { CaptionRows } from './CaptionRows';
import { PresetGrid } from './PresetGrid';

interface UsualProps {
  where: CaptionPlace;
  choice: CaptionChoice;
}

const takeReady = (where: CaptionPlace, preset: string): void => void run('set_usual_captions', { where: [where], preset });

/** The saved style that is in use, if it is one of them. */
function useWorn({ captionStyle }: CaptionChoice) {
  const saved = useShelf('caption')?.filter((item) => item.content) ?? [];
  return { saved, worn: captionStyle && saved.find((item) => wearsCaptions(captionStyle, item.content!)) };
}

export function UsualCaptions({ where, choice, words }: UsualProps & { words: string[] }) {
  const { worn } = useWorn(choice);
  const brand = useProject((p) => p.brand);
  const own = choice.captionStyle;
  const style = captionsFor(choice, brand);
  const input = (change: Partial<CaptionStyle>) => ({ where: [where], style: change });
  return (
    <>
      <YourCaptions words={words} wears={own} use="Click to make new captions in it." onUse={(item) => void setUsualCaptions(item, where)} />
      <PresetGrid value={own ? null : choice.captionPreset} words={words} onChange={(preset) => takeReady(where, preset)} {...(own && !worn ? { own: { style: own, on: true } } : {})} />
      <CaptionRows
        style={style} reset="Back to the ready-made style" onReset={() => takeReady(where, style.preset)} onWords={(maxWords) => run('set_usual_captions', input({ maxWords }))}
        onChange={(change) => liveEdit(`${where} captions ${Object.keys(change).join()}`, [{ name: 'set_usual_captions', input: input(change) }])}
      />
    </>
  );
}

const OWN = 'own look';

/** The same where there is only room for a line. */
export function UsualCaptionsSelect({ where, choice, className }: UsualProps & { className?: string }) {
  const { saved, worn } = useWorn(choice);
  const { captionStyle: own } = choice;
  const options = [
    ...(own && !worn ? [{ value: OWN, label: 'Own look', about: `Began as ${CAPTION_PRESETS.find((p) => p.id === captionPreset(own.preset).preset)!.name}.`, group: 'Yours' }] : []),
    ...saved.map(({ id, name, note }) => ({ value: id, label: name, about: note, group: 'Yours' })),
    ...CAPTION_PRESETS.map((p) => ({ value: p.id, label: p.name, about: p.use, group: 'Ready-made' })),
  ];
  const choose = (value: string) => {
    const item = saved.find(({ id }) => id === value);
    if (item) void setUsualCaptions(item, where);
    else if (value !== OWN) takeReady(where, value);
  };
  return <Select label="Caption style" value={own ? (worn?.id ?? OWN) : choice.captionPreset} options={options} onChange={choose} {...(className ? { className } : {})} />;
}
