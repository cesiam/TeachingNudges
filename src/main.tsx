import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/crimson-pro/400.css';
import '@fontsource/crimson-pro/400-italic.css';
import '@fontsource/crimson-pro/500.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/playfair-display/900.css';
import '@fontsource/clicker-script/400.css';
import './style.css';
import { App } from './App';

// Canvas text does not trigger font loading, so wait before the first draw.
Promise.all(['400 16px Andika', '700 16px Andika', '400 16px "Patrick Hand"'].map((f) => document.fonts.load(f)))
  .catch(() => undefined)
  .then(() => createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>));
