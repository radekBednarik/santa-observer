import { describe, expect, it } from 'vitest';
import { buildGuide, type GuidePage, type GuideSituation } from './guideContent.ts';

const FULL: GuideSituation = {
  bringer: 'santa',
  pointer: 'mouse',
  phase: 'live',
  preview: false,
  mapView: true,
  globe: true,
  audio: true,
};

const guide = (overrides: Partial<GuideSituation> = {}) => buildGuide({ ...FULL, ...overrides });
const text = (pages: readonly GuidePage[]) =>
  pages.flatMap((p) => [p.title, ...p.items]).join('\n');
const ids = (pages: readonly GuidePage[]) => pages.map((p) => p.id);

/** Every situation the app can be in (FR-011, FR-012, FR-013). */
const SITUATIONS: GuideSituation[] = [];
for (const bringer of ['santa', 'jezisek'] as const)
  for (const pointer of ['mouse', 'touch'] as const)
    for (const phase of ['before', 'live', 'after', 'unknown'] as const)
      for (const preview of [false, true])
        for (const [mapView, globe] of [
          [true, true],
          [true, false],
          [false, false],
        ] as const)
          for (const audio of [true, false])
            SITUATIONS.push({ bringer, pointer, phase, preview, mapView, globe, audio });

describe('buildGuide shape (FR-007, FR-009, FR-014, SC-003)', () => {
  it('orders the pages welcome, map, follow, location, settings, preview', () => {
    expect(ids(guide({ preview: true }))).toEqual([
      'welcome',
      'map',
      'follow',
      'location',
      'settings',
      'preview',
    ]);
  });

  it.each(SITUATIONS.map((s) => [JSON.stringify(s), s] as const))(
    'keeps %s concise: 6 pages at most, 1 to 7 short items each',
    (_, situation) => {
      const pages = buildGuide(situation);
      expect(pages.length).toBeLessThanOrEqual(6);
      for (const page of pages) {
        expect(page.items.length).toBeGreaterThanOrEqual(1);
        expect(page.items.length).toBeLessThanOrEqual(7);
        for (const item of page.items) expect(item.length).toBeLessThanOrEqual(160);
      }
    },
  );

  it('titles the pages per contracts/guide-ui.md', () => {
    expect(guide({ preview: true }).map((p) => p.title)).toEqual([
      'Welcome',
      'Moving the map',
      'Following Santa',
      'Your stop',
      'Settings',
      'Preview',
    ]);
  });
});

describe('the gift-bringer (FR-013)', () => {
  it.each(SITUATIONS.filter((s) => s.bringer === 'jezisek').map((s) => [JSON.stringify(s), s]))(
    'names Ježíšek, never Santa outside the gift-bringer choice, for %s',
    (_, situation) => {
      const pages = buildGuide(situation);
      const outsideChoice = pages
        .flatMap((p) => [p.title, ...p.items])
        .filter((item) => !item.startsWith('Gift-bringer'));
      expect(outsideChoice.join('\n')).not.toMatch(/Santa/);
      expect(text(pages)).toMatch(/Ježíšek/);
    },
  );

  it('titles the following page after the chosen gift-bringer', () => {
    expect(guide({ bringer: 'jezisek' }).find((p) => p.id === 'follow')?.title).toBe(
      'Following Ježíšek',
    );
  });

  it('names the sound of the chosen gift-bringer', () => {
    expect(text(guide())).toMatch(/sleigh bells/i);
    expect(text(guide({ bringer: 'jezisek' }))).toMatch(/bell/i);
    expect(text(guide({ bringer: 'jezisek' }))).not.toMatch(/sleigh/i);
  });
});

describe('input wording (FR-012)', () => {
  it('uses mouse and keyboard words on a mouse device', () => {
    const all = text(guide());
    for (const word of [
      /click/i,
      /scroll/i,
      /double-click/i,
      /right-drag/i,
      /Ctrl/,
      /Shift \+ arrow keys/,
      /arrow keys/,
      /Esc/,
    ])
      expect(all).toMatch(word);
    expect(all).not.toMatch(/\btap|pinch|two fingers/i);
  });

  it('uses touch words on a touch device', () => {
    const all = text(guide({ pointer: 'touch' }));
    for (const word of [/\btap/i, /pinch/i, /two fingers/i, /double-tap/i, /one finger/i])
      expect(all).toMatch(word);
    expect(all).not.toMatch(/click|scroll|right-drag|Ctrl|arrow keys|Esc\b/i);
  });
});

describe('journey phase and preview (FR-010, FR-011)', () => {
  const welcome = (s: Partial<GuideSituation>) =>
    guide(s)
      .find((p) => p.id === 'welcome')!
      .items.join('\n');

  it('before departure: the countdown and Watch preview', () => {
    expect(welcome({ phase: 'before' })).toMatch(/countdown/i);
    expect(welcome({ phase: 'before' })).toMatch(/Watch preview/);
  });

  it('live: the journey details and nothing about the preview', () => {
    const all = text(guide({ phase: 'live' }));
    expect(welcome({ phase: 'live' })).toMatch(/next stop/i);
    expect(welcome({ phase: 'live' })).toMatch(/gifts delivered/i);
    expect(all).not.toMatch(/preview/i);
  });

  it('after the return: the summary and Watch preview', () => {
    expect(welcome({ phase: 'after' })).toMatch(/summary/i);
    expect(welcome({ phase: 'after' })).toMatch(/Watch preview/);
  });

  it('no snapshot yet: neither the phase panel nor Watch preview', () => {
    const items = welcome({ phase: 'unknown' });
    expect(items).not.toMatch(/countdown|summary|next stop|Watch preview/i);
  });

  it('a running preview: the Preview page, without Watch preview', () => {
    for (const phase of ['before', 'live', 'after', 'unknown'] as const) {
      const pages = guide({ phase, preview: true });
      const preview = pages.find((p) => p.id === 'preview')!.items.join('\n');
      for (const word of ['1x', '60x', '600x', 'Pause', 'Resume', 'Restart', 'Exit preview'])
        expect(preview).toContain(word);
      expect(preview).toMatch(/real departure/i);
      expect(text(pages)).not.toMatch(/Watch preview/);
    }
  });

  it('no Preview page outside a preview', () => {
    for (const phase of ['before', 'live', 'after', 'unknown'] as const)
      expect(ids(guide({ phase }))).not.toContain('preview');
  });
});

describe('what the device can show (FR-011)', () => {
  it('text-only view: no map, following, view or map switches, or stop clicks', () => {
    const pages = guide({ mapView: false, globe: false });
    expect(ids(pages)).toEqual(['welcome', 'location', 'settings']);
    const all = text(pages);
    expect(all).not.toMatch(/2D map|3D globe|Night map|Satellite|compass|Follow|Behind|a city for/);
    expect(all).toMatch(/as text/);
  });

  it('globe not available: no turn, tilt, compass, orbit or Behind', () => {
    const all = text(guide({ globe: false }));
    expect(all).not.toMatch(/tilt|compass|circle around|Behind/i);
    expect(all).toMatch(/only show the 2D map/);
    expect(all).toMatch(/Follow Santa/);
  });

  it('audio not supported: no sound item', () => {
    expect(text(guide({ audio: false }))).not.toMatch(/speaker|sleigh bells/i);
  });
});

describe('nothing is left out (SC-002, research R1)', () => {
  const FEATURES: [string, RegExp][] = [
    ['pan', /move the map/],
    ['zoom', /zoom/],
    ['view switch', /2D map \/ 3D globe/],
    ['turn and tilt', /turns? and tilts?/],
    ['compass', /compass/],
    ['stop details', /a city for its details/],
    ['close details', /×/],
    ['follow', /Follow Santa/],
    ['orbit', /circle around Santa/],
    ['behind', /Behind Santa/],
    ['search', /My location/],
    ['geolocation', /Use my location/],
    ['arrival and distance', /arrives.*how far/],
    ['clear', /Clear/],
    ['basemap', /Night map \/ Satellite/],
    ['gift-bringer', /Gift-bringer.*Santa.*Ježíšek/],
    ['sound', /speaker/i],
    ['snowfall', /snowfall/i],
    ['notices', /notice/i],
    ['about', /About/],
    ['how to use', /How to use/],
    ['remembered', /remembered/],
  ];

  for (const pointer of ['mouse', 'touch'] as const) {
    it.each(FEATURES)(`${pointer}: mentions %s`, (_, pattern) => {
      expect(text(guide({ pointer }))).toMatch(pattern);
    });
  }

  it('mentions the phase panels and Watch preview across the phases', () => {
    const all = ['before', 'live', 'after'].map((phase) =>
      text(guide({ phase: phase as GuideSituation['phase'] })),
    );
    expect(all.join('\n')).toMatch(/countdown[\s\S]*next stop[\s\S]*summary/i);
  });

  it('keyboard users learn the map keys', () => {
    expect(text(guide())).toMatch(/arrow keys move it/);
    expect(text(guide())).toMatch(/Shift \+ double-click/);
    expect(text(guide())).toMatch(/\+ \/ − zoom/);
  });
});
