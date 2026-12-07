import { useRef } from 'react';
import { BRINGERS, type Bringer } from '@santa/core';
import { useAppStore } from '../app/store.ts';
import { BRINGER_TEXT } from './bringer.ts';

/**
 * Choose who to observe: Santa or Ježíšek (specs/012 FR-001, FR-004). A radio group: one tab stop,
 * arrow keys move the choice, and the chosen option carries a check mark besides its colour.
 */
export function BringerToggle() {
  const current = useAppStore((s) => s.bringer);
  const buttons = useRef<Partial<Record<Bringer, HTMLButtonElement | null>>>({});
  const choose = (bringer: Bringer, focus: boolean) => {
    useAppStore.getState().setBringer(bringer);
    if (focus) buttons.current[bringer]?.focus();
  };
  return (
    <div
      className="view-toggle bringer-toggle"
      role="radiogroup"
      aria-label="Gift-bringer"
      data-testid="bringer-toggle"
    >
      {BRINGERS.map((bringer, index) => (
        <button
          key={bringer}
          ref={(element) => {
            buttons.current[bringer] = element;
          }}
          type="button"
          role="radio"
          aria-checked={current === bringer}
          tabIndex={current === bringer ? 0 : -1}
          data-testid={`bringer-${bringer}`}
          onClick={() => {
            choose(bringer, false);
          }}
          onKeyDown={(event) => {
            const step =
              event.key === 'ArrowRight' || event.key === 'ArrowDown'
                ? 1
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                  ? -1
                  : 0;
            if (step === 0) return;
            event.preventDefault();
            const next = BRINGERS[(index + step + BRINGERS.length) % BRINGERS.length] as Bringer;
            choose(next, true);
          }}
        >
          {BRINGER_TEXT[bringer].name}
        </button>
      ))}
    </div>
  );
}
