// Landmark pictures (specs/020 FR-010, research R7): a mountain for natural sights and a star for
// built ones, each on a round gold badge with a dark outline so it reads on the night map and on
// satellite imagery alike. 64×64, added at pixel ratio 2.
import type { LandmarkKind } from '@santa/core';

const GOLD = '#f6c945';
const RING = '#1a0d05';

const MOUNTAIN =
  '<path d="M14 44 L27 24 L33 32 L38 26 L50 44 Z" fill="#2f5d3a" stroke="#1a0d05" stroke-width="2" stroke-linejoin="round"/>' +
  '<path d="M27 24 L31 30 L28 31 L25 28 Z M38 26 L41 30 L38 31 L36 29 Z" fill="#ffffff"/>';

const STAR =
  '<path d="M32 15 L36.5 26.5 L49 27 L39.5 35 L43 47 L32 40 L21 47 L24.5 35 L15 27 L27.5 26.5 Z" fill="#c0392b" stroke="#1a0d05" stroke-width="2" stroke-linejoin="round"/>';

export function landmarkSvg(kind: LandmarkKind): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    `<circle cx="32" cy="32" r="27" fill="${GOLD}" stroke="${RING}" stroke-width="3"/>`,
    kind === 'natural' ? MOUNTAIN : STAR,
    '</svg>',
  ].join('');
}

/** Image ids (as the landmark layer names them) and data URLs of both pictures. */
export function landmarkIconSources(): { id: string; url: string }[] {
  return (['natural', 'built'] as const).map((kind) => ({
    id: `geo-landmark-${kind}`,
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(landmarkSvg(kind))}`,
  }));
}
