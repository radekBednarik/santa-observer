import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASSET_CREDITS, MODEL_BUDGET_BYTES } from './credits.ts';

const assetsDir = join(import.meta.dirname, 'assets');
const glbFiles = readdirSync(assetsDir).filter((name) => name.endsWith('.glb'));

describe('3D model assets (FR-013, FR-014, SC-004, SC-007)', () => {
  it('ships only the reindeer: the sleigh and Santa are built by the app (specs/011 FR-016)', () => {
    expect(glbFiles.sort()).toEqual(['reindeer.glb']);
  });

  it('credits every model file exactly once, and no file that does not exist', () => {
    const credited = ASSET_CREDITS.map((c) => c.file).filter((file) => file !== '-');
    expect([...credited].sort()).toEqual([...glbFiles].sort());
  });

  it('uses only CC0 or project-made pieces, with https sources', () => {
    for (const credit of ASSET_CREDITS) {
      expect(['CC0 1.0', 'Project-made']).toContain(credit.licence);
      expect(credit.title).not.toBe('');
      expect(credit.author).not.toBe('');
      if (credit.licence === 'CC0 1.0') expect(credit.sourceUrl).toMatch(/^https:\/\//);
    }
  });

  it('lists every model file in CREDITS.md', () => {
    const markdown = readFileSync(join(assetsDir, 'CREDITS.md'), 'utf8');
    for (const file of glbFiles) expect(markdown).toContain(`\`${file}\``);
  });

  it('keeps all model files together within 1 MB', () => {
    const total = glbFiles.reduce((sum, file) => sum + statSync(join(assetsDir, file)).size, 0);
    expect(MODEL_BUDGET_BYTES).toBe(1_048_576);
    expect(total).toBeLessThanOrEqual(MODEL_BUDGET_BYTES);
  });
});
