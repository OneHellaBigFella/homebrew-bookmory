import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './lib/auth';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { startSyncLoop } from './lib/sync';
import { enrichLibrary, fillSpineColors, fillAudioLengths } from './lib/enrich';
import { registerSW } from 'virtual:pwa-register';
import './index.css';

// Pick up new versions without the user having to close the app twice:
// check on launch, whenever the app comes back to the foreground, and hourly.
// A new version reloads the page automatically once it's ready.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 60 * 60 * 1000);
  },
});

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
