import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './lib/auth';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { startSyncLoop } from './lib/sync';
import { enrichLibrary, fillSpineColors, fillAudioLengths } from './lib/enrich';
import './index.css';

applyTheme();
watchSystemTheme();
startSyncLoop();
navigator.storage?.persist?.().catch(() => {});

// Quietly fill in covers/colours once the app is idle.
const idle = (fn: () => void) => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(fn) : setTimeout(fn, 2000));
idle(() => { void fillSpineColors(); void fillAudioLengths(); void enrichLibrary(); });

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
