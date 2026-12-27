import { angleDegrees } from '../astro/referenceFrames';
import { birthStories, storyMoments } from './birthStories';
import { nightStars, sharedGuide } from './skyConnections';
import type { Observation } from './observation';

export type Night = typeof storyMoments[number];
type Guide = ReturnType<typeof nightStars>[number];
export type StarTrail = { star: Guide; nights: Night[] };

// The screen may have been entered from a hand-edited observation. Keep that
// exact clock/site for the first stop. Subsequent stops require documentary
// time evidence. The convenient default 20:00 clock cannot make a night.
const dated = storyMoments.filter(n => n.record.time.precision !== 'date-only')
  .sort((a,b) => a.observation.utc.localeCompare(b.observation.utc));

export function starTrail(birth: Observation, start: Observation, hip?: number): StarTrail | undefined {
  const atBirth = nightStars(birth);
  if (!atBirth.length || !['birth', 'history'].includes(start.source.kind)) return;
  const historical = start.source.kind === 'history';
  const seed = historical ? storyMoments.find(n => n.record.id === start.source.recordId) : undefined;
  if (historical && (!seed || seed.record.time.precision === 'date-only')) return;
  const invitation = !historical && hip !== undefined ? birthStories(birth)[0] : undefined;
  const lock = hip ?? (historical ? sharedGuide(birth, start)?.birth.hip : undefined);
  if (historical && (!lock || !nightStars(start).some(s => s.hip === lock))) return;
  let best: (StarTrail & { score: number }) | undefined;
  for (const star of atBirth) {
    if (lock !== undefined && star.hip !== lock) continue;
    const candidates = dated.flatMap(n => {
      if (seed?.record.id === n.record.id) return [];
      const guide = nightStars(n.observation).find(s => s.hip === star.hip);
      if (!guide) return [];
      return [{ night: n, distance: angleDegrees(guide.direction, star.direction) }];
    });
    if (candidates.length < (seed ? 1 : 2)) continue;
    // Prefer the closest direction for the first leap from birth. Once the
    // reader has chosen a star, never re-rank that star at a new place.
    const closest = candidates.reduce((a,b) => a.distance <= b.distance ? a : b);
    const score = -closest.distance;
    if (best && score <= best.score) continue;
    const invited = invitation?.link?.hip === star.hip
      ? candidates.find(c => c.night.record.id === invitation.record.id) : undefined;
    const first = seed ? { ...seed, observation: start } : (invited ?? closest).night;
    const others = candidates.map(c => c.night).filter(n => n !== first);
    const later = others.filter(n => n.observation.utc > first.observation.utc);
    const earlier = others.filter(n => n.observation.utc < first.observation.utc).reverse();
    // Walk forward from an old night, backward from a recent one. Each stop
    // appears only once. The next year and place are visible before moving.
    const order = later.length >= earlier.length ? [...later, ...earlier] : [...earlier, ...later];
    best = { star, nights: [first, ...order], score };
  }
  return best;
}
