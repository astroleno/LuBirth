import type { moonAppearance } from '../../astro/moonAppearance';

export function MoonGlyph({ phase, size = 18 }: { phase: ReturnType<typeof moonAppearance>; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 20 20">
    <circle className="journey-phase-dark" cx="10" cy="10" r="8.5" />
    <path className="journey-phase-light" d={phase.illuminatedPath} transform={`rotate(${phase.rotationDeg} 10 10)`} />
    <circle className="journey-phase-outline" cx="10" cy="10" r="8.5" />
  </svg>;
}
