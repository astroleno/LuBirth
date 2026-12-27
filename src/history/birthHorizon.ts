import { createObserverState } from '../astro/celestialState';
import { observationSky } from '../astro/observationSky';
import { applyFrame, horizonCoordinates } from '../astro/referenceFrames';
import { atRecordSite } from './historyModel';
import type { Observation } from './observation';
import type { Night } from './starTrail';
import { fullMoonsBetween } from './moonInterval';
import { starPlace } from './starEcho';
import type { nightStars } from './skyConnections';

type Guide = ReturnType<typeof nightStars>[number];

// A detail to carry back from each reading. These are editorial fragments,
// separate from quotations and from the computed sky at the two sites.
const images: Record<string, string> = {
  'shizhong-boat': '石隙里的水声',
  'mitchell-comet': '星图上没有的微光',
  'caroline-comet': '卡罗琳笔下的星点',
  'mizhou-moon': '密州中秋的月亮',
  'luxun-moon': '记忆里的月饼',
  'tycho-star': '路人也看见的那颗星',
  'xu-cliff': '石壁上的清光',
  'dorothy-lake': '湖水那一头的月光',
  'luxun-roof': '屋顶上父子俩的花火',
  'duhalde-coffee': '凌晨两点的咖啡',
  'matariki-dawn': '地炉升起的热气',
  'hubble-plate': '玻璃上那颗会变的星',
  'walden': '湖边那间小屋',
  'luyou-lamp': '江上金山的塔灯',
  'bingxin-letter': '冰心案头的水仙',
  'moon-goodnight': '从月球传来的晚安',
  'shen-qixi': '七夕的两方印',
  'zhang-feast': '闰中秋的一锅饭',
  'brassey-hilo': '希洛湾的花环',
  'pepys-hill': '寻彗星路上的月光',
  H001: '母亲手里的荻草',
  H021: '祖父梦里的紫云',
  H023: '枯树上茂盛的藤',
  H024: '跟哥哥上学的往事',
  H032: '西山漫来的暮色',
  H033: '庭中如水的月光',
  H040: '后花园的望远镜',
  H054: '悄悄挪动的星点',
  H055: '柏林望远镜里的海王星',
};

function keepsake(night: Night) {
  return images[night.record.originalId] ?? night.scene.title;
}

// Geometric solar altitude, not a prediction of sky brightness, weather,
// obstruction or visibility. https://aa.usno.navy.mil/faq/RST_defs
function skyLightAt(sun: number) {
  if (sun > 1) return '白昼';
  if (sun >= -1) return '日近地平线';
  if (sun > -18) return '晨昏微光';
  return '夜里';
}

const birthNames: Record<string, string> = {
  H001: '欧阳修', H021: '文天祥', H023: '曾国藩', H024: '左宗棠',
};
function solarHour(moment: Observation) {
  const local = Date.parse(moment.utc) + Math.round(moment.observer.longitude * 240) * 1000;
  return '子丑寅卯辰巳午未申酉戌亥'[Math.floor((new Date(local).getUTCHours() + 1) / 2) % 12] + '时';
}

function sameSite(birth: Observation, other: Observation) {
  return birth.observer.latitude === other.observer.latitude && birth.observer.longitude === other.observer.longitude;
}

function personalLine(birth: Observation, night: Night, guide: Guide, star: Guide, place: string,
  sun: number, moonAltitude: number, homeMoon: number) {
  const id = night.record.originalId;
  const name = birthNames[id];
  const where = '你出生时，' + place;
  const h = star.altitudeDeg;
  if (sameSite(birth, night.observation))
    return '还是这片天空。你出生时，' + guide.name + '就在' + starPlace(guide) + '。';
  if (name && night.observation.timeSelection.origin === 'history-window-midpoint'
    && night.observation.timeBasis.kind === 'local-mean-solar') {
    const yours = solarHour(birth), theirs = solarHour(night.observation);
    return yours === theirs ? '按地方平太阳时，你和' + name + '都生在' + yours + '。'
      : '按地方平太阳时，' + name + '生在' + theirs + '，你生在' + yours + '。';
  }
  if (atRecordSite(night.record, night.observation.observer) && id === 'H033' && sun < -10 && homeMoon > 1 && moonAltitude > 1)
    return '你出生的那一刻，黄州的月亮也还在天上。';
  if (id === 'zhang-feast' && sun < -10 && moonAltitude > 1 && homeMoon > 1)
    return where + '也有月亮，仰角约 ' + Math.round(moonAltitude) + '°。';
  if (['mizhou-moon','luxun-moon','dorothy-lake','xu-cliff','zhang-feast','H033'].includes(id)
      && sun < -10 && Math.min(homeMoon, moonAltitude) > 1) {
    if (id === 'mizhou-moon')
      return where + '和你这里，也共一轮月。';
    const delta = moonAltitude - homeMoon;
    return where + '的月亮' + (Math.abs(delta) < 1 ? '和你这里几乎一样高。'
      : '比你这里' + (delta > 0 ? '高' : '低') + '约 ' + Math.round(Math.abs(delta)) + '°。');
  }
  if (['luxun-roof', 'matariki-dawn', 'walden', 'caroline-comet'].includes(id)) {
    const count = fullMoonsBetween(birth, night.observation);
    if (count > 0) return (night.observation.utc < birth.utc
      ? '从' + keepsake(night) + '到你出生' : '从你出生到' + keepsake(night))
      + '，月圆了 ' + count.toLocaleString('zh-CN') + ' 回。';
  }
  const side = starPlace(star);
  const light = sun > 1 ? '正是白昼' : sun >= -1 ? '日近地平线' : sun > -18 ? '天边有微光' : '也在夜里';
  if (Math.abs(h) < 1) return where + '的' + guide.name + '正贴近地平线。';
  if (h < 0) return where + light + '，' + guide.name + '在地平线下。';
  if (sun > -10) return where + light + '，' + guide.name + '在' + side + '。';
  const gap = guide.altitudeDeg - h;
  if (Math.abs(gap) < 1) return where + '的' + guide.name + '和你这里几乎一样高。';
  if (starPlace(guide) === side) {
    if (['shizhong-boat', 'H032','shen-qixi'].includes(id))
      return where + '的' + guide.name + '也在' + side + '，比你这里' +
        (gap > 0 ? '低' : '高') + '约 ' + Math.round(Math.abs(gap)) + '°。';
    return where + (sun <= -18 ? '也是夜晚。两地的' : '天边有微光。两地的') + guide.name + '都在' + side + '。';
  }
  return where + '的' + guide.name + '在' + side + '，你这里在' + starPlace(guide) + '。';
}

export function birthHorizon(birth: Observation, guide: Guide, night: Night) {
  const { celestial, observer } = observationSky(birth);
  // Move the observer, never the clock. Reproject the same star, including
  // its proper motion at birth. The old site's sky may be in full daylight.
  const site = night.observation.observer;
  const there = createObserverState(celestial, site);
  const eqj = applyFrame(observer.skyToEqj, guide.direction);
  const direction = applyFrame(there.eqjToSky, eqj);
  const star = { ...guide, direction, ...horizonCoordinates(direction) };
  const place = atRecordSite(night.record, site) ? night.scene.place : '所选地点';
  const sun = there.sun.altitudeDeg;
  const altitude = star.altitudeDeg;
  const line = personalLine(birth, night, guide, star, place, sun, there.moon.altitudeDeg, observer.moon.altitudeDeg);
  return { place, altitude, sun, light: skyLightAt(sun), line, image: keepsake(night),
    sameSite: sameSite(birth, night.observation),
    sharedMoon: sun < -10 && observer.moon.altitudeDeg > 1 && there.moon.altitudeDeg > 1 };
}
export type BirthHorizon = ReturnType<typeof birthHorizon>;
