import { historyCatalog } from './historyCatalog';
import { historyScenes } from './historyScenes';
import { historyReadings } from './historyReadings';
import { defaultPhaseObservation, moonCycleDistance } from './historyMoonPhase';
import { CLOSE_PHASE, momentMoon } from './moonComparison';
import { skyLinks } from './skyConnections';
import type { Observation } from './observation';

// Cache the fixed sites and clocks only. Personal coordinates, the birth
// instant and their comparisons stay outside this module's long-lived table.
export const storyMoments = historyCatalog.records.flatMap(record => {
  const scene = historyScenes[record.id];
  const observation = scene && defaultPhaseObservation(record);
  return observation ? [{ record, observation, scene }] : [];
});

export function birthStories(birth: Observation) {
  const moon = momentMoon(birth);
  const matches = storyMoments.flatMap(({ record, observation, scene }) => {
    const phase = momentMoon(observation);
    const distance = moonCycleDistance(phase.cycleAngleDeg, moon.cycleAngleDeg);
    const close = distance <= CLOSE_PHASE && (phase.cycleAngleDeg < 180) === (moon.cycleAngleDeg < 180);
    const shared = moon.horizon.moonUpAtNight && phase.horizon.moonUpAtNight;
    const [link] = skyLinks(birth, observation);
    if (!close && !link) return [];
    const invitation = link?.title ?? (shared ? '相近的月色' : '相近的月相');
    const score = Math.max(link?.weight ?? 0, close ? (shared ? 98 : 57) - distance : 0)
      + (close && link ? 8 : 0) + (historyReadings[record.id] ? 13 : 0)
      + (record.time.precision !== 'date-only' ? 8 : 0);
    return [{ record, observation, scene, invitation, link, close, score }];
  }).sort((a,b) => b.score - a.score);
  // On “换一篇” let each kind of meeting appear before repeating one.
  const seen = new Set<string>();
  const first: typeof matches = [], later: typeof matches = [];
  for (const match of matches) {
    const kind = match.link?.kind ?? 'phase';
    (seen.has(kind) ? later : first).push(match);
    seen.add(kind);
  }
  return [...first, ...later];
}
export type BirthStory = ReturnType<typeof birthStories>[number];
