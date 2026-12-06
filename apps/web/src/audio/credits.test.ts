import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AUDIO_BUDGET_BYTES, BELL_CREDIT } from './credits.ts';

const assetsDir = join(import.meta.dirname, 'assets');
const audioFiles = readdirSync(assetsDir).filter((name) => /\.(wav|mp3|ogg|m4a)$/.test(name));

describe('jingle-bell recording (specs/008 FR-001, FR-002)', () => {
  it('ships exactly one audio file, the credited jingle bells, and no carol', () => {
    expect(audioFiles).toEqual([BELL_CREDIT.file]);
  });

  it('has a free licence, an https source and an author', () => {
    expect(['Public domain', 'CC0 1.0', 'Pixabay Content License']).toContain(BELL_CREDIT.licence);
    expect(BELL_CREDIT.title).not.toBe('');
    expect(BELL_CREDIT.author).not.toBe('');
    expect(BELL_CREDIT.sourceUrl).toMatch(/^https:\/\//);
    expect(BELL_CREDIT.url).not.toBe('');
  });

  it('is listed in CREDITS.md with its source', () => {
    const markdown = readFileSync(join(assetsDir, 'CREDITS.md'), 'utf8');
    expect(markdown).toContain(`\`${BELL_CREDIT.file}\``);
    expect(markdown).toContain(BELL_CREDIT.sourceUrl);
  });

  it('keeps the shipped audio under 1 MB (SC-005)', () => {
    const total = audioFiles.reduce((sum, file) => sum + statSync(join(assetsDir, file)).size, 0);
    expect(total).toBeLessThan(AUDIO_BUDGET_BYTES);
  });
});
