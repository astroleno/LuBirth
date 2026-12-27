import type { Observation } from './observation';
import { momentMoon } from './moonComparison';

// Count crossings of the geocentric full phase (180°) in (earlier UTC, later UTC].
// Mean motion only unwraps the two cycle angles. The measured endpoint angles
// decide on which side of full Moon we are, even a minute before or after full.
// https://eclipse.gsfc.nasa.gov/SEhelp/moonorbit.html#synodic
export function fullMoonsBetween(a: Observation, b: Observation) {
  const [first, last] = a.utc <= b.utc ? [a, b] : [b, a];
  const meanCycles = (Date.parse(last.utc) - Date.parse(first.utc)) / (86400000 * 29.53059);
  const start = momentMoon(first).cycleAngleDeg, end = momentMoon(last).cycleAngleDeg;
  const wraps = Math.round(meanCycles - (end - start) / 360);
  return wraps + Number(end >= 180) - Number(start >= 180);
}

export function moonInterval(birth: Observation, other: Observation) {
  const count = fullMoonsBetween(birth, other);
  if (!count) return '两个时刻之间，没有经过满月。';
  const since = other.utc < birth.utc ? '从那时到你出生' : '从你出生到那时';
  return since + '，月圆了 ' + count.toLocaleString('zh-CN') + ' 回。';
}

export function localMoonLine(moment: Observation) {
  const moon = momentMoon(moment);
  if (moon.horizon.visibility === 'below') return '月在地平线下';
  if (moon.horizon.visibility === 'partial') return '月在地平线上露出一角';
  if (moon.altitude >= 85 || moon.azimuth === null) return '月近天顶';
  const direction = ['北','东北','东','东南','南','西南','西','西北'][Math.round(moon.azimuth / 45) % 8];
  return '月在' + direction + '方' + (moon.altitude < 12 ? '低处' : moon.altitude >= 55 ? '高处' : '');
}
