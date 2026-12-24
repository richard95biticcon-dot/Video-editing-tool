import { SMALL_PRINT, TITLE_PRESETS, titlePreset, type TitlePreset } from '@cutroom/core';
import { Paintbrush } from 'lucide-react';
import { useDeferredValue } from 'react';
import { YourTitles } from '../../../shelf';
import { useProject, useProjectStore } from '../../../state/project';
import { TextArea, Tip } from '../../../ui';
import { useSelectedClips } from '../../properties';
import { Card, Cards, PanelBody, Section } from '../parts';
import { addTitle, restyle, startsAs, titleDrag } from './place';
import { ProjectStyles } from './ProjectStyles';
import { setText, useText } from './store';
import css from './text.module.css';
import { TitlePicture, useFontLoads } from './TitlePicture';

const GROUPS: Record<TitlePreset['group'], string> = { Hook: 'Hooks', Offer: 'Offers', Proof: 'Proof', Info: 'Information', Note: 'Notes' };

/** Every title style with the person's own words in it. */
export function StyleGrid() {
  const words = useText((s) => s.words);
  const shown = useDeferredValue(words.trim());
  const brand = useProject((p) => p.brand);
  const titles = useSelectedClips().filter((c) => c.text).map((c) => c.id);
  const fonts = useFontLoads();
  // Changes with the rules of the brand and with the titles that are there.
  const note = useProjectStore(() => startsAs(titlePreset(SMALL_PRINT)));
  return (
    <PanelBody>
      <div className={css.words}>
        <TextArea rows={2} value={words} aria-label="Your words" placeholder="Your words, to see them in every style" onChange={(e) => setText({ words: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
        {words && <p>Stars colour a word: *like this*</p>}
      </div>
      <ProjectStyles words={shown} fonts={fonts} />
      <YourTitles words={shown} titles={titles} />
      {Object.entries(GROUPS).map(([group, title]) => (
        <Section key={group} title={title} fold={`text ${group}`}>
          <Cards least={110} ratio="16 / 10">
            {TITLE_PRESETS.filter((p) => p.group === group).map((preset) => {
              const first = preset.id === SMALL_PRINT ? note : preset.sample;
              const text = shown || first;
              return (
                <Card
                  key={preset.id} name={preset.name} about="Click to add it at the playhead, or drag it onto the timeline."
                  onUse={() => addTitle(words.trim() || first, preset.id)} drag={() => titleDrag(words.trim() || first, preset.id)}
                  tools={titles.length > 0 && <Tip label={titles.length === 1 ? 'Give the selected title this style' : `Give the ${titles.length} selected titles this style`}><button type="button" aria-label={`Use ${preset.name} on the selection`} onClick={() => restyle(titles, preset.id)}><Paintbrush size={13} /></button></Tip>}
                >
                  {(active) => <TitlePicture preset={preset} text={text} brand={brand} fonts={fonts} active={active} />}
                </Card>
              );
            })}
          </Cards>
        </Section>
      ))}
    </PanelBody>
  );
}
