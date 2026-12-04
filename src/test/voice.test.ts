import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { categories, verdicts } from '@/data/journey';
import { indexRows, type GazetteerRow } from '@/data/gazetteer';
import { draftToMemory, localExtract, resolveSpokenDate, toDrafts, voiceCategories, voiceVerdicts } from '@/data/voice';
import { journeyFromVoice } from '../../server/journey-from-voice';

const index = indexRows(JSON.parse(readFileSync('public/gazetteer.json', 'utf8')) as GazetteerRow[]);
const today = new Date(2026, 11, 4); // 4 Dec 2026

describe('spoken dates', () => {
  it('reads relative and absolute dates', () => {
    expect(resolveSpokenDate('I went to Goa last March', today)).toEqual({ date: '2026-03-01', precision: 'month' });
    expect(resolveSpokenDate('in December', today)).toEqual({ date: '2026-12-01', precision: 'month' });
    expect(resolveSpokenDate('last December', today)).toEqual({ date: '2025-12-01', precision: 'month' });
    expect(resolveSpokenDate('on 12 March 2024', today)).toEqual({ date: '2024-03-12', precision: 'day' });
    expect(resolveSpokenDate('back in 2019', today)).toEqual({ date: '2019-01-01', precision: 'year' });
    expect(resolveSpokenDate('two weeks ago', today)).toEqual({ date: '2026-11-20', precision: 'day' });
    expect(resolveSpokenDate('yesterday', today)).toEqual({ date: '2026-12-03', precision: 'day' });
  });
  it('does not treat the verb "may" as a month', () => {
    expect(resolveSpokenDate('you may love it', today)).toBeNull();
    expect(resolveSpokenDate('in May', today)).toEqual({ date: '2026-05-01', precision: 'month' });
  });
});

describe('offline story reader', () => {
  it('turns the Goa story into one Anjuna page', () => {
    const trip = localExtract('I went to Goa last March, stayed in Anjuna, loved the beaches.', index, today);
    expect(trip.places).toHaveLength(1);
    expect(trip.places[0]).toMatchObject({ place: 'Anjuna', region: 'Goa', country: 'India', date: '2026-03-01', datePrecision: 'month', category: 'Beach', verdict: 'Must Visit' });
    expect(trip.bookName).toBe('Goa, March 2026');
  });
  it('splits a two-place story by sentence', () => {
    const trip = localExtract('Last year we did Kerala. Kochi had amazing seafood. Then Munnar for the tea hills and a trek.', index, today);
    expect(trip.places.map(p => p.place)).toEqual(['Kochi', 'Munnar']);
    expect(trip.places[0]!.category).toBe('Food');
    expect(trip.places[1]!.category).toBe('Nature');
    expect(trip.places[1]!.date).toBe('2025-01-01');
  });
  it('finds nothing in a story with no places', () => {
    expect(localExtract('It was a really nice day and I may go again.', index, today).places).toEqual([]);
  });
  it('makes valid journey book pages', () => {
    const [draft] = toDrafts(localExtract('Stayed in Anjuna in Goa in May.', index, today), index);
    const page = draftToMemory(draft!);
    expect(page).toMatchObject({ place: 'Anjuna', region: 'Goa', country: 'India', date: '2026-05-01', photo: '' });
    expect(page.coordinates[0]).toBeCloseTo(15.58, 1);
  });
});

describe('tester run 3 fixes', () => {
  it('T-018: "June 2019" is June 2019, not June 20', () => {
    expect(resolveSpokenDate('Paris in June 2019', today)).toEqual({ date: '2019-06-01', precision: 'month' });
    const trip = localExtract('Paris in June 2019, then Rome and Florence. In Rome we stayed near Trastevere.', index, today);
    expect(trip.places.map(p => [p.place, p.date])).toEqual([['Paris', '2019-06-01'], ['Rome', '2019-06-01'], ['Florence', '2019-06-01']]);
    expect(trip.bookName).toBe('Paris, June 2019');
  });
  it('T-019: each stop keeps its own date, in the trip year', () => {
    const trip = localExtract('Went to Goa on 14 Feb 2025 and then Gokarna, then Hampi on 20 February', index, today);
    expect(trip.places.map(p => [p.place, p.date])).toEqual([['Goa', '2025-02-14'], ['Gokarna', '2025-02-14'], ['Hampi', '2025-02-20']]);
  });
  it('T-020: old names like Alleppey are found and kept as said', () => {
    const trip = localExtract('Last March we flew into Cochin. Then took the houseboat in Alleppey for two nights. Then Munnar.', index, today);
    expect(trip.places.map(p => p.place)).toEqual(['Cochin', 'Alleppey', 'Munnar']);
    expect(trip.places[1]).toMatchObject({ region: 'Kerala', country: 'India' });
    expect(trip.places[1]!.story).toBe('took the houseboat in Alleppey for two nights.');
    const [, alleppey] = toDrafts(trip, index);
    expect(alleppey!.coordinates![0]).toBeCloseTo(9.49, 0);
  });
  it('T-022: a sentence about two places is split at "then"', () => {
    const trip = localExtract('Went to Goa on 14 Feb 2025 and then Gokarna, then Hampi on 20 February', index, today);
    expect(trip.places.map(p => p.story)).toEqual(['Went to Goa on 14 Feb 2025', 'Gokarna', 'Hampi on 20 February']);
  });
  it('T-023: picks up travel companions', () => {
    expect(localExtract('Last March me and Priya went to Kerala, Kochi was lovely.', index, today).travelers).toEqual(['Priya']);
    expect(localExtract('Went to Goa with Arjun and Meera.', index, today).travelers).toEqual(['Arjun', 'Meera']);
    expect(localExtract('Priya and I did Hampi in 2024.', index, today).travelers).toEqual(['Priya']);
    expect(localExtract('I went to Goa with friends.', index, today).travelers).toEqual([]);
  });
});

describe('shared schema', () => {
  it('keeps the server enums equal to the app enums', () => {
    expect([...voiceCategories]).toEqual([...categories]);
    expect([...voiceVerdicts]).toEqual([...verdicts]);
  });
});

describe('server function (prototype)', () => {
  it('rejects empty stories and reports not configured without a key', async () => {
    expect((await journeyFromVoice({ transcript: '', today: '2026-12-04' }, {})).status).toBe(400);
    const result = await journeyFromVoice({ transcript: 'I went to Goa', today: '2026-12-04' }, {});
    expect(result).toMatchObject({ status: 503, body: { code: 'not_configured' } });
  });
});
