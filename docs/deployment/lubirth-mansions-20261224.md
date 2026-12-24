# 二十八宿同看与地月暮光 · 2026-12-24

[正式入口](https://aitoshuu.art/LuBirth/) 由腾讯上海提供，源码 `63a542dc0db0a84f12e1363d05f8649882f83e00`，版本 `lubirth-b2d76fe5868e9475`。

## 改动与复核

Sol 完成第一轮修改后，检查了代码和浏览器截图。Claude Code 使用 `claude-opus-5-5` 对照地月、观天各六组截图。第二轮保留地平线薄层暖光，略提夜云细节，突出同看的心月狐与尾火虎，把翻页按钮移到原型图下方。保留天文坐标、图绘配准与原始素材。

- 同看时收起探索面板，在可用视野内按两幅图的天球投影取景。这个图绘示例会显示地平线下的目标，观测时刻和地点保持不变。
- 主宿名称原位置放不下时沿人物边缘寻找空位。保留月面及其他图绘的避让约束，空间不足时仍会隐藏标签。
- 旧版在浏览器测试中触发外层面板未关闭的断言。第一轮 844 × 390 的心月狐名称缺失，第二轮回归覆盖 320 × 568、390 × 844、844 × 390、1200 × 700，均通过。
- 本地类型检查、构建、星宿布局、天空呈现、月位、天文坐标、月食、近景构图、地表光照、动效及减少动态效果通过。另复查 2026-10-24 的归档场景证据，未将历史样本计为本次浏览器运行。

## 公网验证

候选源站 4 个文件摘要匹配。清单 SHA-256 为 `2a45c916241efd2f6057fad9bc9eb31dc236ac8b8c67935028a4c3eebf35b5c3`。

从腾讯上海经 HTTPS 核对 CDN 306 项共 150469750 字节，大小、SHA-256、CORS、不可变缓存及音频 Range 通过。公网 HTML SHA-256 为 `c233e87f55ddb9f8337c463a2d788725b58870a973ce192d52fc2b92683d47bc`。三个域名、19 项跳转、版本、发现文件、404、首页与 TLS 通过。OutSet、InfiDao 和 WavingTune 的三个域名入口均到达各自页面并返回 200。

公网复测使用静音 Chromium。指定 NODE_PATH 和 CHROMIUM_PATH 后在仓库根目录运行以下命令。

```sh
node scripts/test-mansion-portrait.cjs https://aitoshuu.art/LuBirth/
SMALL=1 node scripts/test-mansion-portrait.cjs https://aitoshuu.art/LuBirth/
node scripts/test-portrait-lighting.cjs https://aitoshuu.art/LuBirth/
```

四种尺寸的图册与同看测试通过。上海五个固定时刻、两种尺寸共 10 组，太阳方向、地月水平居中及月相检查通过。未做实体手机、发热或声音输出测试。

回退前确认 `/www/wwwroot/lubirth-current` 仍指向本版，核对[上一版](lubirth-visual-20261224.md)的不可变资源及 `/www/wwwroot/lubirth-releases/lubirth-bab6a6405c850aaf/web`，原子切回后重新验收。
