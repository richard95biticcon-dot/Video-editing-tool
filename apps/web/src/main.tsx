import './styles/tokens.css';
import './styles/base.css';
import './fonts';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { hasFiles } from './lib/drag';
import { connectEvents } from './lib/events';
import { mac } from './lib/platform';
import { rightClicks } from './lib/rightClick';
import { loadSettings, useApp } from './state/app';
import './state/fonts';
import { resync } from './state/project';

connectEvents((connected, again) => {
  useApp.setState({ connected });
  if (!connected) return;
  void loadSettings();
  // Anything may have happened while the connection was down.
  if (again) void resync().catch(() => {});
});

if (mac) rightClicks();

// A file let go beside a place for files would otherwise make the browser leave the app and show the file.
window.addEventListener('dragover', (event) => {
  if (event.defaultPrevented || !hasFiles(event)) return;
  event.preventDefault();
  event.dataTransfer!.dropEffect = 'none';
});

createRoot(document.getElementById('root')!).render(<App />);
