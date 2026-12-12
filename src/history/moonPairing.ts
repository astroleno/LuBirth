import { createCelestialState, createObserverState } from '../astro/celestialState';
import { moonAppearance } from '../astro/moonAppearance';
import type { Observation } from './observation';
import type { HistoryRecord } from './historyModel';
import { historyMoonPhase, moonCycleDistance, moonHorizon } from './historyMoonPhase';
import { selectHistory } from './historyRelations';

// A small editorial selection for the birthday invitation. Normal history
// search and the unfiltered lunar ranking still cover the entire catalogue.
const storyIds = new Set([
  'H031', 'H032', 'H033', 'H037', 'H038', 'H040', 'H054', 'H055', 'H056', 'H057',
  'S15-08', 'S15-10', 'S15-11', 'S15-12', 'S15-15', 'N50-031', 'N50-032', 'N50-033',
  'N50-034', 'N50-039', 'N50-040', 'N50-041', 'N50-042', 'N50-047', 'N50-048',
]);

export function storyMatches(records: HistoryRecord[], birth: Observation) {
  const candidates = records.filter(record => storyIds.has(record.originalId));
  const matches = selectHistory(candidates, { birth, filter: 'ready', similarMoonPhase: true });
  const sky = createCelestialState(birth.utc);
  if (!moonHorizon(createObserverState(sky, birth.observer)).moonUpAtNight) return matches;

  // Only the invitation can promote a shared night among the three closest phases.
  const first = matches.findIndex(record => {
    const phase = historyMoonPhase(record);
    return phase.horizon?.moonUpAtNight && moonCycleDistance(sky.cycleAngleDeg, phase.cycleAngleDeg) <= 30;
  });
  if (first > 0) matches.unshift(...matches.splice(first, 1));
  return matches;
}

export function personalPhase(birth: Observation) {
  const sky = createCelestialState(birth.utc);
  const observer = createObserverState(sky, birth.observer);
  return moonAppearance(sky.cycleAngleDeg, observer, observer.phaseFraction);
}
