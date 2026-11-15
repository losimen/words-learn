// Fonts (self-hosted; only the unicode-range subsets a page needs are fetched) and global styles, then the app.
import '@fontsource-variable/onest';
// The variant with the optical-size axis: `font-optical-sizing: auto` draws a 36 px word and a 16 px row differently.
import '@fontsource-variable/literata/opsz.css';
import './styles/tokens.css';
import './styles/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
