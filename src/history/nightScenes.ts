import type { HistoryScene } from './historyScenes';

// Retold from the records and site notes in reference/history/{night,echo,home,ink}-sources.md.
export const nightScenes: Record<string, HistoryScene> = {
  'curated:shizhong-boat': {
    title: '石钟山下的小舟', place: '湖口',
    line: '月明了。苏轼只和儿子苏迈坐一叶小舟，来到绝壁下。',
    arrival: '回船时，风和水穿过石上的孔窍，和方才的水声一唱一和。',
  },
  'curated:tycho-star': {
    title: '第谷抬头的那一晚', place: '赫勒瓦德',
    line: '第谷回去吃晚饭，抬头看见仙后座多了一颗亮星。',
    arrival: '他问过同行的人，又问了赶车路过的农人。他们也看见了。',
  },
  'curated:mitchell-comet': {
    title: '屋顶上的一点微光', place: '南塔克特岛',
    line: '米切尔在岛上的屋顶望见一团微光，星图上却找不到它。',
    arrival: '她回到客厅，告诉父亲，自己也许发现了一颗彗星。',
  },
  'curated:luxun-moon': {
    title: '中秋夜的家事', place: '北京',
    line: '鲁迅和朋友谈到夜里十点。回房见了圆月，觉得和故乡一样。',
    arrival: '他惦记着，家里还用月饼祭月吗？',
  },
  'curated:hubble-plate': {
    title: '哈勃的玻璃底片', place: '威尔逊山',
    line: '威尔逊山上，哈勃用四十五分钟，把仙女座星系留在玻璃上。',
    arrival: '后来，他划掉一个 N，写下 VAR！那颗星会变亮，也会变暗。',
  },
  'curated:matariki-dawn': {
    title: '惠灵顿天亮以前', place: '惠灵顿',
    line: '毛利新年的清晨，惠灵顿的人们把升起的热气献给群星。',
    arrival: '依照习俗，揭开地炉之前，人们会念起逝者的名字。',
  },
  'curated:mizhou-moon': {
    title: '密州月下的兄弟', place: '密州',
    line: '中秋，苏轼在密州饮酒，一直饮到天明。',
    arrival: '他想起弟弟子由。隔着千里，愿两人都能望见这一轮月。',
  },
  'curated:xu-cliff': {
    title: '山壁上的新月', place: '天台',
    line: '溪上没有筏子。徐霞客过了水，又走三里，才到明岩。',
    arrival: '饭后云散了。天上只一弯新月，清光却溢满石壁。',
  },
  'curated:caroline-comet': {
    title: '哥哥不在家的夜晚', place: '斯劳',
    line: '平日哥哥观星，卡罗琳在一旁记。哥哥去了德国，今夜她自己看星。',
    arrival: '几颗星都清楚，偏有一点模糊。她把它和旁边的星一起画下来。',
  },
  'curated:dorothy-lake': {
    title: '湖水亮了一头', place: '赖德尔湖',
    line: '多萝西走在回家的路上。月亮从黑云里出来，湖的这一头亮了一道。',
    arrival: '其余的水面都暗着。还没走到家，月亮又藏了几回，露了几回。',
  },
  'curated:luxun-roof': {
    title: '父子俩的除夕', place: '上海',
    line: '除夕，鲁迅备了几个菜，请冯雪峰来吃年夜饭。',
    arrival: '饭后还有十几只花炮。他和儿子海婴一道上屋顶去放。',
  },
  'curated:duhalde-coffee': {
    title: '喝咖啡的工夫', place: '拉斯坎帕纳斯',
    line: '凌晨两点左右，杜阿尔德歇下来喝杯咖啡，走到天文台外。',
    arrival: '大麦哲伦云旁，那颗常用来调焦的亮星，他太熟了。今晚又多了一颗。',
  },
  'curated:zhang-feast': {
    title: '借一口大锅', place: '绍兴',
    line: '这一年有两个中秋。过第二个，张岱和朋友们沿山铺开七十多张红毡。',
    arrival: '夜深，客人饿了。借来寺里的大锅煮饭，拿大桶挑着送，还是赶不上。',
  },
  'curated:pepys-hill': {
    title: '绕着山跑了一圈', place: '伦敦',
    line: '凌晨两点多，门房来报，塔山上看得见彗星。皮普斯放下手里的旧纸，和汤姆赶去。',
    arrival: '霜重，月亮很明。两人绕着山跑了一圈，没找见彗星，回家睡了。',
  },
  'curated:shen-qixi': {
    title: '两方印章', place: '苏州',
    line: '新婚那年的七夕，陈芸摆好香烛瓜果，和沈复一起拜织女星。',
    arrival: '沈复刻了两方印，愿生生世世都做夫妻。往后写信，他用朱文，芸用白文。',
  },
  'curated:brassey-hilo': {
    title: '十来串花环', place: '希洛湾',
    line: '安妮一停步，姑娘们就从身后给她套上花环，笑着跑远了看。',
    arrival: '戴了十来串，怕她们伤心，热也没摘。夜里回船，星月间还有一朵火山映红的云。',
  },
  'curated:luyou-lamp': {
    title: '江那边的塔灯', place: '瓜洲',
    line: '船帆旧了，船家去姑苏买帆，这天才到。陆游记下了帆的大小，足有二十六幅。',
    arrival: '船泊瓜洲。白天望金山，近得仿佛能辨出人的眉目。到了夜里，他看塔上的灯。',
  },
  'curated:bingxin-letter': {
    title: '案头的水仙', place: '韦尔斯利',
    line: '窗外风雨交加。冰心写信给弟弟们，想起在北京，隔着院墙就听见他们的笑声。',
    arrival: '父亲今年种了多少菊花呢？她告诉弟弟们，自己桌上只有水仙，还没开。',
  },
  'curated:moon-goodnight': {
    title: '给地球的晚安', place: '休斯顿',
    line: '休斯顿的平安夜。阿波罗八号还在绕月飞行，舷窗外，月面将迎来日出。',
    arrival: '电视直播快结束了。博尔曼替三个人道了声晚安。那一声，送给地球上的每个人。',
  },
};
