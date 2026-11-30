import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';

const tabs = [
  { to: '/', label: 'Library', icon: (a: boolean) => <path d="M4 4h3v16H4zM9 4h3v16H9zM14.5 4.5l2.9-.8 4 15.4-2.9.8z" fill={a ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /> },
  { to: '/stats', label: 'Insights', icon: (a: boolean) => <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke="currentColor" strokeWidth={a ? 2.4 : 1.6} strokeLinecap="round" /> },
  { to: '/add', label: 'Add', center: true, icon: (_a: boolean) => <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /> },
  { to: '/friends', label: 'Friends', icon: (a: boolean) => <g fill={a ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6"><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.2c2.8.2 5 2.5 5 5.8" /></g> },
  { to: '/me', label: 'Me', icon: (a: boolean) => <g fill={a ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" /></g> },
];

export function TabBar() {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 safe-bottom bg-card/90 backdrop-blur-md border-t border-ink/10" aria-label="Main">
      <ul className="max-w-xl mx-auto grid grid-cols-5 items-end">
        {tabs.map((t) => (
          <li key={t.to}>
            <NavLink to={t.to} end={t.to === '/'} className={({ isActive }) => `flex flex-col items-center pt-2 pb-1 text-[11px] ${isActive ? 'text-accent' : 'text-muted'}`}>
              {({ isActive }) => t.center ? (
                <motion.span whileTap={{ scale: 0.9, rotate: 90 }} className="-mt-6 mb-0.5 grid place-items-center w-14 h-14 rounded-full bg-accent text-white shadow-lg ring-4 ring-paper">
                  <svg viewBox="0 0 24 24" className="w-7 h-7" aria-hidden>{t.icon(isActive)}</svg>
                </motion.span>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden>{t.icon(isActive)}</svg>
                  <span className="relative">{t.label}{isActive && <motion.span layoutId="tab-dot" className="absolute -bottom-1.5 left-1/2 -ml-[2px] w-1 h-1 rounded-full bg-accent" />}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
