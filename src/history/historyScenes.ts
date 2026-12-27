// Editorial paraphrases of the frozen sources, separate from original passages.
// Map by stable ID, never by a modern place name. Links and dates stay on the record.
export type HistoryScene = {
  title: string;
  place: string;
  line: string;
  arrival?: string;
  source?: number;
};

export const historyScenes: Record<string, HistoryScene> = {
  'dsh:H031': { title: '王羲之的兰亭春日', place: '绍兴', line: '春三月，王羲之与谢安、孙绰等人相聚兰亭。' },
  'dsh:H032': { title: '柳宗元眼中的暮色', place: '永州', line: '柳宗元登上西山，看着暮色从远处一点点漫来。', arrival: '至無所見，而猶不欲歸。' },
  'dsh:H033': { title: '苏轼的黄州之夜', place: '黄州', line: '苏轼已解衣欲睡。见月光入户，便出门去找张怀民。', arrival: '相與步於中庭。庭下如積水空明' },
  'dsh:H037': { title: '袁宏道的满井春水', place: '北京', line: '袁宏道和几位朋友出城，满井的冰刚化，水面泛起细纹。', arrival: '柳条将舒未舒，柔梢披风。' },
  'dsh:H038': { title: '徐霞客出宁海的那天', place: '宁海', line: '农历三月的最后一天，徐霞客走出宁海西门。' },
  'dsh:H040': { title: '赫歇尔的后花园', place: '巴斯', line: '巴斯的后花园里，赫歇尔望见了一颗星点。那是天王星。' },
  'dsh:H054': { title: '皮亚齐的元旦之夜', place: '巴勒莫', line: '元旦夜，皮亚齐在巴勒莫编星表，遇见了后来被称为谷神星的天体。' },
  'dsh:H055': { title: '伽勒的柏林之夜', place: '柏林', line: '柏林天文台里，伽勒透过望远镜辨认出了海王星。', source: 1 },
  'dsh:N50-033': { title: '华盛顿的清晨', place: '华盛顿', line: '早上九点，国会图书馆的新馆向读者打开了门。' },
  'dsh:N50-036': { title: '江南造船人的心愿', place: '上海', line: '取「四海波恬，厂务安吉」之意，新造的火轮船有了名字，恬吉。' },
  'dsh:N50-037': { title: '外滩的电话声', place: '上海', line: '上海外滩，一台人工交换机，连起了二十五家电话用户。' },
  'dsh:N50-039': { title: '徐家汇的观象台', place: '上海', line: '徐家汇，教士住所东边的平台上，人们开始记录天气。', source: 1 },
  'dsh:N50-040': { title: '乍浦路的一盏灯', place: '上海', line: '在上海乍浦路的一间仓库里，毕晓浦点亮了一盏弧光灯。' },
  'dsh:N50-042': { title: '虎丘的一次相聚', place: '苏州', line: '苏州虎丘，十七人相聚，南社从这里开始。' },
  'dsh:N50-048': { title: '伦敦的运动场', place: '伦敦', line: '来自二十二个国家的两千多名运动员列队走过伦敦的赛场。' },
  'dsh:S15-10': { title: '京张铁路通车那天', place: '昌平', line: '京张铁路通车那天，南口站前挤满了人。' },
  'dsh:S15-12': { title: '京师大学堂的清晨', place: '北京', line: '七点钟响，学生们换上棉布短衫，扎紧裤脚。' },
  'dsh:S15-15': { title: '江边的电影', place: '上海', line: '黄浦江与苏州河交汇处，库克在礼查饭店放映电影。' },
  'dsh:X01-03': { title: '渡江的一副对联', place: '南通', line: '张謇的纱厂开工，老师从常熟派小船过江，送来一副对联。' },
};
