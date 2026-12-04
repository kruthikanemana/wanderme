import { describe, expect, it } from 'vitest';
import { countries, memories, nextMemory } from '@/data/journey';
describe('Sample journey', () => {
  it('contains four stops across India and Thailand', () => {
    expect(countries).toEqual(['India', 'Thailand']);
    expect(memories).toHaveLength(4);
    expect(memories.filter(m => m.country === 'India').map(m => m.place)).toEqual(['Morjim Beach', 'Manali']);
    expect(memories.filter(m => m.country === 'Thailand').map(m => m.place)).toEqual(['Phuket', 'Bangkok']);
  });
  it('steps through the journey across country boundaries', () => {
    expect(nextMemory('goa').id).toBe('manali');
    expect(nextMemory('manali').id).toBe('phuket');
    expect(nextMemory('phuket').id).toBe('bangkok');
  });
  it('returns to the first memory after the last stop', () => {
    expect(nextMemory('bangkok').id).toBe('goa');
  });
});
