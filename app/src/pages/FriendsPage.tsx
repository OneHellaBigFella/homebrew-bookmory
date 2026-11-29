import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../lib/auth';
import { cloudEnabled, supabase, type Profile } from '../lib/supabase';
import { GoogleButton } from './MePage';

interface FriendRow { requester: string; addressee: string; status: 'pending' | 'accepted' }

export default function FriendsPage() {
  const { session, profile, refreshProfile } = useAuth();
  const me = session?.user.id;
  const [rows, setRows] = useState<FriendRow[]>([]);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Profile[]>([]);
  const [username, setUsername] = useState('');
  const [msg, setMsg] = useState<string>();

  useEffect(() => setUsername(profile?.username ?? ''), [profile?.username]);

  const load = useCallback(async () => {
    if (!supabase || !me) return;
    const { data } = await supabase.from('stacks_friendships').select('requester, addressee, status');
    const list = (data ?? []) as FriendRow[];
    setRows(list);
    const ids = [...new Set(list.flatMap((r) => [r.requester, r.addressee]).filter((x) => x !== me))];
    if (ids.length) {
      const { data: ps } = await supabase.from('stacks_profiles').select('*').in('id', ids);
      setPeople(Object.fromEntries((ps ?? []).map((p: Profile) => [p.id, p])));
    }
  }, [me]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!supabase || q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(async () => {
      const term = q.trim().replace(/[%_,()]/g, '');
      const { data } = await supabase!.from('stacks_profiles').select('*').or(`username.ilike.%${term}%,display_name.ilike.%${term}%`).neq('id', me!).limit(10);
      setFound((data ?? []) as Profile[]);
    }, 300);
    return () => clearTimeout(t);
  }, [q, me]);

  if (!cloudEnabled) return <p className="pt-10 text-center text-muted">Friends need accounts, which aren't configured on this build.</p>;
  if (!session) {
    return (
      <div className="pt-10 text-center max-w-xs mx-auto">
        <p className="text-5xl mb-3">👋</p>
        <h1 className="font-serif text-2xl">Read with friends</h1>
        <p className="text-muted text-sm mt-2 mb-6">Sign in to follow friends' shelves and share yours.</p>
        <GoogleButton />
      </div>
    );
  }

  const request = async (id: string) => { await supabase!.from('stacks_friendships').insert({ requester: me, addressee: id }); setQ(''); void load(); };
  const accept = async (r: FriendRow) => { await supabase!.from('stacks_friendships').update({ status: 'accepted' }).match({ requester: r.requester, addressee: r.addressee }); void load(); };
  const remove = async (r: FriendRow) => { await supabase!.from('stacks_friendships').delete().match({ requester: r.requester, addressee: r.addressee }); void load(); };
  const saveProfile = async (patch: Partial<Profile>) => {
    const { error } = await supabase!.from('stacks_profiles').update(patch).eq('id', me!);
    setMsg(error ? (error.code === '23505' ? 'That username is taken.' : 'Usernames are 3–24 lowercase letters, numbers or _.') : 'Saved.');
    setTimeout(() => setMsg(undefined), 2500);
    if (!error) void refreshProfile();
  };

  const other = (r: FriendRow) => people[r.requester === me ? r.addressee : r.requester];
  const friends = rows.filter((r) => r.status === 'accepted');
  const incoming = rows.filter((r) => r.status === 'pending' && r.addressee === me);
  const outgoing = rows.filter((r) => r.status === 'pending' && r.requester === me);
  const related = new Set(rows.flatMap((r) => [r.requester, r.addressee]));

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-3xl pt-2">Friends</h1>

      <section className="paper-card p-4 space-y-3">
        <p className="font-medium">Your profile</p>
        <div className="flex gap-2">
          <span className="self-center text-muted">@</span>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} aria-label="Username" />
          <button className="btn-ghost" onClick={() => saveProfile({ username })} disabled={username === profile?.username}>Save</button>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!profile?.is_public} onChange={(e) => saveProfile({ is_public: e.target.checked })} />
          Public profile: anyone signed in can see my shelves (private notes are always hidden)
        </label>
        {profile && <Link className="text-sm underline text-accent" to={`/u/${profile.username}`}>See how my shelves look to others →</Link>}
        {msg && <p className="text-sm text-muted">{msg}</p>}
      </section>

      <section>
        <input className="input" placeholder="Find people by name or @username" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find people" />
        <ul className="mt-2 space-y-2">
          {found.map((p) => (
            <motion.li key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="paper-card p-3 flex items-center gap-3">
              <Avatar p={p} />
              <Link to={`/u/${p.username}`} className="flex-1 min-w-0"><p className="font-medium truncate">{p.display_name ?? p.username}</p><p className="text-xs text-muted">@{p.username}</p></Link>
              {!related.has(p.id) && <button className="btn-primary !py-1 text-sm" onClick={() => request(p.id)}>Add</button>}
            </motion.li>
          ))}
        </ul>
      </section>

      {incoming.length > 0 && (
        <section className="paper-card p-4">
          <p className="font-medium mb-2">Requests</p>
          {incoming.map((r) => (
            <div key={r.requester} className="flex items-center gap-3 py-2">
              <Avatar p={other(r)} /><span className="flex-1">{other(r)?.display_name ?? other(r)?.username}</span>
              <button className="btn-primary !py-1 text-sm" onClick={() => accept(r)}>Accept</button>
              <button className="btn-ghost !py-1 text-sm" onClick={() => remove(r)}>Decline</button>
            </div>
          ))}
        </section>
      )}

      <section className="paper-card p-4">
        <p className="font-medium mb-2">Your friends ({friends.length})</p>
        {!friends.length && <p className="text-sm text-muted">Search above to add your first friend.</p>}
        {friends.map((r) => {
          const p = other(r);
          return (
            <div key={r.requester + r.addressee} className="flex items-center gap-3 py-2">
              <Avatar p={p} />
              <Link to={`/u/${p?.username}`} className="flex-1"><p className="font-medium">{p?.display_name ?? p?.username}</p><p className="text-xs text-muted">@{p?.username}</p></Link>
              <button className="text-xs text-muted" onClick={() => confirm('Remove friend?') && remove(r)}>Remove</button>
            </div>
          );
        })}
        {outgoing.length > 0 && <p className="text-xs text-muted mt-2">Waiting on: {outgoing.map((r) => '@' + (other(r)?.username ?? '…')).join(', ')}</p>}
      </section>
    </div>
  );
}

function Avatar({ p }: { p?: Profile }) {
  return p?.avatar_url
    ? <img src={p.avatar_url} alt="" className="w-10 h-10 rounded-full" referrerPolicy="no-referrer" />
    : <div className="w-10 h-10 rounded-full bg-accent/20 grid place-items-center font-serif">{(p?.display_name ?? p?.username ?? '?')[0]?.toUpperCase()}</div>;
}
