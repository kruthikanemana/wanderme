import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, LoaderCircle, MapPin, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBooks } from '@/hooks/use-books';
import { readProfile, useProfile } from '@/hooks/use-profile';
import { makeBook, setBookShared } from '@/data/books';
import { cloudEnabled, joinPlan, previewInvite } from '@/lib/cloud';

export const Route = createFileRoute('/plan/$planId')({
  head: () => ({ meta: [{ title: 'Join a trip plan · WanderMe' }, { name: 'description', content: 'A friend invited you to plan a trip together on WanderMe.' }, { name: 'robots', content: 'noindex' }] }),
  component: JoinPlan,
});

type Invite = { name: string; owner_name: string | null; places: number; trip_start: string | null; trip_end: string | null };
const fmt = (date: string) => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));

// Someone opened an invite link: show whose plan it is, ask for a name, then join and open it.
function JoinPlan() {
  const { planId } = Route.useParams();
  const navigate = useNavigate();
  const library = useBooks();
  const profile = useProfile();
  const [token] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.hash.slice(1)).get('t') ?? '');
  const [invite, setInvite] = useState<Invite | null | 'loading'>('loading');
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const existing = library.books.find(book => book.shared?.planId === planId);
  useEffect(() => { if (profile.loaded && !name) setName(profile.profile?.name ?? ''); }, [profile.loaded]);
  useEffect(() => {
    if (!library.loaded) return;
    if (existing) { void navigate({ to: '/journey/$bookId', params: { bookId: existing.id }, search: { region: '', country: '', mode: 'creator', book: '', action: '' }, replace: true }); return; }
    if (!cloudEnabled) { setInvite(null); setError('Planning with friends isn’t switched on for this site yet.'); return; }
    if (!token) { setInvite(null); setError('This invite link is missing its last part. Ask your friend to send it again.'); return; }
    previewInvite(planId, token).then(result => { setInvite(result); if (!result) setError('This invite link isn’t valid any more. Ask your friend for a new one.'); })
      .catch(cause => { setInvite(null); setError(cause instanceof Error ? cause.message : 'Couldn’t open this invite.'); });
  }, [library.loaded, planId, token]);

  async function join() {
    if (!name.trim()) { setError('Tell everyone who you are.'); return; }
    setBusy(true); setError('');
    try {
      const plan = await joinPlan(planId, token, name.trim());
      if (!readProfile()) profile.save(name.trim());
      const book = makeBook(plan.name, [], null, { kind: 'planning', ...(plan.trip_start ? { tripStart: plan.trip_start } : {}), ...(plan.trip_end ? { tripEnd: plan.trip_end } : {}) });
      library.update(books => setBookShared([...books, book], book.id, { planId, token, me: name.trim().slice(0, 40), owner: false, members: [] }));
      void navigate({ to: '/journey/$bookId', params: { bookId: book.id }, search: { region: '', country: '', mode: 'creator', book: '', action: '' } });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t join this plan.'); setBusy(false); }
  }

  return <main className="join-plan">
    <Link to="/" search={{ region: '' }} className="brand join-brand"><MapPin /><span className="brand-word">WanderMe<span className="text-primary">.</span></span></Link>
    <section className="name-card join-card">
      {invite === 'loading' ? <p className="join-loading"><LoaderCircle className="search-spinner" />Opening the invite…</p> : invite ? <>
        <p className="welcome-eyebrow"><span /> {invite.owner_name ? `${invite.owner_name.toUpperCase()} INVITED YOU` : 'YOU’RE INVITED'}</p>
        <h1>{invite.name}<span className="text-primary">.</span></h1>
        <ul className="name-explainer">
          {invite.trip_start && <li><CalendarDays size={16} />{fmt(invite.trip_start)}{invite.trip_end ? ` to ${fmt(invite.trip_end)}` : ''}</li>}
          <li><BookOpen size={16} />{invite.places} {invite.places === 1 ? 'place' : 'places'} so far</li>
          <li><Users size={16} />Add your own ideas. Everyone sees them as they’re added.</li>
        </ul>
        <form className="name-form" onSubmit={event => { event.preventDefault(); void join(); }}>
          <label className="name-label" htmlFor="join-name">Your name, as the others will see it</label>
          <div className="name-input-row"><input id="join-name" maxLength={40} value={name} onChange={event => setName(event.target.value)} placeholder="Your first name" /><Button variant="journal" type="submit" disabled={busy || !name.trim()}>{busy ? <LoaderCircle className="search-spinner" /> : null}Join<ArrowRight /></Button></div>
        </form>
        <p className="welcome-subtitle">No account needed. You can add an email later to keep the plan on other devices.</p>
      </> : <><h1>Can’t open this plan<span className="text-primary">.</span></h1></>}
      {error && <p className="log-error" role="alert">{error}</p>}
    </section>
  </main>;
}
