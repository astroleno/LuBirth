# LuBirth 史料校正与公网验收

## 同日后续发布 · 移动端留念

从提交 `bcf1fc85` 发布 `lubirth-a45488085e539bab`。编辑时保留过渡画面，旧卡片不再提供大图链接、触屏保存或下载。新卡生成后，预览、大图和下载使用同一份最新图片。

- 306 个 CDN 资源的摘要、缓存、跨域与媒体 Range 均通过，候选源站 4 个文件比对一致。正式切换后检查三个域名和 19 项跳转。主站 HTML 的 SHA-256 为 `e1c2b0cdabe805e3de45513a6c84393c0c8dc98e470bf1a3f4d3b22073eadf82`。
- 在公网用 Chromium 模拟 390 像素手机触屏，修改地点显示，核对旧图失效、新图链接及 PNG 下载。未做实体手机验证。
- 回退前先核对 `/www/wwwroot/lubirth-current` 指向本版，上一版为 `/www/wwwroot/lubirth-releases/lubirth-ace4812bbaab94d9/web`。下方是上一版的发布记录。

## 史料版本

2026-12-14 从提交 `42ba12e32765c96d4f6bed1eb254e0cdeac39a20` 发布网页 `lubirth-ace4812bbaab94d9`。[主入口](https://aitoshuu.art/LuBirth/) 继续使用腾讯上海源站和既有公网路由。本轮冻结网页新增功能。史料依据、未决记录及小程序的独立状态见[收尾复核](../reviews/2026-12-14-verification.md)。

## 发布与复验

- 新建 306 个资源及清单。本机两次完整下载分别有两项超时，失败项不同。再从上海服务器用同一校验脚本经公网 HTTPS 下载，306 项共 150,463,982 字节的摘要、缓存、跨域和媒体 Range 全部通过。资源未提供 Timing-Allow-Origin，不能据此推断访客加载耗时。
- 源站主机指纹匹配。独立候选的首页、版本标记、llms.txt 和 sitemap.xml 四项摘要一致，检查 Nginx 后切换版本链接。运行 `node deploy/verify-public-release.mjs <包目录>`，主站与两旧域的入口、发现文件、19 项跳转、缺失文件 404、邻站首页及 TLS 均通过。
- 主站首页 SHA-256 为 `671b29294afe08b05feeed3c3d6b904bdd8a31635c34c179d0314d560997bf80`。两个旧域的 `/LuBirth/release-health.json` 均为 `596381b854ac1c79e006ccec265987c7a8b8231c53771f72608cdee966b73c03`。
- 桌面浏览器打开地月，在古今 153 条资料中搜索光绪帝，确认同时展示 1871 年 8 月 12 日及 14 日两说。切换观天、返回地月并打开留念，生成 2234 × 1118 预览。没有验证实体设备的传感器、长按保存或微信分享。

## 回退

先确认 `/www/wwwroot/lubirth-current` 仍指向本版 web 目录。通过现有发布工具使用[上一版](lubirth-immersion-20261212.md)的完整发布包复核并切回 `/www/wwwroot/lubirth-releases/lubirth-8ffd7e95746983cd/web`。保留既有 CDN 对象，复核首页、旧域标记和观天操作。
