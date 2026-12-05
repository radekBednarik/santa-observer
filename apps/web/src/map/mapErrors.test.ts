import { describe, expect, it, vi } from 'vitest';
import { bindMapErrorNotice, type ErrorEventMap } from './mapErrors.ts';

describe('bindMapErrorNotice', () => {
  it('notifies once however many resources fail, and unbinds', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let handler: ((e: { error?: unknown }) => void) | undefined;
    const map: ErrorEventMap = {
      on: (_type, h) => (handler = h),
      off: () => (handler = undefined),
    };
    const notify = vi.fn();
    const unbind = bindMapErrorNotice(map, notify);
    handler?.({ error: new Error('tile 404') });
    handler?.({ error: new Error('tile 404 again') });
    expect(notify).toHaveBeenCalledTimes(1);
    unbind();
    expect(handler).toBeUndefined();
    warn.mockRestore();
  });
});
