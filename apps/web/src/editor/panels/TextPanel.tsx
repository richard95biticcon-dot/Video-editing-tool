import { Replace } from 'lucide-react';
import { BrandButton } from '../../brandkit';
import { useProject } from '../../state/project';
import { IconButton } from '../../ui';
import { openWording } from '../../wording/store';
import { Panel, PanelTabs } from './parts';
import { IdeaList } from './text/IdeaList';
import { StyleEditor } from './text/StyleEditor';
import { StyleGrid } from './text/StyleGrid';
import { setText, useText } from './text/store';

const TABS = [{ value: 'styles', label: 'Styles' }, { value: 'ideas', label: 'Ideas' }] as const;

export function TextPanel() {
  const tab = useText((s) => s.tab);
  const styling = useText((s) => s.styling);
  const style = useProject((p) => p.textStyles?.[styling ?? '']);
  return (
    <Panel>
      <PanelTabs label="Text" value={tab} options={TABS} onChange={(value) => setText({ tab: value, styling: null })}>
        <IconButton size="sm" label="Find and replace words" shortcut="app.wording" icon={<Replace size={14} />} onClick={() => openWording()} />
        <BrandButton />
      </PanelTabs>
      {tab === 'ideas' ? <IdeaList /> : style ? <StyleEditor style={style} /> : <StyleGrid />}
    </Panel>
  );
}
