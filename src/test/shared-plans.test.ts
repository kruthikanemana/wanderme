import { describe, expect, it } from 'vitest';
import { memories } from '@/data/journey';
import { fromRow, toRow } from '@/lib/cloud';
import { makeBook, parseBooks, setBookShared } from '@/data/books';

describe('Shared plan places', () => {
  it('gives non-uuid ids a fresh uuid and keeps uuids', () => {
    expect(toRow(memories[0]!).id).toMatch(/^[0-9a-f-]{36}$/);
    const id = crypto.randomUUID();
    expect(toRow({ ...memories[0]!, id }).id).toBe(id);
  });
  it('reads rows back, marking places a friend added', () => {
    const { id, place } = toRow(memories[0]!);
    const row = { id, plan_id: 'p', added_by: 'friend', added_by_name: 'Arjun', place, created_at: '' };
    expect(fromRow(row, 'me')?.tag).toBe('From Arjun');
    expect(fromRow(row, 'friend')?.tag).toBe(memories[0]!.tag);
    expect(fromRow({ ...row, place: { nonsense: true } }, 'me')).toBeNull();
  });
});

describe('Shared books', () => {
  it('stores and clears the shared link on a book', () => {
    const book = makeBook('Thailand', [], null, { kind: 'planning' });
    const shared = { planId: crypto.randomUUID(), token: 'abcdef123456', me: 'Kru', owner: true, members: ['Kru'] };
    const withLink = setBookShared([book], book.id, shared);
    expect(parseBooks(JSON.stringify(withLink))[0]?.shared?.token).toBe('abcdef123456');
    expect(setBookShared(withLink, book.id, undefined)[0]?.shared).toBeUndefined();
  });
});
