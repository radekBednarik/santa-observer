// The how-to-use guide (specs/013, contracts/guide-ui.md): a step-by-step modal dialog and the
// "How to use" button that opens it again.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../app/store.ts';
import { buildGuide } from './guideContent.ts';
import { markGuideSeen } from './guideStorage.ts';
import { useGuideSituation } from './useGuideSituation.ts';

const BUTTON_TEST_ID = 'guide-open';

export function GuideButton() {
  return (
    <button
      type="button"
      className="pill-button guide-button"
      data-testid={BUTTON_TEST_ID}
      aria-label="How to use"
      onClick={() => {
        useAppStore.getState().openGuide('button');
      }}
    >
      <span className="guide-label-full">How to use</span>
      <span className="guide-label-short" aria-hidden="true">
        ?
      </span>
    </button>
  );
}

export function GuideDialog() {
  const open = useAppStore((s) => s.guideOpen);
  const { bringer, pointer, phase, preview, mapView, globe, phone, audio } = useGuideSituation();
  const pages = useMemo(
    () => buildGuide({ bringer, pointer, phase, preview, mapView, globe, phone, audio }),
    [bringer, pointer, phase, preview, mapView, globe, phone, audio],
  );
  const [wanted, setWanted] = useState(0);
  // The page list can shrink while open (a preview ends): stay on the nearest page (FR-015).
  const index = Math.min(wanted, pages.length - 1);
  const page = pages[index];
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  // Start each page at its heading, so screen readers announce it (FR-008).
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open, index]);

  if (!page) return null;
  const last = index === pages.length - 1;

  return (
    <dialog
      ref={dialog}
      className="guide-dialog"
      data-testid="guide"
      aria-labelledby={`guide-title-${page.id}`}
      onClose={() => {
        // Every way of closing ends here: ×, Done and Esc all count as seen (FR-004).
        markGuideSeen();
        const store = useAppStore.getState();
        const trigger = store.guideTrigger;
        store.closeGuide();
        setWanted(0);
        if (trigger === 'button') {
          document.querySelector<HTMLElement>(`[data-testid="${BUTTON_TEST_ID}"]`)?.focus();
        }
      }}
    >
      <button
        type="button"
        className="guide-close"
        aria-label="Close guide"
        data-testid="guide-close"
        onClick={() => dialog.current?.close()}
      >
        ×
      </button>
      <section data-testid={`guide-page-${page.id}`}>
        <h2 id={`guide-title-${page.id}`} ref={heading} tabIndex={-1}>
          {page.title}
        </h2>
        <ul>
          {page.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <div className="guide-nav">
        {index > 0 ? (
          <button
            type="button"
            className="link-button"
            data-testid="guide-back"
            onClick={() => {
              setWanted(index - 1);
            }}
          >
            Back
          </button>
        ) : (
          <span />
        )}
        <p className="guide-progress" data-testid="guide-progress">
          {index + 1} of {pages.length}
        </p>
        {last ? (
          <button
            type="button"
            className="pill-button"
            data-testid="guide-done"
            onClick={() => dialog.current?.close()}
          >
            Done
          </button>
        ) : (
          <button
            type="button"
            className="pill-button"
            data-testid="guide-next"
            onClick={() => {
              setWanted(index + 1);
            }}
          >
            Next
          </button>
        )}
      </div>
    </dialog>
  );
}
