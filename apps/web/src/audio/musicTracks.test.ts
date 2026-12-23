import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MUSIC_BUDGET_BYTES, MUSIC_LICENCE_URLS, MUSIC_TRACKS } from './musicTracks.ts';

const dir = join(import.meta.dirname, 'music');
const files = readdirSync(dir).filter((name) => name !== 'CREDITS.md');

describe('music tracks (specs/027 FR-001, FR-016)', () => {
  it('ships exactly the eight credited files', () => {
    expect(files.sort()).toEqual(MUSIC_TRACKS.map((track) => track.file).sort());
    expect(files).toHaveLength(8);
  });

  it.each(MUSIC_TRACKS)('credits $title in CREDITS.md too', (track) => {
    const row = readFileSync(join(dir, 'CREDITS.md'), 'utf8')
      .split('\n')
      .find((line) => line.includes(`\`${track.file}\``));
    for (const text of [
      track.title,
      track.author,
      track.sourceUrl,
      MUSIC_LICENCE_URLS[track.licence],
    ])
      expect(row).toContain(text);
    expect(track.url).not.toBe('');
  });

  it('stays under 32 MB altogether (SC-006)', () => {
    const total = files.reduce((sum, file) => sum + statSync(join(dir, file)).size, 0);
    expect(total).toBeLessThan(MUSIC_BUDGET_BYTES);
  });
});
