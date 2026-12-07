import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/mountains-of-christmas/400.css';
import '@fontsource/mountains-of-christmas/700.css';
import './styles/app.css';
import { App } from './app/App.tsx';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
