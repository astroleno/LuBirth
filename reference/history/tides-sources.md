# 题记与抵达后的续句 · 2026-12-27

这次从项目已有记录选出 16 篇，按记录 ID 找日期、原文、地点和时制。另 3 篇新编的世界故事见 [worldScenes.ts](../../src/history/worldScenes.ts) 和 [补充记录](../../src/history/data/supplemental-events.json)。演示日期依照[证据层](evidence-audit.md)。没有记录时辰的事件仍取当地 20:00 看天空，开学、落成、签字等活动可能在白天。续句有时写到人物后来的人生，画面仍停留在题记所选的时刻。

[题记](../../src/history/historyScenes.ts)保留转述和原文的区别。带[原文](../../src/history/historyReadings.ts)的条目，若有续句，沿用同一篇原文，按冻结片段逐字校验。其他续句是转述。题记的补充出处通过 `retellingUrl` 提供，原始链接及日期依据仍在史料详情里。外链只在主动点击时打开。

## 出生的时辰

下列时辰按常用时段取点，使用地方平太阳时。城市、地区代表点用于计算天空，无法据此定位出生的房间。

| 编号 | 记载与边界 |
| --- | --- |
| H001 | [欧阳修年谱](https://ctext.org/wiki.pl?chapter=986056&if=gb&remap=gb)景德四年条记寅时，大中祥符三年条记母亲以荻教字，后事发生在迁居以后。[绵州出生地考](https://m.thepaper.cn/newsDetail_forward_8941589)与[生日考辨](https://www.aisixiang.com/data/104732.html)分开处理。 |
| H021 | 文天祥在[《文山先生紀年錄》](https://zh.wikisource.org/zh/宋少保、右丞相兼樞密使、信國公文山先生紀年錄)自记子时与祖父梦中紫云的取名缘由。保留原文「予以五月二日子時生」。子时跨日，原记日界待考，取换算日 00:00 演示。 |
| H023 | [《曾文正公年谱》](https://zh.wikisource.org/zh-hans/曾文正公年譜)嘉庆十六年条记亥时、长辈梦醒得知添曾孙，以及宅后枯木与藤。将梦与实景分开写。 |
| H024 | [《左文襄公年谱》](https://www.shidianguji.com/mid-page/7530033373696409638)卷一，嘉庆十七年条记寅时与左家塅，二十一年条记跟随兄长入学。 |

## 跨地域的故事

| 编号 | 记载与边界 |
| --- | --- |
| tang-founding | [《旧唐书》卷一](https://zh.wikisource.org/wiki/舊唐書/卷1)先记大兴殿更名，后记五月甲子即位、改元。更名只写在此之前。 |
| william-i-coronation | [威斯敏斯特教堂记载](https://www.westminster-abbey.org/abbey-commemorations/royals/william-i-the-conqueror)分别写到英语、法语和众人回应。儒略历 1066 年圣诞日对应前推公历 12 月 31 日，沿用旧教堂所在地代表点。 |
| us-constitution-signing | [美国国家档案馆](https://www.archives.gov/milestone-documents/constitution)记签署日期与会场。[麦迪逊当日笔记](https://avalon.law.yale.edu/18th_century/debates_917.asp)记富兰克林看椅背上的太阳，先辨不清日出日落，最后几人签字时说出了答案。朝阳指椅背上的图案。[国家公园管理局同日记录](https://www.nps.gov/inde/learn/historyculture/signing-the-constitution.htm)可互核。 |
| N50-034 | [卢浮宫馆史](https://www.louvre.fr/decouvrir/le-palais/la-peinture-italienne-en-perspective)记大画廊与河岸、两座宫殿的关系，以及公共博物馆开门时的绘画收藏。 |

## 校舍、书房和江岸

| 编号 | 记载与边界 |
| --- | --- |
| S15-08 | [上海交大校史博物馆](https://museum.sjtu.edu.cn/info/1043/1126.htm)记徐家汇借民房开课、首批学生人数和年龄范围。 |
| S15-09 | [《文摘报》所载赵南生文](https://www.gmw.cn/01wzb/2013-02/23/content_6906417.htm)记德法士兵拆运，1921 年回京的五件指运往德国的一组。 |
| S15-11 | [湖北省图书馆沿革](https://www.library.hb.cn/gywm/bggk/)区分 1904 年武当宫创办与次年扩建后全面开放。 |
| N50-031 | [复旦大学校史](https://www.fudan.edu.cn/449/list.htm)同时记农历八月十六和吴淞提督行辕。中秋次日只说明日期，月相另算。 |
| N50-041 | [《大公报》史料](https://www.tuanjiewang.cn/2023-10/12/content_8970267.htm)记英敛之创刊与 1916 年版式变更。用第二来源，原档第一网址本轮返回 404。 |
| N50-045 | [马尾区政府船政建筑史](https://www.mawei.gov.cn/xjwz/zjmw/rwls/202508/t20250806_5058367.htm)记中岐乡临江工地与首根船台铁钉。未把打铁钉定在奠基当天。原档两处旧网址本轮均返回 403。 |
| N50-049 | [《北京日报》浏阳会馆考](https://news.bjd.com.cn/2023/04/27/10413181.shtml)记到京后所住房间与书斋名称。 |
| N50-050 | [辛亥革命网所录保路大会叙述](http://xhgmw.com/m/view.php?aid=3768)分别写清晨门口的横幅和随后开会时的戏台、铃声。该网址使用原档 HTTP，未把清晨情节用作大会准确开幕钟点。 |

## 原有故事的新续句

- [《兰亭集序》](https://zh.wikisource.org/wiki/蘭亭集序)补曲水、饮酒和赋诗的细节，聚会人物仍据[故宫博物院](https://www.dpm.org.cn/collection/impres/228604.html)。[徐汇区的气象史](https://www.xuhui.gov.cn/xwzx_bmlf/20220318/300178.html)补观测首日的云况和气温。画面未复原当日天气。[中国纺织工业联合会](https://www.cntac.org.cn/zixun/zhuanjia/202012/t20201223_4095700.html)补大生纱厂取名缘由。
- [赫歇尔故居博物馆](https://herschelmuseum.org.uk/about/explore/)记自制望远镜。[JPL 谷神星发现史](https://www.jpl.nasa.gov/news/ceres-keeping-well-guarded-secrets-for-215-years/)记随后数夜天体位置变化。可从网页索引复核，命令行直接请求该页曾返回 403。[NASA 海王星发现史](https://www.nasa.gov/history/175-years-ago-astronomers-discover-neptune-the-eighth-planet/)记柏林观测与巴黎预测相距约一度。
- N50-033、036、037、040、042、048，S15-10、12、15 的续句取自[原有存档](snapshot/)中的相应条目，沿用各条原始来源。涉及仪式或比赛的其他时间细节均不据此改动演示时刻。

## 新采入的三个日期

- 1689 年 5 月 16 日。芭蕉在[《奥之细道》开头](https://www.aozora.gr.jp/cards/002240/files/61619_78128.html)写黎明时的月亮、远山与花梢。用[宫城县两历对照](https://www.pref.miyagi.jp/documents/4477/04hyakusensupo.pdf#page=15)和[足立区关于行船的记录](https://www.city.adachi.tokyo.jp/bunka/20190401okunohosomichi.html)。画面取深川的地方平太阳时 04:30，船的位置、启程钟点和天气无法从文学描写确定。
- 1845 年 7 月 4 日。梭罗在[《瓦尔登湖》第二章](https://www.gutenberg.org/files/205/205-h/205-h.htm)自述开始在林间过夜的日期、木屋的缝隙和未完工的烟囱。[州政府记录](https://www.mass.gov/doc/walden-planning-unit-resource-management-plan/download#page=24)记载木屋在西北岸。用湖区代表点，21:00 只为看第一夜的天空。
- 1969 年 7 月 21 日。按[澳大利亚联邦科学与工业研究组织的记录](https://www.csiro.au/en/about/facilities-collections/ATNF/Parkes-radio-telescope-Murriyang/Apollo-11-Moon-landing)，最初的画面来自 Honeysuckle Creek，后来才切至帕克斯。选 AEST 13:15 演示转播中的一刻，画面从地面望向天空。转播发生在澳大利亚的白昼。
