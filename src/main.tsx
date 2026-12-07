import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './styles.css';
import { useDataStore } from './store/dataStore';
import { useUiStore } from './store/uiStore';

if (import.meta.env.DEV) {
  // Handy for manual checks from the browser console during development.
  Object.assign(window, { __data: useDataStore, __ui: useUiStore });
}

// Offline and installable; not in development, where Vite serves files that change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
