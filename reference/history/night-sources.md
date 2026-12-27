# 从月下的小舟到黎明的地炉

这六篇短文据各条史料转述。星图中的常亮星用来连接天空，不能据此推定当事人也看见了这颗星。第谷所见的超新星、米切尔发现的彗星和哈勃底片上的变星都没有加入引路星表。后两者更要借助仪器才能看清。

[史料记录](../../src/history/data/night-events.json)保留地点、历法、时段与时制依据，[场景文字](../../src/history/nightScenes.ts)只写史料支持的动作或念头。经纬度以下均按纬度、经度排列，地点统一作区域代表点。无可核实时制的前四条按当地经度换算地方平太阳时，以下 UT 示意值仅供复查。早期年代使用项目统一的前推格里高利历和时间轴。

| 故事 | 当地演示日与时分 | 换算时刻（UT） | 太阳高度约 |
| --- | --- | --- | ---: |
| 石钟山下的小舟 | 1084-07-20 21:00 | 1084-07-20 13:15:08 | −22.8° |
| 第谷抬头的那一晚 | 1572-11-21 19:00 | 1572-11-21 18:07:03 | −26.8° |
| 屋顶上的一点微光 | 1847-10-01 22:30 | 1847-10-02 03:10:25 | −48.0° |
| 中秋夜的家事 | 1912-09-25 22:00 | 1912-09-25 14:14:23 | −43.4° |
| 哈勃的玻璃底片 | 1923-10-05 21:00 | 1923-10-06 05:00:00 | −42.5° |
| 惠灵顿天亮以前 | 2022-06-24 06:20 | 2022-06-23 18:20:00 | −15.8° |

项目的 defaultPhaseObservation、momentSky 和 nightStars 在以上时刻给出一条可复查的路径。织女星、牛郎星和天津四能贯穿前五处，北落师门能贯穿后四处。星位随取样时间而变，表中没有推断天气、地形遮挡和肉眼辨认情况。

## 苏轼和苏迈 · curated:shizhong-boat

[《石钟山记》](https://www.chinaqw.com/hwjy/2016/11-22/114161.shtml)写明元丰七年六月丁丑，父子同行至湖口。夜里乘小舟到绝壁下，回船时又听到风水出入石窍的声音，和先前的响声相应。文中夜色与月色足以定位夜间，未给更次，21:00 仅取夜间样例。

[元丰七年历表](https://ctext.org/date.pl?entityid=562206&if=gb&year=7)列年首为前推格里高利历 1084-02-15，年末 1085-02-03，全年 355 日，无闰月。六月己巳朔，丁丑为初九。前五个大小月加八天，年首至初九相隔 153 至 158 日。仅第 156 日偏移符合丁丑，即 1084-07-20，JDN 2117184。以甲子为零，(JDN + 49) mod 60 得 13。这个日期在儒略历中为 7 月 14 日。

[《鄱阳湖禁捕范围主要拐点信息表》附件 1](https://img9.qianzhan.com/policy/202307/14/20230714-f9c2e31e73f7ae45.pdf#page=1)第 1 点湖口石钟山水文站为北纬 29°44′47.11″、东经 116°12′59.22″，折算为 29.746419、116.216450。只代表山下附近的水域，船在移动，古代岸线亦待考。

## 第谷 · curated:tycho-star

[Dreyer《第谷传》第三章](https://en.wikisource.org/wiki/Tycho_Brahe%3A_a_picture_of_scientific_life_and_work_in_the_sixteenth_century/Chapter_3)记载第谷从实验室回去吃晚饭，发现仙后座中出现一颗亮星，先问身边的人，又问路过的农人。[NASA 的超新星资料](https://science.nasa.gov/missions/hubble/stellar-survivor-from-1572-ad-explosion-supports-supernova-theory/)可核其天体性质。19:00 取晚饭前后的大致天色。

传记所记 1572 年 11 月 11 日在当时属丹麦的斯科讷，使用儒略历。[丹麦历表](https://www.timeanddate.com/calendar/?country=2&year=1700)可查当地改历年份。换算同一日序 JDN 2295546 为前推格里高利历 11 月 21 日。[Herrevadskloster 地点介绍](https://www.sydsverige.dk/?pageID=73)给出 56.088、13.2377，用作修道院一带的代表点，无法精确定位停步处。

## 玛丽亚·米切尔 · curated:mitchell-comet

[《Maria Mitchell: Life, Letters, and Journals》第二章](https://www.gutenberg.org/cache/epub/10202/pg10202.html)收录发现报告，并叙述米切尔回到客厅，把自己可能发现了彗星的消息告诉父亲。[米切尔协会传记](https://www.mariamitchell.org/about-maria-mitchell)说明楼顶所属的银行以及星图上找不到的模糊小点。采用当地公历 1847 年 10 月 1 日。报告说约在晚上十点半，故保留时段精度，未认定所用钟表的时制。

[美国国会图书馆太平洋银行历史建筑照片的地点标注](https://loc.getarchive.net/media/pacific-national-bank-maincentre-and-liberty-streets-nantucket-nantucket-county-2)取南塔克特岛镇中心一带 41.28294、−70.10211。照片用于确认地区范围，无法据此还原当年的望远镜架设点。

## 鲁迅 · curated:luxun-moon

[《壬子日记》九月二十五日条](https://zh.wikisource.org/zh-hans/%E9%AD%AF%E8%BF%85%E6%97%A5%E8%A8%98/%E5%A3%AC%E5%AD%90%E6%97%A5%E8%A8%98)写朋友邀饮，谈到十时返室，见圆月便想起故乡，牵挂家中是否仍用月饼祭月。[香港天文台 1912 年历表](https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/1912.pdf#page=1)可复核当日为八月十五。22:00 是日记中谈话结束的时间，望月在后，故采用相关时段。

[北京市人民政府关于鲁迅在京住处的说明](https://www.beijing.gov.cn/renwen/zt/ydbj/lbt/202110/t20211021_2517255.html)可查当时寓居绍兴会馆的背景。日记没有写他具体站在哪里，采用[项目行政区坐标表](../../public/data/全国各地方省市经纬度及地方行政区号simple.csv)北京市、北京一行 39.904989、116.405285，仅代表北京城区。

## 埃德温·哈勃 · curated:hubble-plate

[卡内基科学研究所 H335H 底片档案](https://carnegiescience.edu/about/history/archives/plate-archives/m31var?field_divisions_departments_target_id_1=263)把观测归于当地 1923 年 10 月 5 日至 6 日夜，附玻璃底片与乳剂面照片。M31 曝光 45 分钟，结束时东时角为 2 小时 8 分。东时角表示天体相对当地子午圈的位置，不能当作民用钟点。采用入夜的 5 日 21:00 示意，不推断这 45 分钟是否跨过当地午夜。涂改新星标记并认出变星的过程留在续句，用“后来”区分。

[威尔逊山天文台](https://www.mtwilson.edu/hpwren-tower-cams/)公布的园区坐标为 34.22、−118.06。[洛杉矶 1923 年时制记录](https://www.timeanddate.com/time/change/usa/los-angeles?year=1923)显示当年全程采用太平洋标准时间，UTC−08:00。演示时刻应落在 UTC 10 月 6 日。

## 惠灵顿的毛利新年 · curated:matariki-dawn

[新西兰政府公告](https://www.beehive.govt.nz/release/first-matariki-public-holiday-celebrated-unique-broadcasting-collaboration)指明 2022 年 6 月 24 日天亮前在蒂帕帕博物馆举行 hautapu，转播从 06:00 开始。[当日现场报道](https://www.1news.co.nz/2022/06/24/matariki-2022-hautapu-ceremony-marks-dawning-of-a-new-day/)确认仪式实际举行以及升起的蒸汽。[当天公职日程](https://www.beehive.govt.nz/sites/default/files/2022-07/Rt%20Hon%20Jacinda%20Ardern%27s%20June%202022%20Ministerial%20Diary.pdf#page=11)记有 06:15 至 08:45 在该馆出席活动，故选 06:20 示意天亮前的时段，未把开播或出席时刻当作地炉揭开的时刻。[蒂帕帕博物馆关于习俗的说明](https://www.tepapa.govt.nz/digital-museum/explore-digital-museum/matariki-maori-new-year/what-is-a-hautapu)记述先念逝者姓名、再揭开地炉的次序，续句明确写为习俗。

[博物馆地点资料](https://www.rankers.co.nz/experiences/1053-Museum_of_New_Zealand_Te_Papa_Tongarewa)给出的区域代表点为 −41.290363、174.782079。按[新西兰政府标准时间及夏令时规定](https://www.govt.nz/browse/recreation-and-the-environment/daylight-saving/governing-legislation/)，6 月使用 UTC+12:00，演示时刻在 UTC 6 月 23 日。
