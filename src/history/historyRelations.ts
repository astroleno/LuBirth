import { createCelestialState } from '../astro/celestialState';
import { historyMoonPhase, moonCycleDistance } from './historyMoonPhase';
import type { HistoryRecord } from './historyModel';
import { rankSearchMatch, searchTerms } from './historySearch';
import type { Observation } from './observation';
import { civilDate } from './observation';

export { historyMatchLabel, matchedHistorySource } from './historySearch';

export type HistoryFilter = 'all' | 'birth' | 'event' | 'ready' | 'birthday' | 'season' | 'today' | 'saved';
export const EARLY_PERIODS = 'before-qing';
const earlyPeriods = new Set(['魏晋南北朝', '隋唐', '五代十国', '宋代', '元代', '明代']);
export const WORLD_PERIOD = '世界其他地区';

/** Preparation required by the record itself, before applying saved edits. */
export function historyViewingNeeds(record: HistoryRecord) {
  return { place: !record.place.observer, clock: record.kind === 'birth' && record.time.precision === 'date-only' };
}

export function monthDayDistance(a: string, b: string) {
  // Leap-year reference gives February 29 its own place; no implicit Feb 28 birthday.
  const day = (iso: string) => civilDate('2000-' + iso.slice(5)).getTime() / 86400000;
  const delta = Math.abs(day(a) - day(b));
  return Math.min(delta, 366 - delta);
}

export function selectHistory(records: HistoryRecord[], options: {
  query?: string; filter?: HistoryFilter; period?: string; birth?: Observation | null;
  favorites?: string[]; today?: string; similarMoonPhase?: boolean; moonLimit?: number;
}) {
  const terms = searchTerms(options.query || '');
  const hasTerms = terms.length > 0;
  const filter = options.filter || 'all';
  const birthDate = options.birth?.civilDate;
  if (options.similarMoonPhase && !options.birth) return [];
  const birthPhase = options.similarMoonPhase && options.birth
    ? createCelestialState(options.birth.utc).cycleAngleDeg : undefined;
  const matchesFilter = (record: HistoryRecord, distance: number) => {
    if (filter === 'birth' || filter === 'event') return record.kind === filter;
    if (filter === 'ready') {
      const needs = historyViewingNeeds(record);
      return !needs.place && !needs.clock;
    }
    if (filter === 'birthday') return !!birthDate && record.date.iso.slice(5) === birthDate.slice(5);
    if (filter === 'season') return !!birthDate && distance <= 14;
    if (filter === 'today') return !!options.today && record.date.iso.slice(5) === options.today.slice(5);
    if (filter === 'saved') return options.favorites?.includes(record.id);
    return true;
  };
  const matches: { record: HistoryRecord; distance: number; rank: number }[] = [];
  for (const record of records) {
    if (options.period === EARLY_PERIODS) {
      if (!earlyPeriods.has(record.period) || record.region !== 'china') continue;
    } else if (options.period && options.period !== 'all' && record.period !== options.period) continue;

    const rank = hasTerms ? rankSearchMatch(record, terms) : 0;
    if (rank === undefined) continue;
    const dateDistance = filter === 'season' && birthDate ? monthDayDistance(record.date.iso, birthDate) : 0;
    if (!matchesFilter(record, dateDistance)) continue;

    let distance = dateDistance;
    if (birthPhase !== undefined) {
      if (record.kind !== 'event' || historyViewingNeeds(record).place) continue;
      const { cycleAngleDeg } = historyMoonPhase(record);
      if ((cycleAngleDeg < 180) !== (birthPhase < 180)) continue;
      distance = moonCycleDistance(cycleAngleDeg, birthPhase);
    }
    matches.push({ record, distance, rank });
  }
  matches.sort((a, b) => a.distance - b.distance || b.rank - a.rank || a.record.date.iso.localeCompare(b.record.date.iso));
  return (options.similarMoonPhase ? matches.slice(0, options.moonLimit ?? 3) : matches).map(({ record }) => record);
}

export function relationLabel(record: HistoryRecord, birth: Observation | null) {
  if (!birth) return null;
  const days = monthDayDistance(record.date.iso, birth.civilDate);
  return days === 0 ? '与你同月同日 · 换算公历' : days <= 14 ? `与你的生日相距 ${days} 天 · 公历时节` : null;
}

export function localToday(date = new Date()) {
  return `${date.getFullYear().toString().padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
