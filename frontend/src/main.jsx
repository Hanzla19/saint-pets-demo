import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/fraunces/soft.css';
import '@fontsource-variable/figtree';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);

// Hide the CSS splash once the page and fonts are ready (min. 800ms so the animation reads as intentional).
const splash = document.getElementById('splash');
if (splash) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = performance.now();
  const hide = () => {
    const wait = reduce ? 0 : Math.max(0, 800 - (performance.now() - started));
    setTimeout(() => { splash.classList.add('hide'); setTimeout(() => splash.remove(), 600); }, wait);
  };
  Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2500))]).then(() => {
    if (document.readyState === 'complete') hide(); else window.addEventListener('load', hide, { once: true });
  });
}
