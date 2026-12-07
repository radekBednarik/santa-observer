# Quickstart: Validate Festive Enhancements

## Prerequisites

`pnpm install` at the repo root; Node per `.nvmrc`.

## Automated checks

```bash
pnpm verify                              # lint, typecheck, unit tests, audit
pnpm --filter @santa/web build
pnpm --filter @santa/web e2e             # Playwright incl. e2e/festive.spec.ts
```

## Manual scenarios (`pnpm --filter @santa/web dev`, open the preview)

1. **Gifts (US1)**: start the preview, fast-forward to mid-night. 2D: visited cities show
   coloured gift pictures, upcoming ones small dots. Switch to 3D, zoom to Europe: gift boxes
   stand on cities. Watch an arrival at normal pace: the gift pops. Restart the preview: gifts
   disappear.
2. **Sleigh (US2)**: 3D, Follow Santa, zoom in, orbit around: Santa seated in front, reins to
   the reindeer, sack with presents at the back, scrolled front, curled runners. Gifts still
   fall from the back. 2D: the flat picture matches.
3. **Lights (US3)**: the flown path is a green wire with red/green/gold/blue bulbs chasing
   towards Santa. Enable "reduce motion" in the OS: bulbs still.
4. **Interface (US4)**: festive headings, holly/candy-stripe panels, snowfall. Press the
   snowflake button: snow stops; reload: still off. Reduced motion: no snow.

Expected test hooks are listed in [contracts/ui-and-prefs.md](./contracts/ui-and-prefs.md).
