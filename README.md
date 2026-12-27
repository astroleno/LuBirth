# LuBirth · 初见地月

输入出生时刻与地点，查看当时的地球、月相和阳光，从出生地观天，再带走一张纪念卡。也可以在「古今」里查阅历史日期，比较不同年代的天空。

[打开 LuBirth](https://aitoshuu.art/LuBirth/) · [回归与验收范围](docs/reviews/2026-12-14-verification.md) · [历史资料依据](reference/history/evidence-audit.md)

## 公网部署规则

正式入口为 [aitoshuu.art/LuBirth/](https://aitoshuu.art/LuBirth/)。[tongye.me/LuBirth/](https://tongye.me/LuBirth/) 和 [aitoshuu.me/LuBirth/](https://aitoshuu.me/LuBirth/) 通过 308 跳转到正式入口。

1. 腾讯上海 `122.51.59.89` 提供应用。两个旧域名通过阿里云 `47.103.120.24` 转发版本标记等子路径。发布前核对实际生效的路由和上次成功记录。
2. 分享和导航使用大小写准确的 `/LuBirth/`，跳转保留查询参数。健康检查使用旧域名的 `/LuBirth/release-health.json`。
3. 保留 HTTPS 证书和 SNI 校验。源站只信任受控网关的代理头。正式页面需保留 `Referrer-Policy: same-origin`，否则跨站加载媒体 CDN 可能返回 403。Cookie、浏览器存储和离线缓存继续按域名隔离。
4. **项目范围**：只调整本项目的源站目录、服务和精确路由，保留两个首页、其他项目、DNS、证书续期及安全规则。服务器迁移不改变网站名称、个人网站属性和页面内容。COS/CDN 使用已有不可变版本前缀，保留 MIME、编码、CORS、缓存和音频 Range；密钥、私有环境、数据库、日志及临时传输包不得进入 Git 或公开目录。
5. **发布顺序**：从已确认的源码或线上冻结版本生成产物，记录源码提交、release ID 和 SHA-256；先上传并逐文件核对腾讯候选，验证依赖与健康状态，再原子切换本项目版本链接或网关 include。共享 Nginx 修改前重新读取现网、备份受影响文件，通过 `nginx -t` 后才重载，保留可用回滚版本，不能覆盖并行维护。
6. **验收与交付**：核对正式入口的 HTML、canonical、JS/CSS、媒体和交互，再检查两个旧域名的跳转、查询参数与版本标记，确认响应来自腾讯。邻站和首页必须回归；新功能按本项目测试要求验收。清理本轮测试服务、临时访问凭据及传输包，记录实际未测项；仅将本轮相关文件 commit、push，核对远端提交后交付。

腾讯 HTML、sitemap、llms 和版本标记位于 `/www/wwwroot/lubirth-current`，指向 `lubirth-releases/<release-id>/web`。既有腾讯 COS/CDN 继续提供脚本、贴图、模型与音频；正式页的 canonical 和站点地图由源站按访问域名替换。

腾讯源站的现有维护入口是腾讯云控制台「轻量云 → 服务器 → 上海 Ubuntu-W5AD（122.51.59.89）→ 登录」，在 OrcaTerm 选择「免密连接（TAT）」、用户 `ubuntu`。发布可通过该已登录会话完成源站暂存、哈希校验和版本链接切换；本机 SSH 不可用时继续使用此入口。`deploy/apply-origin-release.mjs` 的 SSH 目标也固定为腾讯源站，沿用现有可用身份，维护时保留其他项目及回滚版本。

最新核验见[循星入夜](docs/deployment/lubirth-echo-20261227.md)。上版见[循星读往事](docs/deployment/lubirth-stars-20261227.md)。[两地的一颗星](docs/deployment/lubirth-tides-20261227.md)。更早版本见[两地同望与海上月径](docs/deployment/lubirth-moonpath-20261227.md)。[古今月色与地月过渡](docs/deployment/lubirth-history-20261227.md)。[海面反光与真实月位](docs/deployment/lubirth-sea-20261226.md)。[从此刻的地月进入星空](docs/deployment/lubirth-opening-20261226.md)。[云海、暮光与星宿聚焦](docs/deployment/lubirth-trio-20261225.md)。[云顶、海岸与暮色](docs/deployment/lubirth-depth-20261225.md)。[近地云海与昼夜曝光](docs/deployment/lubirth-clouds-20261225.md)。[近地弧光与月海层次](docs/deployment/lubirth-orbit-20261225.md)。[月面与连续大气渐变](docs/deployment/lubirth-moon-gradient-20261225.md)。[二十八宿演示与观测视野恢复](docs/deployment/lubirth-sky-preview-20261224.md)。[二十八宿同看与地月暮光](docs/deployment/lubirth-mansions-20261224.md)。[地月视觉调整](docs/deployment/lubirth-visual-20261224.md)。[地表光照和大气边缘](docs/deployment/lubirth-lighting-20261224.md)。[地月合影动效](docs/deployment/lubirth-motion-20261224.md)。[地月居中和真实月位](docs/deployment/lubirth-center-20261224.md)。[史料校正与公网验收](docs/deployment/lubirth-history-20261214.md)。[沉浸与音乐发布记录](docs/deployment/lubirth-immersion-20261212.md)、[上一版同日观天](docs/deployment/lubirth-epoch-20261212.md)和[早期迁移记录](docs/deployment/tencent-origin-migration-20261026.md)供追溯，勿用旧 Nginx 模板覆盖现网。


## 🚀 快速开始

### 公网地址与大小写规则（交接约定）

| 访问地址 | 当前行为 |
| --- | --- |
| `aitoshuu.art/LuBirth/` | 直接提供应用，缺少尾部斜杠时 308 补齐 |
| `aitoshuu.me`、`tongye.me` 的 `/LuBirth`、`/lubirth/` 等大小写变体 | 308 跳转至 `https://aitoshuu.art/LuBirth/`，保留查询参数 |
| 两个旧域名的 `/LuBirth/release-health.json` | 原域名返回版本标记，路径大小写变体在同域归一 |

新域名区分大小写，使用 `/LuBirth/`。直接在新域名访问 `/lubirth/` 会返回 404。新域名限制直接访问版本标记，验收以两处旧域名的标记和正式入口 HTML 的散列共同为准。

执行 `node deploy/verify-public-release.mjs <发布包目录>` 核对三个域名、查询参数、资源缺失响应及站点首页。

### 地月与当地天空联动

首次进入时，英文「LuBirth · Moon Earth You」以系统无衬线字体显示在地平线上。实景准备好后，标题淡出，地球和月亮沿同一中线出现。开启减少动态效果时显示静态开场。可用 `?opening=ink` 回看手写版。

如果浏览器已允许定位，首页使用设备给出的约略位置与当前时刻，按设备时区显示钟点。坐标舍入到 0.01°，浏览器用随页面打包的地名索引匹配附近城市，名称不参与月相或日照计算。未匹配到城市时显示「当前位置」，仍使用设备坐标。没有权限、无法定位或超时时使用上海。首页不会主动弹出授权框。点击地名旁的定位按钮可重新定位。打开表单或切换到观天后，未完成的定位不会改变镜头。自动定位结果不随偏好保存。刷新时「此刻」会更新，当前会话中的出生时刻及历史记录仍可继续使用。

地月和观天共用一份 UTC 与地点。太阳保持固定方位，仰角随真实太阳赤纬变化；地球、恒星背景和真实月球通过同一个天文坐标变换对齐。地轴保持直立，相机与星空独立于地球。

首页点月亮、地标或日期可查看月相、方位和高度。点「查看真实月位」进入观天。月亮在地平线上方时，近看使用 25° 视场，可点「看周围星空」回到 85°，再点「对准月亮」近看。月亮在地平线下时会给出提示。切换视场保持观测时刻与月球角径不变。

首页和地月合影默认让地球与月亮沿画面中线排列。进入观天时自动使用真实月位，拖动视角时月亮随星空移动，返回地月时恢复居中合影。手动切换只在当前场景生效。「画面设置／画面 → 月球位置」可切换为「真实位置」。真实模式保持物理位置、月距和尺寸比例，可能不在当前画面中；点「定位月球」主动转向当地天空，地平线下会提示。两种模式共用月相与天文状态；月面姿态和纹理仍有近似，真实位置不代表完整模拟天平动。

可以试试上海 1998 年 7 月 1 日 22:00。等合照下方出现题记，轻触「先看我出生时的天津四」，再点「循天津四」。你出生时，这颗星在东北方，仰角约 42°。再过约 37 分钟，它就和苏轼父子夜航湖口的演示时刻一样高。沿天津四从小舟上的父子到海岛上的父女，再从米切尔的星图读到卡罗琳的手绘。整条路有十四站。星位按各地的演示时刻推算，不能证明当事人曾望向这颗星。

如果题记写着「同一颗星」，可以先看自己出生时的星空。轻触右下角的「循…」，镜头会跟着同一颗恒星去往另一年、另一处地方。左上角可以读出处，左下角可回到上一夜。轻触「我出生时」对照两地，轻点星空可隐去文字。一条路走完，点「回到首夜」重新开始。只有日期、缺少时段的史料不会用默认钟点生成同星邀请。[小舟与海岛](reference/history/night-sources.md) · [兄弟、湖光与屋顶上的花炮](reference/history/echo-sources.md)

古今同源中，只有缺少时刻的具体事件默认按所选地点晚上 20:00 演示，并明确标记「默认演示」；人物出生及个人出生输入不自动补时刻。默认沿用地方平太阳时解释，也可指定 UTC 偏移。默认演示不会改写史料记录，地点与日期确认仍然必需。

选择历史记录后，沿用出生合照的构图呈现所选地理位置与对应月相，直接进入沉浸地月近景；可再从「从此地观天」进入当地天空。沉浸合照暂时隐去星官连线和图绘，退出后恢复原设置。

「观天」保留已有视角；「从出生点观天」首次进入面向当地北方；「定位月球」才主动改变目标。个人和历史观察分别保存地月／观天的构图，月球位置偏好跨视图保留。

首页轻点月亮、地标或日期，可展开月亮相对地平线的位置和受光比例。再点一次或按 Esc 收起。进入沉浸后，轻点月亮可短暂重看月况。

首次打开「填写时刻」时，日期和钟点留空。可选公历或农历，初始地点取自当前观察位置，未定位时为上海。点击「更改」选择出生地点，在「时区与坐标」核对当地的时间规则。若钟点落在时区切换跳过或重复的时段，面板会自动展开，需要修正钟点或选择对应的那一次。

填写出生时刻后，镜头沿经线靠近出生地，约 4 秒后停下。进入沉浸后，日期和地点下方会出现一篇与出生时的天空或时辰有关的往事，停留约七秒。轻触合影月亮或出生地微光打开题记，再点一次收起。也可以点空白处唤出工具，再点日期展开题记。点钟点一行可看真实月位和月面受光，并可把题记切换为农历干支日期。

轻触往事，可以留在自己的地月合照上，读一段史料，看两个地点的月亮各在何方。两列月相下方写出两个时刻之间经过了多少次满月。「换一篇」优先换一种联系。题记会比较两地夜空中的亮星、月亮的方位与仰角、破晓与薄暮、日影、节气、纬度、公历月日和人物出生时辰。确认日期、地点和钟点后可直接去看那里的天空，也可点「史料与钟点」查原文和调整演示条件。

例如上海 1998 年 1 月 1 日 19:30，点「同一颗参宿七」。从黄州题记进入观天，切换「1083 年」和「我出生时」，镜头会对准两片天空里的参宿七。点月亮的仰角可以改看月亮，点星名再回来。另试上海 1998 年 4 月 5 日 05:05，读芭蕉启程的黎明。见[转述、引文与日期依据](reference/history/tides-sources.md)。

例如输入上海 1998 年 10 月 4 日 19:30，点「苏轼的黄州之夜」，再点「去黄州看天空」。在黄州点「从此地观天」，切换「1083 年」和「我出生时」，对照两地月亮的高度。点顶部的地月返回键，回到所选时刻的合照。历史观测均为天文演示，原文只描述作者写下的经历。

「相近月相」按日月黄经差比较一轮月相的进度。浏览器从有观测点的事件中选出盈亏方向相同、进度相差不超过 30° 的事件。相近月相列表先展示最多三条，保留最接近的一条。若你出生时太阳已完全在地平线下、月面全部升起，优先展示也满足这一条件的记录，先看有原文的故事。点「查看全部相近月相」可按进度差浏览所有符合条件的事件。列表用资料钟点或默认演示值，详情和合影按实际选择的地点、时制和钟点重算。

「古今」可搜人名、别称、作品、原文片段、地点、年代和出处。试试「王羲之」「月色入户」和「1083年11月30日 承天寺」。结果注明关联作者、与会者或命中的史料字段。人物和作品间的联系不改变史料，也不用于补全地点或时刻。部分游记可从原文短引跳转阅读出处。

确认演示地点和钟点后，可在该记录与出生时刻间往返。合影构图的月亮位置固定，真实月位模式沿用天文计算。古代地球使用现代地表贴图，1900 年以前隐去现代城市夜光。

「相近月相」打开后，浏览器才会在独立线程中搜索未来 18 个朔望月。候选时刻须满足太阳高度低于或等于 −6°、月亮高度至少 5°、受光比例至少 2%、盈亏方向一致、月相进度相差不超过 8°，并排除月食。出生时月亮在地平线上方时，同时比较方位与高度。仅展示一个适合观测的时刻，天气和周围遮挡需自行判断。「按月位观天」对准当地月亮，返回后保留原出生时刻和月球偏好。

亮星题记进入沉浸观天时跟随相应的星。其他题记在月亮可见时对准当地的真实月位。轻触天幕唤出星图与年份。点左上角「星座」显示月心所在现代星座的连线与 IAU 天区轮廓。「二十八宿」显示宋代体系的主星官连线，不能据此推断现代月亮落宿。点「留白」收起图层。退出沉浸后恢复原来的星图与月球偏好。

在「观天 → 探索 → 星空」中打开二十八宿原型，选择单宿线稿或「同看心月狐与尾火虎」。演示镜头按星点和图绘轮廓取景。图绘横跨或低于地平线时可以临时展开遮挡，白昼会标为示意。转屏后自动适配尚未手动调整的视野。「恢复原观测视野」返回进入原型前的相机方向、视场和地平线设置。演示沿用同一时刻、地点和星位。

底部年份可对照出生地前后一甲子的同一农历月日与当地钟点。按农历年换干支，公农历对照范围为 1901–2100 年。无对应闰月或日期、当地钟点不存在、重复时刻无法判定时，跳过该年。切换年份保留视角。支持视图过渡的浏览器会叠化两片天幕，开启减少动态效果时直接切换。两次月亮都可见且相距至少 1° 时，星座和二十八宿图上用淡金圆环标出出生月位。点击仰角或星座名称可重新定位月亮。对照只在观天时有效，返回地月不改写出生资料。

地平线附近的夜色随月面受光、月球高度与月食阴影变化，属于视觉表现。合影会提亮本影中的铜红色月面，保留暗部月海。观天沿用当地月位和原有曝光，月全食时云层与地表的直射月光归零。

轻触空白处可以显示或收起操作栏。移动鼠标不会唤回控件，拖动与双指缩放会让控件退场。Tab 唤回键盘操作，Esc 退出沉浸。操作栏在六秒后自动淡出，键盘焦点在控件上时保留。

桌面首次交互时开始播放《The Egg》。手机在提交出生时刻或主动进入沉浸时尝试播放。可以用操作栏的声波按钮或「画面 → 环境音乐」暂停和恢复。地月、观天与年份对照共用播放器，手动暂停后不会随视图切换重新起播。支持 Web Audio 且资源允许跨域时，日光和月光会缓慢改变高频，暂停时挂起音频处理。

### 地月留念

地月画面的「留念」会冻结截图、观测信息和月球模式。选「原图」直接保存，或选「纪念卡」用长笺、4∶5 明信片排版。出生卡可按需显示月相、农历（支持范围内）、钟点、地点，添加寄语和署名。钟点和地点默认不勾选。历史卡保留演示时刻说明。三套离线笔迹「天地初见」「天地与你」「与古人同望」可单独保存 PNG 或一起导出 ZIP。合成在浏览器内完成。

设计及验收见 `docs/plans/2026-10-23-002-feat-earth-sky-spatial-link-plan.md` 和 `docs/handoff/2026-10-24-earth-sky-spatial-integration.md`。核心回归：`node scripts/test-celestial-frames.mjs`、`node scripts/test-view-bridge.mjs`、`node scripts/test-moon-placement.mjs`、`node scripts/compare-celestial-reference.mjs`。日月独立参考冻结于 NASA/JPL Horizons；离线比较不会发起网络请求。

### 安装依赖
```bash
npm install
```

### 开发模式
```bash
npm run dev
```

### 构建生产版本
```bash
npm run build
```

### 手机网页与发布

手机竖屏使用上方场景和底部可收起的面板，横屏使用左右布局。地点、时间、对齐、截图及音乐均可在手机上使用。「画面品质」提供均衡、省电、细腻三档。手机均衡档以 30 FPS 为目标，地球网格最多 192 段，薄层云沿视线采样 2 次。基础日景与云图使用最高 2K 的贴图。支持单通道纹理和流式解压的均衡档设备可使用 4K 夜灯，太阳高度低于 5° 时近景可升级到 8K。太阳高度高于 −8° 时近景按设备能力加载高清日景、云图与海陆遮罩。两个阈值只影响贴图选择。省电档仍使用最高 2K 资源。切到后台会暂停渲染。画质配置见 `src/performance/renderProfile.ts`，加载策略见 `src/scenes/simple/utils/textureLoader.ts`。

填写时刻后点「查看出生合照」进入地月近景；手机可在折叠面板中点“开启体感”，允许浏览器访问设备姿态后用倾斜驱动视差。“重校准”以当前手持角度为中心；无法获取传感器时，画面保持静态。视差仅改变观察相机及月球的展示偏移，不修改天文位置、月相或太阳方向。近景按需加载 `public/models/nasa-moon-topo-128.glb`，普通视图仍使用原有球体。模型从 [NASA SVS 14959](https://svs.gsfc.nasa.gov/14959/) 的地形 GLB 重采样为 16,384 个三角面，并将内嵌彩色图降为 2K；生成脚本为 `scripts/build_nasa_moon.py`（需 numpy、scipy、Pillow）。模型署名：NASA's Goddard Space Flight Center；此署名不表示 NASA 对本站背书。

进入放大视图时会清除全景动画累积的自转余量，恢复日期对应的地球朝向，使出生地标继续按既定 70° 参数左右居中。

地名标注按月球模型的实际投影边界保留至少 16px 间距；空间较紧时缩短针身，矮屏则将地名放到锚点下方。文字大小、地理锚点、月球位置和地球占比不随避让改变。`node --experimental-strip-types scripts/verify-marker-layout.mjs` 验证标注布局，`scripts/verify-closeup-composition.mjs` 验证原构图与地标参数。

手机面板使用独立的可见构图区域；相机控制模块持有该区域的投影，避免自适应分辨率或品质切换将宽高比覆盖为整块画布，造成地月画面被拉伸。`getLuBirthPerformance().projectionAspect` 可与画布的 CSS 宽高比对照检查。

本地构建产物位于 `dist/`，Vite 的 `base` 为 `/LuBirth/`，公网地址遵循上方「公网地址与大小写规则」。正式发布通过 `deploy/package-release.mjs --output <仓库外目录>` 生成不可变版本：HTML 和版本标记放在腾讯源站，旧域名由阿里处理跳转和子路径转发，资源通过腾讯 COS 的约定前缀及 `assets.aitoshuu.me`、`media.aitoshuu.me` 提供。依次运行仓库的上传 wrapper、CDN 验证、源站暂存与切换、公开地址验证；凭证仅由 wrapper 在进程内从 Keychain 使用。`--source-ref <HEAD commit>` 要求发布输入已提交。未被页面引用的 `public/sfx/` 音效草稿不进入发布包。

若默认资源域名证书异常，可用 `--assets-host media.aitoshuu.me` 让静态资源经同一存储桶已有的媒体 CDN 交付。仅允许这两个既有域名；所选域名计入版本摘要，上传和校验仍限定本次不可变版本前缀，保持 HTTPS 验证。

界面玻璃通过当前帧的 GPU 纹理副本实现局部折射；材质、背景扩散与唯一的光学边缘统一由 `LiquidGlassRenderer` 绘制，DOM 负责文字和普通控件，不再叠加玻璃边框、内阴影或内圈高光。面板、音乐按钮外壳和工具条统一使用清透材质，基础深色覆盖率为 14%，亮背景时自适应加深；外壳为 12px 小圆角矩形，按钮为 8px 小圆角矩形。Xiu 使用半透明填充和一条边缘，共享面板已有的玻璃，不额外叠加折射层。每帧不重复渲染地月场景；省电、减少透明度及增强对比设置会跳过界面折射，使用单层 CSS 实色后备；地标仍按自己的透明度偏好决定是否复用副本。“隐藏 UI”与“全屏查看”是独立操作，恢复设置会保留地点和时间输入。截图调用 `captureLuBirth()`，只输出干净场景。`getLuBirthPerformance()` 可检查玻璃绘制次数、纹理字节数与场景资源。

海面高光随视角、海面粗糙度和日月方向变化。夜间月光受月相、月食、当地海面的月亮高度以及来光和视线两段云层遮挡影响。合影中放大居中的月亮只用于构图，海面仍按真实月位计算反光。大气沿切线方向采样，低层暖色与高层蓝光随太阳高度变化。月面结合 Lambert 与 Lommel–Seeliger 近似保留地形层次。合影中极窄的月牙按像素覆盖率柔化，几何月相仍由天文算法确定。光照和曝光为视觉近似。

### 性能诊断

首页并行请求地月场景、星空背景和已获授权的定位结果。初始化镜头仍等待定位或超时，以免地点跳动。展开月况或题记后再预取观天，节省流量与 2G 环境跳过预取。地月与观天切换时保留一张不超过约 150 万像素的静帧，等下一幅画面就绪后淡出。省电和减少动态效果时直接切换。

运行 `node scripts/test-birth-stories.mjs` 校验 50 篇题记、2,555 个模拟生日和逐次满月计数。运行 `node scripts/prepare-story-ephemeris.mjs` 离线验证冻结星历，`node scripts/compare-story-horizons.mjs` 用独立取样的时刻核对插值。`node scripts/check-story-windows.mjs` 另测 600 组非格点及时间窗口边缘样本。用 `node scripts/compare-story-observers.mjs` 核对六处代表点的日月地平坐标，详见[星历抽查](reference/sky/story-ephemeris.md)。四个脚本的 `--urls` 可列出 Horizons 原请求。`node scripts/test-star-trail.mjs` 检查连读筛选和星表编号。`node scripts/test-star-trail.cjs <URL>` 在浏览器实走参宿七与天津四。配置 Chromium 后，`node scripts/test-birth-stories.cjs <URL>` 验证从题记直接进入往事及两地观天，`WIDTHS=320,390,1200` 可额外验证生产包的延迟加载。加上 `BIRTH_GUIDE=1` 验证两地的参宿七方位、仰角、跟随与月亮切换。`node scripts/test-history-textures.cjs <URL>` 验证历史场景的夜光和月球备用贴图。

运行 `node scripts/test-history-search.mjs` 验证检索、排序和命中说明，追加 `--previous` 对照旧实现。运行 `node scripts/test-history-pairing.mjs` 可对 1,095 个模拟出生时刻逐一检查月相最近的记录和日月相对地平线的位置。配置浏览器后，`node scripts/test-history-journey.cjs <URL>` 覆盖出生、古今、改时、原文检索、地月合影、观天和返回，同时校验白昼转场的地面颜色和手动视角恢复。

首页和合影都锁定所选地点与时刻的地表朝向。地球与月亮沿画面中线排列，背景镜头每秒转 0.18°，云层按纬度漂移。此动效不改变共享 UTC、真实月位或观天坐标。沉浸合影静置时，均衡和细腻档以 15 FPS 更新，省电档为 6 FPS。真实月位静置时仅更新云层，分别为 6 和 2 FPS。开启减少动态效果时停止自动流动和静置定时重绘。体感跟随期间保持交互帧率。可用 `getLuBirthPerformance()` 查看 `resting` 与 `targetFps`。

在生产预览中，用 `SLOW_BACKGROUND=1 SCENARIOS=granted node scripts/test-landing.cjs <URL>` 暂停星空模块，确认地月合照可先显示，留念会等星图。用 `SLOW_SKY_CSS=1 SCENARIOS=hangzhou node scripts/test-landing.cjs <URL>` 延迟观天样式并检查首次挂载。用 `SLOW_READING=1 node scripts/test-star-transfers.cjs <URL>` 等控件自动隐去再放行题记，核对操作区恢复和六次古今切换的星表上传量。

运行 `node scripts/test-current-location.mjs` 验证时间、位置与会话恢复，`node scripts/test-cloud-relief.mjs` 验证云层细节的无缝拼接与缓存。安装 playwright-core 并设置 `CHROMIUM_PATH` 后，使用 `node scripts/test-landing.cjs <URL>` 在本地生产预览模拟定位授权、超时、无权限和更改时刻，使用 `node scripts/test-portrait-lighting.cjs <URL>` 检查横竖屏构图、月相和光照。

本地已提供 playwright-core 和 Chromium 时，执行 `node scripts/test-immersive-browser.cjs http://localhost:5173/LuBirth/` 验证桌面、手机视口的留白、拖动、暂停、跨年和返回。可用 `NODE_PATH` 指向已有依赖目录，`CHROMIUM_PATH` 指定浏览器。

浏览器打开「留念」期间，`getLuBirthPerformance().previewPaused` 应为 `true`，`frames` 应保持不变。关闭预览后帧数会继续增长。古今目录初次渲染 12 条，每次接近末尾再追加 12 条，搜索和筛选始终覆盖完整目录。

生产构建自动对星表按列编码，逐项核验解码数据与源文件一致。开发环境直接使用原始 JSON。运行 `node scripts/test-moment-experience.mjs` 可检查星表精度、月相配对、当地月位、跨时区推算、预览暂停和明信片布局。

均衡档以 30 FPS 为目标，细腻档为 60 FPS，省电档为 24 FPS。实际 DPR 受总像素预算和持续帧率约束。静置合影时，除省电档外，在预算允许时至少恢复到 1 倍像素密度，交互时继续使用此前的性能估计。界面文字由浏览器按原生分辨率绘制。`getLuBirthPerformance()` 的 `frames`、`measuredFps`、`effectiveDpr` 和 `interactiveDpr` 可用于实测。运行 `node --experimental-strip-types scripts/test-adaptive-resolution.mjs` 检查策略边界。

地形 AO 与城市光晕使用 UV 缓存，在相关纹理或参数改变时重算。太阳方向、地形法线和边缘光实时更新。基础地月画面先载入，后续贴图失败时保留可用版本。使用 libwebp 和仓库中已有的源图即可重建贴图。

- `scripts/compress-textures.py` 生成 WebP，压缩后更大时保留 JPEG。`scripts/build_closeup_night_texture.py` 生成 4K 夜景后备图，加 `--day` 可生成 4K 全球日图和云图。
- `node scripts/build-earth-scalar-maps.mjs` 从现有 8K WebP 生成线性亮度夜灯和海陆遮罩。4K 和 8K 单通道纹理含多级渐远纹理分别约 10.7 和 42.7 MiB，与 2K 和 4K RGBA8 等量。节省流量、2G 和不支持流式解压的环境沿用原有格式。加载器校验解压长度。8K 升级失败时保留已经可见的 4K 单通道底图，基础文件损坏时可使用原有的 2K 图。
- `node scripts/build-day-strips.mjs` 将 8K 日图裁成八块互相重叠的 90° 经度带。符合条件的中低纬近景只取其中一块，边缘与基础全球日图混合。高纬和分区加载失败时优先使用 4K 全球图。
- 安装 `playwright-core` 并设置 `CHROMIUM_PATH` 后，对本地生产预览运行 `node scripts/test-night-texture.cjs <URL>`，可验证单通道数据、旧浏览器、节流和资源失败回退。

主页面默认启用薄层云。根据 UTC 时刻生成连续变化的云带位移和季节偏移，同一时刻共享全球云系，进入画面后另有缓慢漂移。主要位移在地球顶点着色器计算。云顶与阴影使用同一坐标场，256 × 256 的周期纹理预先合成不同尺度的圆顶和噪声，一次读取同时提供高度、坡度和薄云边缘细节。晴空区域跳过后续散射计算，保留邻近云层的投影。`?clouds=legacy` 恢复原叠层云。地球着色器沿视线穿过云层积分，云和阴影共用现有云图。高云可在地面入夜后继续受光，夜云与地表的反射光共同参考真实月位、月相与月食。地球轮廓外的云顶由现有大气着色器沿切线采样 3 次，省电档跳过。均衡档桌面和窄屏的云柱分别采样 4 次和 2 次，细腻档为 5 次和 3 次，省电档均为 2 次。云图是视觉模拟，无法还原当时天气。开发环境使用 `?spatialtest=1` 和 `?spatialtest=1&clouds=legacy` 对照，在相同时刻、构图、画质和实际分辨率下保持交互状态，查看 `getLuBirthPerformance().renderTiming` 的整景耗时。

普通访问不加载天文测试模块；需要时在控制台 `await runSolarFullTests()` 或 `await runMoonPhaseAutoTests()`，首次调用会按需加载。`?autotest=1`、`?fulltest=1` 仍可触发测试。`cloudLayersDebug.getPerformance()` 的 `reactRenders` 可检查体感运动是否触发云层重复更新；`getLuBirthPerformance()` 可观察纹理、几何与绘制次数。

云层仅在相机跨越近远景阈值时更新 React 状态；月球逐帧计算复用向量与四元数。地球使用现有 DEM 法线，不再下载未启用的传统法线图。关闭云层时先解除阴影贴图引用再释放资源，避免反复开关后显存占用增长。

## 开发入口

- 应用与场景切换在 `src/App.tsx`。地月场景在 `src/SimpleTest.tsx` 与 `src/scenes/simple/`，观天在 `src/spikes/sky/`。
- 出生和古今共享 `src/history/` 中的观测状态。天文换算在 `src/astro/`，纪念卡在 `src/components/keepsake/`。
- 运行 `node scripts/test-history-data.mjs` 可从仓库快照验证 150 条底表的原始文件、日序、地点与完整清单。运行 `node scripts/prepare-history-catalog.mjs --snapshot --check` 可只读查看重建差异。更新上游资料时仍使用明确提供的本地采集目录。
- 运行 `node scripts/prepare-history-evidence.mjs` 和 `node scripts/test-history-evidence.mjs` 校验补证版本、史料出处和 168 条应用记录的合并结果。
- 项目使用 React 18、Three.js、React Three Fiber、TypeScript 和 Vite。检查类型可运行 `npx --no-install tsc --noEmit`。

早期白板方案、诊断和 TODO 见 [2025 年档案](docs/archive/2025/)。旧的场景接口与迁移示例保留在 [历史说明](docs/archive/2025/scene-api-notes.md)。当前网页和微信小程序分别验收，进度见[收尾复核](docs/reviews/2026-12-14-verification.md)。

## 🤝 贡献

欢迎提交Issue和Pull Request来改进这个项目！

## 📄 许可证

本项目采用MIT许可证。
