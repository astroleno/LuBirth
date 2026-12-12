# 沉浸与音乐 · 2026-12-12

[正式入口](https://aitoshuu.art/LuBirth/)由腾讯上海提供。两个旧入口跳转到正式站，版本标记仍可从 [aitoshuu.me](https://aitoshuu.me/LuBirth/release-health.json) 和 [tongye.me](https://tongye.me/LuBirth/release-health.json) 直接核对。

| 核对项 | 结果 |
| --- | --- |
| 应用提交 | `7139e698faa53cee97e1ededa647825db0456173` |
| 发布版本 | `lubirth-8ffd7e95746983cd` |
| 源码摘要 | `8ffd7e95746983cd13f517b0748e011c0ea08f5628c67183c92e2ad4921e1b20` |
| 正式入口 HTML SHA-256 | `80607aec2f6a1bf5808c2d3e4921dd232a9893f8460fd5d01307c5604cc4f678` |
| 版本标记 SHA-256 | `858d9c67d99c3a13887661bc0951a83ab6547ea1eeb26602c2a4a53a922494bb` |
| 保留的[上一版](lubirth-epoch-20261212.md) | `lubirth-99e95c71984ba02c` |

## 发布与回退

- 上传 306 个资源和一份清单。个别下载超时后重新取回，全部资源通过字节数、SHA-256、跨域与缓存核对，音频支持分段请求。
- 核验旧链接、旧版提交、候选目录的四个文件及 Nginx 配置后，原子切换腾讯上海的 `/www/wwwroot/lubirth-current`。未重启主机，未修改共享路由。回退时需重新确认活动版本、旧目录和资源可用性，再切回上一版。
- 正式站和两个旧域名共 19 条重定向通过测试。首页及邻站共 20 个地址中，一处首页初次连接失败，单独重试成功。最终状态码、落地地址及正文哈希均与发布前一致。

## 体验核验

Chromium 桌面和模拟触屏均从旧入口进入正式站，完成填写出生时刻、收起界面、点月亮、观天、前后甲子对照、返回、留念及键盘退出。两个视口各检查 23 个状态，无页面报错。音乐沿用同一播放器，Web Audio 输出有信号，高频增益随天光变化。单独运行 `node scripts/test-immersive-browser.cjs https://aitoshuu.art/LuBirth/`，确认手动暂停在切换年份后仍生效。

正式站 `runSolarFullTests()` 的太阳测试通过 40/40，月相通过 11/11，固定方位、季节与无倾斜均通过。本地 Apple M4、均衡画质下，桌面与模拟手机各采 240 个 GPU 样本，交互约 30 FPS，静置目标 6 FPS，GPU 耗时 P95 分别为 11.93 和 4.21 ms。未测实体手机、Safari 或扬声器输出。
