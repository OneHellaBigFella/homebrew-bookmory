import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { cloudEnabled, supabase } from '../lib/supabase';
import { syncNow, syncStatus } from '../lib/sync';
import { db } from '../lib/db';
import { getThemePref, setThemePref, type ThemePref } from '../lib/theme';
import { toGoodreadsCsv, download } from '../lib/export';
import { motionPref, setMotionPref, type MotionPref } from '../lib/motion';

export function GoogleButton() {
  const { signInWithGoogle } = useAuth();
  return (
    <button onClick={signInWithGoogle} className="btn w-full bg-white text-[#1f1f1f] border border-black/10 shadow-sm">
      <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
      Continue with Google
    </button>
  );
}

function useInstallPrompt() {
  const [evt, setEvt] = useState<any>(null);
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setEvt(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return { canPrompt: !!evt, prompt: () => evt?.prompt(), standalone, ios };
}

export default function MePage() {
  const { session, profile, signOut, ready } = useAuth();
  const sync = syncStatus.use();
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  const install = useInstallPrompt();
  const { pref: motion } = motionPref.use();
  const deviceReduces = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const exportAll = async (kind: 'csv' | 'json') => {
    const books = await db.books.filter((b) => !b.deleted).toArray();
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'csv') download(`stacks-library-${stamp}.csv`, toGoodreadsCsv(books), 'text/csv');
    else download(`stacks-library-${stamp}.json`, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), books }, null, 2), 'application/json');
  };

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-3xl pt-2">Me</h1>

      <section className="paper-card p-5">
        {!cloudEnabled ? (
          <p className="text-sm text-muted">Accounts aren't set up on this build yet. Your library is saved on this device.</p>
        ) : !ready ? null : session ? (
          <div className="flex items-center gap-4">
            {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="w-14 h-14 rounded-full" referrerPolicy="no-referrer" /> : <div className="w-14 h-14 rounded-full bg-accent/20" />}
            <div className="flex-1 min-w-0">
              <p className="font-serif text-xl truncate">{profile?.display_name ?? session.user.email}</p>
              <p className="text-sm text-muted">@{profile?.username}</p>
              <p className="text-xs text-muted mt-1">
                {sync.state === 'syncing' ? 'Syncing…' : sync.state === 'error' ? `Sync problem: ${sync.error}` : sync.state === 'offline' ? 'Offline — changes will sync later' : sync.lastSynced ? `Synced ${new Date(sync.lastSynced).toLocaleTimeString()}` : 'Ready to sync'}
              </p>
            </div>
            <button className="btn-ghost text-sm" onClick={() => syncNow()}>Sync</button>
          </div>
        ) : (
          <div>
            <p className="font-serif text-xl mb-1">Save your library to the cloud</p>
            <p className="text-sm text-muted mb-4">Sign in to keep your books on every device and share shelves with friends. Books you've already added come with you.</p>
            <GoogleButton />
          </div>
        )}
      </section>

      {!install.standalone && (
        <section className="paper-card p-5">
          <p className="font-medium">📲 Put Stacks on your home screen</p>
          {install.canPrompt ? (
            <button className="btn-primary w-full mt-3" onClick={install.prompt}>Install app</button>
          ) : install.ios ? (
            <p className="text-sm text-muted mt-2">In Safari, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.</p>
          ) : (
            <p className="text-sm text-muted mt-2">Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>
          )}
        </section>
      )}

      <section className="paper-card p-5">
        <p className="font-medium mb-3">Appearance</p>
        <div className="grid grid-cols-3 gap-2">
          {(['system', 'day', 'night'] as ThemePref[]).map((t) => (
            <button key={t} onClick={() => { setTheme(t); setThemePref(t); }} className={`chip justify-center capitalize ${theme === t ? 'chip-on' : ''}`}>
              {t === 'day' ? '☀️ Day' : t === 'night' ? '🕯️ Night' : 'Auto'}
            </button>
          ))}
        </div>
        <p className="font-medium mt-5 mb-3">Animations</p>
        <div className="grid grid-cols-3 gap-2">
          {(['system', 'on', 'off'] as MotionPref[]).map((m) => (
            <button key={m} onClick={() => setMotionPref(m)} className={`chip justify-center ${motion === m ? 'chip-on' : ''}`}>
              {m === 'system' ? 'Auto' : m === 'on' ? 'On' : 'Off'}
            </button>
          ))}
        </div>
        {motion === 'system' && deviceReduces && (
          <p className="text-xs text-muted mt-2">Your device asks for reduced motion, so book animations are off. Choose <b>On</b> to use them anyway.</p>
        )}
      </section>

      <section className="paper-card p-5 space-y-2">
        <p className="font-medium mb-1">Your data</p>
        <Link to="/import" className="btn-ghost w-full">Import from Goodreads or Bookmory</Link>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => exportAll('csv')}>Export CSV</button>
          <button className="btn-ghost" onClick={() => exportAll('json')}>Export JSON</button>
        </div>
      </section>

      {session && (
        <section className="paper-card p-5 space-y-2">
          <button className="btn-ghost w-full" onClick={async () => { await syncNow(); await signOut(); }}>Sign out</button>
          <button className="btn w-full text-accent bg-accent/10" onClick={async () => {
            if (!confirm('Delete your Stacks profile, friends and all your synced books? This cannot be undone.')) return;
            const { error } = await supabase!.rpc('stacks_delete_my_data');
            if (error) { alert(error.message); return; }
            await db.books.clear(); await db.meta.clear(); await signOut();
          }}>Delete my Stacks data</button>
        </section>
      )}
      <p className="text-center text-xs text-muted pb-4">Book data from Open Library and Google Books.</p>
    </div>
  );
}
