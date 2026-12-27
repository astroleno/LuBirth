import { createCelestialState, createObserverState } from '../astro/celestialState';
import { moonAppearance, phasePercent } from '../astro/moonAppearance';
import { moonCycleDistance, moonHorizon } from './historyMoonPhase';
import type { Observation } from './observation';

function computeMoment(moment: Observation) {
  const sky = createCelestialState(moment.utc);
  const observer = createObserverState(sky, moment.observer);
  return {
    observer, years: sky.years, solarLongitude: sky.solarLongitude,
    moon: {
      ...moonAppearance(sky.cycleAngleDeg, observer, observer.phaseFraction),
      horizon: moonHorizon(observer),
      altitude: observer.moon.altitudeDeg, azimuth: observer.moon.azimuthDeg,
    },
  };
}

// Observations are immutable. A change of place, basis or clock gets a new key.
const moments = new WeakMap<Observation, ReturnType<typeof computeMoment>>();
export function momentSky(moment: Observation) {
  const saved = moments.get(moment);
  if (saved) return saved;
  const sky = computeMoment(moment);
  moments.set(moment, sky);
  return sky;
}

export function momentMoon(moment: Observation) {
  return momentSky(moment).moon;
}

type Moon = ReturnType<typeof momentMoon>;
export const CLOSE_PHASE = 30;
export function phaseDifference(a: Moon, b: Pick<Moon, 'cycleAngleDeg'>) {
  const degrees = moonCycleDistance(a.cycleAngleDeg, b.cycleAngleDeg);
  return degrees < 1 ? '月相进度相差不足 1°' : '月相进度相差约 ' + Math.round(degrees) + '°';
}

export function compareMoons(birth: Moon, other: Moon) {
  const a = birth.horizon, b = other.horizon;
  const horizon = a.moonUpAtNight && b.moonUpAtNight ? '两次月亮都在天上，太阳在地平线下。'
    : b.visibility === 'partial' ? '此时只有部分月面露出地平线。'
    : a.visibility === 'partial' ? '你出生时只有部分月面露出地平线。'
    : a.visibility === b.visibility ? (b.visibility === 'below' ? '两次月亮都在地平线下。' : '两次月亮都在地平线上。')
    : b.visibility === 'below' ? '你出生时月亮在天上，此时在地平线下。' : '你出生时月亮在地平线下，此时在天上。';
  const direction = (birth.cycleAngleDeg < 180) === (other.cycleAngleDeg < 180) ? '' : '，盈亏方向不同';
  return {
    light: '月面受光 · 出生时 ' + phasePercent(birth.illumination) + '，此时 ' + phasePercent(other.illumination),
    comparison: phaseDifference(birth, other) + direction + '。' + horizon,
  };
}
