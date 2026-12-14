# Agents 协作指南（LuBirth）

维护「填写出生时刻和地点 → 地月合照 → 观天 → 留念」与古今资料。当前操作和发布规则见 [README](README.md)，历史准确性边界见[史料复核](reference/history/evidence-audit.md)。

## 开发与验证

- 运行 `npm ci`、`npm run dev`，按 Vite 输出地址访问 `/LuBirth/`。用 `npx --no-install tsc --noEmit` 和 `npm run build` 检查类型与构建。
- `src/App.tsx` 管理视图与面板，`src/SimpleTest.tsx` 接入地月场景，`src/spikes/sky/` 管理观天。月球有合影位置与真实位置。旧 PIP 方案已归档。
- `src/main.tsx` 按需加载天文诊断。使用 `?autotest=1`、`?fulltest=1`，或在浏览器控制台运行 `await runSolarFullTests()`、`await runMoonPhaseAutoTests()`。
- 观测时间以共享 UTC 为准。出生资料按选定地点及当地时制换算。历史资料保留原始记录、证据层和观测来源，不用现代同名地点代替未核实场址。
- 对变更涉及的功能运行对应回归脚本。设备模拟和历史采样单独列出，真机交互、发热及声音输出需要独立记录。

## 设计约束（不要做什么）
- 不增加第二盏“月球专用光”。
- 不将相机、星空挂到地球组内。
- 不在 `useFixedSun` 模式下改动平面方位 yaw（除非明确采用季节模式且仅改变仰角）。
- 不在渲染层重新引入“按 altDeg 关灯”。

## 坐标与数学约定
- 世界坐标：Y-up；ECEF(Z-up) → World(Y-up) 映射为 `World(x,y,z)=ECEF(x,z,y)`。
- 光照方向向量统一使用“从太阳射向地球”的方向：`-sunWorld`；固定模式直接使用 `fixedSunDir`。
- 方位角 Az：0°=北、顺时针；仰角 Alt：[-90°,90°]。

## 发布与回退

按 [README 的公网部署规则](README.md#公网部署规则) 对照 `docs/deployment/` 最新成功记录，确认源站与当前版本。保留上一版及其不可变资源，完成校验后再切换。回退前核对旧目录、资源和当前链接。微信小程序工作树有独立验收范围，网页发布不处理该工作树。
