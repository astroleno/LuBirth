import { sameMoment } from './nightMemory';
import { dot } from '../astro/referenceFrames';
import { birthStories, storyMoments } from './birthStories';
import { nightStars, sharedGuide } from './skyConnections';
import { atRecordSite } from './historyModel';
import { stitchNights } from './nightThreads';
import { birthHorizon, type BirthHorizon } from './birthHorizon';
import { starEcho, type StarEcho } from './starEcho';
import type { Observation } from './observation';

export type Night = typeof storyMoments[number];
type Guide = ReturnType<typeof nightStars>[number];
export type StarTrail = {
  star: Guide; nights: Night[]; bridges: string[];
  echo: (night: Night) => StarEcho & { home: BirthHorizon };
};

// Index only the fixed historical skies, once, when the reader first
// follows a star. Birthplaces and hand-edited times never enter the index.
const byStar = new Map<number, { night: Night; guide: Guide }[]>();
for (const night of storyMoments.filter(n => n.record.time.precision !== 'date-only')
  .sort((a, b) => a.observation.utc.localeCompare(b.observation.utc))) {
  for (const guide of nightStars(night.observation)) {
    if (!byStar.has(guide.hip)) byStar.set(guide.hip, []);
    byStar.get(guide.hip)!.push({ night, guide });
  }
}

export function starTrail(birth: Observation, start: Observation, hip?: number, firstId?: string): StarTrail | undefined {
  // Re-enter at the saved scene, preserving neighbours in both directions.
  // Never substitute a catalogue observation for a custom site or clock.
  if (firstId && hip && start.source.kind === 'history' && start.source.recordId !== firstId) {
    const first = byStar.get(hip)?.find(n => n.night.record.id === firstId);
    if (first) {
      const route = starTrail(birth, first.night.observation, hip);
      if (route?.nights.some(n => sameMoment(n.observation, start))) return route;
    }
  }
  const atBirth = nightStars(birth);
  if (!atBirth.length || !['birth', 'history'].includes(start.source.kind)) return;
  const historical = start.source.kind === 'history';
  const seed = historical ? storyMoments.find(n => n.record.id === start.source.recordId) : undefined;
  if (historical && (!seed || seed.record.time.precision === 'date-only')) return;
  const invitation = !historical && hip !== undefined ? birthStories(birth)[0] : undefined;
  const lock = hip ?? (historical ? sharedGuide(birth, start)?.birth.hip : undefined);
  if (historical && (!lock || !nightStars(start).some(s => s.hip === lock))) return;
  let star: Guide | undefined, closest: Night | undefined, best = -Infinity;
  for (const candidate of atBirth) {
    if (lock !== undefined && candidate.hip !== lock) continue;
    const sites = byStar.get(candidate.hip);
    if (!sites || sites.length < (seed ? 1 : 2)) continue;
    for (const { night, guide } of sites) {
      if (night === seed) continue;
      // The largest dot product of two unit vectors is the smallest
      // separation. Only rank the first night, never change stars mid-route.
      const score = dot(guide.direction, candidate.direction);
      if (score > best) { best = score; star = candidate; closest = night; }
    }
  }
  if (!star || !closest) return;
  const chosen = star;
  const sites = byStar.get(star.hip)!;
  const invited = invitation?.link?.hip === star.hip
    ? sites.find(c => c.night.record.id === invitation.record.id)?.night : undefined;
  const first = seed ? { ...seed, observation: start } : invited ?? closest;
  const others = sites.map(c => c.night).filter(n => n.record.id !== first.record.id);
  const later = others.filter(n => n.observation.utc >= first.observation.utc);
  const earlier = others.filter(n => n.observation.utc < first.observation.utc).reverse();
  const order = later.length >= earlier.length ? [...later, ...earlier] : [...earlier, ...later];
  // Resolve only a visited night's personal comparison. It remains valid
  // across rereading, and is collected with this visit to the sky.
  const echoes = new Map<Night, ReturnType<StarTrail['echo']>>();
  function echo(night: Night) {
    let value = echoes.get(night);
    if (!value) {
      const target = nightStars(night.observation).find(s => s.hip === chosen.hip)!;
      const place = atRecordSite(night.record, night.observation.observer) ? night.scene.place : '自选地点的';
      value = { ...starEcho(birth, chosen, target, place), home: birthHorizon(birth, chosen, night) };
      echoes.set(night, value);
    }
    return value;
  }
  return { star, ...stitchNights(first, order), echo };
}
