import { SearchMoonPhase } from 'astronomy-engine';
import { createCelestialState, createObserverState } from './celestialState';
import { angleDegrees, wrapDegrees } from './referenceFrames';
import { lunarShadow } from './lunarShadow';
import { observationOffsetSeconds, resolveObservation, type Observation } from '../history/observation';

const minute = 60_000;
const day = 1440 * minute;

export function forecastObservation(birth: Observation, instant: Date) {
  const offsetSeconds = observationOffsetSeconds(birth.timeBasis, birth.observer.longitude, instant);
  const basis = birth.timeBasis.kind === 'iana'
    ? { kind: 'iana' as const, timeZone: birth.timeBasis.timeZone, offsetSeconds } : birth.timeBasis;
  const local = new Date(+instant + offsetSeconds * 1000).toISOString();
  return resolveObservation(local.slice(0, 10), local.slice(11, offsetSeconds % 60 ? 19 : 16),
    birth.observer, basis, { kind: 'forecast', label: '未来的月相' }, [],
    { origin: 'lunar-forecast', ruleVersion: null, label: '按出生地推算的未来月位' });
}

/** Compare the local Moon across 18 lunations. A below-horizon birth Moon
 * provides a phase but no useful direction to aim for on a future night. */
export function findLunarForecast(birth: Observation, now: Date) {
  if (birth.source.kind !== 'birth' || Date.parse(birth.utc) >= +now) return null;
  const sky = createCelestialState(birth.utc);
  const origin = createObserverState(sky, birth.observer);
  const compareDirection = origin.moon.altitudeDeg >= 0;
  const phase = sky.cycleAngleDeg;
  let bestTime = 0, bestScore = Infinity;
  const tryTime = (time: number) => {
    if (time < +now + 60 * minute) return;
    const other = createCelestialState(new Date(time));
    const phaseDistance = Math.abs(wrapDegrees(other.cycleAngleDeg - phase));
    if (phaseDistance > 8 || (other.cycleAngleDeg < 180) !== (phase < 180)) return;
    const view = createObserverState(other, birth.observer);
    if (view.sun.altitudeDeg > -6 || view.moon.altitudeDeg < 5 || view.phaseFraction < 0.02) return;
    const position = compareDirection ? angleDegrees(origin.moon.direction, view.moon.direction)
      : Math.max(0, 25 - view.moon.altitudeDeg) * 0.15;
    const score = phaseDistance + position;
    if (score < bestScore && !lunarShadow(other)) {
      bestScore = score;
      bestTime = time;
    }
  };
  let cursor = new Date(+now - day);
  for (let cycle = 0; cycle < 18; cycle++) {
    const match = SearchMoonPhase(phase, cursor, 33);
    if (!match) break;
    const center = Math.round(+match.date / (5 * minute)) * 5 * minute;
    for (let m = -900; m <= 900; m += 30) tryTime(center + m * minute);
    cursor = new Date(center + 25 * day);
  }
  if (!bestTime) return null;
  const coarse = bestTime;
  for (let m = -30; m <= 30; m += 5) tryTime(coarse + m * minute);
  return forecastObservation(birth, new Date(bestTime));
}
