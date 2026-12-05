// Display formatting for the panels. Pure; locale and time zone default to the visitor's own.
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Remaining time as hh:mm:ss, or `Xd hh:mm:ss` from one day up; floored to whole seconds and
 * never negative.
 */
export function formatCountdown(ms: number): string {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const clock = `${pad(hours)}:${pad(minutes)}:${pad(total % 60)}`;
  return days > 0 ? `${String(days)}d ${clock}` : clock;
}

export function formatGifts(count: number, locale?: string): string {
  return new Intl.NumberFormat(locale).format(count);
}

/** A UTC instant as day, month and time in the visitor's (or the given) time zone. */
export function formatLocalTime(
  utcMs: number,
  options: { timeZone?: string; locale?: string } = {},
): string {
  return new Intl.DateTimeFormat(options.locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    ...(options.timeZone ? { timeZone: options.timeZone } : {}),
  }).format(utcMs);
}
