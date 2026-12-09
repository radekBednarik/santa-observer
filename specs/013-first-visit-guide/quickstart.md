# Quickstart: First-Visit Guide

## Automated

```bash
pnpm verify                                   # lint, typecheck, unit tests (guideContent, guideStorage, Guide)
docker compose up -d --build --wait
pnpm --filter @santa/web exec playwright test guide.spec.ts
pnpm e2e                                      # whole suite: guide never blocks other specs
```

## Manual scenarios

1. **First visit**: open `http://localhost:8080/santa/` in a private window. After the globe
   appears the guide opens on "Welcome", 1 of N. Step with Next / Back; Done closes it.
2. **Remembered**: reload; the guide does not open. DevTools: `localStorage['santa-observer:guide:v']`
   is `"1"`.
3. **Esc counts**: clear the key, reload, press Esc; reload; it stays closed.
4. **Reopen**: press "How to use" next to About; page 1 opens; close; focus is on "How to use".
5. **Ježíšek**: choose Ježíšek, reopen: every name reads Ježíšek, night-blue theme.
6. **Touch**: DevTools device mode (phone); reopen: wording says tap / pinch / two fingers; the
   button shows "?".
7. **Phases**: before 24 Dec: Welcome mentions the countdown and Watch preview; start a preview and
   reopen: Preview page with speeds, Pause, Restart, Exit. Live (set clock in tests): no preview.
8. **Text-only view**: Chrome with `--disable-webgl`: guide has no map or following pages.
9. **Storage blocked**: block site data; the guide opens and closes; the app works.

See [contracts/guide-ui.md](./contracts/guide-ui.md) for test ids.
