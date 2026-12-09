# UI Contract: First-Visit Guide

Test hooks and accessible names that tests (unit and e2e) rely on.

## "How to use" button

- `<button type="button" class="pill-button guide-button" data-testid="guide-open"
  aria-label="How to use">`, placed directly after About in the My location pill row.
- Visible text: "How to use" (`.guide-label-full`); on phone-sized screens "?"
  (`.guide-label-short`).

## Guide dialog

- `<dialog class="guide-dialog" data-testid="guide" aria-labelledby="guide-title-{pageId}">`,
  opened with `showModal()`.
- Page: `<section data-testid="guide-page-{pageId}">` with
  `<h2 id="guide-title-{pageId}" tabIndex="-1">{title}</h2>` and `<ul>` of items.
- Indicator: `<p data-testid="guide-progress">{n} of {m}</p>`.
- Buttons:
  - `×` close: `<button type="button" aria-label="Close guide" data-testid="guide-close">`,
    every page; it calls the dialog's `close()`.
  - Back: `data-testid="guide-back"`, not on page 1.
  - Next: `data-testid="guide-next"`, not on the last page.
  - Done: `data-testid="guide-done"`, last page only; calls `close()`.
- Closing in any way fires `close`: stores `GUIDE_VERSION`, sets `guideOpen=false`; if opened by
  the button, focus returns to `guide-open`.

## Storage

- `localStorage['santa-observer:guide:v'] = "1"` after the first close.

## Page ids and titles

| id | Title |
| --- | --- |
| `welcome` | Welcome |
| `map` | Moving the map |
| `follow` | Following {name} |
| `location` | Your stop |
| `settings` | Settings |
| `preview` | Preview |
