import { lazy } from 'react';

// Startup and React share the same module and the same browser module cache.
export const loadEarthScene = () => import('./SimpleTest');
export const EarthScene = lazy(loadEarthScene);
