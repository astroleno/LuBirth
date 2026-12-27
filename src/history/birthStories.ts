import { historyCatalog } from './historyCatalog';
import { historyScenes } from './historyScenes';
import { historyReadings } from './historyReadings';
import { defaultPhaseObservation, historyMoonPhase, moonCycleDistance } from './historyMoonPhase';
import { CLOSE_PHASE, momentMoon } from './moonComparison';
import type { Observation } from './observation';

const scenes = historyCatalog.records.filter(record => historyScenes[record.id]);

// The invitation and the complete nearest-phase list serve different purposes.
// Prefer a shared night, then a passage or a recorded observation over a default
// evening. Every invitation must independently pass the same 30° and waxing test.
export function birthStories(birth: Observation) {
  const moon = momentMoon(birth);
  const matches = scenes.flatMap(record => {
    const phase = historyMoonPhase(record);
    const distance = moonCycleDistance(phase.cycleAngleDeg, moon.cycleAngleDeg);
    if (distance > CLOSE_PHASE || (phase.cycleAngleDeg < 180) !== (moon.cycleAngleDeg < 180)) return [];
    const observation = defaultPhaseObservation(record);
    if (!observation || !phase.horizon) return [];
    const shared = moon.horizon.moonUpAtNight && phase.horizon.moonUpAtNight;
    const score = (shared ? 100 : 0) + (historyReadings[record.id] ? 25 : 0)
      + (record.time.precision !== 'date-only' ? 9 : 0) - distance;
    return [{ record, observation, scene: historyScenes[record.id], score }];
  }).sort((a,b) => b.score - a.score);
  return matches;
}
export type BirthStory = ReturnType<typeof birthStories>[number];
