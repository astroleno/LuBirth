 # 🌍 地球月球场景 - 单一光源版本

## 公网部署规则

正式入口：[tongye.me/LuBirth](https://tongye.me/LuBirth) · [aitoshuu.me/LuBirth](https://aitoshuu.me/LuBirth)。

1. **固定分工**：两个主域名的 DNS、HTTPS 证书和公网入口保留在阿里云 `47.103.120.24`；这 9 个项目的应用或静态源站统一在腾讯云上海 `122.51.59.89`。阿里按项目路径反向代理，浏览器保留当前访问域名；不得把访客跳到服务器 IP、`aitoshuu.art` 或另一个主域名。
2. **路径约定**：`/ArtDuo`、`/SonoScope`、`/FamilyTree`、`/Focuence`、`/OutSet`、`/CordIndex`、`/CoScroll`、`/LuBirth`、`/InfiDao` 是唯一正式大小写。纯小写和其他大小混写用 308 在同域归一；只改项目名前缀，保留子路径大小写、编码和完整查询参数。末尾斜杠沿用各项目路由约定；缺失静态资源返回真实 404。
3. **域名与代理**：链接、接口、canonical 和 OG URL（若有）使用当前公网域名。入口覆盖传入的代理头；源站只信任受控网关的原始域名和客户端地址。跨云 HTTPS 校验真实证书与 SNI，不能关闭证书验证。Cookie、浏览器存储和离线缓存继续按域名隔离；流式接口关闭代理缓存与缓冲。
4. **项目范围**：只调整本项目的源站目录、服务和精确路由，保留两个首页、其他项目、DNS、证书续期及安全规则。服务器迁移不改变网站名称、个人网站属性和页面内容。COS/CDN 使用已有不可变版本前缀，保留 MIME、编码、CORS、缓存和音频 Range；密钥、私有环境、数据库、日志及临时传输包不得进入 Git 或公开目录。
5. **发布顺序**：从已确认的源码或线上冻结版本生成产物，记录源码提交、release ID 和 SHA-256；先上传并逐文件核对腾讯候选，验证依赖与健康状态，再原子切换本项目版本链接或网关 include。共享 Nginx 修改前重新读取现网、备份受影响文件，通过 `nginx -t` 后才重载，保留可用回滚版本，不能覆盖并行维护。
6. **验收与交付**：两个域名分别检查正式、小写、大小混写入口、深层页面、查询参数、版本标记、JS/CSS 与项目关键功能，核实最终地址仍在本站，并确认请求实际到达腾讯。邻站和首页必须回归；新功能按本项目测试要求验收。清理本轮测试服务、临时访问凭据及传输包，记录实际未测项；仅将本轮相关文件 commit、push，核对远端提交后交付。

腾讯 HTML、sitemap、llms 和版本标记位于 `/www/wwwroot/lubirth-current`，指向 `lubirth-releases/<release-id>/web`。既有腾讯 COS/CDN 继续提供脚本、贴图、模型与音频；两个域名的页面元数据分别使用当前访问域名。

腾讯源站的现有维护入口是腾讯云控制台「轻量云 → 服务器 → 上海 Ubuntu-W5AD（122.51.59.89）→ 登录」，在 OrcaTerm 选择「免密连接（TAT）」、用户 `ubuntu`。发布可通过该已登录会话完成源站暂存、哈希校验和版本链接切换；本机 SSH 不可用时继续使用此入口。`deploy/apply-origin-release.mjs` 的 SSH 目标也固定为腾讯源站，沿用现有可用身份，维护时保留其他项目及回滚版本。

项目部署细节见[部署记录](docs/deployment/tencent-origin-migration-20261026.md)。旧文档或工具草案若仍把活动源站写成阿里，应按本节腾讯源站架构审阅后使用，不得直接覆盖现网。


这是从原项目迁移的单一光源地球月球场景，保留了所有核心渲染效果，简化了光照系统架构。

## 🎯 项目特点

- **单一光源管理** - 简化的光照系统，易于控制和调节
- **完整的地球渲染** - 日/夜景混合、云层、大气效果、晨昏线
- **真实的月球系统** - 基于天文数据的月相和位置
- **灵活的相机控制** - 支持多种构图和视角
- **高质量贴图支持** - 8K/2K地球、月球、云层贴图

## 🚀 快速开始

### 公网地址与大小写规则（交接约定）

**正式入口：[aitoshuu.me/LuBirth/](https://aitoshuu.me/LuBirth/) 与 [tongye.me/LuBirth/](https://tongye.me/LuBirth/)。两域名提供腾讯同一版本并保留当前域名；公开路径固定使用驼峰 `LuBirth`，并以 `/` 结尾。**

| 入口 | 访问规则 |
| --- | --- |
| `aitoshuu.me/LuBirth/`、`tongye.me/LuBirth/` | 直接提供应用，保留当前域名 |
| 两个域名的 `/lubirth`、`/lubirth/` 及其他大小写变体 | 保持可访问，通过 HTTP 308 在同域统一到 `/LuBirth/` |
| 两个域名的 `/LuBirth` | 通过 HTTP 308 补齐末尾 `/` |

跳转必须保留子路径和查询参数；浏览器继承原链接的锚点（`#...`，不会发送给服务器）。例如，`https://tongye.me/lubirth?scene=sky&history=1#case-check` 最终显示为 `https://tongye.me/LuBirth/?scene=sky&history=1#case-check`。

新增导航、分享链接、canonical、Open Graph、结构化数据、`llms.txt`、`sitemap.xml` 和本地 Vite 默认 `base` 均统一使用 `/LuBirth/`。小写路径仅作为公网兼容入口，不再作为新的主地址。

维护入口：[aitoshuu 路由](deploy/nginx/aitoshuu-lubirth-routes.inc)、[tongye 路由](deploy/nginx/tongye-lubirth-routes.inc)、[公网发布校验](deploy/verify-public-release.mjs)。调整路由后须验证两个域名、大小写兼容、末尾斜杠、子路径、查询参数与锚点，确认无跳转循环；现行双域名规则见[腾讯迁移记录](docs/deployment/tencent-origin-migration-20261026.md)，本轮结果见[输入体验发布记录](docs/deployment/lubirth-history-ux-20261028.md)。此前跨域跳转记录仅作历史参考。

### 地月与当地天空联动

地月和观天共用一份 UTC 与地点。太阳保持固定方位，仰角随真实太阳赤纬变化；地球、恒星背景和真实月球通过同一个天文坐标变换对齐。地轴保持直立，相机与星空独立于地球。

月球默认采用「合影位置」，方便沉浸观看；「画面设置／画面 → 月球位置」可切换为「真实位置」。真实模式保持物理位置、月距和尺寸比例，可能不在当前画面中；点「定位月球」主动转向当地天空，地平线下会提示。两种模式共用月相与天文状态；月面姿态和纹理仍有近似，真实位置不代表完整模拟天平动。

古今同源中，只有缺少时刻的具体事件默认按所选地点晚上 20:00 演示，并明确标记「默认演示」；人物出生及个人出生输入不自动补时刻。默认沿用地方平太阳时解释，也可指定 UTC 偏移。默认演示不会改写史料记录，地点与日期确认仍然必需。

选择历史记录后，沿用出生合照的构图呈现所选地理位置与对应月相，直接进入沉浸地月近景；可再从「从此地观天」进入当地天空。地月背景默认开启所选文化的星官连线及可用图绘，保持真实星位与视场裁切；切换文化保持当前视图。

「观天」保留已有视角；「从出生点观天」首次进入面向当地北方；「定位月球」才主动改变目标。个人和历史观察分别保存地月／观天的构图，月球位置偏好跨视图保留。

首次打开「填写时刻」时，日期和钟点留空。可选公历或农历，默认地点为上海。点击「更改」选择出生地点，在「时区与坐标」核对当地的时间规则。若钟点落在时区切换跳过或重复的时段，面板会自动展开，需要修正钟点或选择对应的那一次。

填写出生时刻后，镜头沿经线靠近出生地，约 4 秒后停下。点日期、合影月亮或地标可收起和展开题记。点钟点一行可看真实月位和月面受光，并可把题记切换为农历干支日期。「相近月相」从精选事件里按盈亏方向和月相角挑出三条。若出生时太阳已落、月亮在地平线上方，优先展示满足同样条件且月相角相差不超过 30° 的一条。历史时刻按默认演示值或记录值计算，完整目录仍按月相角排序。确认演示地点和钟点后，可在该记录与出生时刻间往返。合影构图的月亮位置固定，真实月位模式沿用天文计算。古代地球使用现代地表贴图，1900 年以前隐去现代城市夜光。

「相近月相」打开后，浏览器才会在独立线程中搜索未来 18 个朔望月。候选时刻须满足太阳高度低于或等于 −6°、月亮高度至少 5°、受光比例至少 2%、盈亏方向一致、月相角相差不超过 8°，并排除月食。出生时月亮在地平线上方时，同时比较方位与高度。仅展示一个适合观测的时刻，天气和周围遮挡需自行判断。「按月位观天」对准当地月亮，返回后保留原出生时刻和月球偏好。

从地月题记进入沉浸观天，月亮可见时对准当地的真实月位。点左上角「星座」显示月心所在现代星座的连线与 IAU 天区轮廓。「二十八宿」显示宋代体系的主星官连线，不能据此推断现代月亮落宿。点「留白」收起图层。退出沉浸后恢复原来的星图与月球偏好。

底部年份可对照出生地前后一甲子的同一农历月日与当地钟点。按农历年换干支，公农历对照范围为 1901–2100 年。无对应闰月或日期、当地钟点不存在、重复时刻无法判定时，跳过该年。切换年份保留视角。两次月亮都可见且相距至少 1° 时，星座和二十八宿图上用淡金圆环标出出生月位。点击仰角或星座名称可重新定位月亮。对照只在观天时有效，返回地月不改写出生资料。

地平线附近的夜色随月面受光、月球高度与月食阴影变化，属于视觉表现。静置约七秒后控件淡出，触摸、移动鼠标或使用键盘可唤回。系统减少动态效果或省电画质会跳过镜头推进与古今叠化。音乐在时刻切换时连续播放。同源及已验证跨域许可的曲目在播放时使用 Web Audio 高架滤波器，按日光和月光缓慢调整高频，暂停时挂起音频处理。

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

手机竖屏使用上方场景和底部可收起的面板，横屏使用左右布局。地点、时间、对齐、截图及音乐均可在手机上使用。面板中的“画面品质”提供均衡、省电、细腻三档；手机默认均衡档全景使用 2K 贴图、最多 192 段地球网格、沿视线采样 2 次的薄层云与 30 FPS 渲染目标。放大后仅夜景升级为 4K，强度保持 3.0；省电档仍使用 2K。切到后台会暂停渲染。画质配置集中在 `src/performance/renderProfile.ts`，贴图加载策略在 `src/scenes/simple/utils/textureLoader.ts`。

按“Xiu!!!”进入放大后的月地同框；手机可在折叠面板中点“开启体感”，允许浏览器访问设备姿态后用倾斜驱动视差。“重校准”以当前手持角度为中心；无法获取传感器时，画面保持静态。视差仅改变观察相机及月球的展示偏移，不修改天文位置、月相或太阳方向。近景按需加载 `public/models/nasa-moon-topo-128.glb`，普通视图仍使用原有球体。模型从 [NASA SVS 14959](https://svs.gsfc.nasa.gov/14959/) 的地形 GLB 重采样为 16,384 个三角面，并将内嵌彩色图降为 2K；生成脚本为 `scripts/build_nasa_moon.py`（需 numpy、scipy、Pillow）。模型署名：NASA's Goddard Space Flight Center；此署名不表示 NASA 对本站背书。

进入放大视图时会清除全景动画累积的自转余量，恢复日期对应的地球朝向，使出生地标继续按既定 70° 参数左右居中。

地名标注按月球模型的实际投影边界保留至少 16px 间距；空间较紧时缩短针身，矮屏则将地名放到锚点下方。文字大小、地理锚点、月球位置和地球占比不随避让改变。`node --experimental-strip-types scripts/verify-marker-layout.mjs` 验证标注布局，`scripts/verify-closeup-composition.mjs` 验证原构图与地标参数。

手机面板使用独立的可见构图区域；相机控制模块持有该区域的投影，避免自适应分辨率或品质切换将宽高比覆盖为整块画布，造成地月画面被拉伸。`getLuBirthPerformance().projectionAspect` 可与画布的 CSS 宽高比对照检查。

本地构建产物位于 `dist/`，Vite 的 `base` 为 `/LuBirth/`，公网地址遵循上方「公网地址与大小写规则」。正式发布通过 `deploy/package-release.mjs --output <仓库外目录>` 生成不可变版本：HTML 和版本标记放在腾讯源站，阿里仅按路径转发，资源通过腾讯 COS 的约定前缀及 `assets.aitoshuu.me`、`media.aitoshuu.me` 提供。依次运行仓库的上传 wrapper、CDN 验证、源站暂存与切换、公开地址验证；凭证仅由 wrapper 在进程内从 Keychain 使用。`--source-ref <HEAD commit>` 要求发布输入已提交。未被页面引用的 `public/sfx/` 音效草稿不进入发布包。

若默认资源域名证书异常，可用 `--assets-host media.aitoshuu.me` 让静态资源经同一存储桶已有的媒体 CDN 交付。仅允许这两个既有域名；所选域名计入版本摘要，上传和校验仍限定本次不可变版本前缀，保持 HTTPS 验证。

界面玻璃通过当前帧的 GPU 纹理副本实现局部折射；材质、背景扩散与唯一的光学边缘统一由 `LiquidGlassRenderer` 绘制，DOM 负责文字和普通控件，不再叠加玻璃边框、内阴影或内圈高光。面板、音乐按钮外壳和工具条统一使用清透材质，基础深色覆盖率为 14%，亮背景时自适应加深；外壳为 12px 小圆角矩形，按钮为 8px 小圆角矩形。Xiu 使用半透明填充和一条边缘，共享面板已有的玻璃，不额外叠加折射层。每帧不重复渲染地月场景；省电、减少透明度及增强对比设置会跳过界面折射，使用单层 CSS 实色后备；地标仍按自己的透明度偏好决定是否复用副本。“隐藏 UI”与“全屏查看”是独立操作，恢复设置会保留地点和时间输入。截图调用 `captureLuBirth()`，只输出干净场景。`getLuBirthPerformance()` 可检查玻璃绘制次数、纹理字节数与场景资源。

海面反光包含正视角的低反射底值，并保留原有菲涅尔高光铺展；薄层云模式压低了地球边缘的高光与大气弧光。月面结合 Lambert 与 Lommel–Seeliger 近似保留地形层次；这属于视觉材质近似，不是辐射标定模型，几何月相仍由原天文算法确定。

### 性能诊断

沉浸地月静置后，均衡和细腻档以 6 FPS 更新云层，省电档为 2 FPS。关闭云层或开启减少动态效果时停止定时重绘。体感跟随期间保持交互帧率。可用 `getLuBirthPerformance()` 查看 `resting` 与 `targetFps`。

浏览器打开「留念」期间，`getLuBirthPerformance().previewPaused` 应为 `true`，`frames` 应保持不变。关闭预览后帧数会继续增长。古今目录初次渲染 12 条，每次接近末尾再追加 12 条，搜索和筛选始终覆盖完整目录。

生产构建自动对星表按列编码，逐项核验解码数据与源文件一致。开发环境直接使用原始 JSON。运行 `node scripts/test-moment-experience.mjs` 可检查星表精度、月相配对、当地月位、跨时区推算、预览暂停和明信片布局。

均衡档统一以 30 FPS 为目标，细腻档为 60 FPS，省电档为 24 FPS。高 DPI 窗口受总像素预算约束，并按持续帧率缓慢调整实际 DPR；界面文字仍由浏览器按原生分辨率绘制。`getLuBirthPerformance()` 的 `frames`、`measuredFps`、`effectiveDpr` 可用于实测，目标帧率不等于实际帧率。运行 `node --experimental-strip-types scripts/test-adaptive-resolution.mjs` 可验证分辨率策略边界。

地形 AO 与夜光模糊使用 UV 缓存，相关纹理/参数改变时重算；太阳方向、地形法线和边缘光保持实时。2K 资源先加载基础地月画面，再加载细节；`scripts/compress-textures.py` 可用 libwebp 重建优先 WebP，高度/高光/法线保持无损，压缩后更大则保留 JPEG。`scripts/build_closeup_night_texture.py` 用 libwebp 从已有 8K 夜景生成独立 4K 资源，避免放大时解码整张 8K 图；升级就绪前继续显示 2K，随后释放旧纹理。夜光模糊为 0.002、发光层不透明度为 0.35，保留城市灯点。加载提示显示真实基础资源完成数，并提供慢连接重试及月球地形状态。

主页面默认启用薄层云。根据 UTC 时刻生成连续变化的云带位移和季节偏移，同一时刻共享全球云系，进入画面后另有缓慢漂移。主要位移在地球顶点着色器计算，云顶与阴影使用同一坐标场，无额外纹理。`?clouds=legacy` 恢复原叠层云。地球着色器沿视线穿过云层积分，云和阴影共用现有云图。高云可在地面入夜后继续受光，夜云亮度参考真实月位、月相与月食。地球轮廓外的云顶由现有大气着色器沿切线采样 3 次，省电档跳过。均衡档桌面和窄屏的云柱分别采样 4 次和 2 次，细腻档为 5 次和 3 次，省电档均为 2 次。云图是视觉模拟，无法还原当时天气。开发环境使用 `?spatialtest=1` 和 `?spatialtest=1&clouds=legacy` 对照，在相同时刻、构图、画质和实际分辨率下保持交互状态，查看 `getLuBirthPerformance().renderTiming` 的整景耗时。

普通访问不加载天文测试模块；需要时在控制台 `await runSolarFullTests()` 或 `await runMoonPhaseAutoTests()`，首次调用会按需加载。`?autotest=1`、`?fulltest=1` 仍可触发测试。`cloudLayersDebug.getPerformance()` 的 `reactRenders` 可检查体感运动是否触发云层重复更新；`getLuBirthPerformance()` 可观察纹理、几何与绘制次数。

云层仅在相机跨越近远景阈值时更新 React 状态；月球逐帧计算复用向量与四元数。地球使用现有 DEM 法线，不再下载未启用的传统法线图。关闭云层时先解除阴影贴图引用再释放资源，避免反复开关后显存占用增长。

## 📁 项目结构

```
neo/
├── src/
│   ├── scene/           # 场景组件
│   │   ├── Scene.tsx   # 主场景（单一光源版本）
│   │   ├── MoonBaker.tsx # 月球烘焙器
│   │   └── MoonWrapper.tsx # 月球包裹球
│   ├── astro/          # 天文计算
│   │   └── ephemeris.ts # 星历计算
│   ├── App.tsx         # 主应用组件
│   ├── main.tsx        # 应用入口
│   └── styles.css      # 样式文件
├── public/             # 静态资源
│   └── textures/       # 贴图文件
├── package.json        # 项目配置
├── tsconfig.json       # TypeScript配置
├── vite.config.ts      # Vite配置
└── README.md           # 项目说明
```

## 🎨 核心功能

### 地球渲染
- **日/夜景混合** - 基于光照方向的自动切换
- **云层系统** - 带光照的云层渲染，支持偏移控制
- **大气效果** - 弧光、辉光、近表面halo
- **晨昏线** - 可调节的晨昏线柔和度和亮度

### 月球系统
- **真实位置** - 基于天文数据的月球位置计算
- **月相显示** - 自动计算月相和光照
- **高度贴图** - 支持月球表面细节
- **烘焙渲染** - 高质量月球渲染

### 相机控制
- **灵活构图** - 支持多种地球和月球位置
- **分层渲染** - 地球和月球独立渲染层
- **视角控制** - 支持多种观察角度

## ⚙️ 配置参数

### 基础设置
- `earthSize` - 地球屏幕大小比例
- `moonScreenX/Y` - 月球屏幕位置
- `moonDist` - 月球距离
- `useTextures` - 是否启用贴图

### 光照控制
- `lightAzDeg` - 光源方位角 [0-360°]
- `lightElDeg` - 光源仰角 [-90°到90°]
- `lightIntensity` - 光照强度 [0-5]
- `lightTempK` - 色温 [2000K-10000K]

### 渲染效果
- `cloudStrength` - 云层强度
- `rimStrength` - 弧光强度
- `earthGlowStrength` - 地球辉光强度
- `terminatorSoftness` - 晨昏线柔和度

## 🔧 技术栈

- **React 18** - 用户界面框架
- **Three.js** - 3D图形库
- **React Three Fiber** - React的Three.js集成
- **TypeScript** - 类型安全的JavaScript
- **Vite** - 快速构建工具

## 📚 使用说明

### 1. 基础场景设置
```typescript
import { EarthMoonScene } from './scene/Scene';

<EarthMoonScene
  comp={{
    earthSize: 0.33,
    moonScreenX: 0.5,
    moonScreenY: 0.78,
    lightAzDeg: 180,
    lightElDeg: 23.44,
    lightIntensity: 1.3
  }}
  mode="celestial"
/>
```

### 2. 天文模式
天文模式会自动计算太阳和月球位置，适合展示真实的天文现象。

### 3. 手动模式
手动模式允许精确控制光照方向和强度，适合艺术创作和教学演示。

## 🧩 新增接口与接入指南（2024-12-19）

本版本在移除“地球辉光”渲染后，新增了三套可直接调用的接口，分别用于：

- 日期→地球/日月状态（世界系方向向量）
- 构图对齐：将某经纬度（如出生点）放到中央经线、约北纬 70° 的构图区（ShotRig）
- 日期→月相（明亮比例与相位角）

### 1) 日期→地球状态

文件：`src/scenes/simple/api/earthState.ts`

导出：

```ts
type EarthState = {
  sunDirEQD: { x: number; y: number; z: number };
  moonDirEQD: { x: number; y: number; z: number };
  illumination: number; // 月面明亮比例 0..1
};

function getEarthState(localISO: string, latDeg: number, lonDeg: number): EarthState;
```

说明：
- 传入“本地时间字符串（形如 YYYY-MM-DDTHH:mm）+ 观察者经纬度”，自动换算为 UTC 并调用 `astronomy-engine`，返回世界系（EQD）中的太阳/日月方向向量（已归一化）与月相明亮比例。
- 这些向量可直接用于单光照系统（如 `directionalLight` 的方向或材质 uniform）。

使用示例：

```ts
import { getEarthState } from '@/scenes/simple/api/earthState';

const state = getEarthState('2024-12-19T12:00', 31.2, 121.5);
// state.sunDirEQD 可直接作为光照方向来源
```

### 2) 构图对齐 ShotRig（中央经线 + 约北纬 70° 构图）

文件：`src/scenes/simple/api/shotRig.ts`

导出：

```ts
type ShotRigParams = { targetLatDeg: number; targetLonDeg: number };

function createShotRig(): {
  rig: THREE.Group;
  alignToLatLon: (earth: THREE.Object3D, camera: THREE.Camera, params: ShotRigParams) => void;
};
```

说明：
- 横向把目标经度放到中央经线；纵向按目标纬度构图，客户端放大视图默认使用约 70°N。
- 适用于一键把出生点放到画面上部中央的构图需求。

使用示例：

```ts
import { createShotRig } from '@/scenes/simple/api/shotRig';

const { rig, alignToLatLon } = createShotRig();
// 假设 earthMesh 是地球根节点对象，camera 为主相机
alignToLatLon(earthMesh, camera, { targetLatDeg: 70, targetLonDeg: 180 });
```

### 3) 日期→月相

文件：`src/scenes/simple/api/moonPhase.ts`

导出：

```ts
type MoonPhaseInfo = {
  illumination: number;     // 0..1 明亮比例
  phaseAngleRad: number;    // 相位角（弧度）
};

function getMoonPhase(localISO: string, latDeg: number, lonDeg: number): MoonPhaseInfo;
```

说明：
- 月相统一使用 `astronomy-engine` 的 `Illumination` 与 `MoonPhase`：物理相位角为满月 0°、新月 180°；月相周期角为新月 0°、上弦 90°、满月 180°、下弦 270°。UI 与材质共用同一结果。
- 相机锁定展示采用盈月右亮、亏月左亮的固定图示方向，明亮比例按地心月相计算；不模拟当地地平线倾角、天平动或月食。输入时间仍按现有经度时区规则转换为 UTC。
- 月面使用中性光色，NASA 贴图保留少量原始色差，并经过标准色彩空间输出；屏幕锚定月球在透明星空之后绘制，避免星空层压暗月面。夜面仅保留极弱轮廓，避免将新月显示成亮球。
- `runMoonPhaseAutoTests()` 包含 [USNO 2026 年月相时刻](https://aa.usno.navy.mil/api/moon/phases/year?year=2026) 的独立日期对照、明亮面积、盈亏方向及本地时间转换回归。

使用示例：

```ts
import { getMoonPhase } from '@/scenes/simple/api/moonPhase';

const phase = getMoonPhase('2024-12-19T12:00', 31.2, 121.5);
// phase.illumination / phase.phaseAngleRad
```

### 4) 接入主程序建议

在 `SimpleTest.tsx` 中：
- 使用 `getEarthState()` 更新光照方向（例如保存到 `sunEQD` 状态后传入 `useLightDirection`）。
- 提供按钮调用 `createShotRig().alignToLatLon(earth, camera, { targetLatDeg: 80, targetLonDeg: 180 })` 完成一键构图。
- 使用 `getMoonPhase()` 将 `illumination/phaseAngle` 同步到 UI，或透传给月球材质以控制明暗过渡与高光。

### 5) 变更说明

- 按需求“完全移除地球辉光渲染”。保留大气弧光与近表面软光晕。UI 如需同步隐藏辉光滑条，可在 `SimpleTest.tsx` 去除对应控件。

## 🎯 迁移说明

### 从原项目迁移的优势
- **架构简化** - 从复杂的双光照系统简化为单一光源
- **功能完整** - 保留了所有核心渲染效果
- **易于维护** - 简化的代码结构，更容易理解和修改
- **性能提升** - 减少光照计算复杂度

### 主要变化
1. **光照系统** - 统一为单一光源管理
2. **参数简化** - 减少了光照相关的复杂参数
3. **代码清理** - 移除了双光照相关的复杂逻辑

## 🤝 贡献

欢迎提交Issue和Pull Request来改进这个项目！

## 📄 许可证

本项目采用MIT许可证。
