// The visitor's situation for the guide (specs/013 data-model.md), read live from the store, so
// the guide follows a phase change, a preview ending or the globe being refused (FR-015).
import { useAppStore } from '../app/store.ts';
import { isAudioSupported } from '../audio/bellPlayer.ts';
import { usePhoneLayout } from '../landmarks/phoneLayout.ts';
import type { GuideSituation } from './guideContent.ts';
import { usePointerKind } from './usePointerKind.ts';

const PHASE = {
  'pre-departure': 'before',
  'in-flight': 'live',
  'at-stop': 'live',
  returned: 'after',
} as const satisfies Record<string, GuideSituation['phase']>;

export function useGuideSituation(): GuideSituation {
  const bringer = useAppStore((s) => s.bringer);
  const phase = useAppStore((s) => (s.snapshot ? PHASE[s.snapshot.phase] : 'unknown'));
  const preview = useAppStore((s) => s.mode === 'preview');
  const mapView = useAppStore((s) => s.webgl2Supported === true);
  const globeSupported = useAppStore((s) => s.globeSupported);
  const pointer = usePointerKind();
  const phone = usePhoneLayout();
  return {
    bringer,
    pointer,
    phase,
    preview,
    mapView,
    globe: mapView && globeSupported,
    phone,
    audio: isAudioSupported(),
  };
}
