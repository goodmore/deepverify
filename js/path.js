// A path reflects completed operations. Replays are explicitly labelled and never run queries.
const stages=['材料接收','字段解析','证据关联','内容比对','核验报告']
let pathLimit=5
function drawNetwork(){
 const points=[[80],[48,80,112],[26,53,80,107,134],[43,80,117],[80]]
 const xs=[76,265,470,675,864]
 const svg=$('neural')
 let edges='',nodes=''

 points.forEach((ys,i)=>{
  const x=xs[i]
  if(i)for(const y of ys)for(const v of points[i-1]){
   if(Math.abs(v-y)>62)continue
   const ox=xs[i-1],d='M'+ox+' '+v+' C'+(ox+94)+' '+v+' '+(x-94)+' '+y+' '+x+' '+y
   edges+='<path class="edge e'+i+'" d="'+d+'"/>'
  }
  nodes+='<g tabindex="0" role="button" aria-label="'+stages[i]+'" data-step="'+i+'"><rect x="'+(x-59)+'" y="3" width="118" height="156" fill="transparent"/>'
  for(const y of ys)nodes+='<circle class="ring" cx="'+x+'" cy="'+y+'" r="'+(y===80?12:7)+'"/><circle class="core" cx="'+x+'" cy="'+y+'" r="'+(y===80?5:2.7)+'"/>'
  nodes+='<text x="'+x+'" y="160" text-anchor="middle">'+stages[i]+'</text></g>'
 })
 svg.innerHTML=edges+nodes
 for(const g of svg.querySelectorAll('g')){
  g.onclick=()=>showTrace(+g.dataset.step)
  g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();g.onclick()}}
 }
}
function paint(pos,status='done'){
 $('neural').querySelectorAll('g').forEach((g,i)=>g.setAttribute('class',i===pos?status:i<pos?'done':'idle'))
 $('neural').querySelectorAll('path').forEach(p=>{
  const i=Number(p.classList[1].slice(1))
  p.classList.toggle('lit',i<=pos)
  p.classList.toggle('next',status==='working'&&i===pos+1&&i<pathLimit)
  p.classList.toggle('flowing',i===pos&&status==='working')
 })
 if(status==='working'&&!replaying){
  $('traceInfo').textContent=stages[pos]+'　'+['检查材料长度与接收时间','提取原句、日期、数值和网址','检查材料之间的连接','按当前目标核对原始记录','整理引用与输入摘要'][pos]+(pos+1<pathLimit?'　→　下一步 · '+stages[pos+1]:'')
 }
 $('signal').textContent=(replaying?'回放 · ':'')+(pos<0?'等待材料':stages[pos]+' · '+({done:'完成',working:'处理中',halt:'已中断',failed:'未完成'}[status]))
}
function showTrace(i){
 $('traceInfo').textContent=stages[i]+'　'+(trace[i]||['输入材料 A，也可以补充对照材料 B。','从原文提取句子、URL、时间和带单位的数字。','仅关联已提供的材料和已确认的公开记录。','选择查验、核对或追溯后运行。','核查引用后导出当前版本。'][i])
}
function replay(){
 if(busy||replaying)return
 const limit=pathLimit=trace.length
 if(!limit)return notify('请先解析材料。')
 if(reduced())return notify('动效已暂停。选择任一节点可查看记录。')
 replaying=true
 let i=0
 const tick=()=>{
  if(!replaying)return
  if(i>=limit||reduced()){stopReplay();return}
  paint(i,'working');showTrace(i++)
  replayTimer=setTimeout(tick,640)
 }
 tick()
}
function stopReplay(){
 clearTimeout(replayTimer);replaying=false;paint(trace.length-1)
 if(trace.length)showTrace(trace.length-1)
}
