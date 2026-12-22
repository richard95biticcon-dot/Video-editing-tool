import { BrandButton } from '../../brandkit';
import { Panel, PanelTabs } from './parts';
import { IdeaList } from './text/IdeaList';
import { StyleGrid } from './text/StyleGrid';
import { setText, useText } from './text/store';

const TABS = [{ value: 'styles', label: 'Styles' }, { value: 'ideas', label: 'Ideas' }] as const;

export function TextPanel() {
  const tab = useText((s) => s.tab);
  return (
    <Panel>
      <PanelTabs label="Text" value={tab} options={TABS} onChange={(value) => setText({ tab: value })}><BrandButton /></PanelTabs>
      {tab === 'styles' ? <StyleGrid /> : <IdeaList />}
    </Panel>
  );
}
