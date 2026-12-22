import { Mixer } from './audio/Mixer';
import { Music } from './audio/Music';
import { Recorder } from './audio/Recorder';
import { Sounds } from './audio/Sounds';
import { setAudio, useAudio } from './audio/store';
import { Panel, PanelTabs } from './parts';

const TABS = [{ value: 'mixer', label: 'Mixer' }, { value: 'music', label: 'Music' }, { value: 'sounds', label: 'Sounds' }, { value: 'record', label: 'Voice' }] as const;
const VIEWS = { mixer: Mixer, music: Music, sounds: Sounds, record: Recorder };

export function AudioPanel() {
  const tab = useAudio((s) => s.tab);
  const View = VIEWS[tab];
  return (
    <Panel>
      <PanelTabs label="Audio" value={tab} options={TABS} onChange={(value) => setAudio({ tab: value })} />
      <View />
    </Panel>
  );
}
