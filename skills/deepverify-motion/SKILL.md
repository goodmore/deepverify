---
name: deepverify-motion
description: Maintain the event-driven verification graph, evidence connections and accessible motion in the existing DeepVerify desk.
---

# DeepVerify 动效与组件约定

保留 desk-shell.html 的侧栏、标题、材料区和独立路由。用 workspace-v5.css 扩展原 desk.css。主色用于动作和已完成状态，琥珀色用于中断或异常，所有状态都有可读文字。

## 运行路径

1. 以 js/workspace.js 的 stage 为事件源，js/path.js 只绘制状态。进入节点再点亮入边，点状出边指向下一处理位置。解析模式 `pathLimit=3` 只走到证据关联；完整核验走 6 步，第 4 步按已处理的片段对数更新进度。必须等本轮完成后再提交图谱，禁止在绘制流程节点时提前打开图谱。
2. 工作状态经过实际操作及最小可读时长后才能完成。禁止按固定总时长推算网络完成度。请求超时、中断均不得写入新版本。
3. 回放使用已完成的 trace 加「回放」标记。禁止访问网络、生成报告、重算指标或改变选择。用户编辑时立即终止回放。
4. 处理图呈现执行顺序。证据图与相似度图谱呈现文本关系。不得把网络动画标作模型推理，不得将线宽或相似度展示为真假概率；图谱只说明字面重叠。
5. 保留 prefers-reduced-motion、动效开关、键盘聚焦、Enter 和空格激活。网格在隐藏标签页、离屏、暂停时停止请求动画帧。不要通过颜色单独表达状态。

## 信息流与图谱动效

- 阶段通道由 `js/path.js` 生成：`.track` 轨道、`.edge[id]` 状态边（`lit` / `next` / `flowing` / `mute`）与 `.stream` 数据包。数据包用 SMIL `animateMotion` + `mpath`，仅在流入当前节点的通道（`k === pos - 1`）上显示；`next` 边用虚线滚动预告下一站。
- 每个阶段的载具形状与颜色不同（原文块、字段点、摘录片、权重菱形、判定点），进入下阶段时自动换形，表示数据被转换。
- 工作态节点有双圈 `halo` 脉冲与 `.spin` 旋转弧；进入 `done` 时 `.ring` 有一次回弹，末端节点完成后触发 `burst`。
- 相似度图谱 `renderSimGraph()`：节点以 `kgIn`、强连线以 `pathLength="1"` 的 `kgDraw`、弱连线与数值以 `kgFade` 从隐藏态动画到终态。**终态必须是默认样式**，这样 `html.quiet` 与 `prefers-reduced-motion` 关掉动画后仍完整可见。
- SMIL 粒子（`.stream` 与 `.kg-pulse`）不响应 CSS 动画开关，必须在 `html.quiet` 和 `prefers-reduced-motion` 下 `display:none`。图谱仅在成功选入最近一次检索的有效原文并达到匹配阈值时自动打开。自备材料、案例和历史快照须由用户展开。取消、改稿、发起新检索均清空图谱。

## 变更检查

运行 npm test 与 npm run build。验证桌面及窄屏下的双材料输入、仅解析、核验、停止、失败重试、证据撤回、历史和导出。用例中排除最后的 NASA 事后记录，第二项应从反驳变成证据不足。回看第一版必须仍保留原判断。再检查：解析模式不出现图谱、图谱达到阈值才有连线、图谱数字与 `similarity()` 结果一致、开启「减少动效」后动画关闭但图谱完整。
