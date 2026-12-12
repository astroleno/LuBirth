import { resolveCivilTime } from '../history/ianaTime';
import { resolveObservation, type Observation } from '../history/observation';
import { gregorianToLunar, lunarToGregorian } from './lunarCalendar';

// A comparison is transient. Never persist a generated date as a birth record.
export async function lunarReunion(birth: Observation, direction: -1 | 1) {
  const lunar = gregorianToLunar(birth.civilDate);
  if (!lunar || birth.source.kind !== 'birth') return null;
  const date = lunarToGregorian({ ...lunar, year: lunar.year + direction * 60 });
  if (!date) return null;
  let basis = birth.timeBasis;
  if (basis.kind === 'iana') {
    const choices = await resolveCivilTime(date, birth.clock, basis.timeZone);
    if (choices.kind === 'gap') return null;
    if (choices.kind === 'overlap') {
      if (!basis.disambiguation) return null;
      basis = choices[basis.disambiguation];
    } else basis = choices.basis;
  }
  return resolveObservation(date, birth.clock, birth.observer, basis,
    { kind: 'example', label: direction < 0 ? '前一甲子' : '后一甲子' });
}
