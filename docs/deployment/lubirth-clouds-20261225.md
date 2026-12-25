# 近地云海与昼夜曝光 · 2026-12-25（上海）

[正式入口](https://aitoshuu.art/LuBirth/) 使用腾讯上海源站，版本 `lubirth-28179493364327c8`，源码 `3b9a6c1570056ce6781ac445e9edf922459ea678`。

## 视觉与回归

Sol 完成首轮修改。代码和实际渲染审核后，Claude Code 使用 `claude-opus-5-6` 分三批对照上版、首轮横竖屏与 NASA 的[白天云海](https://science.nasa.gov/earth/earth-observatory/watching-the-world-go-by/)、[暮色月牙](https://science.nasa.gov/earth/earth-observatory/earths-limb-with-a-crescent-moon-150240/)和[欧洲夜景](https://science.nasa.gov/earth/earth-observatory/northwestern-europe-at-night-51892/)。第二轮从项目已有 8K 素材生成近景日景和云图，调整海面反光、地平线雾色、夜侧蓝光和灯光亮部。保留大月亮、合影中心和观天坐标。

本地类型检查、生产构建、126 项构图、月球定位、天文坐标、地平线与月食、星空显示、WebGL 地表光照通过。横竖屏都检查了首页和合影运动、减少动态效果以及两张 4K 图同时加载失败时的基础画面。使用 Chromium 的 390 × 844、1200 × 700 两种视口，未实测手机显存、温度和音频。

## 发布与回退

- 发布清单 SHA-256 为 `ae664a71adfa3d9ec82cb361bc6596ff2585b8dca454f853a460f8a5d3c00ded`。四个源站文件摘要一致，Nginx 配置通过，保留已有默认主机名冲突警告。
- CDN 的 307 个非音频对象通过长度与 SHA-256 校验，全部 308 项检查缓存和跨域头。音频仅检查 HEAD 长度和分段响应支持。
- 正式页 HTML SHA-256 为 `465012f67f0a82deae180d9fba60e64a448d569b9745619f42aa9c5edc1867c1`。三个域名、19 条跳转、TLS、发现文件、404 和九个相邻页面通过。aitoshuu.me 的小写路径一次检查中连接中断，重试通过。
- 公网首次等待开场结束超时，分组复测后五个上海时刻的十组合影均通过光照、月相和地月水平居中检查。三个日间及暮色时刻的横竖屏均收到两张 4K 图的成功响应。2000-01-23 12:30 竖屏样本中，弧顶上方约 2 像素的中央 11 列灰度中位数从 115 升至 131，2000-01-21 22:00 则从 76 降至 69。
- 回退时先确认当前链接仍指向本版，核实[上一版](lubirth-orbit-20261225.md)的资源及 `/www/wwwroot/lubirth-releases/lubirth-7e0cf4e66a70b9cd/web`，再原子切回并复验。
