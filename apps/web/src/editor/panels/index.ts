import type { LucideIcon } from 'lucide-react';
import { AudioLines, Captions, FileText, FolderOpen, Shapes, Sparkles, SplitSquareHorizontal, Type, WandSparkles } from 'lucide-react';
import type { ComponentType } from 'react';
import type { LeftTab } from '../../state/view';
import { AudioPanel } from './AudioPanel';
import { CaptionsPanel } from './CaptionsPanel';
import { EffectsPanel } from './EffectsPanel';
import { ElementsPanel } from './ElementsPanel';
import { GeneratePanel } from './GeneratePanel';
import { MediaPanel } from './MediaPanel';
import { TextPanel } from './TextPanel';
import { TranscriptPanel } from './TranscriptPanel';
import { TransitionsPanel } from './TransitionsPanel';

export interface Panel {
  id: LeftTab;
  label: string;
  icon: LucideIcon;
  component: ComponentType;
  ai?: boolean;
}

export const PANELS: Panel[] = [
  { id: 'media', label: 'Media', icon: FolderOpen, component: MediaPanel },
  { id: 'generate', label: 'Generate', icon: Sparkles, component: GeneratePanel, ai: true },
  { id: 'transcript', label: 'Script', icon: FileText, component: TranscriptPanel },
  { id: 'captions', label: 'Captions', icon: Captions, component: CaptionsPanel },
  { id: 'text', label: 'Text', icon: Type, component: TextPanel },
  { id: 'elements', label: 'Elements', icon: Shapes, component: ElementsPanel },
  { id: 'audio', label: 'Audio', icon: AudioLines, component: AudioPanel },
  { id: 'effects', label: 'Effects', icon: WandSparkles, component: EffectsPanel },
  { id: 'transitions', label: 'Cuts', icon: SplitSquareHorizontal, component: TransitionsPanel },
];

