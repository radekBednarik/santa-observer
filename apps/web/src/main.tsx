import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/mountains-of-christmas/400.css';
import '@fontsource/mountains-of-christmas/700.css';
import './styles/app.css';
import { App } from './app/App.tsx';
import { loadSavedBringer } from './services/preferences.ts';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

// The theme of the chosen gift-bringer from the very first paint (specs/012 FR-020); App keeps
// it in step afterwards.
document.documentElement.dataset.bringer = loadSavedBringer();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
