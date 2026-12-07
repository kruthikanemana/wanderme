import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Earth, LoaderCircle, MapPin, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { photonResults, type PlaceDraft } from '@/data/places';
import { CategoryIcon } from './CategoryIcon';
import { loadGazetteer, normalize, searchGazetteer, suggestGazetteer, type SearchScope } from '@/data/gazetteer';
const SEARCH_URL = import.meta.env['VITE_PLACE_SEARCH_URL'] || 'https://photon.komoot.io/api/';
// Skip the online service entirely (hosts that block outside requests).
const OFFLINE_ONLY = import.meta.env['VITE_OFFLINE_SEARCH'] === '1';
type Level = 'country' | 'region' | 'city';
const levelWord: Record<Level, string> = { country: 'country', region: 'state', city: 'city' };
const nextWord: Record<Level, string> = { country: 'a state or city', region: 'a city or place', city: 'a cafe, beach or spot' };

// Logging search that drills down the way people remember trips: country, then state, then
// city, then the exact spot. Each level can be pinned on its own or narrowed further.
// near: where the map is looking, so typing 'cafe' finds cafes there first, like a map app does.
export function PlaceSearch({ onSelect, onScope, destinationsOnly = false, near }: { onSelect: (place: PlaceDraft) => void; onScope?: (place: PlaceDraft) => void; destinationsOnly?: boolean; near?: () => { lat: number; lng: number; zoom: number } | null }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceDraft[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [highlight, setHighlight] = useState(-1);
  const [offline, setOffline] = useState(OFFLINE_ONLY);
  const [trail, setTrail] = useState<PlaceDraft[]>([]);
  const [choice, setChoice] = useState<PlaceDraft | null>(null);
  const cache = useRef(new Map<string, PlaceDraft[]>());
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drill = !destinationsOnly;
  const scope: SearchScope = {};
  for (const step of trail) {
    if (step.destinationKind === 'country') scope.country = step.name;
    if (step.destinationKind === 'region') { scope.country = step.country; scope.state = step.name; }
    if (step.destinationKind === 'city') { scope.country = step.country; scope.state = scope.state ?? step.region ?? ''; scope.city = step.name; }
  }
  const scopeKey = `${scope.country ?? ''}|${scope.state ?? ''}|${scope.city ?? ''}`;
  const last = trail.at(-1);
  useEffect(() => {
    // composedPath still holds the tapped element if a re-render detaches it before this runs (T-028).
    const outside = (e: PointerEvent) => { if (root.current && !e.composedPath().includes(root.current)) { setOpen(false); setChoice(null); } };
    document.addEventListener('pointerdown', outside); return () => document.removeEventListener('pointerdown', outside);
  }, []);
  useEffect(() => {
    const q = query.trim();
    setError(''); setHighlight(-1); setResults([]);
    const controller = new AbortController();
    // Nothing typed inside a country or state: suggest its states or biggest towns.
    if (q.length < (drill && scope.country ? 1 : 3)) {
      setLoading(false);
      if (drill && scope.country && !q) void loadGazetteer().then(index => { if (!controller.signal.aborted) setResults(suggestGazetteer(index, scope)); }).catch(() => {});
      return () => controller.abort();
    }
    const view = !last && near ? near() : null;
    const bias = view && view.zoom >= 4 ? view : null;
    const key = `${scopeKey}|${q.toLowerCase()}|${bias ? `${bias.lat.toFixed(1)},${bias.lng.toFixed(1)},${Math.round(bias.zoom)}` : ''}`;
    const existing = cache.current.get(key);
    if (existing) { setResults(existing); setLoading(false); return; }
    setLoading(true);
    const timer = setTimeout(async () => {
      const limit = destinationsOnly ? 12 : 10;
      const searchOffline = async () => {
        const places = searchGazetteer(await loadGazetteer(), q, limit, drill ? scope : {});
        cache.current.set(key, places); setResults(places); setOffline(true);
      };
      try {
        if (OFFLINE_ONLY) { await searchOffline(); return; }
        const url = new URL(SEARCH_URL);
        // Inside a scope, add its names to the query and bias results towards it.
        url.searchParams.set('q', [q, scope.city, scope.state, scope.country].filter(Boolean).join(', '));
        url.searchParams.set('limit', '15'); url.searchParams.set('lang', 'en');
        if (last) { url.searchParams.set('lat', String(last.coordinates[0])); url.searchParams.set('lon', String(last.coordinates[1])); }
        else if (bias) {
          // Zoomed in on a city: strongly prefer places near the middle of the map. Zoomed out: a gentle nudge.
          url.searchParams.set('lat', bias.lat.toFixed(4)); url.searchParams.set('lon', bias.lng.toFixed(4));
          url.searchParams.set('zoom', String(Math.min(16, Math.round(bias.zoom))));
          url.searchParams.set('location_bias_scale', bias.zoom >= 10 ? '0.1' : '0.4');
        }
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Search unavailable');
        const places = photonResults(await response.json())
          .filter(place => !destinationsOnly || place.destinationKind)
          .filter(place => !drill || !scope.country || normalize(place.country) === normalize(scope.country))
          .filter(place => !drill || !scope.state || normalize(place.location).includes(normalize(scope.state)))
          .filter(place => !drill || !last || normalize(place.name) !== normalize(last.name))
          .slice(0, limit);
        cache.current.set(key, places); setResults(places); setOffline(false);
      } catch {
        if (controller.signal.aborted) return;
        // Online search failed (blocked or down): fall back to the bundled list of cities, states and countries.
        try { await searchOffline(); } catch { if (!controller.signal.aborted) setError('Search is unavailable right now. Try again, or drop a pin.'); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, 450);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, destinationsOnly, scopeKey]);
  function finish(place: PlaceDraft) { setOpen(false); setQuery(''); setChoice(null); setTrail([]); onSelect(place); }
  function select(place: PlaceDraft) {
    // Countries, states and cities ask whether to pin them or look inside; exact spots log straight away.
    if (drill && place.destinationKind) { setChoice(place); onScope?.(place); return; }
    finish(place);
  }
  function narrow(place: PlaceDraft) {
    setTrail(current => [...current.filter(step => levelRank(step) < levelRank(place)), place]);
    setChoice(null); setQuery(''); setOpen(true); onScope?.(place); input.current?.focus();
  }
  const levelRank = (place: PlaceDraft) => place.destinationKind === 'country' ? 0 : place.destinationKind === 'region' ? 1 : place.destinationKind === 'city' ? 2 : 3;
  const placeholder = destinationsOnly ? 'Search a city, state, or country…' : last ? `Search ${nextWord[last.destinationKind as Level]} in ${last.name}` : 'Search a country, state, city or cafe…';
  const showPanel = open && (choice || query.trim().length >= (scope.country ? 1 : 3) || (drill && scope.country));
  return <div className="place-search" ref={root}>
    {drill && trail.length > 0 && <div className="search-trail" aria-label="Narrowed to">{trail.map((step, i) => <span key={`${step.name}-${i}`} className="trail-chip"><button type="button" onClick={() => { setTrail(trail.slice(0, i + 1)); setChoice(null); setOpen(true); onScope?.(step); }}>{step.name}</button>{i < trail.length - 1 && <ChevronRight size={12} />}</span>)}<button type="button" className="trail-clear" aria-label="Clear narrowing" onClick={() => { setTrail([]); setChoice(null); }}><X size={12} /></button></div>}
    <div className="search-input-wrap"><Search size={18} /><input ref={input} aria-label={destinationsOnly ? 'Search starting destination' : 'Search places'} role="combobox" aria-autocomplete="list" aria-expanded={!!showPanel} aria-controls="place-suggestions" {...(highlight >= 0 ? { 'aria-activedescendant': `suggestion-${highlight}` } : {})} placeholder={placeholder} value={query} onFocus={() => setOpen(true)} onChange={e => { setQuery(e.target.value); setOpen(true); setChoice(null); }} onKeyDown={e => {
      if (e.key === 'Escape') { if (choice) setChoice(null); else setOpen(false); }
      if (e.key === 'Backspace' && !query && trail.length) setTrail(trail.slice(0, -1));
      if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHighlight(i => Math.min(i + 1, results.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight(i => Math.max(i - 1, 0)); }
      if (e.key === 'Enter') { e.preventDefault(); const result = results[highlight >= 0 ? highlight : 0]; if (result) select(result); }
    }} />{loading ? <LoaderCircle className="search-spinner" size={16} /> : query && <Button variant="ghost" size="icon" aria-label="Clear search" onClick={() => { setQuery(''); setChoice(null); }}><X /></Button>}</div>
    {showPanel && <div className="search-results">
      {choice ? <div className="search-choice" role="group" aria-label={`What to do with ${choice.name}`}>
        <p><Earth size={16} /><span><b>{choice.name}</b><small>{choice.location || levelWord[choice.destinationKind as Level]}</small></span></p>
        <Button type="button" variant="journal" onClick={() => finish(choice)}><MapPin />Pin {choice.name} as a whole {levelWord[choice.destinationKind as Level]}</Button>
        {!(offline && choice.destinationKind === 'city') && <Button type="button" variant="journalIcon" onClick={() => narrow(choice)}>Find {nextWord[choice.destinationKind as Level]} in {choice.name}<ChevronRight /></Button>}
        <button type="button" className="search-choice-back" onClick={() => setChoice(null)}>Back to results</button>
      </div> : <>
        {drill && scope.country && !query.trim() && results.length > 0 && <p className="search-hint" role="status">{scope.state ? `Towns in ${scope.state}` : `States in ${scope.country}`}, or type to search</p>}
        <div role="listbox" id="place-suggestions" aria-label="Place suggestions">{results.map((place, i) => <Button type="button" role="option" aria-selected={highlight === i} id={`suggestion-${i}`} variant="journeyItem" key={`${place.name}-${place.coordinates.join('-')}-${i}`} className={`search-result ${highlight === i ? 'selected' : ''}`} onClick={() => select(place)}>{place.destinationKind ? <Earth className="category-icon" /> : <CategoryIcon category={place.category} />}<span><b>{place.name}</b><small>{place.location}</small><small className="search-result-action">{place.destinationKind ? destinationsOnly ? 'Starting destination' : `${levelWord[place.destinationKind]} · pin or look inside →` : 'Log this place →'}</small></span></Button>)}</div>
        {loading && <p role="status">Finding {destinationsOnly ? 'destinations' : 'places'}…</p>}{error && <p role="alert">{error}</p>}
        {!loading && !error && !results.length && query.trim() && <p role="status">{destinationsOnly ? 'No destinations found. Try another city, state, or country.' : scope.country ? `Nothing found in ${last?.name}. Try another name, or drop a pin.` : 'No places found. Try the name with its city.'}</p>}
        {offline ? <p className="search-attribution">Offline search: countries, states and towns only. Drop a pin for a cafe or beach. Data: GeoNames, Natural Earth</p> : <a className="search-attribution" href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon · © OpenStreetMap contributors</a>}
      </>}
    </div>}
  </div>;
}
