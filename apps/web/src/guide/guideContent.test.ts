import { describe, expect, it } from 'vitest';
import { buildGuide, type GuidePage, type GuideSituation } from './guideContent.ts';

const FULL: GuideSituation = {
  bringer: 'santa',
  pointer: 'mouse',
  phase: 'live',
  preview: false,
  mapView: true,
  globe: true,
  phone: false,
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
          for (const phone of [true, false])
            for (const audio of [true, false])
              SITUATIONS.push({ bringer, pointer, phase, preview, mapView, globe, phone, audio });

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
    expect(text(guide({ audio: false }))).not.toMatch(/speaker|music|sleigh bells/i);
  });
});

describe('nothing is left out, nothing unusable shown (SC-002, FR-011, research R1)', () => {
  type Feature = [name: string, pattern: RegExp, applies: (s: GuideSituation) => boolean];
  const always = () => true;
  const map = (s: GuideSituation) => s.mapView;
  const globe = (s: GuideSituation) => s.mapView && s.globe;
  const mouse = (s: GuideSituation) => s.pointer === 'mouse';

  /** The feature inventory, each with the situations in which it is usable. */
  function features(s: GuideSituation): Feature[] {
    const name = s.bringer === 'santa' ? 'Santa' : 'Ježíšek';
    return [
      ['what the app shows', new RegExp(`Watch ${name} fly around the world`), always],
      ['text view', /shown as text/, (x) => !x.mapView],
      ['countdown', /countdown/i, (x) => x.phase === 'before'],
      ['journey details', /next stop/, (x) => x.phase === 'live'],
      ['summary', /summary/, (x) => x.phase === 'after'],
      [
        'Watch preview',
        /Watch preview/,
        (x) => !x.preview && (x.phase === 'before' || x.phase === 'after'),
      ],
      ['pan', /move the map/, map],
      ['zoom', /zoom/, map],
      ['zoom while following', /in the centre, also while you zoom/, map],
      ['map keys', /arrow keys move it and \+ \/ − zoom/, (x) => map(x) && mouse(x)],
      ['zoom out', /Shift \+ double-click/, (x) => map(x) && mouse(x)],
      ['view switch', /2D map \/ 3D globe/, map],
      ['turn and tilt', /turns and tilts/, globe],
      ['compass', /compass/, globe],
      ['stop details', /a city for its details/, map],
      ['follow', new RegExp(`Follow ${name}`), map],
      ['orbit', new RegExp(`circle around ${name}`), globe],
      ['behind', new RegExp(`Behind ${name}`), globe],
      ['landmark tiles', /monument button/, (x) => globe(x) && !x.phone],
      ['search', /My location: type your city/, always],
      ['geolocation', /Use my location/, always],
      ['arrival and distance', new RegExp(`${name} arrives.*how far`), always],
      ['marked on the map', /marked on the map/, map],
      ['clear', /Clear removes it/, always],
      ['basemap', /Night map \/ Satellite/, map],
      ['gift-bringer', /Gift-bringer: Santa or Ježíšek/, always],
      ['music', /Note button: music/, (x) => x.audio],
      ['sound', /Speaker button/, (x) => x.audio],
      ['louder when zoomed', /louder/, (x) => x.audio && x.mapView],
      ['snowfall', /snowfall/, always],
      ['notices', /× on a notice/, always],
      ['about', /About shows/, always],
      ['how to use', /How to use opens this guide again/, always],
      ['remembered', /remembered/, always],
      ['preview speeds', /1x, 60x and 600x/, (x) => x.preview],
      ['pause and restart', /Pause \/ Resume.*Restart/, (x) => x.preview],
      ['exit preview', /Exit preview/, (x) => x.preview],
    ];
  }

  it.each(SITUATIONS.map((s) => [JSON.stringify(s), s] as const))(
    'covers exactly the usable features for %s',
    (_, situation) => {
      const all = text(buildGuide(situation));
      for (const [feature, pattern, applies] of features(situation)) {
        if (applies(situation)) expect(all, `missing: ${feature}`).toMatch(pattern);
        else expect(all, `not usable here: ${feature}`).not.toMatch(pattern);
      }
    },
  );
});

describe('refreshments in the guide (specs/016)', () => {
  it('tells about the drink breaks while the journey is live', () => {
    expect(text(guide())).toContain('mug of eggnog');
    expect(text(guide({ bringer: 'jezisek' }))).toContain('mug of hot cocoa');
    expect(text(guide({ phase: 'before' }))).not.toContain('mug of');
  });
});
