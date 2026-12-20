import { globeLooks, saveLook, savedLook, vectorLook, type GlobeLook } from '@/lib/globe-look';
import { fetchWeather, type PlaceWeather } from '@/lib/weather';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientOnly, Link, useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { CloudSun, ArrowUpDown, Camera, ChevronRight, Earth, Heart, SunMedium, Leaf, Users, CalendarDays, List, MapPin, Minus, Plus, X, Check, LocateFixed, LoaderCircle, Share2, BookOpen, Sparkles, Search, BookmarkPlus, Layers, SlidersHorizontal } from 'lucide-react';
import type { Map as GlobeMap } from 'maplibre-gl';
import { Button } from '@/components/ui/button';
import { MemoryPanel } from '@/components/journey/MemoryPanel';
import { Traveler } from '@/components/journey/Traveler';
import { PlaceSearch } from '@/components/journey/PlaceSearch';
import { LogPlaceCard } from '@/components/journey/LogPlaceCard';
import { ShareSheet } from '@/components/journey/ShareSheet';
import { InviteFriends } from '@/components/journey/InviteFriends';
import { useSharedPlan } from '@/hooks/use-shared-plan';
import { addPlace as addSharedPlace, removePlace as removeSharedPlace, updatePlace as updateSharedPlace } from '@/lib/cloud';
import { CategoryIcon } from '@/components/journey/CategoryIcon';
import { categories, customCategories, memories, nextMemory, verdictLabels, type Memory, type Category } from '@/data/journey';
import { ArrangeStops } from '@/components/journey/ArrangeStops';
import { placeStats, photonResults, type MapFocus, type PlaceDraft } from '@/data/places';
import { regionOf, type ShareMeta } from '@/data/regions';
import { packShare, picksToPlan, unpackShare } from '@/lib/share-link';
import { findGazetteerPlace, loadGazetteer, nearestGazetteer } from '@/data/gazetteer';
import { readProfile } from '@/hooks/use-profile';
import { useBackCloses } from '@/hooks/use-back-closes';
const OFFLINE_ONLY = import.meta.env['VITE_OFFLINE_SEARCH'] === '1';
const formatMonth = (date: string) => new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
import { countryFocus, groupPlaces, visibleGlobePlaces } from '@/data/globe';
import { TryFirst } from '@/components/journey/TryFirst';
import { destinationSearch, type Destination } from '@/data/destinations';
import { mustDoToPlace, type MustDo } from '@/data/must-dos';
import { normalize } from '@/data/gazetteer';
import { MustDoStrip } from './MustDoStrip';
import { useBooks } from '@/hooks/use-books';
import { addBookPlace, inTravelOrder, reorderBookPlaces, setBookDateOrder, removeBookPlace, updateBookPlace, bookLooks, placeCrew, makeBook, parseTravelers, setBookCrew, type BookDetails } from '@/data/books';
import { CrewEditor } from '@/components/journey/TryFirst';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { seasons } from '@/data/sky';
import type { Look } from '@/data/looks';
import { countdown, daysUntil, tripDates } from '@/data/personal';
const lookLabels: Record<GlobeLook, string> = { wind: 'Living Earth', satellite: 'Satellite 3D', painted: 'Painted', map: 'Warm Journal', night: 'Night' };
// A message to show once the next book opens (navigating to another book remounts this view).
let carriedNotice = { bookId: '', message: '', until: 0 };
const localToday = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
import { GlobeSky } from '@/components/journey/GlobeSky';
const JourneyMap = lazy(() => import('@/components/journey/JourneyMap'));
function MapLoading() { return <div className="map-loading"><Traveler /><span>Unfolding the world…</span></div>; }
export function JourneyViewer({ bookId = '' }: { bookId?: string }) {
  const { region: rawRegion, country: rawCountry, mode, book, action } = useSearch({ from: '/journey' });
  const library = useBooks();
  const activeBook = library.books.find(item => item.id === bookId);
  const bookName = activeBook?.name || 'Sample Journey';
  const country = rawCountry.trim().slice(0, 100);
  const creator = !!bookId;
  const [category, setCategory] = useState<Category | ''>('');
  const [onboarding, setOnboarding] = useState(false);
  const region = rawRegion.trim().slice(0, 100);
  const navigate = useNavigate({ from: bookId ? '/journey/$bookId' : '/journey/' });
  const hash = useLocation({ select: location => location.hash });
  // A shared link keeps its places in the address after #. Reading it is async (newer links are compressed).
  const [share, setShare] = useState<{ hash: string; places: Memory[] | null; meta: ShareMeta }>({ hash: '', places: null, meta: {} });
  const sharePending = /(^|[#&])(z|recs)=/.test(hash) && share.hash !== hash;
  const sharedPlaces = share.hash === hash ? share.places : null;
  const shareMeta = share.hash === hash ? share.meta : {};
  const loaded = library.loaded;
  const storageError = library.error;
  const [active, setActive] = useState<Memory | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [dropMode, setDropMode] = useState(false);
  const [draft, setDraft] = useState<PlaceDraft | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [map, setMap] = useState<GlobeMap | null>(null);
  const [savedNotice, setSavedNotice] = useState(() => carriedNotice.bookId === bookId && Date.now() < carriedNotice.until ? carriedNotice.message : '');
  const [actionError, setActionError] = useState('');
  const [locating, setLocating] = useState(false);
  const [copyUrl, setCopyUrl] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [globeLook, setGlobeLook] = useState<GlobeLook>(() => typeof window === 'undefined' ? 'map' : savedLook());

  // One main action (Add a place) and two tucked-away menus: map layers, and the category filter by the search bar.
  const [addOpen, setAddOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const nightTheme = !vectorLook(globeLook);
  // Live weather on each place. On by default in the painted look, where it reads like a storybook forecast.
  const [weatherOn, setWeatherOn] = useState<boolean | null>(null);
  const showWeather = weatherOn ?? globeLook === 'painted';
  const [weather, setWeather] = useState<Record<string, PlaceWeather> | null>(null);
  function pickLook(look: GlobeLook) { setGlobeLook(look); saveLook(look); }
  const [crewOpen, setCrewOpen] = useState(false);
  const [crewNames, setCrewNames] = useState('');
  const [crewDraft, setCrewDraft] = useState<(Look | null)[]>([]);
  const [crewError, setCrewError] = useState('');
  const crewLooks = useMemo(() => sharedPlaces === null && activeBook ? bookLooks(activeBook) : [], [sharedPlaces, activeBook]);
  // On a place only some of the crew went to, only they stand on the globe.
  const placeLooks = useMemo(() => {
    const crew = active && activeBook ? placeCrew(active, activeBook.travelers) : [];
    return crew.length && activeBook ? activeBook.travelers.map((name, i) => crew.includes(name) ? crewLooks[i] ?? null : undefined).filter((look): look is Look | null => look !== undefined) : crewLooks;
  }, [active, activeBook, crewLooks]);
  const [daylight, setDaylight] = useState(false);
  const planningBook = activeBook?.kind === 'planning' ? activeBook : null;
  const [inviteOpen, setInviteOpen] = useState(false);
  // Must-dos for a plan with a destination: open by itself while the plan is still empty.
  const [mustDoOpen, setMustDoOpen] = useState<boolean | null>(null);
  const planStatus = useSharedPlan(activeBook, loaded && !storageError, library.update);
  const sharedPlan = activeBook?.shared;
  // Changes to a shared plan go to everyone; the local copy updates at once and the next sync confirms it.
  const syncShared = (job: Promise<unknown>) => { job.catch(error => setActionError(error instanceof Error ? `${error.message} It’s saved on this device and will retry when you reopen the plan.` : 'Couldn’t reach the shared plan.')); };
  const [editing, setEditing] = useState<Memory | null>(null);
  // Planning books open the seasons view on the trip's month; otherwise it starts on this month.
  const defaultMonth = planningBook?.tripStart ? Number(planningBook.tripStart.slice(5, 7)) : new Date().getMonth() + 1;
  const [seasonMonth, setSeasonMonth] = useState<number | null>(null);
  // Phone back gesture closes whatever is open on top of the globe before it leaves the book.
  useBackCloses(listOpen, () => { setListOpen(false); setArranging(false); });
  useBackCloses(drawerOpen && !!active, () => { pendingSelection.current = null; setDrawerOpen(false); setActive(null); });
  useBackCloses(!!draft, () => setDraft(null));
  useBackCloses(!!editing, () => setEditing(null));
  useBackCloses(addOpen, () => setAddOpen(false));
  useBackCloses(layersOpen, () => setLayersOpen(false));
  useBackCloses(filterOpen, () => setFilterOpen(false));
  useBackCloses(dropMode, () => setDropMode(false));
  useBackCloses(shareOpen, () => setShareOpen(false));
  useBackCloses(inviteOpen, () => setInviteOpen(false));
  useBackCloses(crewOpen, () => setCrewOpen(false));
  useBackCloses(onboarding, () => setOnboarding(false));
  const token = useRef(0);
  const locateToken = useRef(0);
  const previousRegion = useRef<string | null>(null);
  const pendingSelection = useRef<{ place: Memory; showDrawer: boolean } | null>(null);
  const allPlaces = sharedPlaces ?? (creator ? activeBook?.places ?? [] : memories);
  // Journey order: arranged by hand once the traveler has done so (or the friend who shared it), else by date.
  const handOrdered = sharedPlaces !== null ? !!shareMeta.ordered : !!activeBook?.ordered;
  const orderedPlaces = useMemo(() => inTravelOrder(allPlaces, handOrdered), [allPlaces, handOrdered]);
  // Everything below is derived from the ordered list, so the map's trail, Next stop and share links agree.
  const regionalPlaces = useMemo(() => visibleGlobePlaces(orderedPlaces, country, region, ''), [orderedPlaces, country, region]);
  const visiblePlaces = useMemo(() => visibleGlobePlaces(regionalPlaces, '', '', category), [regionalPlaces, category]);
  useEffect(() => {
    if (!showWeather || !visiblePlaces.length) return;
    const controller = new AbortController();
    fetchWeather(visiblePlaces.map(place => place.coordinates), controller.signal).then(setWeather).catch(() => { if (!controller.signal.aborted) setWeather(null); });
    return () => controller.abort();
  }, [showWeather, visiblePlaces]);
  const stats = placeStats(regionalPlaces);
  const [arranging, setArranging] = useState(false);
  const bookCategories = useMemo(() => customCategories(allPlaces), [allPlaces]);
  const filterCategories = useMemo(() => [...categories, ...customCategories(regionalPlaces)], [regionalPlaces]);
  const onReady = useCallback((instance: GlobeMap) => setMap(instance), []);
  const onDraftCountry = useCallback((country: string) => setDraft(value => value && !value.country ? { ...value, country } : value), []);
  useEffect(() => {
    if (bookId || mode !== 'creator' || !library.loaded || library.error || hash) return;
    const legacyBook = library.books[0];
    if (legacyBook) void navigate({ to: '/journey/$bookId', params: { bookId: legacyBook.id }, search: { region, country, mode: 'creator', book: '', action }, replace: true });
  }, [bookId, mode, library.loaded, library.error, library.books, hash, navigate, region, country, action]);
  useEffect(() => {
    let live = true;
    unpackShare(hash).then(result => { if (!live) return; setShare({ hash, places: result?.places ?? null, meta: result?.meta ?? {} }); if (result) setActionError(''); })
      .catch(() => { if (!live) return; setShare({ hash, places: [], meta: {} }); setActionError('This recommendation link couldn’t be read. Ask your friend for a new link.'); });
    return () => { live = false; };
  }, [hash]);
  // A shared link keeps its places in the URL hash, so navigation inside it must carry the hash along.
  const sharedHash = sharedPlaces !== null ? hash : '';
  useEffect(() => { if (shareMeta.view === 'picks' && sharedPlaces?.length) setListOpen(true); }, [shareMeta.view, sharedPlaces?.length]);
  useEffect(() => {
    const changed = previousRegion.current !== region;
    previousRegion.current = region;
    const selection = pendingSelection.current;
    // Drop a pending selection whose place was deleted since, so it can't come back as a ghost card.
    const stillThere = selection && allPlaces.some(place => place.id === selection.place.id) ? selection : null;
    if (changed) {
      setCategory(''); setActive(stillThere?.place ?? null); setDrawerOpen(stillThere?.showDrawer ?? false); setDraft(null); setDropMode(false);
      pendingSelection.current = null;
    }
    if (stillThere && regionOf(stillThere.place) === region) {
      setFocus({ coordinates: stillThere.place.coordinates, zoom: 14, token: ++token.current });
      return;
    }
    if (!region) { if (changed && !country) setFocus(null); return; }
    const first = regionalPlaces[0];
    if (first) {
      setFocus({ coordinates: first.coordinates, zoom: regionalPlaces.length > 1 ? 12 : 10, bounds: regionalPlaces.map(place => place.coordinates), token: ++token.current });
      return;
    }
    // The book's starting destination already carries coordinates from the pick, so fly there directly.
    const start = activeBook?.startingDestination;
    if (start && start.kind !== 'country' && start.name.toLowerCase() === region.toLowerCase()) {
      setFocus({ coordinates: start.coordinates, zoom: Math.min(start.zoom, 10), token: ++token.current });
      return;
    }
    const controller = new AbortController();
    const fromGazetteer = () => loadGazetteer().then(index => {
      if (controller.signal.aborted) return;
      const hit = findGazetteerPlace(index, region, country);
      if (hit) setFocus({ coordinates: hit.coordinates, zoom: Math.min(hit.zoom, 10), token: ++token.current });
      else setActionError(`Couldn’t locate ${region} right now. Try searching for it.`);
    }).catch(() => { if (!controller.signal.aborted) setActionError(`Couldn’t locate ${region} right now. Try searching for it.`); });
    if (OFFLINE_ONLY) { void fromGazetteer(); return () => controller.abort(); }
    const url = new URL(import.meta.env['VITE_PLACE_SEARCH_URL'] || 'https://photon.komoot.io/api/');
    url.searchParams.set('q', region); url.searchParams.set('limit', '1'); url.searchParams.set('lang', 'en');
    fetch(url, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Region unavailable');
      const result = photonResults(await response.json())[0];
      if (controller.signal.aborted) return;
      if (result) setFocus({ coordinates: result.coordinates, zoom: Math.min(result.zoom, 10), token: ++token.current });
      else void fromGazetteer();
    }).catch(() => { if (!controller.signal.aborted) void fromGazetteer(); });
    return () => controller.abort();
  }, [region, regionalPlaces, allPlaces, country, activeBook?.startingDestination]);
  const focusPlace = useCallback((place: Memory, showDrawer: boolean) => {
    pendingSelection.current = { place, showDrawer };
    setActive(place); setFocus({ coordinates: place.coordinates, zoom: memories.some(m => m.id === place.id) ? 10 : 16, token: ++token.current });
    setDrawerOpen(showDrawer); setDraft(null); setListOpen(false); setDropMode(false); setCategory('');
    void navigate({ search: previous => ({ ...previous, country: place.country, region: regionOf(place) }), hash });
  }, [navigate, hash]);
  const selectMemory = useCallback((place: Memory) => focusPlace(place, true), [focusPlace]);
  const startLog = useCallback((place: PlaceDraft) => {
    locateToken.current++; setLocating(false);
    setDraft({ ...place, region: place.region || region }); setActive(null); setDrawerOpen(false); setListOpen(false); setDropMode(false);
    setFocus({ coordinates: place.coordinates, zoom: place.zoom, token: ++token.current }); setSavedNotice(''); setActionError(''); setCopyUrl('');
  }, [region]);
  function changeRegion(value: string) {
    locateToken.current++; setLocating(false); setCopyUrl('');
    void navigate({ search: previous => ({ ...previous, region: value, country: value ? (allPlaces.find(place => regionOf(place) === value)?.country || '') : '' }), hash: sharedHash });
  }
  function worldView() {
    changeRegion(''); setActive(null); setDrawerOpen(false); setDraft(null); setDropMode(false); setFocus(null);
    map?.flyTo({ center: [85, 20], zoom: window.innerWidth < 768 ? 1.05 : 1.6, pitch: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
  }
  useEffect(() => {
    const listener = (e: KeyboardEvent) => { if (e.key === 'Escape') { locateToken.current++; setLocating(false); setDrawerOpen(false); setDraft(null); setDropMode(false); setListOpen(false); } };
    window.addEventListener('keydown', listener); return () => { window.removeEventListener('keydown', listener); locateToken.current++; };
  }, []);
  useEffect(() => { if (!savedNotice) return; const timeout = setTimeout(() => setSavedNotice(''), 4500); return () => clearTimeout(timeout); }, [savedNotice]);
  function logHere() {
    setActionError(''); setCopyUrl('');
    if (!navigator.geolocation) { setActionError('Location isn’t available in this browser. Search for your place or drop a pin.'); return; }
    setLocating(true); const request = ++locateToken.current;
    navigator.geolocation.getCurrentPosition(position => {
      if (request !== locateToken.current) return;
      const { latitude, longitude } = position.coords;
      const begin = (near: ReturnType<typeof nearestGazetteer>) => {
        if (request !== locateToken.current) return;
        startLog({ name: '', location: near ? `Near ${near.town}${near.state && near.state !== near.town ? `, ${near.state}` : ''}` : '', region: near ? near.state || near.town : '', country: near?.country || '', coordinates: [latitude, longitude], category: 'Hidden Gem', zoom: 17 });
      };
      // Prefill state and country from the nearest known town; the map's country polygons still fill country if this misses.
      loadGazetteer().then(index => begin(nearestGazetteer(index, latitude, longitude))).catch(() => begin(null));
    }, error => {
      if (request !== locateToken.current) return;
      setLocating(false);
      setActionError(error.code === 1 ? 'Location permission was denied. Allow location in your browser, or drop a pin.' : error.code === 3 ? 'Finding your location took too long. Try again, or drop a pin.' : 'Your location couldn’t be found. Search for your place or drop a pin.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }
  const shareSource = region ? regionalPlaces : orderedPlaces;
  const makeShareLink = useCallback(async (view: 'route' | 'picks', photos: boolean) => {
    const url = new URL(window.location.href); url.pathname = `${import.meta.env.BASE_URL}journey`; url.search = ''; url.searchParams.set('region', region); url.searchParams.set('country', region ? country : ''); url.searchParams.set('mode', 'creator');
    const packed = await packShare(shareSource, region, { from: readProfile()?.name, book: activeBook?.name, view, ordered: true }, { photos });
    url.hash = packed.hash;
    return { link: url.toString(), photos: packed.photos, withPhotos: packed.withPhotos };
  }, [region, country, shareSource, activeBook?.name]);
  // The friend's next step: keep these places as the start of their own trip plan.
  const friendName = shareMeta.from || '';
  function saveSharedPlan() {
    if (!sharedPlaces?.length) return;
    if (!loaded || storageError) { setActionError(storageError || 'Your books are still loading. Try again in a moment.'); return; }
    const base = shareMeta.book || region || (friendName ? `${friendName}’s picks` : 'Saved picks');
    const name = (friendName && !base.includes(friendName) ? `${base} · from ${friendName}` : base).slice(0, 80);
    try {
      const created = makeBook(name, picksToPlan(sharedPlaces, friendName || undefined, localToday()), null, { kind: 'planning' });
      library.update(books => [...books, created]);
      carriedNotice = { bookId: created.id, until: Date.now() + 3000, message: `${sharedPlaces.length} ${sharedPlaces.length === 1 ? 'place' : 'places'} saved to your plans. Add your own ideas next.` };
      void navigate({ to: '/journey/$bookId', params: { bookId: created.id }, search: { region, country, mode: 'creator', book: '', action: '' }, hash: '' });
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Couldn’t save these places.'); }
  }
  const shareTitle = sharedPlaces !== null ? (shareMeta.from ? `${shareMeta.from}’s ${region || 'map'}` : region || 'These picks') : region ? (readProfile()?.name ? `${readProfile()?.name}’s ${region}` : region) : bookName;
  const shareSubtitle = (() => {
    const dates = shareSource.map(place => place.date).filter(Boolean).sort();
    const countries = new Set(shareSource.map(place => place.country).filter(Boolean)).size;
    const span = dates.length ? (dates[0]!.slice(0, 7) === dates.at(-1)!.slice(0, 7) ? formatMonth(dates[0]!) : `${formatMonth(dates[0]!)} to ${formatMonth(dates.at(-1)!)}`) : '';
    return [`${shareSource.length} ${shareSource.length === 1 ? 'place' : 'places'}`, countries > 1 ? `${countries} countries` : '', span].filter(Boolean).join(' · ');
  })();

  // The avatar builder waits until after the first pin, so a new user gets value before setup.
  const [crewNudge, setCrewNudge] = useState(false);
  // The nudge is a passing hint: it goes after a few seconds or with the next pin.
  useEffect(() => { if (!crewNudge) return; const timer = window.setTimeout(() => setCrewNudge(false), 9000); return () => window.clearTimeout(timer); }, [crewNudge]);
  // The first-memory tip gets out of the way as soon as you start searching, and can be closed.
  const [emptyHidden, setEmptyHidden] = useState(false);
  useEffect(() => {
    const hide = (event: FocusEvent) => { if (event.target instanceof HTMLInputElement && event.target.getAttribute('aria-label') === 'Search places') setEmptyHidden(true); };
    document.addEventListener('focusin', hide); return () => document.removeEventListener('focusin', hide);
  }, []);
  function openCrew(book: NonNullable<typeof activeBook>) { setCrewNames(book.travelers.join(', ')); setCrewDraft(bookLooks(book)); setCrewError(''); setCrewOpen(true); }
  // Only the owner of a book can change it: not the sample, not a friend's shared link.
  const canEdit = creator && sharedPlaces === null && !!activeBook;
  function saveEdit(place: Memory): string | null {
    if (!canEdit) return 'Only your own books can be edited.';
    if (!allPlaces.some(saved => saved.id === place.id)) return 'This place was deleted, so there’s nothing to save. Log it again to bring it back.';
    try { library.update(books => updateBookPlace(books, bookId, place)); }
    catch (error) { return error instanceof Error ? error.message : 'Couldn’t save your changes.'; }
    if (sharedPlan) syncShared(updateSharedPlace(place));
    setEditing(null); setSavedNotice(`${place.place} updated`); setActive(place); setDrawerOpen(true);
    if (regionOf(place).toLowerCase() !== region.toLowerCase() && region) void navigate({ search: previous => ({ ...previous, region: regionOf(place), country: place.country }), hash: '' });
    return null;
  }
  // Arranging stops is for your own book. A plan shared with friends keeps the order everyone added in.
  const canArrange = canEdit && !sharedPlan && allPlaces.length > 1;
  function saveOrder(ids: string[]): string | null {
    if (!canArrange) return 'Only your own books can be arranged.';
    try { library.update(books => reorderBookPlaces(books, bookId, ids)); return null; }
    catch (error) { return error instanceof Error ? error.message : 'Couldn’t save the new order.'; }
  }
  function dateOrder(): string | null {
    try { library.update(books => setBookDateOrder(books, bookId)); setSavedNotice('Stops sorted by date'); return null; }
    catch (error) { return error instanceof Error ? error.message : 'Couldn’t sort by date.'; }
  }
  function deleteEditing(): string | null {
    if (!canEdit || !editing) return 'Only your own books can be edited.';
    try { library.update(books => removeBookPlace(books, bookId, editing.id)); }
    catch (error) { return error instanceof Error ? error.message : 'Couldn’t delete this memory.'; }
    pendingSelection.current = null;
    if (sharedPlan) syncShared(removeSharedPlace(editing.id));
    setSavedNotice(`${editing.place} deleted`); setEditing(null); setActive(null); setDrawerOpen(false);
    return null;
  }
  const mustDoDestination = creator && sharedPlaces === null && planningBook?.startingDestination ? planningBook.startingDestination : null;
  const showMustDos = !!mustDoDestination && loaded && !draft && !editing && !dropMode && (mustDoOpen ?? !allPlaces.length);
  const inPlan = (item: MustDo) => (activeBook?.places ?? []).find(place => normalize(place.place) === normalize(item.name) && Math.abs(place.coordinates[0] - item.coordinates[0]) < 0.05 && Math.abs(place.coordinates[1] - item.coordinates[1]) < 0.05);
  function toggleMustDo(item: MustDo) {
    if (!loaded || storageError) return;
    const existing = inPlan(item);
    try {
      if (existing) {
        library.update(books => removeBookPlace(books, bookId, existing.id));
        if (sharedPlan) syncShared(removeSharedPlace(existing.id));
        setSavedNotice(`${item.name} removed from the plan`); return;
      }
      const place = mustDoToPlace(item);
      library.update(books => addBookPlace(books, bookId, place));
      if (sharedPlan) syncShared(addSharedPlace(sharedPlan.planId, place, sharedPlan.me));
      setSavedNotice(`${item.name} added to the plan`);
    } catch (error) { setActionError(error instanceof Error ? error.message : 'Couldn’t change the plan.'); }
  }
  function savePlace(place: Memory): string | null {
    if (!loaded) return 'Your saved places are still loading. Please try again.';
    if (storageError) return 'Your existing saved places couldn’t be read. Saving is paused to protect them.';
    let targetId = bookId;
    try {
      if (creator) {
        const first = !activeBook?.places.length && !(activeBook?.looks ?? []).some(Boolean);
        library.update(books => addBookPlace(books, bookId, place));
        if (sharedPlan) syncShared(addSharedPlace(sharedPlan.planId, place, sharedPlan.me));
        setCrewNudge(first && !sharedPlan);
      }
      else {
        const created = makeBook(book || 'My little world', [place]);
        library.update(books => [...books, created]); targetId = created.id;
      }
    } catch (error) { return error instanceof Error ? error.message : 'Couldn’t save this place.'; }
    setDraft(null); setDrawerOpen(false); setCategory(''); setSavedNotice(`${place.place} saved`);
    if (!creator || sharedPlaces !== null || place.country !== country || regionOf(place).toLowerCase() !== region.toLowerCase()) {
      void navigate({ to: '/journey/$bookId', params: { bookId: targetId }, search: { country: place.country, region: regionOf(place), mode: 'creator', book: '', action: '' }, hash: '' });
    }
    else { setActive(place); setFocus({ coordinates: place.coordinates, zoom: 16, token: ++token.current }); }
    return null;
  }
  function selectCountry(value: string) {
    pendingSelection.current = null;
    setActive(null); setDrawerOpen(false); setDraft(null); setDropMode(false); setCategory('');
    void navigate({ search: previous => ({ ...previous, country: value, region: '' }), hash: sharedHash });
    const bounds = countryFocus(value, allPlaces); const first = bounds[0];
    if (first) setFocus({ coordinates: first, zoom: 6, bounds, token: ++token.current });
  }
  useEffect(() => {
    if (!country || region) return;
    const bounds = countryFocus(country, allPlaces); const first = bounds[0];
    if (first) setFocus({ coordinates: first, zoom: 6, bounds, token: ++token.current });
  }, [country, region, allPlaces]);
  const ranAction = useRef('');
  useEffect(() => {
    if (!creator || !map || !action || ranAction.current === action) return;
    ranAction.current = action;
    if (action === 'gps') logHere();
    if (action === 'pin') setDropMode(true);
    if (action === 'search') document.querySelector<HTMLInputElement>('[aria-label="Search places"]')?.focus();
    void navigate({ search: previous => ({ ...previous, action: '' }), replace: true });
  }, [creator, map, action]);
  function completeOnboarding(name: string, destination: Destination | null, details: BookDetails, stops: Memory[] = []): string | null {
    try {
      const created = makeBook(name, stops, destination, details); library.update(books => [...books, created]);
      void navigate({ to: '/journey/$bookId', params: { bookId: created.id }, search: { ...destinationSearch(destination), mode: 'creator', book: '', action: '' }, hash: '' });
      return null;
    } catch (error) { return error instanceof Error ? error.message : 'Couldn’t create your book.'; }
  }
  if ((creator && !loaded) || sharePending) return <MapLoading />;
  if (creator && (!activeBook || storageError)) return <main className="book-unavailable"><BookOpen /><h1>{storageError ? 'Your library is unavailable' : 'Book not found'}</h1><p>{storageError || 'This book may have been deleted, or saved on another device.'}</p><Button asChild variant="journal"><Link to="/" search={{ region: '' }}>My Journey Books <ChevronRight /></Link></Button></main>;
  return <main className={`wander-app place-logger globe-journal ${nightTheme ? 'night-theme' : ''} ${creator ? 'creator-mode' : 'sample-mode'} ${drawerOpen ? 'memory-open' : ''} ${draft ? 'logging-open' : ''}`}>
    <GlobeSky look={globeLook} world={!country && !region && !active && !draft} />
    <ClientOnly fallback={<MapLoading />}><Suspense fallback={<MapLoading />}><JourneyMap places={visiblePlaces} country={country} region={region} onCountry={selectCountry} onRegion={(value, targetCountry) => { void navigate({ search: previous => ({ ...previous, country: targetCountry, region: value }), hash: sharedHash }); }} looks={placeLooks} look={globeLook} daylight={daylight} weather={showWeather ? weather : null} seasonMonth={seasonMonth} active={active} focus={focus} draft={draft} dropMode={dropMode} onDrop={startLog} onMemory={selectMemory} onReady={onReady} onDraftCountry={onDraftCountry} /></Suspense></ClientOnly>
    <header className="logger-header"><div className="logger-identity"><Button asChild variant="ghost" className="logger-brand brand" aria-label="Home — WanderMe"><Link to="/" search={{ region: '' }}><MapPin /><span className="brand-word">WanderMe<span className="text-primary">.</span></span></Link></Button><label className="sr-only" htmlFor="book-switcher">Switch journey book</label><select id="book-switcher" aria-label="Switch journey book" value={bookId || 'sample'} disabled={!loaded || !!storageError} onChange={event => { const id = event.target.value; if (id === 'sample') void navigate({ to: '/journey', search: { region: '', country: '', mode: 'sample', book: '', action: '' }, hash: '' }); else void navigate({ to: '/journey/$bookId', params: { bookId: id }, search: { region: '', country: '', mode: 'creator', book: '', action: '' }, hash: '' }); }}><option value="sample">{sharedPlaces !== null ? 'Shared recommendations' : 'Sample Journey'}</option>{library.books.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="search-cluster">{creator ? <PlaceSearch onSelect={startLog} near={() => { if (!map) return null; const c = map.getCenter(); return { lat: c.lat, lng: c.lng, zoom: map.getZoom() }; }} onScope={place => setFocus({ coordinates: place.coordinates, zoom: place.zoom, token: ++token.current })} /> : <div className="globe-book-title"><BookOpen />{sharedPlaces !== null ? <span>{shareMeta.from ? `${shareMeta.from}’s ${region ? `${region} ` : ''}picks` : 'Shared recommendations'}<small>{[shareMeta.book, `${sharedPlaces.length} ${sharedPlaces.length === 1 ? 'place' : 'places'} from a friend`].filter(Boolean).join(' · ')}</small></span> : <span>Sample Journey<small>India & Thailand · Four little memories</small></span>}</div>}<div className="filter-anchor"><Button variant="journalIcon" className={`filter-chip ${category ? 'is-active' : ''}`} aria-expanded={filterOpen} aria-controls="category-filter" onClick={() => setFilterOpen(v => !v)} title="Filter places by category">{category ? <><CategoryIcon category={category} /><span>{category}</span></> : <><SlidersHorizontal /><span>Filter</span></>}</Button>{category && <Button variant="ghost" size="icon" className="filter-clear" aria-label={`Clear ${category} filter`} onClick={() => { setCategory(''); setActive(null); }}><X /></Button>}
      {filterOpen && <div id="category-filter" className="globe-category-filter is-dropdown" aria-label="Filter places by category"><Button variant="journalIcon" aria-pressed={!category} onClick={() => { setCategory(''); setActive(null); setFilterOpen(false); }}>All</Button>{filterCategories.map(value => <Button key={value} variant="journalIcon" title={value} aria-label={`Filter ${value}`} aria-pressed={category === value} onClick={() => { setCategory(value); setActive(null); setFilterOpen(false); }}><CategoryIcon category={value} /><span>{value}</span></Button>)}</div>}</div></div><div className="logger-stats" aria-label="Place statistics"><Earth size={14} />{planningBook && sharedPlaces === null ? <><b>{stats.places}</b> {stats.places === 1 ? 'place' : 'places'} to see</> : <><b>{stats.countries}</b> {stats.countries === 1 ? 'Country' : 'Countries'}<span>•</span><b>{stats.places}</b> {stats.places === 1 ? 'Place' : 'Places'}</>}</div></header>
    <div className="journey-toolbar">
    <div className="logger-left-tools"><Button variant="journalIcon" className="my-places-toggle" aria-expanded={listOpen} aria-controls="my-places-list" onClick={() => { setListOpen(v => !v); setArranging(false); setDrawerOpen(false); setDraft(null); }}><List />{sharedPlaces !== null ? 'Shared Places' : 'My Places'}<span className="places-count">{stats.places}</span></Button><nav className="logger-breadcrumb" aria-label="Journey breadcrumb"><Button variant="ghost" size="sm" onClick={worldView}><Earth />World</Button>{(country || region) && <><ChevronRight /><Button variant="ghost" size="sm" onClick={() => selectCountry(country || regionalPlaces[0]?.country || '')}>{country || regionalPlaces[0]?.country || 'Region'}</Button></>}{region && <><ChevronRight /><Button variant="ghost" size="sm" onClick={() => { setActive(null); setDrawerOpen(false); setCategory(''); changeRegion(region); }}>{region}</Button></>}{active && <><ChevronRight /><Button variant="ghost" size="sm" aria-current="page" onClick={() => selectMemory(active)}>{active.place}</Button></>}</nav></div>
    <div className="region-tools">{planningBook && sharedPlaces === null && <Button variant={sharedPlan ? 'journalIcon' : 'journal'} className="invite-button" onClick={() => setInviteOpen(true)} title="Plan this trip with friends" aria-label={sharedPlan ? `${Math.max(1, sharedPlan.members.length)} planning this trip` : 'Invite friends'}><Users /><span>{sharedPlan ? `${Math.max(1, sharedPlan.members.length)} planning` : 'Invite friends'}</span>{sharedPlan && <i className={`plan-status plan-${planStatus}`} aria-label={planStatus === 'live' ? 'Up to date' : planStatus === 'offline' ? 'Offline' : 'Syncing'} />}</Button>}{region ? <Button variant="journalIcon" className="share-region-button" onClick={() => setShareOpen(true)} disabled={!regionalPlaces.length} title={`Share ${region}`}><Share2 /><span>Share {region}</span></Button> : creator && sharedPlaces === null && <Button variant="journalIcon" className="share-region-button" onClick={() => setShareOpen(true)} disabled={!allPlaces.length} title="Share this book"><Share2 /><span>Share</span></Button>}</div>
    {creator ? null : sharedPlaces?.length ? <Button variant="journal" className="drop-pin-toggle save-plan-button" onClick={saveSharedPlan}><BookmarkPlus />Save to my plans</Button> : <Button variant="journal" className="drop-pin-toggle" onClick={() => setOnboarding(true)}><Sparkles />Create Your Own</Button>}
    </div>
    {creator && !draft && !drawerOpen && !editing && <div className="add-place">
      {addOpen && !dropMode && <div className="add-place-menu" role="menu" aria-label="Add a place">
        {!planningBook && <Button role="menuitem" variant="journalIcon" disabled={locating} onClick={() => { setAddOpen(false); logHere(); }}><LocateFixed />I’m here now</Button>}
        <Button role="menuitem" variant="journalIcon" onClick={() => { setAddOpen(false); const input = document.querySelector<HTMLInputElement>('input[aria-label="Search places"]'); input?.focus(); }}><Search />Search a place</Button>
        <Button role="menuitem" variant="journalIcon" onClick={() => { setAddOpen(false); setDropMode(true); setListOpen(false); setDrawerOpen(false); }}><MapPin />Drop a pin on the map</Button>
      </div>}
      <Button variant="journal" className="add-place-button" aria-haspopup="menu" aria-expanded={addOpen} disabled={locating} onClick={() => { if (dropMode) { setDropMode(false); return; } locateToken.current++; setLocating(false); setAddOpen(v => !v); }}>{locating ? <><LoaderCircle className="search-spinner" />Finding you…</> : dropMode ? <><X />Cancel pin</> : <><Plus />{planningBook ? 'Add to plan' : 'Add a place'}</>}</Button>
    </div>}
    {listOpen && <aside id="my-places-list" className="places-sidebar" aria-label="My Places"><div className="places-sidebar-header"><div><span className="overview-eyebrow">{sharedPlaces !== null ? (friendName ? `FROM ${friendName.toUpperCase()}` : 'FROM A FRIEND') : planningBook ? 'TRIP PLAN' : 'YOUR LITTLE WORLD'}</span><h1>{region || (sharedPlaces !== null ? shareMeta.book || (friendName ? `${friendName}’s picks` : 'Shared picks') : creator ? bookName : 'Sample Journey')}<span className="text-primary">.</span></h1></div><Button variant="ghost" size="icon" aria-label="Close My Places" onClick={() => { setListOpen(false); setArranging(false); }}><X /></Button></div>{planningBook && sharedPlaces === null && <div className="sidebar-trip"><CalendarDays size={13} /><span>{tripDates(planningBook)}{planningBook.tripStart ? ` · ${countdown(daysUntil(planningBook.tripStart))}` : ''}</span>{(sharedPlan?.members.length || planningBook.travelers.length) ? <span className="sidebar-crew"><Users size={13} />{sharedPlan?.members.length ? sharedPlan.members.join(', ') : planningBook.travelers.join(', ')}</span> : null}</div>}{arranging && canArrange ? <ArrangeStops places={orderedPlaces} ordered={handOrdered} onOrder={saveOrder} onDateOrder={dateOrder} onDone={() => setArranging(false)} /> : <>{canArrange && <Button variant="journalIcon" size="sm" className="arrange-toggle" onClick={() => setArranging(true)}><ArrowUpDown />Arrange stops</Button>}<div className="places-sidebar-summary">{stats.countries} {stats.countries === 1 ? 'country' : 'countries'} · {stats.places} {stats.places === 1 ? 'place' : 'places'} worth remembering</div><div className="places-sidebar-list">{groupPlaces(visiblePlaces, 'country').map(group => <details key={group.name} open className="places-country-group"><summary>{group.name}<span>{group.places.length}</span></summary>{groupPlaces(group.places, 'region').map(state => <details key={state.name} open className="places-region-group"><summary>{state.name}<span>{state.places.length}</span></summary>{state.places.map(place => <Button variant="journeyItem" key={place.id} onClick={() => focusPlace(place, true)} aria-label={`Open ${place.place}`} className={active?.id === place.id ? 'selected' : ''}>{place.photo ? <img className="journey-thumb" src={place.photo} alt="" /> : <span className="place-thumb-empty"><CategoryIcon category={place.category} /></span>}<span className="journey-item-text">{place.place}<small>{place.category}</small>{place.verdict && <small className="place-verdict">{verdictLabels[place.verdict]}</small>}</span><ChevronRight /></Button>)}</details>)}</details>)}{!visiblePlaces.length && <p className="empty-region">No {category ? `${category} places` : 'places'}{region || country ? ` in ${region || country}` : ''} yet.</p>}</div></>}<div className="places-sidebar-footer">{sharedPlaces !== null ? <>{sharedPlaces.length > 0 && <Button variant="journal" size="sm" className="sidebar-save-plan" onClick={saveSharedPlan}><BookmarkPlus />Save all to my plans</Button>}<Button variant="ghost" size="sm" onClick={() => setOnboarding(true)}><Sparkles />Or start my own book</Button></> : <><Heart size={13} /> {planningBook ? 'Ideas for your trip.' : 'A collection of your kind of places.'}</>}{creator && sharedPlaces === null && activeBook && <Button variant="ghost" size="sm" className="sidebar-avatar" onClick={() => openCrew(activeBook)}><Users />Edit travelers</Button>}</div></aside>}
    {draft && <LogPlaceCard key={focus?.token} draft={draft} planning={!!planningBook} defaultDate={planningBook ? planningBook.tripStart ?? '' : ''} lastDate={planningBook ? '' : activeBook?.places.at(-1)?.date ?? ''} travelers={sharedPlaces === null ? activeBook?.travelers ?? [] : []} bookCategories={bookCategories} onCancel={() => setDraft(null)} onSave={savePlace} />}
    {editing && <LogPlaceCard key={`edit-${editing.id}`} draft={{ name: editing.place, location: editing.location, country: editing.country, coordinates: editing.coordinates, category: editing.category, zoom: 16, ...(editing.region ? { region: editing.region } : {}) }} existing={editing} planning={!!planningBook} travelers={activeBook?.travelers ?? []} bookCategories={bookCategories} onCancel={() => { setEditing(null); setDrawerOpen(true); }} onSave={saveEdit} onDelete={deleteEditing} />}
    {dropMode && <div className="drop-mode-notice" role="status"><MapPin size={15} />Choose your spot on the map<Button variant="ghost" size="icon" aria-label="Cancel drop pin" onClick={() => setDropMode(false)}><X /></Button></div>}
    {planningBook && <InviteFriends open={inviteOpen} onOpenChange={setInviteOpen} book={planningBook} update={library.update} onNotice={setSavedNotice} />}
    {planStatus === 'removed' && <div className="storage-error" role="alert">This shared plan was deleted by its owner, or you were removed. Your copy stays on this device.</div>}
    <ShareSheet open={shareOpen} onOpenChange={setShareOpen} places={shareSource} title={shareTitle} subtitle={shareSubtitle} makeLink={makeShareLink} onShared={message => setSavedNotice(message)} />
    {savedNotice && <div className="saved-place-notice" role="status"><Check size={16} />{savedNotice}</div>}
    {mustDoDestination && !showMustDos && !draft && !editing && !dropMode && !listOpen && <Button variant="journal" className="log-here-button must-do-button" aria-expanded={false} aria-controls="must-do-panel" onClick={() => setMustDoOpen(true)}><Sparkles />Must-dos in {mustDoDestination.name}</Button>}
    {showMustDos && mustDoDestination && <div id="must-do-panel" className="must-do-panel"><Button variant="ghost" size="icon" className="empty-book-close" aria-label="Hide must-dos" onClick={() => setMustDoOpen(false)}><X /></Button><MustDoStrip destination={mustDoDestination} added={item => !!inPlan(item)} onToggle={toggleMustDo} compact />{!allPlaces.length && <span className="must-do-or">Or search a place above, or drop a pin on the map.</span>}</div>}
    {creator && sharedPlaces === null && activeBook && loaded && !allPlaces.length && !draft && !dropMode && !editing && !emptyHidden && !showMustDos && <div className="empty-book-prompt" role="status">
      <Button variant="ghost" size="icon" className="empty-book-close" aria-label="Hide this tip" onClick={() => setEmptyHidden(true)}><X /></Button>
      <b>{planningBook ? 'Where do you want to go first?' : 'Add your first memory'}</b>
      <span>Search a town or state above, or drop a pin anywhere on the map.</span>
      <div><Button variant="journal" size="sm" onClick={() => { setEmptyHidden(true); const input = document.querySelector<HTMLInputElement>('input[aria-label="Search places"]'); input?.focus(); input?.scrollIntoView({ block: 'nearest' }); }}><Search />Search a place</Button><Button variant="journalIcon" size="sm" onClick={() => setDropMode(true)}><MapPin />Drop a pin</Button>{!planningBook && <Button variant="ghost" size="sm" className="empty-book-here" disabled={locating} onClick={logHere}><LocateFixed />I’m here</Button>}</div>
    </div>}
    {crewNudge && activeBook && !crewOpen && <div className="crew-nudge" role="status"><span><b>First pin saved.</b> Give your traveler a face?</span><Button variant="journal" size="sm" onClick={() => { setCrewNudge(false); openCrew(activeBook); }}><Users />Make my traveler</Button><Button variant="ghost" size="icon" aria-label="Not now" onClick={() => setCrewNudge(false)}><X /></Button></div>}
    {(storageError || actionError) && <div className="storage-error" role="alert">{storageError || actionError}{actionError && <Button variant="ghost" size="icon" aria-label="Dismiss message" onClick={() => setActionError('')}><X /></Button>}</div>}
    {copyUrl && <div className="share-link-fallback"><label htmlFor="share-link">{region ? `${region} recommendations link` : 'Map link'}</label><input id="share-link" aria-label="Recommendation link" readOnly value={copyUrl} onFocus={e => e.target.select()} /><Button variant="ghost" size="icon" aria-label="Close share link" onClick={() => setCopyUrl('')}><X /></Button></div>}
    <div className="globe-layers" aria-label="Globe layers">
      <Button variant="journalIcon" size="sm" className="layers-button" aria-expanded={layersOpen} aria-controls="layers-panel" onClick={() => setLayersOpen(v => !v)}><Layers />Layers{(daylight || seasonMonth !== null || weatherOn === true) && <i className="layers-dot" aria-label="Layers on" />}</Button>
      {layersOpen && <div id="layers-panel" className="layers-panel" role="dialog" aria-label="Map layers">
        <p className="layers-heading">Globe style</p>
        <div className="look-panel is-inline" role="radiogroup" aria-label="Globe style">{globeLooks.map(look => <button key={look} type="button" role="radio" aria-checked={globeLook === look} className={`look-option look-option-${look}`} onClick={() => pickLook(look)}><i aria-hidden="true" /><span>{lookLabels[look]}</span></button>)}</div>
        {globeLook === 'wind' && <p className="look-note">The flowing streaks are decorative, not live wind. Turn on Weather for real conditions at your places.</p>}
        <p className="layers-heading">Show on the globe</p>
        <label className="layer-toggle"><SunMedium /><span>Day &amp; night<small>Shade where the sun has set</small></span><input type="checkbox" role="switch" checked={daylight} onChange={() => setDaylight(v => !v)} /></label>
        <label className="layer-toggle"><CloudSun /><span>Weather<small>Live, at your places</small></span><input type="checkbox" role="switch" checked={showWeather} onChange={() => setWeatherOn(!showWeather)} /></label>
        <label className="layer-toggle"><Leaf /><span>Seasons<small>Approximate, by latitude</small></span><input type="checkbox" role="switch" checked={seasonMonth !== null} onChange={() => setSeasonMonth(v => v === null ? defaultMonth : null)} /></label>
        {seasonMonth !== null && <div className="season-panel is-inline"><label className="sr-only" htmlFor="season-month">Month</label><select id="season-month" value={seasonMonth} onChange={event => setSeasonMonth(Number(event.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, i, 15)))}{planningBook?.tripStart && Number(planningBook.tripStart.slice(5, 7)) === i + 1 ? ' · your trip' : i === new Date().getMonth() ? ' · now' : ''}</option>)}</select><ul className="season-legend">{seasons.map(name => <li key={name}><i className={`season-swatch season-${name.split(' ')[0]!.toLowerCase()}`} />{name}</li>)}</ul></div>}
        <div className="map-legend is-inline"><span><i className="legend-dot" />Places & memories</span><span><i className="legend-dot unvisited" />A world to explore</span></div>
      </div>}
    </div>
    <div className="map-controls" aria-label="Map controls"><div className="zoom-group"><Button variant="journalIcon" size="icon" title="Zoom in" aria-label="Zoom in" onClick={() => map?.zoomIn()}><Plus /></Button><Button variant="journalIcon" size="icon" title="Zoom out" aria-label="Zoom out" onClick={() => map?.zoomOut()}><Minus /></Button></div></div>
    <Dialog open={crewOpen} onOpenChange={setCrewOpen}><DialogContent className="try-first-dialog"><DialogTitle className="onboarding-title">Travelers</DialogTitle><DialogDescription>Who's in this book, and their faces on the globe.</DialogDescription>
      <form className="journey-creation-form" onSubmit={event => { event.preventDefault(); if (!activeBook) return; const names = parseTravelers(crewNames); const slots = names.length ? names : ['']; try { library.update(books => setBookCrew(books, bookId, names, slots.map((_, i) => crewDraft[i] ?? null))); setCrewOpen(false); setSavedNotice('Travelers updated'); } catch (e) { setCrewError(e instanceof Error ? e.message : 'Couldn’t save travelers.'); } }}>
        <label className="log-label" htmlFor="crew-names"><Users size={12} />Travelers <span>separate names with commas</span></label>
        <input id="crew-names" maxLength={300} value={crewNames} placeholder="e.g., Kru, Arjun, Meera" onChange={event => setCrewNames(event.target.value)} />
        <CrewEditor names={parseTravelers(crewNames).length ? parseTravelers(crewNames) : ['']} looks={(parseTravelers(crewNames).length ? parseTravelers(crewNames) : ['']).map((_, i) => crewDraft[i] ?? null)} onChange={setCrewDraft} onError={setCrewError} />
        {crewError && <p className="log-error" role="alert">{crewError}</p>}
        <Button variant="journal" type="submit">Save travelers</Button>
      </form></DialogContent></Dialog>
    <TryFirst open={onboarding} onOpenChange={setOnboarding} onComplete={completeOnboarding} defaults={{ ...(crewLooks[0] ? { looks: [crewLooks[0]] } : {}), ...(activeBook?.travelers.length ? { travelers: [activeBook.travelers[0]!] } : {}) }} />
    <MemoryPanel memory={drawerOpen ? active : null} places={orderedPlaces} travelers={sharedPlaces === null ? activeBook?.travelers ?? [] : []} friend={sharedPlaces !== null} hideDate={!!planningBook && !planningBook.tripStart} journal={sharedPlaces !== null ? (friendName ? `From ${friendName}’s journal` : 'From a friend’s journal') : planningBook ? (active?.tag.startsWith('From ') ? active.tag : 'Trip idea') : 'From my journal'} onClose={() => { pendingSelection.current = null; setDrawerOpen(false); setActive(null); }} onNext={() => { if (active && orderedPlaces.length) selectMemory(nextMemory(active.id, orderedPlaces)); }} onEdit={canEdit && (!sharedPlan || sharedPlan.owner || !active?.tag.startsWith('From ')) ? memory => { setEditing(memory); setDrawerOpen(false); setDraft(null); setListOpen(false); } : undefined} />
  </main>;
}
