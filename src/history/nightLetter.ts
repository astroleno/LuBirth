import { birthHorizon } from './birthHorizon';
import { storyMoments } from './birthStories';
import type { NightMark } from './nightMemory';
import { nightStars } from './skyConnections';
import { starPlace } from './starEcho';
import { atRecordSite } from './historyModel';

// Miniatures from the cited readings. Never imply that the people in them
// looked at the guide. No birth clock, coordinates or birthplace on the card.
const traces: Record<string, [string, string]> = {
  'luyou-lamp': ['陆游', '新帆到了，夜里望见金山塔上的灯。'],
  'bingxin-letter': ['冰心与弟弟们', '案头水仙还没开，她想起弟弟们的笑声。'],
  'moon-goodnight': ['弗兰克·博尔曼', '绕月途中，他向地球道了一声晚安。'],
  'shen-qixi': ['陈芸与沈复', '七夕的两方印，一朱一白，同一句心愿。'],
  'shizhong-boat': ['苏轼与苏迈', '父子同舟，听水与石一唱一和。'],
  'mitchell-comet': ['玛丽亚·米切尔', '星图上没有的那点光，她回去告诉了父亲。'],
  'caroline-comet': ['卡罗琳·赫歇尔', '哥哥远行，她把那一点朦胧画在群星之间。'],
  'mizhou-moon': ['苏轼与子由', '中秋，兄弟相隔千里，同望一轮月的心愿。'],
  'luxun-moon': ['鲁迅', '望见圆月，想起故乡祭月的月饼。'],
  'luxun-roof': ['鲁迅与海婴', '除夕，父子俩带着花炮上了屋顶。'],
  'zhang-feast': ['张岱与友人', '第二个中秋，山上开席，寺里借来一口锅。'],
  'brassey-hilo': ['安妮·布拉西', '十来串花环，火山上空一片红云。'],
  'pepys-hill': ['皮普斯与汤姆', '凌晨上山寻彗星，迎面只有霜与月光。'],
  'dorothy-lake': ['多萝西·华兹华斯', '回家路上，月光只照亮了湖的一头。'],
  'hubble-plate': ['哈勃', '玻璃底片上，留下一颗会变亮的星。'],
  'walden': ['梭罗', '湖边的小屋，成了他的家。'],
  'tycho-star': ['第谷与过路人', '那颗新星，赶车的农人也看见了。'],
  'xu-cliff': ['徐霞客', '一弯新月，清光溢满石壁。'],
  'duhalde-coffee': ['杜阿尔德', '喝杯咖啡的工夫，天上多了一颗星。'],
  'matariki-dawn': ['惠灵顿的人们', '天亮以前，地炉的热气升向群星。'],
  H001: ['欧阳修与母亲', '后来，母亲用荻草在地上教他写字。'],
  H021: ['文天祥与祖父', '祖父梦里一片紫云，孩子有了名字。'],
  H023: ['曾国藩', '年谱里，宅后的枯树上还有茂盛的藤。'],
  H024: ['左宗棠与哥哥', '几年之后，孩子跟着哥哥入学了。'],
  H032: ['柳宗元', '暮色漫过西山，他还不愿回去。'],
  H033: ['苏轼与张怀民', '两个人还没睡。庭院里的月色清得像水。'],
  H040: ['威廉·赫歇尔', '后花园里，他用自己做的望远镜看星。'],
  H054: ['皮亚齐', '接连几个夜晚，星表里的一点光悄悄挪了位置。'],
  H055: ['伽勒与勒维耶', '一人在巴黎推算，一人在柏林望见海王星。'],
};

export function nightLetter({ birth, moment, hip }: NightMark) {
  const night = storyMoments.find(n => n.record.id === moment.source.recordId);
  if (!night || night.record.time.precision === 'date-only' || moment.civilDate !== night.observation.civilDate
    || moment.source.recordHash !== night.observation.source.recordHash) return;
  const star = nightStars(birth).find(s => s.hip === hip);
  if (!star || !nightStars(moment).some(s => s.hip === hip)) return;
  const [person, detail] = traces[night.record.originalId] ?? [night.scene.title, night.scene.line];
  const year = Number(moment.civilDate.slice(0, 4));
  const place = atRecordSite(night.record, moment.observer) ? night.scene.place : '';
  const site = place && night.record.originalId === 'moon-goodnight' ? '休斯顿接收' : place;
  const other = birthHorizon(birth, star, { ...night, observation: moment });
  // This second line describes the historic site's sky at birth, never
  // the weather on the historic date or a sighting by the author.
  let echo = '';
  if (place && !other.sameSite) {
    if (other.sharedMoon && night.record.originalId === 'H033') echo = '那一刻，黄州的月亮也还在天上。';
    else if (other.sun > 1) echo = '同一刻，' + place + '正是白昼。';
    else if (other.sun <= -10 && Math.abs(other.altitude - star.altitudeDeg) < 1)
      echo = '此刻从' + place + '望去，它也几乎一样高。';
    else if (other.altitude < -1) echo = '此刻在' + place + '，它在地平线下。';
    else if (other.sun <= -10 && other.altitude > 1) echo = '同时在' + place + '，它的仰角约 ' + Math.round(other.altitude) + '°。';
  }
  const altitude = Math.round(star.altitudeDeg);
  const direction = starPlace(star);
  return { person, detail, year, place, star: star.name, altitude, direction,
    echo, byline: [year + ' 年', site, person].filter(Boolean).join(' · '),
    sky: '你出生时，' + star.name + '在' + direction + '，仰角约 ' + altitude + '°。' };
}
export type NightLetter = NonNullable<ReturnType<typeof nightLetter>>;
