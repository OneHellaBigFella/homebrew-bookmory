export type ThemePref = 'system' | 'day' | 'night';

export function getThemePref(): ThemePref {
  try { return (localStorage.getItem('theme') as ThemePref) || 'system'; } catch { return 'system'; }
}

export function applyTheme(pref: ThemePref = getThemePref()) {
  const night = pref === 'night' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = night ? 'night' : 'day';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#1d1510' : '#efe2c9');
}

export function setThemePref(pref: ThemePref) {
  try { localStorage.setItem('theme', pref); } catch { /* private mode */ }
  applyTheme(pref);
}

export function watchSystemTheme() {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
}

export function usePref<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  // Lightweight per-device preference (view mode, sort...).
  let v = fallback;
  try { v = (localStorage.getItem(key) as T) || fallback; } catch { /* ignore */ }
  return [v, (nv: T) => { try { localStorage.setItem(key, nv); } catch { /* ignore */ } }];
}
