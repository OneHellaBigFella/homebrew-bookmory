import { createStore } from './store';

/** Animation preference: follow the device's "reduce motion" setting, or override it. */
export type MotionPref = 'system' | 'on' | 'off';

const read = (): MotionPref => { try { return (localStorage.getItem('motion') as MotionPref) || 'system'; } catch { return 'system'; } };
export const motionPref = createStore<{ pref: MotionPref }>({ pref: read() });

export function setMotionPref(pref: MotionPref) {
  try { localStorage.setItem('motion', pref); } catch { /* private mode */ }
  motionPref.set({ pref });
}

export function animationsOff() {
  const { pref } = motionPref.get();
  if (pref === 'on') return false;
  if (pref === 'off') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** framer-motion's MotionConfig value for the current preference. */
export const reducedMotionSetting = (pref: MotionPref) => (pref === 'on' ? 'never' : pref === 'off' ? 'always' : 'user');
