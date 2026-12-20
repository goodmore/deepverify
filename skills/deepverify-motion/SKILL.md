---
name: deepverify-motion
description: Maintain the event-driven verification graph, evidence connections and accessible motion in the existing DeepVerify desk.
---

# DeepVerify 动效与组件约定

保留 desk-shell.html 的侧栏、标题、材料区和独立路由。用 workspace-v5.css 扩展原 desk.css。主色用于动作和已完成状态，琥珀色用于中断或异常，所有状态都有可读文字。

## 运行路径

1. 以 js/workspace.js 的 stage 为事件源，js/path.js 只绘制状态。进入节点再点亮入边，点状出边指向下一处理位置。解析只走到证据关联。
2. 工作状态经过实际操作及最小可读时长后才能完成。禁止按固定总时长推算网络完成度。请求超时、中断均不得写入新版本。
3. 回放使用已完成的 trace 加「回放」标记。禁止访问网络、生成报告、重算指标或改变选择。用户编辑时立即终止回放。
4. 处理图呈现执行顺序。证据图呈现文本关系。不得把网络动画标作模型推理，不得将线宽或相似度展示为真假概率。
5. 保留 prefers-reduced-motion、动效开关、键盘聚焦、Enter 和空格激活。网格在隐藏标签页、离屏、暂停时停止请求动画帧。不要通过颜色单独表达状态。

## 变更检查

运行 npm test 与 npm run build。验证桌面及窄屏下的双材料输入、仅解析、核验、停止、失败重试、证据撤回、历史和导出。用例中排除最后的 NASA 事后记录，第二项应从反驳变成证据不足。回看第一版必须仍保留原判断。
