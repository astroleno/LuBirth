import type { ObserverState } from './celestialState';

const PHASES = ['新月', '蛾眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'];

export function getMoonPhaseName(angle: number) {
  return angle >= 0 && angle < 360 ? PHASES[Math.round(angle / 45) % 8] : '未知';
}

export function moonAppearance(cycleAngleDeg: number, observer: ObserverState | null, illumination: number) {
  const radius = (8.5 * Math.abs(1 - 2 * illumination)).toFixed(3);
  const rotationDeg = observer?.brightLimbDefined ? observer.brightLimbAngleDeg - 90 : cycleAngleDeg < 180 ? 0 : 180;
  return {
    name: getMoonPhaseName(cycleAngleDeg), cycleAngleDeg, illumination, rotationDeg,
    illuminatedPath: `M10 1.5A8.5 8.5 0 0 1 10 18.5A${radius} 8.5 0 0 ${illumination >= 0.5 ? 1 : 0} 10 1.5Z`,
  };
}

export function phasePercent(fraction: number) {
  if (fraction > 0 && fraction < .005) return '不足 1%';
  if (fraction < 1 && fraction >= .995) return '近 100%';
  return Math.round(fraction * 100) + '%';
}
