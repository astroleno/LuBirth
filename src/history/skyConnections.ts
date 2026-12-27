import { angleDegrees, applyFrame, horizonCoordinates, wrapDegrees } from '../astro/referenceFrames';
import { starDirection, type StarRow } from '../spikes/sky/skyModel';
import { apparentHorizonDisk } from '../astro/apparentHorizon';
import { momentSky } from './moonComparison';
import type { Observation } from './observation';
import guides from './guideStars.json';

const bearings = ['北','东北','东','东南','南','西南','西','西北'];
export const bearing = (az: number) => bearings[Math.round(az / 45) % 8];
const terms = '春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒 立春 雨水 惊蛰'.split(' ');

// A tiny checked subset of the rendering catalog. Never import the full star
// atlas into a birthday caption. Locations refer to the unobstructed sky.
function guidesAbove(moment: Observation) {
  const { observer, years } = momentSky(moment);
  if (observer.sun.altitudeDeg > -10) return [];
  return (guides as [string, StarRow][]).flatMap(([name, row]) => {
    const direction = applyFrame(observer.eqjToSky, starDirection(row, years, true));
    if (direction[1] < Math.sin(Math.PI / 10) || angleDegrees(direction, observer.moon.direction) < 12) return [];
    return [{ name, hip: row[1]!, direction, ...horizonCoordinates(direction) }];
  });
}
type Guide = ReturnType<typeof guidesAbove>[number];
const stars = new WeakMap<Observation, Guide[]>();
export function nightStars(moment: Observation) {
  let result = stars.get(moment);
  if (!result) { result = guidesAbove(moment); stars.set(moment, result); }
  return result;
}

export function sharedGuide(birth: Observation, other: Observation) {
  let best: { birth: Guide; other: Guide; separation: number } | undefined;
  for (const star of nightStars(birth)) {
    const then = nightStars(other).find(t => t.hip === star.hip);
    if (!then) continue;
    const separation = angleDegrees(star.direction, then.direction);
    if (!best || separation < best.separation) best = { birth: star, other: then, separation };
  }
  return best;
}

export type SkyLink = {
  kind: 'hour' | 'date' | 'season' | 'twilight' | 'sun' | 'latitude' | 'star' | 'moon';
  hip?: number; starName?: string; title: string; line: string; weight: number };
const link = (kind: SkyLink['kind'], title: string, line: string, weight: number): SkyLink => ({ kind, title, line, weight });

// Compare solar time on both sides, not a modern zone clock against a local
// historical hour. Only use attested two-hour birth windows on the other side.
function birthHour(birth: Observation, other: Observation) {
  if (other.source.recordKind !== 'birth' || other.timeSelection.origin !== 'history-window-midpoint') return;
  const ms = Date.parse(birth.utc) + Math.round(birth.observer.longitude * 240) * 1000;
  const hour = new Date(ms).getUTCHours();
  const index = Math.floor((hour + 1) / 2) % 12;
  if (index * 2 !== Number(other.clock.slice(0, 2))) return;
  const label = '子丑寅卯辰巳午未申酉戌亥'[index] + '时';
  return link('hour', '同在' + label, '按地方平太阳时，你们都生在' + label + '。', 89);
}

export function skyLinks(birth: Observation, other: Observation) {
  const a = momentSky(birth), b = momentSky(other);
  const links: SkyLink[] = [];
  const hour = birthHour(birth, other);
  if (hour) links.push(hour);
  if (birth.civilDate.slice(5) === other.civilDate.slice(5)) {
    const [, m, d] = birth.civilDate.split('-').map(Number);
    links.push(link('date', '同月同日', '换作公历，两地都是' + m + '月' + d + '日。', 94));
  }
  const term = Math.floor(a.solarLongitude / 15);
  const diff = Math.abs(wrapDegrees(a.solarLongitude - b.solarLongitude));
  if (term === Math.floor(b.solarLongitude / 15) && diff <= 5) {
    links.push(link('season', terms[term] + '之后', '两次都在' + terms[term] + '与' + terms[(term + 1) % 24] + '之间。', 78 - 3 * diff));
  }
  const sun = a.observer.sun, then = b.observer.sun;
  const gap = Math.abs(sun.altitudeDeg - then.altitudeDeg);
  const dawn = sun.direction[0] > 0;
  if (sun.altitudeDeg >= -12 && then.altitudeDeg >= -12 && Math.max(sun.altitudeDeg, then.altitudeDeg) < 0
    && apparentHorizonDisk(sun).visibility === 'below' && apparentHorizonDisk(then).visibility === 'below'
    && gap < 3 && Math.abs(sun.direction[0]) > .1 && Math.abs(then.direction[0]) > .1 && dawn === (then.direction[0] > 0)) {
    links.push(link('twilight', dawn ? '同是破晓' : '同是薄暮',
      (dawn ? '天将明' : '日已落') + '，两地太阳高度相差不到' + (Math.floor(gap) + 1) + '°。', 99 - gap));
  }
  const sunGap = angleDegrees(sun.direction, then.direction);
  if (Math.min(sun.altitudeDeg, then.altitudeDeg) >= 10 && Math.max(sun.altitudeDeg, then.altitudeDeg) <= 78
      && sun.azimuthDeg !== null && then.azimuthDeg !== null && Math.abs(wrapDegrees(sun.azimuthDeg - then.azimuthDeg)) < 10
      && gap <= 3 && sunGap <= 10) {
    links.push(link('sun', '相似的日影', '把同一根竹竿立在两地，日影相仿。', 84 - sunGap));
  }
  const latitude = birth.observer.latitude, otherLat = other.observer.latitude;
  if (Math.abs(latitude - otherLat) < .5 && Math.abs(wrapDegrees(birth.observer.longitude - other.observer.longitude)) > 1) {
    links.push(link('latitude', '相近的纬度', '两地纬度相差不到半度。', 26));
  }
  // An arbitrary 20:00 placeholder cannot support an invitation to
  // share a star with a person whose time of day is unknown.
  const guide = other.timeSelection.origin !== 'event-default-20' && sharedGuide(birth, other);
  if (guide && guide.separation <= 10) {
    const s = guide.birth, t = guide.other;
    const region = s.altitudeDeg > 65 && t.altitudeDeg > 65 ? '高悬在头顶附近'
      : s.azimuthDeg !== null && t.azimuthDeg !== null && bearing(s.azimuthDeg) === bearing(t.azimuthDeg)
        ? '在' + bearing(s.azimuthDeg) + '方' : '在天上相近的位置';
    links.push({ ...link('star', '同一颗' + s.name, '两片夜空里，' + s.name + '都' + region + '。', 83 - guide.separation), hip: s.hip, starName: s.name });
  }
  if (a.moon.horizon.moonUpAtNight && b.moon.horizon.moonUpAtNight && a.moon.azimuth !== null && b.moon.azimuth !== null
    && Math.max(a.moon.altitude, b.moon.altitude) < 80 && bearing(a.moon.azimuth) === bearing(b.moon.azimuth)
    && Math.abs(a.moon.altitude - b.moon.altitude) < 8 && Math.abs(wrapDegrees(a.moon.azimuth - b.moon.azimuth)) < 16) {
    const direction = bearing(a.moon.azimuth);
    const delta = Math.abs(a.moon.altitude - b.moon.altitude);
    const difference = delta < 1 ? '不到 1' : '约 ' + Math.round(delta);
    links.push(link('moon', '月在' + direction + '方', '月亮都在' + direction + '方，仰角相差' + difference + '°。', 84));
  }
  return links.sort((x, y) => y.weight - x.weight);
}
