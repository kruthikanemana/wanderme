import { useMemo, useState } from 'react';
import { createFileRoute, Navigate, useLocation } from '@tanstack/react-router';
import { ArrowRight, BookOpen, CalendarDays, Earth, Heart, MapPin, Sparkles, Stamp, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TravelerGroup } from '@/components/journey/Traveler';
import { Traveler } from '@/components/journey/Traveler';
import { TryFirst } from '@/components/journey/TryFirst';
import { destinationSearch, type Destination } from '@/data/destinations';
import journal from '@/assets/wanderme-journal.svg';
import { memories } from '@/data/journey';
import { useBooks } from '@/hooks/use-books';
import { makeBook, type BookDetails, type BookKind } from '@/data/books';
import { BookLibrary } from '@/components/journey/BookLibrary';
import { countdown, personalSummary, tripDates } from '@/data/personal';
import { useProfile } from '@/hooks/use-profile';
import { CategoryIcon } from '@/components/journey/CategoryIcon';
import type { Category } from '@/data/journey';
import { LandingCustomizer } from '@/components/journey/LandingCustomizer';
import { useLandingStyle } from '@/hooks/use-landing-style';
import '@/landing-themes.css';
export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>) => ({ region: typeof search['region'] === 'string' ? search['region'] : '' }),
  head: () => ({ meta: [
    { title: 'WanderMe · Your Travels, Collected' },
    { name: 'description', content: 'A travel journal for your favorite cafes, beaches and little discoveries. Explore a journey on a 3D globe, save places and share region recommendations.' },
    { property: 'og:title', content: 'WanderMe · Your Travels, Collected' },
    { property: 'og:description', content: 'Your travels, mapped like a story. Open a journey book or start your own little world of memories.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }), component: Welcome,
});
function Welcome() {
  const { region } = Route.useSearch(); const navigate = Route.useNavigate();
  const hash = useLocation({ select: location => location.hash });
  const [onboarding, setOnboarding] = useState<BookKind | null>(null);
  const library = useBooks();
  const { profile, loaded: profileLoaded, save: saveName } = useProfile();
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  const me = useMemo(() => personalSummary(library.books, new Date(), profile?.name ?? ''), [library.books, profile]);
  // First visit: ask for a name before anything else.
  const askName = profileLoaded && library.loaded && !profile && !library.books.length;
  const landing = useLandingStyle(); const look = landing.style;
  const featured = library.books.find(book => book.id === look.featuredBookId) ?? null;
  const showcase = featured ?? me?.latest ?? null;
  if (region) return <Navigate to="/journey" search={{ region, country: '', mode: 'creator', book: '', action: '' }} hash={hash} replace />;
  function openBook(mode: string, book = '', action = '') { void navigate({ to: '/journey', search: { region: '', country: '', mode, book, action } }); }
  function openSaved(id: string) { void navigate({ to: '/journey/$bookId', params: { bookId: id }, search: { region: '', country: '', mode: 'creator', book: '', action: '' } }); }
  function createBook(name: string, destination: Destination | null, details: BookDetails): string | null {
    try {
      const created = makeBook(name, [], destination, details); library.update(books => [...books, created]);
      void navigate({ to: '/journey/$bookId', params: { bookId: created.id }, search: { ...destinationSearch(destination), mode: 'creator', book: '', action: '' } });
      return null;
    } catch (error) { return error instanceof Error ? error.message : 'Couldn’t create your book. Please try again.'; }
  }
  const recent = library.books.flatMap(book => book.places.map(place => ({ place, book }))).slice(-4).reverse();
  return <main className="welcome-page" data-landing-theme={look.theme} data-landing-font={look.font} data-landing-hero={look.hero}>
    <header className="welcome-nav"><div className="brand"><MapPin /><span className="brand-word">WanderMe<span className="text-primary">.</span></span></div><span className="welcome-nav-note">{me?.name ? `${me.name}’s little world` : 'A world of little memories'}</span><div className="welcome-nav-actions">{!askName && <LandingCustomizer style={look} books={library.books} onApply={landing.save} onReset={landing.reset} />}<Button variant="ghost" onClick={() => setOnboarding(me ? 'planning' : 'visited')}>{me ? 'Plan a Trip' : 'Create Your Own'} <ArrowRight /></Button></div></header>
    {askName ? <section className="welcome-hero name-hero">
      <img className="welcome-hero-image" src={journal} alt="" />
      <form className="name-card" onSubmit={event => { event.preventDefault(); setNameError(saveName(nameDraft) ?? ''); }}>
        <p className="welcome-eyebrow"><span /> HELLO, TRAVELER</p>
        <h1>First, what should we call you<span className="text-primary">?</span></h1>
        <p className="welcome-subtitle">Your name goes on your journey books and your little traveler. It stays on this device.</p>
        <label className="sr-only" htmlFor="your-name">Your name</label>
        <div className="name-input-row"><input id="your-name" autoFocus maxLength={40} placeholder="Your first name" value={nameDraft} onChange={event => setNameDraft(event.target.value)} /><Button variant="journal" type="submit" disabled={!nameDraft.trim()}>Continue<ArrowRight /></Button></div>
        {nameError && <p className="log-error" role="alert">{nameError}</p>}
        <button type="button" className="name-skip" onClick={() => openBook('sample')}>Just looking? Open the sample journey</button>
      </form>
    </section> : me ? <section className="welcome-hero personal-hero">
      <div className="landing-hero-fx" aria-hidden="true" />
      <div className="personal-hero-copy">
        <p className="welcome-eyebrow"><span /> {[look.headline && me.name ? `Hi, ${me.name}` : featured ? '' : 'Welcome back', featured ? `Featuring ${featured.name}` : ''].filter(Boolean).join(' · ').toUpperCase()}</p>
        <h1>{look.headline ? look.headline : me.name ? <>Hi, {me.name}<span className="text-primary">.</span></> : <>Your little world<span className="text-primary">.</span></>}</h1>
        <h2>{me.visitedPlaces ? <>{me.visitedPlaces} {me.visitedPlaces === 1 ? 'place' : 'places'} across <em>{me.visitedCountries} {me.visitedCountries === 1 ? 'country' : 'countries'}</em>.</> : <>Your first <em>stamp</em> is waiting.</>}</h2>
        {me.visitedPlaces > 0 ? <dl className="personal-stats">
          <div><dt>Of the world</dt><dd>{me.worldShare}%</dd><small>{me.visitedCountries} of 195 countries</small></div>
          {me.topRegion && <div><dt>Most loved</dt><dd>{me.topRegion}</dd><small>{me.topRegionCount} {me.topRegionCount === 1 ? 'place' : 'places'}</small></div>}
          {me.categoryCounts[0] && <div><dt>You collect</dt><dd className="personal-category"><CategoryIcon category={me.categoryCounts[0][0] as Category} />{me.categoryCounts[0][0]}</dd><small>{me.categoryCounts.map(([name, count]) => `${count} ${name.toLowerCase()}`).join(' · ')}</small></div>}
        </dl> : <p className="welcome-subtitle">Start with a country you’ve been to. You can narrow it down to states, cities and the cafes you loved.</p>}
        {look.tagline && <p className="welcome-subtitle landing-tagline">{look.tagline}</p>}
        {me.countryNames.length > 0 && <p className="personal-countries">{me.countryNames.join(' · ')}</p>}
        <div className="welcome-actions">
          {showcase ? <Button variant="journal" onClick={() => openSaved(showcase.id)}><BookOpen />{featured ? 'Open' : 'Continue'} {showcase.name}<ArrowRight /></Button> : <Button variant="journal" onClick={() => setOnboarding('visited')}><Stamp />Start my journey book<ArrowRight /></Button>}
          <Button variant="journalIcon" onClick={() => setOnboarding('planning')}><CalendarDays />Plan a Trip</Button>
          {me.latest ? <Button variant="journalIcon" onClick={() => setOnboarding('visited')}><Stamp />Add Past Trips</Button> : <Button variant="journalIcon" onClick={() => openBook('sample')}><BookOpen />See the sample</Button>}
        </div>
      </div>
      <aside className="personal-card" aria-label="Your traveler">
        <span className="personal-avatar"><TravelerGroup looks={me.looks} /></span>
        {me.travelers.length > 1 && <p className="personal-crew"><Users size={13} />{me.travelers.join(', ')}</p>}
        {me.nextTrip ? <button type="button" className="next-trip" onClick={() => openSaved(me.nextTrip!.id)}>
          <small>NEXT TRIP · {countdown(me.daysToNextTrip).toUpperCase()}</small>
          <b>{me.nextTrip.name}</b>
          <span>{tripDates(me.nextTrip)}{me.nextTrip.travelers.length ? ` · ${me.nextTrip.travelers.length} going` : ''}</span>
          <span>{me.nextTrip.places.length ? `${me.nextTrip.places.length} ${me.nextTrip.places.length === 1 ? 'place' : 'places'} pinned` : 'Nothing pinned yet'} <ArrowRight size={13} /></span>
        </button> : <button type="button" className="next-trip empty" onClick={() => setOnboarding('planning')}><small>NO TRIP PLANNED</small><b>Where to next?</b><span>Start a plan with friends <ArrowRight size={13} /></span></button>}
      </aside>
    </section> : <section className="welcome-hero">
      <img className="welcome-hero-image" src={journal} alt="An open travel journal with beach photographs, sketches and a seashell" />
      <div className="landing-hero-fx" aria-hidden="true" />
      <div className="welcome-hero-copy"><p className="welcome-eyebrow"><span /> FOR THE PLACES THAT STAY WITH YOU</p><h1>WanderMe<span className="text-primary">.</span></h1><h2>{look.headline || <>Your travels,<br />mapped like a <em>story.</em></>}</h2><p className="welcome-subtitle">{look.tagline || <>Favorite cafes. Barefoot beaches. Beautiful wrong turns.<br className="desktop-break" /> Collect your little discoveries, and share them with friends.</>}</p><div className="welcome-actions"><Button variant="journal" onClick={() => openBook('sample')}><BookOpen />Open Journey Book<ArrowRight /></Button><Button variant="journalIcon" onClick={() => setOnboarding('visited')}><Sparkles />Create Your Own</Button></div><p className="welcome-small"><Heart /> A little curiosity is all you need.</p></div>
      <div className="welcome-book-signature"><Traveler /><span>One little traveler.<br /><em>A whole world of stories.</em></span></div>
    </section>}
    <BookLibrary books={library.books} loaded={library.loaded} error={library.error} update={library.update} onCreate={kind => setOnboarding(kind)} />
    {recent.length ? <section className="welcome-postcards"><div className="welcome-postcards-heading"><span className="overview-eyebrow">LATEST PAGES IN YOUR BOOKS</span><p>Some places are too good to forget.</p></div><div className="welcome-postcard-list">{recent.map(({ place, book }) => <Button variant="journeyItem" className="welcome-postcard" key={`${book.id}-${place.id}`} onClick={() => { void navigate({ to: '/journey/$bookId', params: { bookId: book.id }, search: { mode: 'creator', region: place.region || place.location, country: place.country, book: '', action: '' } }); }}>{place.photo ? <img src={place.photo} alt={place.place} /> : <span className="postcard-blank"><Earth /></span>}<span><small>{book.name}</small><b>{place.place}</b></span><ArrowRight /></Button>)}</div></section>
    : <section className="welcome-postcards"><div className="welcome-postcards-heading"><span className="overview-eyebrow">PAGES FROM THE SAMPLE JOURNEY</span><p>Some places are too good to forget.</p></div><div className="welcome-postcard-list">{memories.map((place, i) => <Button variant="journeyItem" className="welcome-postcard" key={place.id} onClick={() => { void navigate({ to: '/journey', search: { mode: 'sample', region: place.location, country: place.country, book: '', action: '' } }); }}><img src={place.photo} alt={place.place} /><span><small>0{i + 1} / {place.country}</small><b>{place.location}</b></span><ArrowRight /></Button>)}</div></section>}
    <footer className="welcome-footer"><span>Made for wandering. Kept for remembering.</span><span>WanderMe · Your little world</span></footer>
    <TryFirst open={onboarding !== null} defaultKind={onboarding ?? 'visited'} defaults={{ ...(me?.looks[0] ? { looks: me.looks.slice(0, 1) } : {}), ...(me?.name ? { travelers: [me.name] } : {}) }} onOpenChange={open => { if (!open) setOnboarding(null); }} onComplete={createBook} />
  </main>;
}
