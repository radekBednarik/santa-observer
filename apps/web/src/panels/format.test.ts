import { describe, expect, it } from 'vitest';
import {
  formatAltitude,
  formatCountdown,
  formatGifts,
  formatLocalTime,
  formatSpeed,
} from './format.ts';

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

describe('formatSpeed', () => {
  it('rounds to the nearest 10 km/h with locale separators', () => {
    expect(formatSpeed(23_144, 'en-US')).toBe('23,140 km/h');
    expect(formatSpeed(23_145, 'en-US')).toBe('23,150 km/h');
    expect(formatSpeed(147_811, 'en-US')).toBe('147,810 km/h');
    expect(formatSpeed(23_144, 'de-DE')).toBe('23.140 km/h');
  });

  it('shows 0 km/h for tiny, negative zero and non-finite values', () => {
    expect(formatSpeed(4, 'en-US')).toBe('0 km/h');
    expect(formatSpeed(-0, 'en-US')).toBe('0 km/h');
    expect(formatSpeed(Number.NaN, 'en-US')).toBe('0 km/h');
  });
});

describe('formatAltitude', () => {
  it('rounds to the nearest 10 m with locale separators', () => {
    expect(formatAltitude(8_347, 'en-US')).toBe('8,350 m');
    expect(formatAltitude(10_000, 'en-US')).toBe('10,000 m');
    expect(formatAltitude(0, 'en-US')).toBe('0 m');
    expect(formatAltitude(Number.POSITIVE_INFINITY, 'en-US')).toBe('0 m');
  });
});
