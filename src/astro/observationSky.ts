import type { Observation } from '../history/observation';
import { createCelestialState, createObserverState } from './celestialState';

// The UI, the story comparison and the renderer receive the same immutable
// observation. Changing a date, site or clock creates a new observation.
// Identity keys let the personal sky go when the journey is discarded.
function calculate(moment: Observation) {
  const celestial = createCelestialState(moment.utc);
  return { celestial, observer: createObserverState(celestial, moment.observer) };
}
const skies = new WeakMap<Observation, ReturnType<typeof calculate>>();

export function observationSky(moment: Observation) {
  let sky = skies.get(moment);
  if (!sky) {
    sky = calculate(moment);
    skies.set(moment, sky);
  }
  return sky;
}

// Validation creates a fresh object before storing a historical observation.
// Only carry over a computed sky if the actual UTC and both coordinates agree.
export function shareObservationSky(source: Observation, validated: Observation) {
  const sky = skies.get(source);
  if (sky && sky.celestial.utc === validated.utc
    && sky.observer.location.latitude === validated.observer.latitude
    && sky.observer.location.longitude === validated.observer.longitude) {
    skies.set(validated, sky);
  }
}
