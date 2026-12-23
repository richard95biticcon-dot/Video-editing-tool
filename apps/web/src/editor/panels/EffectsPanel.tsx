import { Search, Sparkles } from 'lucide-react';
import { useDeferredValue } from 'react';
import { searchFor } from '../../search/store';
import { useFindsYours, YourEffects, YourLooks } from '../../shelf';
import { askCopilot } from '../../state/view';
import { Button, Empty } from '../../ui';
import { EffectCards } from './effects/EffectCards';
import css from './effects/effects.module.css';
import { findsAnything } from './effects/find';
import { Looks, type ShownProps } from './effects/Looks';
import { Moves } from './effects/Moves';
import { setEffects, useEffects } from './effects/store';
import { useOwnLooks } from './effects/tables';
import { Hint, Panel, PanelBody, PanelTabs, SearchBox } from './parts';
import { person } from './samples';
import { useStill, useSubjects } from './subject';
import { SubjectLine } from './SubjectLine';

const TABS = [{ value: 'looks', label: 'Looks' }, { value: 'effects', label: 'Effects' }, { value: 'motion', label: 'Motion' }] as const;

export function EffectsPanel() {
  const { tab, query } = useEffects();
  const asked = useDeferredValue(query.trim());
  const clips = useSubjects();
  const still = useStill(clips.find((c) => c.assetId), 'now', person);
  const shown = { clips, still, query: asked };
  return (
    <Panel>
      <PanelTabs label="Effects" value={tab} options={TABS} onChange={(value) => setEffects({ tab: value, query: '' })} />
      <div className={css.top}>
        <SearchBox label="Search looks, effects, moves" value={query} onChange={(value) => setEffects({ query: value })} />
        <SubjectLine clips={clips} />
      </div>
      <PanelBody key={asked ? 'search' : tab}>
        {asked ? <Found {...shown} /> : tab === 'looks' ? <><YourLooks {...shown} /><Looks {...shown} /></> : tab === 'effects' ? <><YourEffects {...shown} /><EffectCards {...shown} /></> : <Moves {...shown} />}
      </PanelBody>
      <Hint>Click to use it on the clip, click again to take it off, or drag it onto any clip.</Hint>
    </Panel>
  );
}

function Found(shown: ShownProps) {
  const yours = useFindsYours(shown.query, 'look', 'effects');
  if (findsAnything(shown.query, useOwnLooks()) || yours) return <><YourLooks {...shown} /><YourEffects {...shown} /><Looks {...shown} /><EffectCards {...shown} /><Moves {...shown} /></>;
  const ask = () => askCopilot(`Give the selected clip this look or effect: ${shown.query}`);
  return (
    <Empty
      title={`Nothing called "${shown.query}"`}
      actions={<><Button size="sm" icon={<Search size={13} />} onClick={() => searchFor(shown.query)}>Find it elsewhere</Button><Button size="sm" variant="aiSoft" icon={<Sparkles size={13} />} onClick={ask}>Ask the copilot for it</Button></>}
    >
      Try what it does, such as blur, light or shake. Outlines, cut-outs, speed and crops belong to the clip itself.
    </Empty>
  );
}
