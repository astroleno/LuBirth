import { nightScenes } from './nightScenes';
import { worldScenes } from './worldScenes';

// Retellings cite the record or an additional source. Quotations keep the source script.
// Map by stable ID, never by a modern place name. Links and dates stay on the record.
export type HistoryScene = {
  title: string;
  place: string;
  line: string;
  arrival?: string;
  source?: number;
  // An additional source for a scene or its continuation, alongside the record.
  retellingUrl?: string;
};

export const historyScenes: Record<string, HistoryScene> = {
  'dsh:H001': {
    title: '欧阳修生在寅时', place: '绵州', source: 1,
    line: '农历六月二十一，寅时。欧阳修降生在父亲做推官的绵州。',
    arrival: '后来，母亲用荻草在地上教他写字。',
    retellingUrl: 'https://ctext.org/wiki.pl?chapter=986056&if=gb&remap=gb',
  },
  'dsh:H021': {
    title: '文天祥最初的名字', place: '庐陵',
    line: '祖父梦见他乘紫云而上，给他取名云孙。子时跨日，日界待考。',
  },
  'dsh:H023': {
    title: '曾国藩出生的那一夜', place: '湘乡',
    line: '亥时，老人从梦里惊醒，听说添了个曾孙。那孩子就是曾国藩。',
    arrival: '年谱还记下宅后的一棵树。树已枯了，藤却越长越茂盛。',
  },
  'dsh:H024': {
    title: '湘阴的寅时', place: '湘阴',
    line: '农历十月初七，寅时。左宗棠生在湘阴东乡的左家塅。',
    arrival: '几年后，他跟着哥哥入了学。',
  },
  'dsh:S15-08': {
    title: '借来的课堂', place: '上海',
    line: '南洋公学师范院开课了。教室是徐家汇借来的一所民房。',
    arrival: '头一批学生有四十人，年纪在二十到三十五岁之间。',
  },
  'dsh:S15-09': {
    title: '观象台上的仪器', place: '北京',
    line: '北京观象台上，德法士兵把观星的仪器拆散，分别运往两国公使馆。',
    arrival: '二十多年后，运去德国的五件仪器才又回到北京。',
  },
  'dsh:S15-11': {
    title: '武昌的藏书之地', place: '武昌',
    line: '湖北省图书馆的故事，始于武昌的武当宫。',
    arrival: '次年三月，扩建后的图书馆向公众全面开放。',
  },
  'dsh:N50-031': {
    title: '中秋过后的开学日', place: '上海',
    line: '农历八月十六，复旦公学在吴淞开学。',
    arrival: '学生们上课的地方，原是吴淞提督的行辕。',
  },
  'dsh:N50-034': {
    title: '巴黎的水边长廊', place: '巴黎',
    line: '卢浮宫向公众开放。走进大画廊，就能看到馆藏的绘画。',
    arrival: '长廊沿塞纳河而建，原先连着两座宫殿。',
    retellingUrl: 'https://www.louvre.fr/decouvrir/le-palais/la-peinture-italienne-en-perspective',
  },
  'dsh:N50-041': {
    title: '一份报纸的生日', place: '天津', source: 1,
    line: '在天津，英敛之创办的《大公报》出了第一期。',
    arrival: '这份报纸曾经排成书册的模样。',
  },
  'dsh:N50-045': {
    title: '闽江边的造船厂', place: '福州',
    line: '马尾中岐乡，靠近闽江的一片土地上，福建船政破土动工。',
    arrival: '后来，船台用的第一根铁钉，就在一间小屋里打了出来。',
    retellingUrl: 'https://www.mawei.gov.cn/xjwz/zjmw/rwls/202508/t20250806_5058367.htm',
  },
  'dsh:N50-049': {
    title: '谭嗣同的北屋', place: '北京',
    line: '谭嗣同抵京，住进了浏阳会馆主房的北间。',
    arrival: '他给这间屋取名莽苍苍斋。旁边的书房，叫寥天一阁。',
  },
  'dsh:N50-050': {
    title: '岳府街的清晨', place: '成都',
    line: '清早，成都岳府街的铁路公司门口挂出了保路同志会的横幅。',
    arrival: '会场里，戏台临时做了讲坛。主持人摇铃开会。',
  },
  'curated:tang-founding': {
    title: '长安换了年号', place: '长安',
    line: '李渊在长安太极殿即位。这一年，从隋义宁二年改称唐武德元年。',
    arrival: '就在此前，太极殿也换了名字。它原叫大兴殿。',
  },
  'curated:william-i-coronation': {
    title: '伦敦的两种声音', place: '伦敦', source: 1,
    line: '威廉一世加冕时，教堂里两位主教用英语和法语讲了同一番话。',
    arrival: '教堂里，诺曼人和撒克逊人一齐高声应答。',
  },
  'curated:us-constitution-signing': {
    title: '费城椅背上的太阳', place: '费城',
    line: '费城的会场里，富兰克林常望着椅背上的太阳。画的是日出，还是日落？',
    arrival: '等到宪法快签完，他终于有了答案。那是一轮朝阳。',
    retellingUrl: 'https://avalon.law.yale.edu/18th_century/debates_917.asp',
  },
  'dsh:H031': {
    title: '王羲之的兰亭春日', place: '绍兴',
    line: '春三月，王羲之与谢安、孙绰等人相聚兰亭。',
    arrival: '人们沿着弯弯的水道坐下。饮一杯酒，吟一首诗。',
    retellingUrl: 'https://zh.wikisource.org/wiki/蘭亭集序',
  },
  'dsh:H032': { title: '柳宗元眼中的暮色', place: '永州', line: '柳宗元登上西山，看着暮色从远处一点点漫来。', arrival: '至無所見，而猶不欲歸。' },
  'dsh:H033': { title: '苏轼的黄州之夜', place: '黄州', line: '苏轼去承天寺寻张怀民。怀民也还没睡。', arrival: '相與步於中庭。庭下如積水空明' },
  'dsh:H037': { title: '袁宏道的满井春水', place: '北京', line: '袁宏道和几位朋友出城，满井的冰刚化，水面泛起细纹。', arrival: '柳条将舒未舒，柔梢披风。' },
  'dsh:H038': { title: '徐霞客出宁海的那天', place: '宁海', line: '农历三月的最后一天，徐霞客走出宁海西门。' },
  'dsh:H040': {
    title: '赫歇尔的后花园', place: '巴斯',
    line: '巴斯的后花园里，赫歇尔望见了一颗星点。那是天王星。',
    arrival: '那晚，他用的是自己做的望远镜。',
  },
  'dsh:H054': {
    title: '皮亚齐的元旦之夜', place: '巴勒莫',
    line: '元旦夜，皮亚齐在巴勒莫编星表，遇见了后来被称为谷神星的天体。',
    arrival: '往后几个夜晚再看，那一点微光悄悄挪了位置。',
  },
  'dsh:H055': {
    title: '伽勒的柏林之夜', place: '柏林',
    line: '柏林天文台里，伽勒透过望远镜辨认出了海王星。', source: 1,
    arrival: '它离勒维耶在巴黎算出的位置，只差一度。',
  },
  'dsh:N50-033': {
    title: '华盛顿的清晨', place: '华盛顿',
    line: '早上九点，国会图书馆的新馆向读者打开了门。',
    arrival: '从斯波福德开始为新馆奔走，到这扇门打开，过了二十五年。',
  },
  'dsh:N50-036': {
    title: '江南造船人的心愿', place: '上海',
    line: '取「四海波恬，厂务安吉」之意，新造的火轮船有了名字，恬吉。',
    arrival: '这是上海江南制造总局造好的第一艘火轮船。',
  },
  'dsh:N50-037': {
    title: '外滩的电话声', place: '上海',
    line: '上海外滩，一台人工交换机，连起了二十五家电话用户。',
    arrival: '沿着江边找过去，地址是外滩七号。',
  },
  'dsh:N50-039': {
    title: '徐家汇的观象台', place: '上海', source: 1,
    line: '徐家汇，教士住所东边的平台上，人们开始记录天气。',
    arrival: '第一行记录很短。那天多云，最低 4.8℃，最高 16.9℃。',
    retellingUrl: 'https://www.xuhui.gov.cn/xwzx_bmlf/20220318/300178.html',
  },
  'dsh:N50-040': {
    title: '乍浦路的一盏灯', place: '上海',
    line: '在上海乍浦路的一间仓库里，毕晓浦点亮了一盏弧光灯。',
    arrival: '灯光雪白。带动发电机的是一台十马力的蒸汽机。',
  },
  'dsh:N50-042': {
    title: '虎丘的一次相聚', place: '苏州',
    line: '苏州虎丘，十七人相聚，南社从这里开始。',
    arrival: '他们第一次雅集的地方，是虎丘的张东阳祠。',
  },
  'dsh:N50-048': {
    title: '伦敦的运动场', place: '伦敦',
    line: '来自二十二个国家的两千多名运动员列队走过伦敦的赛场。',
    arrival: '看台上座无虚席，队伍从国王面前经过。',
  },
  'dsh:S15-10': {
    title: '京张铁路通车那天', place: '昌平',
    line: '京张铁路通车那天，南口站前挤满了人。',
    arrival: '火车喷着浓烟，从人们眼前驶过。',
  },
  'dsh:S15-12': {
    title: '京师大学堂的清晨', place: '北京',
    line: '七点钟响，学生们换上棉布短衫，扎紧裤脚。',
    arrival: '三百多人的队伍，走到公主府东边的沙滩。',
  },
  'dsh:S15-15': {
    title: '江边的电影', place: '上海',
    line: '黄浦江与苏州河交汇处，库克在礼查饭店放映电影。',
    arrival: '那天放电影的地方，是饭店里的艾斯特厅。',
  },
  'dsh:X01-03': {
    title: '渡江的一副对联', place: '南通',
    line: '张謇的纱厂开工，老师从常熟派小船过江，送来一副对联。',
    arrival: '纱厂名叫大生。张謇从《周易》里取了这两个字。',
    retellingUrl: 'https://www.cntac.org.cn/zixun/zhuanjia/202012/t20201223_4095700.html',
  },
  ...worldScenes,
  ...nightScenes,
};
