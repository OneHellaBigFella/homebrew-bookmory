import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase, type Profile } from '../lib/supabase';
import { SHELVES, type Book } from '../lib/types';
import { ShelfRow } from '../components/ShelfRow';
import { Cover } from '../components/Cover';
import { StarRating } from '../components/StarRating';

export default function FriendShelfPage() {
  const { username } = useParams();
  const nav = useNavigate();
  const [profile, setProfile] = useState<Profile | null>();
  const [books, setBooks] = useState<Book[]>();
  const [open, setOpen] = useState<Book>();

  useEffect(() => {
    if (!supabase || !username) return;
    (async () => {
      const { data: p } = await supabase.from('stacks_profiles').select('*').eq('username', username).maybeSingle();
      setProfile(p as Profile | null);
      const { data } = await supabase.rpc('stacks_get_shelf', { p_username: username });
      setBooks(((data ?? []) as { book_id: string; data: Book }[]).map((r) => ({ ...r.data, id: r.book_id, sessions: [] })));
    })();
  }, [username]);

  if (profile === undefined) return null;
  if (!profile) return <p className="pt-10 text-center text-muted">No reader called @{username}.</p>;

  return (
    <div>
      <button onClick={() => nav(-1)} className="text-sm text-muted py-2">‹ Back</button>
      <header className="flex items-center gap-4 mb-6">
        {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="w-16 h-16 rounded-full" referrerPolicy="no-referrer" /> : <div className="w-16 h-16 rounded-full bg-accent/20" />}
        <div>
          <h1 className="font-serif text-2xl">{profile.display_name ?? profile.username}'s library</h1>
          <p className="text-sm text-muted">@{profile.username}{books ? ` · ${books.filter((b) => b.shelf === 'read').length} read` : ''}</p>
        </div>
      </header>
      {books && !books.length && <p className="text-muted text-center py-8">This library is private, or still empty. Send a friend request to see it.</p>}
      {books && books.length > 0 && SHELVES.map((s) => {
        const list = books.filter((b) => b.shelf === s.id);
        return list.length ? <ShelfRow key={s.id} label={s.label} books={list} readOnly onOpen={setOpen} /> : null;
      })}
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-40 flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(undefined)} />
            <motion.div className="relative bg-card w-full max-w-lg rounded-t-3xl p-5 safe-bottom max-h-[80vh] overflow-y-auto" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 300 }}>
              <div className="flex gap-4">
                <Cover book={open} className="w-24 h-36 shrink-0" />
                <div>
                  <p className="font-serif text-xl leading-tight">{open.title}</p>
                  <p className="text-sm">{open.authors.join(', ')}</p>
                  {open.rating ? <div className="mt-2"><StarRating value={open.rating} size={18} /></div> : null}
                </div>
              </div>
              {open.review && <p className="mt-4 text-sm whitespace-pre-line">{open.review}</p>}
              {open.quotes?.map((q) => <blockquote key={q.id} className="border-l-2 border-gold pl-3 my-3 font-serif italic text-sm">“{q.text}”</blockquote>)}
              <button className="btn-ghost w-full mt-4" onClick={() => nav(`/add?q=${encodeURIComponent(`${open.title} ${open.authors[0] ?? ''}`.trim())}`)}>Find it to add to my library</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
