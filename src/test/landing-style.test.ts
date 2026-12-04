import { describe, expect, it } from 'vitest';
import { DEFAULT_LANDING, landingStyleSchema, mapPromptToLanding, type BookRef } from '@/data/landing-style';

const books: BookRef[] = [
  { id: 'b1', name: 'Goa Monsoon 2025', places: [{ region: 'Goa', location: 'Goa', country: 'India', place: 'Vagator beach' }] },
  { id: 'b2', name: 'Kerala Summer', places: [{ region: 'Kerala', location: 'Kochi', country: 'India', place: 'Fort Kochi cafe' }] },
];

describe('mapPromptToLanding', () => {
  it('maps the coordinator example prompt', () => {
    const r = mapPromptToLanding('make it moody and monsoon-themed, feature my Goa trip', books);
    expect(r.style.theme).toBe('monsoon');
    expect(r.style.hero).toBe('rain');
    expect(r.style.featuredBookId).toBe('b1');
    expect(r.ignored).toBe(false);
  });
  it('matches a book by a place inside it', () => {
    expect(mapPromptToLanding('feature kochi', books).style.featuredBookId).toBe('b2');
  });
  it('takes quoted headline and tagline without letting them change the theme', () => {
    const r = mapPromptToLanding('clean modern, "Rainy days" "Every wrong turn, kept"', books);
    expect(r.style.headline).toBe('Rainy days');
    expect(r.style.tagline).toBe('Every wrong turn, kept');
    expect(r.style.font).toBe('modern');
    expect(r.style.theme).toBe('journal');
  });
  it('takes labelled headline', () => {
    expect(mapPromptToLanding('starry night, headline: Out past midnight', books).style.headline).toBe('Out past midnight');
  });
  it('lets an explicit background override the theme default', () => {
    const r = mapPromptToLanding('ocean blue but plain background', books);
    expect(r.style.theme).toBe('ocean'); expect(r.style.hero).toBe('plain');
  });
  it('reports nothing understood for gibberish and keeps the current look', () => {
    const r = mapPromptToLanding('asdf qwerty', books);
    expect(r.ignored).toBe(true); expect(r.style.theme).toBe('journal');
  });
  it('resets', () => {
    const r = mapPromptToLanding('reset to default', books, { ...DEFAULT_LANDING, theme: 'night' });
    expect(r.style).toEqual(DEFAULT_LANDING);
  });
  it('rejects values outside the fixed set', () => {
    expect(landingStyleSchema.safeParse({ theme: '</style><script>' }).success).toBe(false);
    expect(landingStyleSchema.safeParse({ headline: 'x'.repeat(61) }).success).toBe(false);
  });
});

import { landingFromPrompt } from '../../server/landing-from-prompt';
describe('landingFromPrompt (server, AI off)', () => {
  it('answers not_configured without a key', async () => {
    expect((await landingFromPrompt({ prompt: 'moody monsoon' }, {})).status).toBe(503);
  });
  it('rejects an empty prompt', async () => {
    expect((await landingFromPrompt({ prompt: '' }, {})).status).toBe(400);
  });
});
