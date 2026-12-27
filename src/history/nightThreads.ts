import type { Night } from './starTrail';
import { momentMoon } from './moonComparison';

// Editorial links, never quotes. Each phrase draws on the two cited
// readings. The order breaks ties only after checking the same HIP.
type Thread = [string, string, string];
const threads: Thread[] = [
  ['shizhong-boat', 'mitchell-comet', '舟中的父子，海岛上的父女'],
  ['mitchell-comet', 'caroline-comet', '两位女子，都在群星间认出一点朦胧'],
  ['caroline-comet', 'mizhou-moon', '一个哥哥远行，一个弟弟远在千里'],
  ['mizhou-moon', 'shen-qixi', '一阕词念弟，两方印相许'],
  ['shen-qixi', 'zhang-feast', '七夕案头的瓜果，闰中秋山上的饭'],
  ['zhang-feast', 'luxun-moon', '一边忙着送饭，一边惦记家里的月饼'],
  ['mizhou-moon', 'luxun-moon', '同是中秋，一人念弟，一人思乡'],
  ['mitchell-comet', 'tycho-star', '一人告诉父亲，一人问过路人'],
  ['luxun-moon', 'H033', '同在月下，一人思乡，一人寻友'],
  ['shizhong-boat', 'H033', '苏轼的两夜，一夜寻友，一夜听水'],
  ['H033', 'H054', '黄州寻友，巴勒莫寻星'],
  ['H054', 'dorothy-lake', '星表里一点微光，湖面上一道月光'],
  ['dorothy-lake', 'luxun-roof', '湖上的月光，屋顶的花火'],
  ['luxun-roof', 'brassey-hilo', '屋顶的花火，海湾上空的红云'],
  ['hubble-plate', 'brassey-hilo', '玻璃上星光明灭，火山上云朵通红'],
  ['pepys-hill', 'mitchell-comet', '一人扑了空，一人认出了彗星'],
  ['pepys-hill', 'caroline-comet', '一处寻遍不见，一处画下了微光'],
  ['pepys-hill', 'dorothy-lake', '月下绕山跑，月下沿湖走'],
  ['pepys-hill', 'H054', '半夜赶去寻彗星，元旦对着星表找星'],
  ['pepys-hill', 'duhalde-coffee', '凌晨两点前后，一人跑，一人歇'],
  ['brassey-hilo', 'shizhong-boat', '回船看红云，乘舟听水声'],
  ['brassey-hilo', 'H023', '一身花环，满树藤蔓'],
  ['shen-qixi', 'H021', '印上的心愿，名字里的祝愿'],
  ['zhang-feast', 'H032', '一处山上开席，一处山上忘归'],
  ['luxun-roof', 'H024', '跟父亲上屋顶，跟哥哥去读书'],
  ['duhalde-coffee', 'matariki-dawn', '南天之下，一杯咖啡，一座地炉'],
  ['xu-cliff', 'shizhong-boat', '月下的石壁，一处看光，一处听水'],
  ['xu-cliff', 'dorothy-lake', '云散处，月光照亮石壁和湖水'],
  ['duhalde-coffee', 'luxun-roof', '一人走到屋外，父子俩走上屋顶'],
  ['duhalde-coffee', 'tycho-star', '熟悉的夜空，都多出了一颗亮星'],
  ['duhalde-coffee', 'xu-cliff', '一个饭后看月，一个歇脚看星'],
  ['caroline-comet', 'H040', '兄妹二人，各自守着一架望远镜'],
  ['caroline-comet', 'H024', '跟着哥哥记星，跟着哥哥读书'],
  ['mizhou-moon', 'H033', '苏轼月下，一次念弟，一次寻友'],
  ['xu-cliff', 'walden', '一人涉水投宿，一人临水安家'],
  ['H055', 'hubble-plate', '望远镜里的一点光，玻璃上的一点光'],
  ['tycho-star', 'H055', '一颗星意外出现，一颗行星如约而来'],
  ['H032', 'luyou-lamp', '西山暮色尽，江上塔灯明'],
  ['luyou-lamp', 'walden', '一夜泊在江边，几年住在湖边'],
  ['H032', 'walden', '一个人不愿归去，一个人住了下来'],
  ['H032', 'H033', '一个人不愿归，一个人刚出门'],
  ['H001', 'H024', '跟哥哥入学，跟母亲学写字'],
  ['H023', 'H024', '湘乡的亥时，湘阴的寅时'],
  ['H023', 'H021', '两家添了孩子，两位长辈各有一个梦'],
  ['H021', 'H001', '一个孩子有了名字，一个孩子学写字'],
  ['H001', 'tycho-star', '地上初学的字，天上新添的星'],
  ['H040', 'H054', '巴斯的后园，巴勒莫的星表'],
  ['H054', 'H024', '一人编星表，一人随兄读书'],
  ['H023', 'H001', '枯树上的藤，母亲手里的荻草'],
  ['H023', 'walden', '一处屋后有藤，一处屋旁有湖'],
  ['luxun-moon', 'hubble-plate', '一夜写进日记，一夜留在玻璃上'],
  ['luxun-moon', 'matariki-dawn', '一边想起故乡，一边念起故人'],
  ['luxun-moon', 'mitchell-comet', '月下想起家人，屋顶下来就去找家人'],
  ['hubble-plate', 'mitchell-comet', '星图上找不到的光，底片上会变的光'],
  ['H032', 'matariki-dawn', '一处天将暗，一处天将明'],
  ['H021', 'matariki-dawn', '给孩子起名，念起故人的名字'],
  ['H032', 'shizhong-boat', '西山看暮色，绝壁下听水声'],
  ['shizhong-boat', 'walden', '小舟贴着山崖，小屋临着湖水'],
  ['shizhong-boat', 'H021', '父亲带儿子听水，祖父给孙儿取名'],
  ['H040', 'walden', '一座后园，一间临湖的小屋'],
  ['H033', 'H040', '走进中庭，走进后园'],
  ['tycho-star', 'H054', '一颗忽然亮起，一颗悄悄挪动'],
  ['H054', 'mitchell-comet', '一人编星表，一人查星图'],
  ['H040', 'H024', '一人在后园观星，一人跟哥哥入学'],
  ['H032', 'H001', '西山的暮色，绵州的寅时'],
  ['H033', 'walden', '一扇有月光的门，一面透风的墙'],
  ['H055', 'mitchell-comet', '算得出的位置，星图上找不到的微光'],
  ['H040', 'H055', '后园里的天王星，天文台里的海王星'],
  ['H040', 'tycho-star', '一人架起望远镜，一人抬起头'],
  ['H021', 'mitchell-comet', '祖父给孙儿取名，女儿把发现告诉父亲'],
  ['H021', 'tycho-star', '梦里的紫云，夜空里的新星'],
  ['H024', 'H021', '哥哥带去读书，祖父给取名字'],
  ['H001', 'shizhong-boat', '母亲与孩子写字，父亲与孩子听水'],
  ['H021', 'bingxin-letter', '祖父给孩子起名，姐姐给弟弟写信'],
  ['bingxin-letter', 'moon-goodnight', '一封信寄给弟弟，一声晚安捎给地球'],
  ['H001', 'moon-goodnight', '地上教孩子写字，月边向人间道晚安'],
  ['bingxin-letter', 'shen-qixi', '信里说起水仙，通信各用一方印'],
  ['bingxin-letter', 'mizhou-moon', '一人寄家书，一人写词，都念着弟弟'],
  ['bingxin-letter', 'luyou-lamp', '船家等来新帆，案头等花开'],
  ['luyou-lamp', 'shizhong-boat', '泊船望灯，乘舟听水'],
  ['luyou-lamp', 'moon-goodnight', '从船上看塔灯，从月边望地球'],
  ['moon-goodnight', 'luxun-roof', '屋顶的父子，绕月的三个人'],
  ['moon-goodnight', 'brassey-hilo', '夜里回船，月边道晚安'],
  ['H001', 'mitchell-comet', '母亲教儿子写字，女儿告诉父亲新发现'],
];

// Only retain edges between currently eligible records. A clipped route
// can start anywhere, including a manually edited historical observation.
const neighbors = new Map<string, Map<string, string>>();
for (const [a, b, line] of threads) {
  for (const [from, to] of [[a, b], [b, a]]) {
    if (!neighbors.has(from)) neighbors.set(from, new Map());
    neighbors.get(from)!.set(to, line);
  }
}

export function sharedReading(a: Night, b: Night) {
  return neighbors.get(a.record.originalId)?.get(b.record.originalId);
}

export function stitchNights(first: Night, ordered: Night[]) {
  const remaining = new Map(ordered.map(n => [n.record.originalId, n]));
  const nights = [first], bridges: string[] = [];
  let current = first;
  while (remaining.size) {
    const links = neighbors.get(current.record.originalId);
    let next: Night | undefined;
    if (links) for (const id of links.keys()) {
      next = remaining.get(id);
      if (next) break;
    }
    next ??= remaining.values().next().value!;
    const line = sharedReading(current, next);
    if (line) bridges.push(line);
    else {
      const a = momentMoon(current.observation).horizon.visibility === 'below';
      const b = momentMoon(next.observation).horizon.visibility === 'below';
      bridges.push(a === b ? a ? '月在地平线下，星还在天上' : '两地的月亮都在天上'
        : a ? '另一夜，月亮也在天上' : '另一夜，月在地平线下');
    }
    nights.push(next);
    remaining.delete(next.record.originalId);
    current = next;
  }
  return { nights, bridges };
}
