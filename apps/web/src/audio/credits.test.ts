import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAROL_BUDGET_BYTES, CAROL_CREDITS } from './credits.ts';

const assetsDir = join(import.meta.dirname, 'assets');
const audioFiles = readdirSync(assetsDir).filter((name) => name.endsWith('.mp3'));

describe('carol recordings (specs/007 FR-007)', () => {
  it('ships 2 to 4 carols', () => {
    expect(audioFiles.length).toBeGreaterThanOrEqual(2);
    expect(audioFiles.length).toBeLessThanOrEqual(4);
  });

  it('credits every audio file exactly once, and no file that does not exist', () => {
    expect(CAROL_CREDITS.map((c) => c.file).sort()).toEqual([...audioFiles].sort());
  });

  it('uses only public domain or CC0 recordings, with https sources', () => {
    for (const credit of CAROL_CREDITS) {
      expect(['Public domain', 'CC0 1.0']).toContain(credit.licence);
      expect(credit.title).not.toBe('');
      expect(credit.performer).not.toBe('');
      expect(credit.sourceUrl).toMatch(/^https:\/\//);
      expect(credit.url).not.toBe('');
    }
  });

  it('lists every audio file in CREDITS.md', () => {
    const markdown = readFileSync(join(assetsDir, 'CREDITS.md'), 'utf8');
    for (const file of audioFiles) expect(markdown).toContain(`\`${file}\``);
  });

  it('keeps all carol files together within 8 MB', () => {
    const total = audioFiles.reduce((sum, file) => sum + statSync(join(assetsDir, file)).size, 0);
    expect(total).toBeLessThanOrEqual(CAROL_BUDGET_BYTES);
  });
});
