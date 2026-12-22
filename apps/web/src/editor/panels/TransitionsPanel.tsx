import { Panel, PanelTabs } from './parts';
import { Rhythm } from './transitions/Rhythm';
import { setCuts, useCuts } from './transitions/store';
import { Transitions } from './transitions/Transitions';

const TABS = [{ value: 'transitions', label: 'Transitions' }, { value: 'rhythm', label: 'Rhythm' }] as const;

export function TransitionsPanel() {
  const tab = useCuts((s) => s.tab);
  return (
    <Panel>
      <PanelTabs label="Cuts" value={tab} options={TABS} onChange={(value) => setCuts({ tab: value })} />
      {tab === 'transitions' ? <Transitions /> : <Rhythm />}
    </Panel>
  );
}
