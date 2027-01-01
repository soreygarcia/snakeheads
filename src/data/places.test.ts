import { describe, expect, it } from 'vitest';
import type { Extra, Profile } from './model';
import { placesOf } from './places';

let id = 0;
const from = (location: string | null): Profile => ({
  id: String(++id), username: `invented_${id}`, name: '', bio: '', photo: '', createdAt: null, followers: 1, following: 1, posts: 1, protected: false, fetchedAt: '', lookedUpAt: null, followersAt: null, notes: '', categories: [], starred: false, page: { state: 'none' },
  ...(location === null ? {} : { extra: { location } as Extra }),
});
const counts = (parts: boolean, lang: string, ...texts: (string | null)[]) => placesOf(texts.map(from), parts, lang).places.map((x) => `${x.name} ${x.ids.length}`);

describe('places', () => {
  it('lists them all as written, whatever the capitals or accents', () => {
    expect(counts(false, 'es', 'Bogotá, Colombia', 'bogota,  colombia', 'La Luna')).toEqual(['Bogotá, Colombia 2', 'La Luna 1']);
  });
  it('tells empty from not known yet', () => {
    const { places, blank, unknown } = placesOf([from(''), from('  '), from(null), from('Cali')], true, 'es');
    expect([places.length, blank.length, unknown.length]).toEqual([1, 2, 1]);
  });
  it('counts each place apart, and a country once however it is written', () => {
    expect(counts(true, 'es', 'Bogotá, Colombia', 'Medellín - Colombia 🇨🇴', '🇨🇴', 'COLOMBIA')).toEqual(['Colombia 4', 'Bogotá 1', 'Medellín 1']);
    expect(counts(true, 'es', 'São Paulo, Brazil', 'Brasil', '🇧🇷')).toEqual(['Brasil 3', 'São Paulo 1']);
    expect(counts(true, 'en', 'USA', 'Estados Unidos', 'Miami, U.S.A.', 'EE.UU.')).toEqual(['United States 4', 'Miami 1']);
  });
  it('keeps what is only an emoji, and does not break words', () => {
    expect(counts(true, 'es', '🌍', 'Baden-Baden', 'in')).toEqual(['🌍 1', 'Baden-Baden 1', 'in 1'].sort((a, b) => a.localeCompare(b)));
  });
});
