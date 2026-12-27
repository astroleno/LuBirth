import { DEG, wrapDegrees } from '../astro/referenceFrames';
import { bearing, nightStars } from './skyConnections';
import { observationOffsetSeconds, type Observation } from './observation';

type Guide = ReturnType<typeof nightStars>[number];

// Horizon axes east / up / south. Solve the hour angle for the other
// night's altitude, then check the proposed minute with the actual local
// sky (including the Sun and Moon). No scan of intermediate ephemerides.
// https://aa.usno.navy.mil/faq/alt_az  https://aa.usno.navy.mil/faq/GAST
export function matchingHeight(birth: Observation, star: Guide, other: Guide) {
  const lat = birth.observer.latitude * DEG;
  const [east, up, south] = star.direction;
  const s = Math.sin(lat), c = Math.cos(lat);
  const sinDec = up * s - south * c;
  const meridian = up * c + south * s;
  const radius = Math.hypot(east, meridian) * c;
  if (radius < 1e-6 || other.hip !== star.hip) return;
  const goal = (other.direction[1] - s * sinDec) / radius;
  if (Math.abs(goal) > 1) return;
  const hour = Math.atan2(-east, meridian) / DEG;
  const target = Math.acos(goal) / DEG;
  const offsets = [target, -target].map(h => Math.round(wrapDegrees(h - hour) * 4 / 1.00273790935));
  const minutes = Math.abs(offsets[0]) < Math.abs(offsets[1]) ? offsets[0] : offsets[1];
  if (Math.abs(minutes) > 150 || Math.abs(minutes) < 3) return;
  const instant = new Date(Date.parse(birth.utc) + minutes * 60000);
  if (instant.getUTCFullYear() < 1 || instant.getUTCFullYear() > 2999) return;
  const utc = instant.toISOString();
  // Derive the civil clock from the instant, including a date boundary or
  // an offset change. This sample is never written to the journey store.
  let offset: number;
  try {
    offset = observationOffsetSeconds(birth.timeBasis, birth.observer.longitude, instant);
  } catch {
    // A saved IANA zone may be newer than this browser's time zone data.
    return;
  }
  const local = new Date(+instant + offset * 1000);
  if (local.getUTCFullYear() < 1 || local.getUTCFullYear() > 2999) return;
  const iso = local.toISOString();
  const sample = { ...birth, utc, clock: iso.slice(11, 19), civilDate: iso.slice(0, 10) };
  const match = nightStars(sample).find(s => s.hip === star.hip);
  if (!match || Math.abs(match.altitudeDeg - other.altitudeDeg) > .15) return;
  const day = sample.civilDate === birth.civilDate ? '' : minutes > 0 ? '次日' : '前一日';
  return { minutes, utc, clock: day + sample.clock.slice(0, 5), altitude: match.altitudeDeg };
}

export function starPlace(star: Guide) {
  return star.altitudeDeg > 78 || star.azimuthDeg === null ? '头顶附近' : bearing(star.azimuthDeg) + '方';
}

export function starEcho(birth: Observation, star: Guide, other: Guide, place: string) {
  const from = starPlace(star), there = starPlace(other);
  const same = from === there;
  const here = star.name + '在' + from;
  const gap = Math.abs(other.altitudeDeg - star.altitudeDeg);
  const near = gap < 1;
  const meeting = !near && matchingHeight(birth, star, other);
  if (meeting) {
    const span = Math.abs(meeting.minutes);
    const duration = '约 ' + (span < 60 ? span + ' 分钟'
      : Math.floor(span / 60) + ' 小时' + (span % 60 ? ' ' + span % 60 + ' 分' : ''));
    const after = meeting.minutes > 0;
    const when = '出生' + (after ? '后' : '前') + duration;
    return {
      line: '你' + when + '，' + star.name + '也在这个高度',
      memory: '你出生时，' + here + '。' + (after ? '再过' : '往前推') + duration + '，它和' + place + '那一夜一样高。',
      meeting,
    };
  }
  if (near) return {
    line: '你出生时，' + star.name + '也在这么高的地方',
    memory: '你出生时，' + here + '。和' + place + '那一夜相比，仰角相差不到一度。',
  };
  const where = same ? '你出生时，' + star.name + '也在' + from : star.name + '　出生时在' + from + '，这一夜在' + there;
  const motion = (g: Guide, latitude: number) => {
    const rate = g.direction[0] * Math.cos(latitude * DEG);
    return Math.abs(rate) < .045 ? '' : rate > 0 ? '升高' : '落低';
  };
  const way = motion(star, birth.observer.latitude);
  return {
    line: where,
    memory: '你出生时，' + here + (way ? '，正一点点' + way : '') + '。比起' + place + '那一夜，' +
      (star.altitudeDeg > other.altitudeDeg ? '高' : '低') + '了约 ' + Math.round(gap) + '°。',
  };
}

export type StarEcho = ReturnType<typeof starEcho>;
