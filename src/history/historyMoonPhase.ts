import { apparentHorizonDisk } from '../astro/apparentHorizon';
import { createCelestialState, createObserverState, type ObserverState } from '../astro/celestialState';
import { moonAppearance } from '../astro/moonAppearance';
import type { HistoryRecord } from './historyModel';
import { defaultHistoryTimeBasis, resolveHistoryChoices } from './historyObservationPolicy';
import { historyObservation } from './observation';

export function defaultPhaseObservation(record: HistoryRecord) {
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

export function moonHorizon(observer: ObserverState) {
  const visibility = apparentHorizonDisk(observer.moon).visibility;
  return {
    visibility,
    moonUpAtNight: visibility === 'above' && apparentHorizonDisk(observer.sun).visibility === 'below',
  };
}

function computePhase(record: HistoryRecord) {
  const observation = defaultPhaseObservation(record);
  const documentedClock = observation?.timeSelection.origin === 'history-recorded-point' && observation.timeBasis.kind === 'offset';
  const celestial = createCelestialState(observation?.utc ?? `${record.date.iso}T12:00:00Z`);
  const observer = observation ? createObserverState(celestial, observation.observer) : null;
  const { cycleAngleDeg } = celestial;
  const illumination = observer?.phaseFraction ?? celestial.phaseFraction;
  const appearance = moonAppearance(cycleAngleDeg, observer, illumination);
  const { name } = appearance;
  const clockLabel = record.date.status === 'conditional_gregorian_interpretation'
    ? '日期按公历解释，钟点按史载换算' : '按史载钟点与观测点计算';
  return {
    label: documentedClock ? `月相 · ${name}（${clockLabel}）`
      : observation ? `月相估算 · ${name}（默认演示钟点 ${observation.clock}）`
        : `月相估算 · ${name}（换算日期 12:00 UTC）`,
    estimated: !documentedClock,
    clock: observation?.clock,
    horizon: observer && moonHorizon(observer),
    ...appearance,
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
