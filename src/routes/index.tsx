import { useMemo, useState } from 'react';
import { createFileRoute, Navigate, useLocation } from '@tanstack/react-router';
import { ArrowRight, BookOpen, CalendarDays, Earth, Heart, MapPin, Moon, Plus, Share2, Sparkles, Stamp, Sun, Users } from 'lucide-react';
import { GlobeSky } from '@/components/journey/GlobeSky';
import { TripScene, featuredPlace, sceneFor } from '@/components/journey/TripScene';
import { saveLook, savedLook, vectorLook, type GlobeLook } from '@/lib/globe-look';
import { VoiceJournal } from '@/components/journey/VoiceJournal';
import { Button } from '@/components/ui/button';
import { TravelerGroup } from '@/components/journey/Traveler';
import { LatestTripScene, latestPlace, latestScene } from '@/components/journey/LatestTripScene';
import { Traveler } from '@/components/journey/Traveler';
import { TryFirst } from '@/components/journey/TryFirst';
import { destinationSearch, type Destination } from '@/data/destinations';
import journal from '@/assets/wanderme-journal.svg';
import { memories } from '@/data/journey';
import { useBooks } from '@/hooks/use-books';
import { inTravelOrder, makeBook, type BookDetails, type BookKind } from '@/data/books';
import { LandingGlobe, type GlobeStop } from '@/components/journey/LandingGlobe';
import { BookLibrary } from '@/components/journey/BookLibrary';
import { countdown, personalSummary, tripDates } from '@/data/personal';
import { useProfile } from '@/hooks/use-profile';
import { CategoryIcon } from '@/components/journey/CategoryIcon';
import type { Category, Memory } from '@/data/journey';
import { LandingCustomizer } from '@/components/journey/LandingCustomizer';
import { useLandingStyle } from '@/hooks/use-landing-style';
import '@/landing-themes.css';

// Prototype features (Tell a Trip, landing Customize) need an LLM to be good, so they stay hidden unless VITE_EXPERIMENTS=1.
const experiments = import.meta.env['VITE_EXPERIMENTS'] === '1';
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
  const [telling, setTelling] = useState(false);
  const library = useBooks();
  const { profile, loaded: profileLoaded, save: saveName } = useProfile();
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState('');
  // One light/dark switch for the whole app: dark is the night globe, light is the sunny map.
  const [look, setLook] = useState<GlobeLook>(() => typeof window === 'undefined' ? 'map' : savedLook());
  const dark = !vectorLook(look);
  function toggleTheme() { const next: GlobeLook = dark ? 'map' : 'satellite'; setLook(next); saveLook(next); }
  // A postcard from the visitor's favourite region: their own photo, or a scene that fits it.
  const scene = useMemo(() => {
    const visited = library.books.filter(book => book.kind !== 'planning').flatMap(book => book.places);
    const top = visited.length ? featuredPlace(visited, personalSummary(library.books, new Date(), '')?.topRegion ?? '') : null;
    return { place: top, kind: sceneFor(top), own: !!top };
  }, [library.books]);
  // Returning visitors see the page dressed as their most recent trip (scene + live weather there).
  const latest = useMemo(() => {
    const visited = library.books.filter(book => book.kind !== 'planning').flatMap(book => book.places);
    const place = latestPlace(visited);
    return { visited, scene: place ? latestScene(place, visited) : null };
  }, [library.books]);
  // The landing globe draws the visitor's own trips in travel order; with none yet, the sample route.
  const globe = useMemo<{ stops: GlobeStop[]; own: boolean }>(() => {
    const visited = library.books.filter(book => book.kind !== 'planning').flatMap(book => inTravelOrder(book.places, book.ordered));
    const source = visited.length ? visited : memories;
    return { stops: source.map(place => ({ name: place.place, coordinates: place.coordinates })), own: visited.length > 0 };
  }, [library.books]);
  const me = useMemo(() => personalSummary(library.books, new Date(), profile?.name ?? ''), [library.books, profile]);
  // First visit: ask for a name before anything else.
  const askName = profileLoaded && library.loaded && !profile && !library.books.length;
  const landing = useLandingStyle(); const pageStyle = landing.style;
  // The latest-trip scene is the default background; a background picked in the landing customizer wins.
  const heroScene = pageStyle.hero === 'journal' ? latest.scene : null;
  const featured = library.books.find(book => book.id === pageStyle.featuredBookId) ?? null;
  const showcase = featured ?? me?.latest ?? null;
  if (region) return <Navigate to="/journey" search={{ region, country: '', mode: 'creator', book: '', action: '' }} hash={hash} replace />;
  function openBook(mode: string, book = '', action = '') { void navigate({ to: '/journey', search: { region: '', country: '', mode, book, action } }); }
  function openSaved(id: string) { void navigate({ to: '/journey/$bookId', params: { bookId: id }, search: { region: '', country: '', mode: 'creator', book: '', action: '' } }); }
  function createBook(name: string, destination: Destination | null, details: BookDetails, stops: Memory[] = []): string | null {
    try {
      const created = makeBook(name, stops, destination, details); library.update(books => [...books, created]);
      void navigate({ to: '/journey/$bookId', params: { bookId: created.id }, search: { ...destinationSearch(destination), mode: 'creator', book: '', action: '' } });
      return null;
    } catch (error) { return error instanceof Error ? error.message : 'Couldn’t create your book. Please try again.'; }
  }
  const recent = library.books.flatMap(book => book.places.map(place => ({ place, book }))).slice(-4).reverse();
  const sampleScene = memories[0]!;
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // A dotted flight route across the hero, with a little plane flying it.
  const flight = <svg className="flight-path" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path id="flight-line" d="M-40 330 C 220 120, 520 380, 760 170 S 1120 60, 1260 120" />
    <g className="flight-plane"><path d="M14 0 L-8 -9 L-4 0 L-8 9 Z M-2 -1 L-10 -14 L-6 -14 L4 -1 Z M-2 1 L-10 14 L-6 14 L4 1 Z" /><animateMotion dur={still ? '0.01s' : '18s'} begin="0s" fill="freeze" repeatCount={still ? '1' : 'indefinite'} keyPoints={still ? '0;0.62' : '0;1'} keyTimes="0;1" calcMode="linear" rotate="auto"><mpath href="#flight-line" /></animateMotion></g></svg>;
  return <main className={`welcome-page ${dark ? 'theme-night' : 'theme-day'}`} data-landing-theme={pageStyle.theme} data-landing-font={pageStyle.font} data-landing-hero={pageStyle.hero}>
    <GlobeSky look={dark ? 'night' : 'map'} />
    <header className="welcome-nav"><div className="brand"><MapPin /><span className="brand-word">WanderMe<span className="text-primary">.</span></span></div><span className="welcome-nav-note">{me?.name ? `${me.name}’s little world` : 'Your travel journal on a globe'}</span><Button variant="ghost" size="icon" className="theme-toggle" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} title={dark ? 'Light theme' : 'Dark theme'} onClick={toggleTheme}>{dark ? <Sun /> : <Moon />}</Button>{!askName && experiments && <LandingCustomizer style={pageStyle} books={library.books} onApply={landing.save} onReset={landing.reset} />}<Button variant="ghost" className="nav-sample" onClick={() => openBook('sample')}>See the sample <ArrowRight /></Button></header>
    {askName ? <section className="welcome-hero name-hero">
      {flight}
      <TripScene place={null} kind="beach" eyebrow={`${sampleScene.location.toUpperCase()} · ${sampleScene.place.toUpperCase()}`} caption="Been to Goa? Your own beach shows up here." />
      <LandingGlobe theme={dark ? 'dark' : 'light'} stops={globe.stops} label="A globe turning to where you are, with a sample trip drawing across it" className="name-globe" />
      <form className="name-card" onSubmit={event => { event.preventDefault(); setNameError(saveName(nameDraft) ?? ''); }}>
        <p className="welcome-eyebrow"><span /> YOUR TRAVEL JOURNAL, ON A GLOBE</p>
        <h1>Pin the places you loved<span className="text-primary">.</span> Plan the ones you haven’t seen<span className="text-primary">.</span></h1>
        <ul className="name-explainer">
          <li><MapPin size={16} />Drop a pin, add a photo and a line about it</li>
          <li><Sparkles size={16} />Plan a trip and keep friends’ recommendations</li>
          <li><Share2 size={16} />Share your route as a story image or a link</li>
        </ul>
        <p className="welcome-subtitle">No account and no sign up. Everything stays on this device.</p>
        <label className="name-label" htmlFor="your-name">What should we call you?</label>
        <div className="name-input-row"><input id="your-name" maxLength={40} placeholder="Your first name" value={nameDraft} onChange={event => setNameDraft(event.target.value)} /><Button variant="journal" type="submit" disabled={!nameDraft.trim()}>Continue<ArrowRight /></Button></div>
        {nameError && <p className="log-error" role="alert">{nameError}</p>}
        <div className="name-or"><span>or</span></div>
        <Button variant="journalIcon" type="button" className="name-skip" onClick={() => openBook('sample')}><BookOpen />Look around the sample journey first<ArrowRight /></Button>
      </form>
    </section> : me ? <section className={`welcome-hero personal-hero ${heroScene ? `has-latest-scene latest-${heroScene}` : ''}`}>
      {heroScene ? <LatestTripScene places={latest.visited} looks={me.looks} /> : <>{flight}<div className="landing-hero-fx" aria-hidden="true" /></>}
      <div className="personal-hero-copy">
        <p className="welcome-eyebrow"><span /> {[pageStyle.headline && me.name ? `Hi, ${me.name}` : featured ? '' : library.books.length ? 'Welcome back' : 'Welcome', featured ? `Featuring ${featured.name}` : ''].filter(Boolean).join(' · ').toUpperCase()}</p>
        <h1>{pageStyle.headline ? pageStyle.headline : me.name ? <>Hi, {me.name}<span className="text-primary">.</span></> : <>Your little world<span className="text-primary">.</span></>}</h1>
        <h2>{me.visitedPlaces ? <>{me.visitedPlaces} {me.visitedPlaces === 1 ? 'place' : 'places'} across <em>{me.visitedCountries} {me.visitedCountries === 1 ? 'country' : 'countries'}</em>.</> : <>Your first <em>stamp</em> is waiting.</>}</h2>
        {me.visitedPlaces > 0 ? <dl className="personal-stats">
          <div><dt>Of the world</dt><dd>{me.worldShare}%</dd><small>{me.visitedCountries} of 195 countries</small></div>
          {me.topRegion && <div><dt>Most loved</dt><dd>{me.topRegion}</dd><small>{me.topRegionCount} {me.topRegionCount === 1 ? 'place' : 'places'}</small></div>}
          {me.categoryCounts[0] && <div><dt>You collect</dt><dd className="personal-category"><CategoryIcon category={me.categoryCounts[0][0] as Category} />{me.categoryCounts[0][0]}</dd><small>{me.categoryCounts.map(([name, count]) => `${count} ${name.toLowerCase()}`).join(' · ')}</small></div>}
        </dl> : <p className="welcome-subtitle">Start with a country you’ve been to. You can narrow it down to states, cities and the cafes you loved.</p>}
        {pageStyle.tagline && <p className="welcome-subtitle landing-tagline">{pageStyle.tagline}</p>}
        {me.countryNames.length > 0 && <p className="personal-countries">{me.countryNames.join(' · ')}</p>}
        <div className="welcome-actions">
          {showcase ? <Button variant="journal" onClick={() => openSaved(showcase.id)}><BookOpen />{featured ? 'Open' : 'Continue'} {showcase.name}<ArrowRight /></Button> : <Button variant="journal" onClick={() => setOnboarding('visited')}><Stamp />Start my journey book<ArrowRight /></Button>}
        </div>
      </div>
      <div className="hero-stage">
      <LandingGlobe theme={dark ? 'dark' : 'light'} stops={globe.stops} focusStops={globe.own} label={globe.own ? 'A globe drawing your trips in the order you went' : 'A globe turning to where you are, with a sample trip drawing across it'} />
      {!heroScene && scene.own && scene.place && <TripScene place={scene.place} kind={scene.kind} eyebrow={(scene.place.region || scene.place.location || scene.place.country).toUpperCase()} caption={scene.place.photo ? `${scene.place.place}, from your book` : `${scene.place.place} · ${scene.place.region || scene.place.location}`} />}
      <aside className="personal-card" aria-label="Your traveler">
        {!heroScene && <span className="personal-avatar"><TravelerGroup looks={me.looks} /></span>}
        {me.travelers.length > 1 && <p className="personal-crew"><Users size={13} />{me.travelers.join(', ')}</p>}
        {me.nextTrip ? <button type="button" className="next-trip" onClick={() => openSaved(me.nextTrip!.id)}>
          <small>NEXT TRIP · {countdown(me.daysToNextTrip).toUpperCase()}</small>
          <b>{me.nextTrip.name}</b>
          <span>{tripDates(me.nextTrip)}{me.nextTrip.travelers.length ? ` · ${me.nextTrip.travelers.length} going` : ''}</span>
          <span>{me.nextTrip.places.length ? `${me.nextTrip.places.length} ${me.nextTrip.places.length === 1 ? 'place' : 'places'} pinned` : 'Nothing pinned yet'} <ArrowRight size={13} /></span>
        </button> : <button type="button" className="next-trip empty" onClick={() => setOnboarding('planning')}><small>NO TRIP PLANNED</small><b>Where to next?</b><span>Start a trip plan <ArrowRight size={13} /></span></button>}
      </aside>
      </div>
    </section> : <section className="welcome-hero">
      <img className="welcome-hero-image" src={journal} alt="An open travel journal with beach photographs, sketches and a seashell" />
      <div className="landing-hero-fx" aria-hidden="true" />
      <div className="welcome-hero-copy"><p className="welcome-eyebrow"><span /> FOR THE PLACES THAT STAY WITH YOU</p><h1>WanderMe<span className="text-primary">.</span></h1><h2>{pageStyle.headline || <>Your travels,<br />mapped like a <em>story.</em></>}</h2><p className="welcome-subtitle">{pageStyle.tagline || <>Favorite cafes. Barefoot beaches. Beautiful wrong turns.<br className="desktop-break" /> Collect your little discoveries, and share them with friends.</>}</p><div className="welcome-actions"><Button variant="journal" onClick={() => openBook('sample')}><BookOpen />Open Journey Book<ArrowRight /></Button><Button variant="journalIcon" onClick={() => setOnboarding('visited')}><Plus />Start your own</Button></div><p className="welcome-small"><Heart /> A little curiosity is all you need.</p></div>
      <div className="welcome-book-signature"><Traveler /><span>One little traveler.<br /><em>A whole world of stories.</em></span></div>
    </section>}
    {!askName && <BookLibrary books={library.books} loaded={library.loaded} error={library.error} update={library.update} onCreate={kind => setOnboarding(kind)} {...(experiments ? { onTell: () => setTelling(true) } : {})} />}
    {recent.length ? <section className="welcome-postcards"><div className="welcome-postcards-heading"><span className="overview-eyebrow">LATEST PAGES IN YOUR BOOKS</span><p>Some places are too good to forget.</p></div><div className="welcome-postcard-list">{recent.map(({ place, book }) => <Button variant="journeyItem" className="welcome-postcard" key={`${book.id}-${place.id}`} onClick={() => { void navigate({ to: '/journey/$bookId', params: { bookId: book.id }, search: { mode: 'creator', region: place.region || place.location, country: place.country, book: '', action: '' } }); }}>{place.photo ? <img src={place.photo} alt={place.place} /> : <span className="postcard-blank"><Earth /></span>}<span><small>{book.name}</small><b>{place.place}</b></span><ArrowRight /></Button>)}</div></section>
    : <section className="welcome-postcards"><div className="welcome-postcards-heading"><span className="overview-eyebrow">PAGES FROM THE SAMPLE JOURNEY</span><p>Some places are too good to forget.</p></div><div className="welcome-postcard-list">{memories.map((place, i) => <Button variant="journeyItem" className="welcome-postcard" key={place.id} onClick={() => { void navigate({ to: '/journey', search: { mode: 'sample', region: place.location, country: place.country, book: '', action: '' } }); }}><img src={place.photo} alt={place.place} /><span><small>0{i + 1} / {place.country}</small><b>{place.location}</b></span><ArrowRight /></Button>)}</div></section>}
    <footer className="welcome-footer"><span>Made for wandering. Kept for remembering.</span><span>WanderMe · Your little world</span></footer>
    {experiments && <VoiceJournal open={telling} onOpenChange={setTelling} books={library.books} update={library.update} travelerName={profile?.name ?? ''}
      onSaved={bookId => openSaved(bookId)} />}
    <TryFirst open={onboarding !== null} defaultKind={onboarding ?? 'visited'} defaults={{ ...(me?.looks[0] ? { looks: me.looks.slice(0, 1) } : {}), ...(me?.name ? { travelers: [me.name] } : {}) }} onOpenChange={open => { if (!open) setOnboarding(null); }} onComplete={createBook} />
  </main>;
}
