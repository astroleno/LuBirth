import { CLOSE_PHASE, momentMoon } from './moonComparison';
import type { Observation } from './observation';
import type { HistoryRecord } from './historyModel';
import { historyMoonPhase, moonCycleDistance } from './historyMoonPhase';
import { historyReadings } from './historyReadings';
import { selectHistory } from './historyRelations';

// A small editorial selection for the birthday invitation. Normal history
// search and the unfiltered lunar ranking still cover the entire catalogue.
const storyIds = new Set([
  'H031', 'H032', 'H033', 'H037', 'H038', 'H040', 'H054', 'H055', 'H056', 'H057',
  'S15-08', 'S15-10', 'S15-11', 'S15-12', 'S15-15', 'N50-031', 'N50-032', 'N50-033',
  'N50-034', 'N50-039', 'N50-040', 'N50-041', 'N50-042', 'N50-047', 'N50-048',
  'N50-036', 'N50-037', 'N50-038', 'N50-043', 'N50-045', 'S15-13', 'X01-03', 'X01-04',
]);

export function withinPhaseRange(ranked: HistoryRecord[], moon: ReturnType<typeof momentMoon>) {
  return ranked.filter(record => {
    const phase = historyMoonPhase(record);
    return phase.horizon && moonCycleDistance(moon.cycleAngleDeg, phase.cycleAngleDeg) <= CLOSE_PHASE;
  });
}

export function storyMatches(records: HistoryRecord[], birth: Observation) {
  const all = selectHistory(records, { birth, similarMoonPhase: true, moonLimit: records.length });
  const ranked = withinPhaseRange(all, momentMoon(birth));
  const stories = ranked.filter(record => storyIds.has(record.originalId));
  // Keep the closest match, even if the curated invitation favors a shared
  // evening. Look beyond the first three when only a later match shares it.
  const night = (record: HistoryRecord) => historyMoonPhase(record).horizon?.moonUpAtNight;
  const shared = momentMoon(birth).horizon.moonUpAtNight &&
    (stories.find(record => historyReadings[record.id] && night(record)) ?? stories.find(night) ?? ranked.find(night));
  const chosen = new Set([...(shared ? [shared] : []), ...ranked.slice(0, 1), ...stories]);
  // If only one or two invitations fit, leave the broader archive to the
  // explicit “all” action rather than filling a birthday with distant matches.
  const picks = new Set([...chosen].slice(0, 3));
  const rest = ranked.filter(record => picks.has(record) && record !== shared);
  return shared ? [shared, ...rest] : rest;
}

export function personalPhase(birth: Observation) {
  const { horizon, altitude, azimuth, ...appearance } = momentMoon(birth);
  return appearance;
}
