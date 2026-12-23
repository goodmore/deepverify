// 核验路径 · 信息流：材料从左侧进入，逐阶段转换，最后落到核验报告。
// 第 4 步「相似度分析」会把这一步的产物展开成一张加权知识图谱。
const stages = ['材料接收', '字段解析', '证据关联', '相似度分析', '内容比对', '核验报告']
const stageSubs = ['原文 / 附件', '原句 · 日期 · 数值', '来源 · 摘录', 'Jaccard · 交集 ÷ 并集', '支持 / 反驳 / 待核', '可回查报告']
const stageHints = ['检查材料长度与接收时间', '提取原句、日期、数值和网址', '检查材料之间的连接', '逐对计算片段相似度与共享片段', '按当前目标核对原始记录', '整理引用与输入摘要']
const traceHints = ['输入材料 A，也可以补充对照材料 B。', '从原文提取句子、URL、时间和带单位的数字。', '仅关联已提供的材料和已确认的公开记录。', '把 A 与对照片段逐对切成二元片段，计算 Jaccard 与共同出现的片段，画出加权连接。', '选择查验、核对或追溯后运行。', '核查引用后导出当前版本。']
let pathLimit = 6
let simState = null

// 每段的载具形状不同：原文块 → 字段点 → 摘录片 → 权重菱形 → 判定点
const carriers = [
  '<rect x="-8" y="-4" width="16" height="8" rx="2"/>',
  '<circle r="3.2"/>',
  '<rect x="-6" y="-3.5" width="12" height="7" rx="3.5"/>',
  '<path d="M0 -5.5L5.5 0L0 5.5L-5.5 0Z"/>',
  '<circle r="2.6"/>'
]

function drawNetwork() {
  const xs = [78, 230, 382, 534, 686, 838]
  const cy = 52
  const svg = $('neural')
  let edges = '', nodes = ''

  // 通道：底层轨道 + 状态边 + 沿边移动的数据包
  for (let i = 0; i < 5; i++) {
    const x1 = xs[i] + 23, x2 = xs[i + 1] - 23
    const lift = i % 2 ? -8 : 8
    const d = 'M' + x1 + ' ' + cy + ' C' + (x1 + 38) + ' ' + (cy + lift) + ' ' + (x2 - 38) + ' ' + (cy + lift) + ' ' + x2 + ' ' + cy
    edges += '<path class="edge track" d="' + d + '"/>' +
      '<path class="edge e' + (i + 1) + '" id="flow' + i + '" d="' + d + '"/>'
    let packets = ''
    for (let k = 0; k < 4; k++) {
      const dur = 1.7 + k * 0.13
      const begin = -((i * 0.23 + k * dur / 4) % dur).toFixed(2)
      packets += '<g class="carrier c' + i + '">' + carriers[i] +
        '<animateMotion dur="' + dur.toFixed(2) + 's" begin="' + begin + 's" repeatCount="indefinite" calcMode="linear" keyPoints="0;1;1" keyTimes="0;0.8;1"><mpath href="#flow' + i + '"/></animateMotion>' +
        '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.14;0.74;1" dur="' + dur.toFixed(2) + 's" begin="' + begin + 's" repeatCount="indefinite"/></g>'
    }
    edges += '<g class="stream s' + i + '">' + packets + '</g>'
  }

  for (let i = 0; i < 6; i++) {
    const x = xs[i]
    nodes += '<g tabindex="0" role="button" aria-label="' + stages[i] + '" data-step="' + i + '">' +
      '<circle class="halo" cx="' + x + '" cy="' + cy + '" r="31"/>' +
      '<circle class="halo h2" cx="' + x + '" cy="' + cy + '" r="31"/>' +
      '<circle class="spin" cx="' + x + '" cy="' + cy + '" r="27"/>' +
      '<circle class="ring" cx="' + x + '" cy="' + cy + '" r="21"/>' +
      '<text class="num" x="' + x + '" y="' + (cy + 5) + '" text-anchor="middle">' + (i + 1) + '</text>' +
      '<text class="stage" x="' + x + '" y="' + (cy + 48) + '" text-anchor="middle">' + stages[i] + '</text>' +
      '<text class="stage-sub" x="' + x + '" y="' + (cy + 67) + '" text-anchor="middle">' + stageSubs[i] + '</text>' +
      '</g>'
  }

  let bands=''
  for(let j=0;j<19;j++){
    let path='M-10 '+(cy+Math.sin(j*.18)*22-11)
    path+=' Q35 '+(cy+(j-9)*2)+' 78 '+cy
    for(let i=0;i<5;i++){
     const h=(j-9)*(i%2?-3:3.6)
     path+=' C'+(xs[i]+50)+' '+(cy+h)+' '+(xs[i]+102)+' '+(cy-h*.66)+' '+xs[i+1]+' '+cy
    }
    bands+='<path d="'+path+' Q888 '+(cy+(j-9)*3)+' 950 '+(cy-(j-9)*1.3)+'"/>'
  }
  svg.innerHTML = '<g class="bands" fill="none" stroke="#51dbb2" stroke-width=".85" opacity=".38">'+bands+'</g>'+edges+nodes
  $('miniSteps').replaceChildren(...stages.map((name,i)=>button(name,()=>showTrace(i,true))))
  for (const g of svg.querySelectorAll('g[data-step]')) {
    g.onclick = () => showTrace(+g.dataset.step, true)
    g.onkeydown = e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); g.onclick() } }
  }
}

function paint(pos, status = 'done') {
  const svg = $('neural')
  svg.querySelectorAll('g[data-step]').forEach((g, i) => {
    let c = i === pos ? status : (i < pos ? 'done' : 'idle')
    if (i >= pathLimit) c = 'idle'
    g.setAttribute('class', c)
    const step=$('miniSteps').children[i]
    step.className=c
    step.dataset.index=i+1
  })
  svg.querySelectorAll('path.edge.track').forEach((p, e) => p.classList.toggle('lit', e < pos && e < pathLimit - 1))
  svg.querySelectorAll('path.edge[id]').forEach(p => {
    const e = Number(p.id.slice(4))
    const allowed = e < pathLimit - 1
    p.classList.toggle('mute', !allowed)
    p.classList.toggle('lit', allowed && e < pos)
    p.classList.toggle('next', allowed && status === 'working' && e === pos)
    p.classList.toggle('flowing', allowed && status === 'working' && e === pos - 1)
  })
  // 只有正在流入当前节点的通道有数据包
  svg.querySelectorAll('g.stream').forEach((sg, k) => {
    sg.classList.toggle('on', status === 'working' && k === pos - 1 && k < pathLimit - 1)
  })
  // The path renderer cannot publish a result. Only a completed run can.
  if(replaying) {
    $('simChoice').hidden=true
    $('simWrap').hidden=true
  }
  if(pos<0||status==='working'){
    document.querySelectorAll('#miniSteps .picked,#neural .picked').forEach(n=>n.classList.remove('picked'))
  }
  if (status === 'working' && !replaying) {
    $('traceInfo').textContent = stages[pos] + '　' + stageHints[pos] + (pos + 1 < pathLimit ? '　→　下一步 · ' + stages[pos + 1] : '')
  }
  $('signal').textContent = (replaying ? '回放 · ' : '') + (pos < 0 ? '等待材料' : stages[pos] + ' · ' + ({ done: '完成', working: '处理中', halt: '已中断', failed: '未完成' }[status]))
}

function showTrace(i, replayAnim) {
  $('neural').querySelectorAll('[data-step]').forEach((g,j)=>g.classList.toggle('picked',i===j))
  $('miniSteps').querySelectorAll('button').forEach((g,j)=>g.classList.toggle('picked',i===j))
  $('traceInfo').textContent = stages[i] + '　' + (trace[i] || traceHints[i])
  if (replayAnim && i===3 && !busy && !replaying && simState?.edges.length) revealSim(true)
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
  if (simState && !busy && !lookupBusy) syncSim()
}

// ---- 相似度分析：二元片段共同的片段区间 ----
function sharedPhrases(x, y, n = 2) {
  const nx = norm(String(x || '')), ny = norm(String(y || ''))
  const by = grams(ny, n)
  const hit = [...grams(nx, n)].filter(g => by.has(g))
  if (!hit.length) return []
  const mark = new Uint8Array(nx.length)
  for (const g of hit) {
    let p = nx.indexOf(g)
    while (p !== -1) { for (let k = 0; k < n; k++) mark[p + k] = 1; p = nx.indexOf(g, p + 1) }
  }
  const out = []
  let cur = ''
  for (let i = 0; i < nx.length; i++) {
    if (mark[i]) cur += nx[i]
    else if (cur) { if (cur.length >= n) out.push(cur); cur = '' }
  }
  if (cur.length >= n) out.push(cur)
  return [...new Set(out)].sort((a, b) => b.length - a.length).slice(0, 4)
}

let simOpen=false,simHistory=false,simOnline=false
function setSimData(data,historyView=false) {
  clearSim()
  const state=graphVisibility(data,'complete')
  if(state==='hidden')return
  simState=data
  simHistory=historyView
  simOnline=state==='visible'
  simOpen=simOnline&&!simHistory
  syncSim()
}
function syncSim(){
  if(!simState||replaying||lookupBusy)return
  $('simChoice').hidden=false
  $('simOrigin').textContent=(simHistory?'历史快照':simOnline?'已选检索摘录':simState.example?'预置案例 · 未联网':'自备材料 · 本地比对')+' · '+simState.hits+' 对匹配'
  $('simToggle').textContent=simOpen?'收起图谱':simHistory?'查看已存图谱':simOnline?'查看匹配图谱':'查看本地比对'
  $('simToggle').setAttribute('aria-expanded',String(simOpen))
  $('simWrap').hidden=!simOpen
  if(simOpen)renderSimGraph()
  else $('kg').replaceChildren()
}
function revealSim(open){
  if(busy||lookupBusy||replaying||!simState)return
  simOpen=open
  syncSim()
}
function clearSim() {
  simState=null;simOpen=false;simHistory=false;simOnline=false
  for(const id of ['simChoice','simWrap','compareProgress','edgePeek'])$(id).hidden=true
  for(const id of ['kg','edgeList','edgePeek','simMeta','simNote','simOrigin'])$(id).replaceChildren()
  $('simToggle').setAttribute('aria-expanded','false')
}
function matchProgress({processed,total,matches}){
  $('compareProgress').hidden=false
  $('compareBar').max=total
  $('compareBar').value=processed
  $('compareCount').textContent='已比对 '+processed+' / '+total+' 对 · 匹配 '+matches+' 对'
}
function focusMatch(k) {
  const d=simState,e=d?.edges[k]
  if(!e)return
  const l=d.left[e.i],r=d.right[e.j]
  const host=$('kg')
  host.querySelectorAll('.kg-node').forEach((v,i)=>v.classList.toggle('inPair',i===e.i||i===d.left.length+e.j))
  host.querySelectorAll('.kg-edge').forEach((v,i)=>v.classList.toggle('dim',i!==k))
  host.querySelectorAll('.kg-val').forEach((v,i)=>v.classList.toggle('dim',i!==k))
  host.querySelectorAll('.kg-pulse').forEach(v=>v.classList.toggle('dim',Number(v.dataset.conn)!==k))
  $('edgeList').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===k)))
  const peek=$('edgePeek');peek.hidden=false
  peek.replaceChildren(el('b','共同片段 · '+(e.shared?.slice(0,4).join(' / ')||'未提取')),el('p',l.tag+'　'+l.text),el('p',r.tag+'　'+(r.name?r.name+' · ':'')+r.text))
}

function bezPoint(p0, p1, p2, p3, t) {
  const u = 1 - t
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
  ]
}

// 片段 → 加权知识图谱：左侧 A 的原句，右侧对照片段，连线粗细为二元片段 Jaccard。
function renderSimGraph() {
  if (!simState) return
  const svg = $('kg'), d = simState
  const W = 940, top = 22, rowH = 46
  const nL = d.left.length, nR = d.right.length
  const rows = Math.max(nL, nR, 1)
  const H = top + rows * rowH + 16
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H)
  const yOf = (i, n) => top + (rows * rowH) / 2 + (i - (n - 1) / 2) * rowH
  const cut = (s, n) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t }
  let s = ''

  d.left.forEach((n, i) => {
    const y = yOf(i, nL)
    s += '<g class="kg-node left" style="--d:' + (i * .07).toFixed(2) + 's"><title>' + esc(n.text) + '</title>' +
      '<rect x="14" y="' + (y - 15) + '" width="252" height="30" rx="8"/>' +
      '<text class="kg-tag" x="24" y="' + (y + 4) + '">' + esc(n.tag) + '</text>' +
      '<text x="58" y="' + (y + 4) + '">' + esc(cut(n.text, 17)) + '</text></g>'
  })
  d.right.forEach((n, i) => {
    const y = yOf(i, nR)
    s += '<g class="kg-node right" style="--d:' + (.04 + i * .07).toFixed(2) + 's"><title>' + esc((n.name ? n.name + '　' : '') + n.text) + '</title>' +
      '<rect x="674" y="' + (y - 15) + '" width="252" height="30" rx="8"/>' +
      '<text class="kg-tag" x="684" y="' + (y + 4) + '">' + esc(n.tag) + '</text>' +
      '<text x="718" y="' + (y + 4) + '">' + esc(cut(n.text, 17)) + '</text></g>'
  })
  d.edges.forEach((e, k) => {
    const yL = yOf(e.i, nL), yR = yOf(e.j, nR)
    const p0 = [266, yL], p1 = [400, yL], p2 = [540, yR], p3 = [674, yR]
    const strong = e.sim >= .20
    const sw = (1 + Math.min(e.sim, .6) * 9).toFixed(2)
    const op = (.3 + Math.min(e.sim, .6) * .95).toFixed(2)
    const delay = (.3 + k * .07).toFixed(2)
    s += '<path class="kg-edge' + (strong ? ' strong' : ' weak') + '" id="kge' + k + '" pathLength="1" style="--d:' + delay + 's;stroke-width:' + sw + ';opacity:' + op + '" d="M266 ' + yL + ' C400 ' + yL + ' 540 ' + yR + ' 674 ' + yR + '"/>'
    const pt = bezPoint(p0, p1, p2, p3, [.38, .5, .62, .3, .68, .34, .66, .28, .72][k] ?? .5)
    s += '<text class="kg-val" x="' + pt[0].toFixed(1) + '" y="' + (pt[1] - 5).toFixed(1) + '" style="--d:' + (.55 + k * .07).toFixed(2) + 's">' + e.sim.toFixed(2) + '</text>'
    if (strong && k<3) s += '<circle data-conn="'+k+'" class="kg-pulse" r="3.2"><animateMotion dur="' + (2.2 + k * .45).toFixed(2) + 's" begin="-' + (k * .8).toFixed(2) + 's" repeatCount="indefinite"><mpath href="#kge' + k + '"/></animateMotion></circle>'
  })
  svg.innerHTML = s
  $('edgePeek').hidden=true
  $('edgeList').replaceChildren(...d.edges.map((e,k)=>{
    const item=button(d.left[e.i].tag+' ↔ '+d.right[e.j].tag+' · '+e.sim.toFixed(2),()=>focusMatch(k))
    item.setAttribute('aria-pressed','false')
    const line=$('kge'+k)
    line.onclick=()=>focusMatch(k)
    return item
  }))
  svg.querySelectorAll('.kg-node').forEach((node,i)=>{
    const k=d.edges.findIndex(e=>i<d.left.length?e.i===i:e.j===i-d.left.length)
    if(k>=0){node.style.cursor='pointer';node.onclick=()=>focusMatch(k)}
  })

  const meta = []
  meta.push('A 的 ' + nL + ' 句 × 对照 ' + nR + ' 段，' + d.hits + ' 对达到 ' + d.threshold)
  if (d.pair) meta.push('五字片段相似度 ' + pct(d.pair.similarity) + ' · 包含率 ' + pct(d.pair.containment))
  $('simMeta').textContent = meta.join('　|　')
  const topEdge = d.edges[0]
  $('simNote').textContent = (nR === 0 || nL === 0
    ? '需要两侧材料才能计算跨材料相似度。'
    : '点选匹配对查看原文。连线越粗，二字片段重叠越多。相似度低于 0.20 的连接用虚线表示。'
      + (topEdge ? '最强连接 ' + d.left[topEdge.i].tag + ' ↔ ' + d.right[topEdge.j].tag + '，共同片段：' + (topEdge.shared.slice(0, 3).join(' / ') || '—') + '。' : '没有片段达到 0.08。')
      + '只说明字面重叠，不表示真假或首发概率。')
  svg.setAttribute('aria-label', '相似度图谱：' + (d.edges.length ? d.edges.slice(0, 3).map(e => d.left[e.i].tag + ' 与 ' + d.right[e.j].tag + ' 相似度 ' + e.sim.toFixed(2)).join('，') : '没有达到阈值的连接'))
}
