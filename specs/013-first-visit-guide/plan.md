# Implementation Plan: First-Visit Guide

**Branch**: `013-first-visit-guide` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/013-first-visit-guide/spec.md`

## Summary

A step-by-step "How to use" guide in a native modal `<dialog>`, opened automatically once on a
first visit (per guide version) and on demand from a "How to use" button next to About.

The core idea: **the guide's content is a pure function of the visitor's situation**.
`buildGuide(situation)` in `apps/web/src/guide/guideContent.ts` takes the gift-bringer, input type,
journey phase, mode, map availability, globe availability and audio support, and returns the
ordered list of pages (heading plus short items). Pages with no items are dropped. This is the
part where omissions would hurt, so it is test-driven against the feature inventory (research R1),
one test per situation.

Around it, thin web glue:

1. **Remembered version** (`guide/guideStorage.ts`): `GUIDE_VERSION = 1` under its own key
   `santa-observer:guide:v`, separate from view preferences. Missing, unreadable or older means
   "open automatically"; storage failures are swallowed.
2. **Input type** (`guide/usePointerKind.ts`): `matchMedia('(pointer: coarse)')`, live.
3. **Store**: `guideOpen` and `guideTrigger` (`'auto' | 'button'`) with `openGuide` and
   `closeGuide` in the existing zustand store; no persistence through view preferences.
4. **UI** (`guide/Guide.tsx`): `GuideButton` (inside the My location pill row, after About) and
   `GuideDialog` (mounted once in `Main`, for both the map and the text-only view). Closing in any
   way fires the dialog's `close` event, which remembers the version and returns focus.
5. **Auto-open** in `Main`: once `webgl2Supported` is known and the guide was not seen.
6. **E2E**: a new `guideSeen` fixture option (default on) seeds the version so the existing suite
   is untouched; `guide.spec.ts` covers the first visit, reload and reopen.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node.js 26 for tooling

**Primary Dependencies**: React 19, zustand (existing); native HTML `<dialog>`; no new dependencies

**Storage**: browser `localStorage`, one new key (`santa-observer:guide:v`, value: integer as text)

**Testing**: Vitest + Testing Library (content, storage, component behaviour); Playwright on the
composed stack (first visit, reload, reopen, Ježíšek wording)

**Target Platform**: latest two Chrome, Firefox, Safari, desktop and mobile; served by Nginx on a
Raspberry Pi 5

**Project Type**: web app in a pnpm/Turborepo monorepo (`apps/web`)

**Performance Goals**: no measurable frame cost: the dialog is static DOM, content rebuilt only
when its situation inputs change (memoised)

**Constraints**: phone portrait 360 px: the pill row (My location, About, How to use) must fit;
WCAG-style modal behaviour (focus into dialog, trap, Esc, focus return)

**Scale/Scope**: 6 pages max, 7 items per page max, about 35 short strings

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle | Status | Notes |
| --- | --- | --- |
| I. Deterministic, time-driven simulation | Pass | No journey logic touched; the guide reads the existing snapshot phase. |
| II. 2D/3D parity | Pass | One guide for both views; globe-only items appear only when the globe is available; the text-only fallback gets its own subset (FR-011). |
| III. Test-first on critical paths | Pass | `buildGuide` (completeness per situation) and `guideStorage` (version rules, failures) are TDD. Dialog wiring gets focused component tests; one e2e on the composed stack. Pure CSS is not tested. |
| IV. Reuse maintained dependencies | Pass | Native `<dialog>` (focus trap, Esc, backdrop, top layer), as About already uses. No new packages. |
| V. Pi 5, container-first | Pass | Static assets only; no server change. |
| VI. Simplicity | Pass | No new service or package; one folder `apps/web/src/guide`. |

Post-design re-check (after Phase 1): unchanged, all pass. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/013-first-visit-guide/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── guide-ui.md
├── checklists/requirements.md
└── tasks.md            (from /speckit-tasks)
```

### Source Code (repository root)

```text
apps/web/src/guide/
├── guideContent.ts        # buildGuide(situation) -> GuidePage[]  (pure, TDD)
├── guideContent.test.ts
├── guideStorage.ts        # GUIDE_VERSION, shouldAutoOpenGuide, markGuideSeen (TDD)
├── guideStorage.test.ts
├── usePointerKind.ts      # 'touch' | 'mouse' from (pointer: coarse)
├── useGuideSituation.ts   # store + pointer -> GuideSituation
├── Guide.tsx              # GuideButton, GuideDialog
└── Guide.test.tsx

apps/web/src/app/store.ts          # guideOpen, guideTrigger, openGuide, closeGuide
apps/web/src/app/Main.tsx          # mount GuideDialog, auto-open effect
apps/web/src/panels/MyLocation.tsx # GuideButton after About
apps/web/src/styles/app.css        # .guide-dialog, .guide-button (compact "?" on phones)
apps/web/e2e/fixtures.ts           # guideSeen option (default true)
apps/web/e2e/guide.spec.ts         # first visit, reload, reopen, Ježíšek wording
README.md                          # one feature bullet
```

**Structure Decision**: a new `guide/` feature folder in `apps/web`, like `bringer/` and
`festive/`. The content is app-specific display text, so it stays in `apps/web`, not in
`@santa/core`.

## Complexity Tracking

None.
