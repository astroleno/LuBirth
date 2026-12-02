import { createCelestialState, createObserverState } from '../astro/celestialState';
import { getMoonPhaseName } from '../scenes/simple/utils/moonPhaseCalculator';
import type { HistoryRecord } from './historyModel';
import { defaultHistoryTimeBasis, resolveHistoryChoices } from './historyObservationPolicy';
import { historyObservation } from './observation';

function defaultPhaseObservation(record: HistoryRecord) {
  const { observer } = record.place;
  const choice = resolveHistoryChoices(record);
  if (!observer || !choice.clock) return null;
  try {
    return historyObservation(record, {
      ...choice, observer, timeBasis: defaultHistoryTimeBasis(record),
      dateAcknowledged: true, placeConfirmed: true,
    });
  } catch {
    return null;
  }
}

function computePhase(record: HistoryRecord) {
  const observation = defaultPhaseObservation(record);
  const documentedClock = observation?.timeSelection.origin === 'history-recorded-point' && observation.timeBasis.kind === 'offset';
  const celestial = createCelestialState(observation?.utc ?? `${record.date.iso}T12:00:00Z`);
  const observer = observation ? createObserverState(celestial, observation.observer) : null;
  const { cycleAngleDeg } = celestial;
  const illumination = observer?.phaseFraction ?? celestial.phaseFraction;
  const name = getMoonPhaseName(cycleAngleDeg);
  // Draw the bright limb on the right, then orient it relative to local zenith.
  const terminatorRadius = (8.5 * Math.abs(1 - 2 * illumination)).toFixed(3);
  const rotationDeg = observer?.brightLimbDefined ? observer.brightLimbAngleDeg - 90 : cycleAngleDeg < 180 ? 0 : 180;
  const clockLabel = record.date.status === 'conditional_gregorian_interpretation'
    ? '日期按公历解释，钟点按史载换算' : '按史载钟点与观测点计算';
  return {
    label: documentedClock ? `月相 · ${name}（${clockLabel}）`
      : observation ? `月相估算 · ${name}（默认演示钟点 ${observation.clock}）`
        : `月相估算 · ${name}（换算日期 12:00 UTC）`,
    estimated: !documentedClock,
    cycleAngleDeg,
    illumination,
    rotationDeg,
    illuminatedPath: `M10 1.5A8.5 8.5 0 0 1 10 18.5A${terminatorRadius} 8.5 0 0 ${illumination >= 0.5 ? 1 : 0} 10 1.5Z`,
  };
}

const phases = new WeakMap<HistoryRecord, ReturnType<typeof computePhase>>();

export function historyMoonPhase(record: HistoryRecord) {
  const cached = phases.get(record);
  if (cached) return cached;

  const phase = computePhase(record);
  phases.set(record, phase);
  return phase;
}

export function moonCycleDistance(a: number, b: number) {
  const difference = Math.abs(a - b);
  return Math.min(difference, 360 - difference);
}
