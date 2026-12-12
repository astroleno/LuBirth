import { findLunarForecast } from '../astro/lunarForecast';
import type { Observation } from './observation';

self.onmessage = ({ data }: MessageEvent<Observation>) => {
  self.postMessage(findLunarForecast(data, new Date()));
};
