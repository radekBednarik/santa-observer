import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../map/model/gifts.ts';
import { createPlaylist } from './playlist.ts';

const TRACKS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const take = (seed: number, count: number) => {
  const playlist = createPlaylist(TRACKS, mulberry32(seed));
  return Array.from({ length: count }, () => playlist.next());
};

describe('createPlaylist (specs/027 FR-004)', () => {
  it('plays every track once per round, never one twice in a row', () => {
    for (let seed = 0; seed < 50; seed++) {
      const order = take(seed, TRACKS.length * 5);
      for (let i = 0; i < order.length; i += TRACKS.length)
        expect(order.slice(i, i + TRACKS.length).sort()).toEqual([...TRACKS]);
      for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1]);
    }
  });

  it('is the same for the same seed and differs between seeds', () => {
    expect(take(7, 16)).toEqual(take(7, 16));
    expect(new Set([1, 2, 3, 4, 5].map((seed) => take(seed, 8).join(''))).size).toBeGreaterThan(1);
  });

  it('repeats a single track', () => {
    const playlist = createPlaylist(['only'], () => 0);
    expect([playlist.next(), playlist.next()]).toEqual(['only', 'only']);
  });
});
