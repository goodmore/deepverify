// 核验路径 · 信息流：材料从左侧进入，逐阶段转换，最后落到核验报告。
const stages = ['材料接收', '字段解析', '证据关联', '内容比对', '核验报告']
const stageSubs = ['原文 / 附件', '原句 · 日期 · 数值', '来源 · 摘录', '支持 / 反驳 / 待核', '可回查报告']
let pathLimit = 5

function drawNetwork() {
  const xs = [90, 280, 470, 660, 850]
  const cy = 68
  const svg = $('neural')
  let edges = '', nodes = ''

  // 连接线 + 流动粒子（connector i = e{i+1}，对应节点 i → i+1）
  for (let i = 0; i < 4; i++) {
    const x1 = xs[i] + 24, x2 = xs[i + 1] - 24
    const d = 'M' + x1 + ' ' + cy + ' C' + (x1 + 46) + ' ' + cy + ' ' + (x2 - 46) + ' ' + cy + ' ' + x2 + ' ' + cy
    edges += '<path class="edge e' + (i + 1) + '" id="flow' + i + '" d="' + d + '"/>'
    let packets = ''
    for (let k = 0; k < 3; k++) {
      packets += '<circle class="packet" r="' + (k === 0 ? 3.4 : 2.2) + '">' +
        '<animateMotion dur="1.9s" begin="' + (i * 0.12 + k * 0.62) + 's" repeatCount="indefinite">' +
        '<mpath href="#flow' + i + '"/></animateMotion></circle>'
    }
    edges += '<g class="stream s' + i + '">' + packets + '</g>'
  }

  for (let i = 0; i < 5; i++) {
    const x = xs[i]
    nodes += '<g tabindex="0" role="button" aria-label="' + stages[i] + '" data-step="' + i + '">' +
      '<circle class="halo" cx="' + x + '" cy="' + cy + '" r="34"/>' +
      '<circle class="ring" cx="' + x + '" cy="' + cy + '" r="23"/>' +
      '<text class="num" x="' + x + '" y="' + (cy + 5) + '" text-anchor="middle">' + (i + 1) + '</text>' +
      '<text class="stage" x="' + x + '" y="126" text-anchor="middle">' + stages[i] + '</text>' +
      '<text class="stage-sub" x="' + x + '" y="144" text-anchor="middle">' + stageSubs[i] + '</text>' +
      '</g>'
  }

  svg.innerHTML = edges + nodes
  for (const g of svg.querySelectorAll('g[data-step]')) {
    g.onclick = () => showTrace(+g.dataset.step)
    g.onkeydown = e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); g.onclick() } }
  }
}

function paint(pos, status = 'done') {
  const svg = $('neural')
  svg.querySelectorAll('g[data-step]').forEach((g, i) => {
    let c = i === pos ? status : (i < pos ? 'done' : 'idle')
    if (i >= pathLimit) c = 'idle'
    g.setAttribute('class', c)
  })
  svg.querySelectorAll('path.edge').forEach(p => {
    const i = Number(p.classList[1].slice(1))
    p.classList.toggle('lit', i <= pos)
    p.classList.toggle('next', status === 'working' && i === pos + 1 && i < pathLimit)
    p.classList.toggle('flowing', i === pos && status === 'working')
  })
  // 只有流入「正在处理的节点」的那段连线点亮粒子
  svg.querySelectorAll('g.stream').forEach((sg, k) => {
    sg.classList.toggle('on', status === 'working' && k === pos - 1)
  })
  if (status === 'working' && !replaying) {
    $('traceInfo').textContent = stages[pos] + '　' + ['检查材料长度与接收时间', '提取原句、日期、数值和网址', '检查材料之间的连接', '按当前目标核对原始记录', '整理引用与输入摘要'][pos] + (pos + 1 < pathLimit ? '　→　下一步 · ' + stages[pos + 1] : '')
  }
  $('signal').textContent = (replaying ? '回放 · ' : '') + (pos < 0 ? '等待材料' : stages[pos] + ' · ' + ({ done: '完成', working: '处理中', halt: '已中断', failed: '未完成' }[status]))
}

function showTrace(i) {
  $('traceInfo').textContent = stages[i] + '　' + (trace[i] || ['输入材料 A，也可以补充对照材料 B。', '从原文提取句子、URL、时间和带单位的数字。', '仅关联已提供的材料和已确认的公开记录。', '选择查验、核对或追溯后运行。', '核查引用后导出当前版本。'][i])
}

function replay() {
  if (busy || replaying) return
  const limit = pathLimit = trace.length
  if (!limit) return notify('请先解析材料。')
  if (reduced()) return notify('动效已暂停。选择任一节点可查看记录。')
  replaying = true
  let i = 0
  const tick = () => {
    if (!replaying) return
    if (i >= limit || reduced()) { stopReplay(); return }
    paint(i, 'working'); showTrace(i++)
    replayTimer = setTimeout(tick, 640)
  }
  tick()
}

function stopReplay() {
  clearTimeout(replayTimer); replaying = false; paint(trace.length - 1)
  if (trace.length) showTrace(trace.length - 1)
}
