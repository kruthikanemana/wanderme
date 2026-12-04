import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indexRows, searchGazetteer, type GazetteerRow } from '@/data/gazetteer';

const index = indexRows(JSON.parse(readFileSync('public/gazetteer.json', 'utf8')) as GazetteerRow[]);
const top = (q: string) => searchGazetteer(index, q)[0];

describe('Offline place search', () => {
  it('finds hill towns without needing the accent', () => {
    expect(top('manali')).toMatchObject({ name: 'Manāli', region: 'Himachal Pradesh', country: 'India' });
  });
  it('finds beach villages with their state as the region', () => {
    expect(top('morjim')).toMatchObject({ region: 'Goa', country: 'India' });
  });
  it('ranks the state above towns for a state name', () => {
    expect(top('goa')).toMatchObject({ name: 'Goa', destinationKind: 'region' });
  });
  it('ranks countries first for a country name', () => {
    expect(top('thailand')).toMatchObject({ name: 'Thailand', destinationKind: 'country' });
  });
  it('narrows by state or country after the first word', () => {
    expect(top('manali tamil')).toMatchObject({ region: 'Tamil Nadu' });
  });
  it('finds big cities outside Asia', () => {
    expect(top('paris')).toMatchObject({ name: 'Paris', country: 'France' });
  });
});
