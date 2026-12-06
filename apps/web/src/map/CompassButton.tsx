import { useEffect, useState } from 'react';

interface CompassMap {
  getBearing(): number;
  on(type: 'rotate', listener: () => void): unknown;
  off(type: 'rotate', listener: () => void): unknown;
}

/**
 * Compass on the globe (specs/005 FR-008): the needle shows where north is; activating it turns
 * the view back to north-up and the default tilt (the caller decides how).
 */
export function CompassButton({ map, onReset }: { map: CompassMap; onReset: () => void }) {
  const [bearing, setBearing] = useState(() => map.getBearing());
  useEffect(() => {
    const onRotate = () => {
      setBearing(map.getBearing());
    };
    onRotate();
    map.on('rotate', onRotate);
    return () => {
      map.off('rotate', onRotate);
    };
  }, [map]);
  return (
    <button
      type="button"
      className="compass-button"
      data-testid="compass-button"
      aria-label="Reset view to north"
      title="Reset view to north"
      onClick={onReset}
    >
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        aria-hidden="true"
        style={{ transform: `rotate(${String(-bearing)}deg)` }}
      >
        <path d="M12 2 L16 12 L12 10.5 L8 12 Z" fill="#e8584f" />
        <path d="M12 22 L8 12 L12 13.5 L16 12 Z" fill="currentColor" />
      </svg>
    </button>
  );
}
