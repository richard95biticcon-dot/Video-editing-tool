import './styles/tokens.css';
import './styles/base.css';
import './fonts';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { connectEvents } from './lib/events';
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

createRoot(document.getElementById('root')!).render(<App />);
