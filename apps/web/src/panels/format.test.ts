import { describe, expect, it } from 'vitest';
import { formatCountdown, formatGifts, formatLocalTime } from './format.ts';

const H = 3_600_000;
const M = 60_000;

describe('formatCountdown', () => {
  it.each([
    [0, '00:00:00'],
    [999, '00:00:00'],
    [1000, '00:00:01'],
    [59 * M + 59_000, '00:59:59'],
    [2 * H + 3 * M + 4_000, '02:03:04'],
    [23 * H + 59 * M + 59_999, '23:59:59'],
  ])('formats %i ms as %s', (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });

  it.each([
    [24 * H, '1d 00:00:00'],
    [24 * H - 1000, '23:59:59'],
    [22 * 24 * H + 22 * H, '22d 22:00:00'],
    [3 * 24 * H + 4 * H + 5 * M + 6_000, '3d 04:05:06'],
  ])('shows days for countdowns of a day or more: %i ms as %s', (ms, text) => {
    expect(formatCountdown(ms)).toBe(text);
  });

  it('handles countdowns of more than 300 days (e.g. on 1 January)', () => {
    const fromNewYear = Date.parse('2026-12-24T10:00:00Z') - Date.parse('2026-01-01T00:00:00Z');
    expect(formatCountdown(fromNewYear)).toBe('357d 10:00:00');
  });

  it('never shows a negative countdown', () => {
    expect(formatCountdown(-5_000)).toBe('00:00:00');
    expect(formatCountdown(Number.NaN)).toBe('00:00:00');
  });
});

describe('formatGifts', () => {
  it('uses locale thousands separators', () => {
    expect(formatGifts(166_080_585, 'en-US')).toBe('166,080,585');
    expect(formatGifts(166_080_585, 'de-DE')).toBe('166.080.585');
    expect(formatGifts(0, 'en-US')).toBe('0');
  });
});

describe('formatLocalTime', () => {
  const instant = Date.parse('2026-12-24T22:30:00.000Z');

  it("shows a UTC instant in the visitor's time zone", () => {
    expect(formatLocalTime(instant, { timeZone: 'Europe/Prague', locale: 'en-GB' })).toBe(
      '24 Dec, 23:30',
    );
    expect(formatLocalTime(instant, { timeZone: 'Asia/Tokyo', locale: 'en-GB' })).toBe(
      '25 Dec, 07:30',
    );
    expect(formatLocalTime(instant, { timeZone: 'America/Los_Angeles', locale: 'en-GB' })).toBe(
      '24 Dec, 14:30',
    );
  });

  it("defaults to the runtime's own time zone and locale", () => {
    expect(formatLocalTime(instant)).toBe(
      new Intl.DateTimeFormat(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(instant),
    );
  });
});
