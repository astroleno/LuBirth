import type { CelestialState, ObserverState } from './celestialState';
import { apparentHorizonDisk } from './apparentHorizon';
import { lunarShadow, LUNAR_ECLIPSE_LABELS } from './lunarShadow';
import { moonAppearance, phasePercent } from './moonAppearance';

const compass = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

export function moonBearingText(moon: ObserverState['moon']) {
  const { azimuthDeg } = moon;
  if (azimuthDeg === null) return `真实月位 · ${moon.altitudeDeg > 0 ? '天顶' : '天底 · 地平线下'}`;
  const direction = compass[Math.round(azimuthDeg / 45) % 8];
  const azimuth = Math.round(azimuthDeg) % 360;
  const { visibility, altitudeDeg } = apparentHorizonDisk(moon);
  const elevation = Math.abs(altitudeDeg) < 1 ? altitudeDeg.toFixed(1) : Math.round(altitudeDeg);
  const horizon = { above: '', partial: '部分月面露出地平线', below: '地平线下' }[visibility];
  return `真实月位 · ${direction} ${azimuth}° · 高度 ${elevation}°${horizon ? ` · ${horizon}` : ''}`;
}

/** Describe the local sky, even when the portrait Moon is composed above Earth. */
export function observationStory(celestial: CelestialState, observer: ObserverState) {
  const sun = apparentHorizonDisk(observer.sun), moon = apparentHorizonDisk(observer.moon);
  const day = sun.visibility === 'partial' ? '太阳正贴着地平线'
    : sun.visibility === 'above' ? sun.altitudeDeg < 10 ? '太阳低悬在天边' : '此地正值白昼'
    : observer.sun.altitudeDeg > -6 ? '阳光映亮了天边' : observer.sun.altitudeDeg > -18 ? '太阳在地平线下' : '此地入夜';
  const az = observer.moon.azimuthDeg;
  const direction = az === null ? '' : compass[Math.round(az / 45) % 8];
  const altitude = Math.round(moon.altitudeDeg);
  const position = moon.visibility === 'below' ? '月亮在地平线下'
    : moon.visibility === 'partial' ? `月亮的一部分露在${direction}方地平线上`
    : altitude >= 85 ? '月亮接近天顶' : `月亮在${direction}方，仰角约 ${altitude}°`;
  const shadow = lunarShadow(celestial);
  const phase = moonAppearance(celestial.cycleAngleDeg, observer, observer.phaseFraction);
  const light = shadow ? LUNAR_ECLIPSE_LABELS[shadow.kind] : '月面受光 ' + phasePercent(phase.illumination);
  return { phase, light, name: shadow ? light : phase.name, day, position, belowHorizon: moon.visibility === 'below' };
}
