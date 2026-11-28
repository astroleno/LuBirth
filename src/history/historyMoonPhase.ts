import { getMoonPhaseAtTime } from '../scenes/simple/api/moonPhase';
import { getMoonPhaseName } from '../scenes/simple/utils/moonPhaseCalculator';
import type { HistoryRecord } from './historyModel';
import { offsetLabel, parseAbsoluteInstant } from './observation';

export function historyPhaseInstant({ date, time, place }: HistoryRecord) {
  if (place.observer && time.precision === 'point' && time.scope === 'event'
    && time.clockBasis.kind === 'fixed-offset') {
    const { offsetMinutes } = time.clockBasis;
    if (Number.isInteger(offsetMinutes) && Math.abs(offsetMinutes) <= 840) {
      const offset = offsetLabel(offsetMinutes).slice(3).replace('−', '-');
      try {
        const utc = parseAbsoluteInstant(`${date.iso}T${time.clock}${offset}`);
        if (utc) return { utc, estimated: false };
      } catch {
        // Unresolved clock conversions use the date estimate.
      }
    }
  }
  return { utc: new Date(`${date.iso}T12:00:00Z`), estimated: true };
}

const phases = new WeakMap<HistoryRecord, { label: string; illuminatedPath: string }>();

export function historyMoonPhase(record: HistoryRecord) {
  const cached = phases.get(record);
  if (cached) return cached;

  const { utc, estimated } = historyPhaseInstant(record);
  const { illumination, cycleAngleDeg } = getMoonPhaseAtTime(utc);
  const name = getMoonPhaseName(cycleAngleDeg);
  const waxing = cycleAngleDeg < 180;
  // The limb is a semicircle and the projected terminator is a semi-ellipse.
  const terminatorRadius = (8.5 * Math.abs(1 - 2 * illumination)).toFixed(3);
  const limbSweep = waxing ? 1 : 0;
  const terminatorSweep = waxing === (illumination >= 0.5) ? 1 : 0;
  const clockLabel = record.date.status === 'conditional_gregorian_interpretation'
    ? '日期按公历解释，钟点按史载换算' : '按史载钟点换算';
  const phase = {
    label: estimated ? `月相估算 · ${name}（换算日期 12:00 UTC）` : `月相 · ${name}（${clockLabel}）`,
    illuminatedPath: `M10 1.5A8.5 8.5 0 0 ${limbSweep} 10 18.5A${terminatorRadius} 8.5 0 0 ${terminatorSweep} 10 1.5Z`,
  };
  phases.set(record, phase);
  return phase;
}
