import { describe, expect, it } from 'vitest';
import { cleanName, regionTypeOf, slug, titleCase } from './placeNames.ts';

describe('titleCase', () => {
  it('capitalises words and keeps small words lower', () => {
    expect(titleCase('PLATEAU OF TIBET')).toBe('Plateau of Tibet');
    expect(titleCase('Congo basin')).toBe('Congo Basin');
    expect(titleCase('horn of Africa')).toBe('Horn of Africa');
    expect(titleCase("Rub' al Khali")).toBe("Rub' al Khali");
    expect(titleCase('Pontic-Caspian steppe')).toBe('Pontic-Caspian Steppe');
    expect(titleCase('the gambia')).toBe('The Gambia');
  });
});

describe('cleanName', () => {
  it('applies the override table', () => {
    expect(cleanName('Caucasus Mts.')).toBe('Caucasus Mountains');
    expect(cleanName('PENÍNSULA IBÉRICA')).toBe('Iberian Peninsula');
    expect(cleanName('North Pacific Ocean')).toBe('Pacific Ocean');
    expect(cleanName('South Atlantic Ocean')).toBe('Atlantic Ocean');
    expect(cleanName('Mainland Tasmania')).toBe('Tasmania');
    expect(cleanName("People's Republic of China")).toBe('China');
    expect(cleanName('Czech Republic')).toBe('Czechia');
    expect(cleanName('Lago Titicaca')).toBe('Lake Titicaca');
  });

  it('title-cases names without an override', () => {
    expect(cleanName('Congo basin')).toBe('Congo Basin');
    expect(cleanName('Mediterranean Sea')).toBe('Mediterranean Sea');
  });
});

describe('regionTypeOf', () => {
  it('maps Natural Earth feature classes', () => {
    expect(regionTypeOf('Range/mtn')).toBe('range');
    expect(regionTypeOf('Desert')).toBe('desert');
    expect(regionTypeOf('Pen/cape')).toBe('peninsula');
    expect(regionTypeOf('Peninsula')).toBe('peninsula');
    expect(regionTypeOf('Island group')).toBe('island-group');
    expect(regionTypeOf('Island')).toBe('island');
    expect(regionTypeOf('Foothills')).toBe('other');
  });
});

describe('slug', () => {
  it('makes ascii ids', () => {
    expect(slug('Rub’ al Khali')).toBe('rub-al-khali');
    expect(slug('PENÍNSULA IBÉRICA')).toBe('peninsula-iberica');
    expect(slug('Bahía de Campeche')).toBe('bahia-de-campeche');
  });
});
