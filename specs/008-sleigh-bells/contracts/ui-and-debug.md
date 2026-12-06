# Contract: UI and Debug Surface

## Speaker button (`data-testid="sound-button"`)

- `aria-label="Sound"`, `aria-pressed` = preference.
- `title`: `"Sleigh bells on"` / `"Sleigh bells off"`.
- Hidden when Web Audio is not supported.

## About dialog

- `data-testid="about-bells"`: "Sleigh bells:" + link to the source page, author and licence, plus
  the change note. `about-carols` no longer exists.

## `window.__SANTA_AUDIO__` (read-only, e2e)

```ts
interface SantaAudioDebug {
  supported: boolean;
  unlocked: boolean;
  enabled: boolean;
  playing: boolean;
  loaded: boolean;
  mode: 'trot' | 'idle' | 'silent';
  shakes: number;
  gain: number;        // 0 while stopped
  targetGain: number;  // from camera distance
  distanceKm: number | null;
}
```

## Assets

- `GET <base>assets/sleigh-bell-<hash>.wav` - 200, fetched only after the first interaction.
- `GET <base>favicon.svg` and `<base>apple-touch-icon.png` - 200; declared in `<head>` as
  `<link rel="icon" type="image/svg+xml">` and `<link rel="apple-touch-icon">`.
- No request for any carol file.
