// Background music (specs/027): the real files, fetched and played by the browser.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';

const OVER_LAND = '2026-12-24T22:27:30.000Z';
const BEFORE_DEPARTURE = '2026-12-24T08:00:00.000Z';
const PREFERENCES_KEY = 'santa-observer:prefs:v1';

const music = (page: Page) => page.evaluate(() => window.__SANTA_AUDIO__?.music);
const status = (page: Page) => expect.poll(async () => (await music(page))?.status);

/** The MP3 files requested so far, without the jingle-bell clip. */
function musicRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (/\/assets\/(?!soft-jingle)[^/]*\.mp3$/.test(request.url())) urls.push(request.url());
  });
  return urls;
}

/** Open the app as a visitor whose saved preferences are `saved`. */
async function open(page: Page, saved: object) {
  await page.addInitScript(
    ([key, value]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem(key, value);
    },
    [
      PREFERENCES_KEY,
      JSON.stringify({ view: '2d', snow: false, autoLandmarks: false, ...saved }),
    ] as const,
  );
  await page.goto('./');
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
  await status(page).toBeDefined();
}

test('plays after the first gesture, also before departure, and on through a view switch', async ({
  page,
  setJourneyTime,
}) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const requests = musicRequests(page);
  await setJourneyTime(BEFORE_DEPARTURE);
  await open(page, { music: true });
  await status(page).toBe('idle');
  expect(requests).toEqual([]);

  await page.keyboard.press('Shift');
  await status(page).toBe('playing');
  const first = await music(page);
  expect(first).toMatchObject({ enabled: true, started: 1 });
  expect(requests).toHaveLength(1);

  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('map')).toHaveAttribute('data-view', '3d');
  expect(await music(page)).toEqual(first);
  expect(requests).toHaveLength(1);
  expect(errors.filter((text) => /Content Security|media|audio|play/i.test(text))).toEqual([]);
});

test('its button turns it off and on without touching the bells, and is remembered', async ({
  page,
  setJourneyTime,
}) => {
  const requests = musicRequests(page);
  await setJourneyTime(OVER_LAND);
  await open(page, { music: true });
  const button = page.getByTestId('music-button');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Shift');
  await status(page).toBe('playing');
  const track = (await music(page))?.track;

  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await status(page).toBe('paused');
  await expect(page.getByTestId('sound-button')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__SANTA_AUDIO__?.playing)).toBe(true);
  await button.click();
  await status(page).toBe('playing');
  expect(await music(page)).toMatchObject({ track, started: 1 });

  await button.click();
  await page.reload();
  await expect(page.getByTestId('map')).toHaveAttribute('data-journey-ready', 'true');
  await expect(page.getByTestId('music-button')).toHaveAttribute('aria-pressed', 'false');
  const before = requests.length;
  await page.keyboard.press('Shift');
  await expect.poll(() => page.evaluate(() => window.__SANTA_AUDIO__?.loaded)).toBe(true);
  expect((await music(page))?.status).toBe('idle');
  expect(requests).toHaveLength(before);
});

test('starts off for a visitor who had turned the sound off before; its button starts it', async ({
  page,
  setJourneyTime,
}) => {
  await setJourneyTime(OVER_LAND);
  await open(page, { sound: false });
  const button = page.getByTestId('music-button');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await button.click();
  await status(page).toBe('playing');
  await expect(page.getByTestId('sound-button')).toHaveAttribute('aria-pressed', 'false');
});

test('pauses with a hidden tab; a refused or interrupted play comes back with the next gesture', async ({
  page,
  setJourneyTime,
}) => {
  await page.addInitScript(() => {
    const scope = window as unknown as { played: Set<HTMLMediaElement>; refuse: boolean };
    scope.played = new Set();
    scope.refuse = false;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with its element below
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      scope.played.add(this);
      return scope.refuse
        ? Promise.reject(new DOMException('no gesture', 'NotAllowedError'))
        : play.call(this);
    };
  });
  const audible = () =>
    expect.poll(() =>
      page.evaluate(() => {
        const { played } = window as unknown as { played: Set<HTMLMediaElement> };
        return [...played].filter((element) => element.src !== '' && !element.paused).length;
      }),
    );
  const setHidden = (hidden: boolean, refuse = false) =>
    page.evaluate(
      ([state, refused]) => {
        (window as unknown as { refuse: boolean }).refuse = refused;
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => state,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      },
      [hidden ? 'hidden' : 'visible', refuse] as const,
    );

  await setJourneyTime(OVER_LAND);
  await open(page, { music: true });
  await page.keyboard.press('Shift');
  await audible().toBe(1);

  await setHidden(true);
  await status(page).toBe('paused');
  await audible().toBe(0);
  await setHidden(false);
  await audible().toBe(1);

  // Back in the tab the browser refuses to play: the next gesture brings the music back.
  await setHidden(true);
  await audible().toBe(0);
  await setHidden(false, true);
  await audible().toBe(0);
  await page.evaluate(() => {
    (window as unknown as { refuse: boolean }).refuse = false;
  });
  await page.keyboard.press('Shift');
  await audible().toBe(1);

  // The system pauses it, as for a phone call.
  await page.evaluate(() => {
    const { played } = window as unknown as { played: Set<HTMLMediaElement> };
    for (const element of played) element.pause();
  });
  await audible().toBe(0);
  await page.keyboard.press('Shift');
  await audible().toBe(1);
  expect(await music(page)).toMatchObject({ status: 'playing', started: 1 });
});
