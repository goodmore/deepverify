const $=id=>document.getElementById(id)
const a=$('deskClaim'),b=$('deskUrls'),panel=$('panels'),result=$('result')
const tabs=[...document.querySelectorAll('[data-tab]')]
const names=Object.fromEntries(tabs.map(t=>[t.dataset.tab,t.textContent.trim()]))
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
const el=(t,s,cl='')=>{const v=document.createElement(t);v.textContent=s;v.className=cl;return v}
const button=(s,fn,cl='')=>{const v=el('button',s,cl);v.onclick=fn;return v}
const pct=x=>x==null?'样本不足':(x*100).toFixed(1)+'%'
const out=(u,t)=>safeLink(u)?'<a class="link" target="_blank" rel="noopener noreferrer" href="'+esc(safeLink(u))+'">'+esc(t)+'</a>':esc(t)
const mm=matchMedia('(prefers-reduced-motion: reduce)')
const reduced=()=>mm.matches||document.documentElement.classList.contains('quiet')
let page='dashboard',mode='查验',busy=null,trace=[],replaying=false,replayTimer,toastTimer
let current=null,versions=[],draftMeta=null,selected=[true,true,true],local=true,runKey=crypto.randomUUID(),dirty=false
let evidence=[],sourceDraft={url:'',date:'',kind:'时间不明'},excerptDraft='',searchText='',hits=[],activeScope='wiki',lookupBusy=null,lookupLog=[],semantic=false
const modes=[['查验','核查原句及依据'],['核对','比较日期、数字和措辞'],['追溯','整理原址与时间线']]
function notify(t){clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=t;toastTimer=setTimeout(()=>$('toast').hidden=true,3800)}
function dialog(title,content,choices){
 $('modalTitle').textContent=title
 $('modalBody').textContent=content
 $('modalActions').replaceChildren(button('返回',()=>$('modal').close()),...choices.map(([name,fn,c])=>button(name,()=>{$('modal').close();fn()},c)))
 $('modal').showModal()
}
function showB(value){$('second').hidden=!value;$('deskAdd').setAttribute('aria-expanded',String(value));$('deskAdd').innerHTML='<svg class="dv-icon" aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5v14"/></svg>' + (value?'收起对照'+(b.value.trim()?' · 已填':''):'对照材料'+(b.value.trim()?' · 已填':''))}
function summaryBar(){
 const total=a.value.length+b.value.length+evidence.reduce((n,o)=>n+o.text.length,0)
 $('tally').textContent=total.toLocaleString('en-US')+' / 20,000'
 $('tally').classList.toggle('over',total>20000)
 $('exitTask').hidden=page==='review'||!(total||versions.length||hits.length||searchText||excerptDraft||sourceDraft.url||lookupBusy||busy||page==='search')
 $('inputLabel').textContent=mode==='核对'?'原始材料 A':mode==='追溯'?'待追溯材料 A':'待核材料 A'
 a.placeholder={查验:'粘贴新闻、声明或引文，可附上原文链接…',核对:'输入第一份材料，在下方添加对照原文或摘录…',追溯:'粘贴原文及链接，再从来源检索补充带日期的记录…'}[mode]
}
function recentView(){
 const box=$('miniHistory')
 box.replaceChildren()
 if(!versions.length){
  const link=el('a','查看本机保存的报告','historyLink')
  link.href='#history'
  box.append(el('p','本轮还没有核验记录。'),link)
  return
 }
 for(const rec of versions.slice(-3).reverse()){
  const item=button('',()=>{
   const open=()=>{loadCase(rec);go('report')}
   if(dirty)dialog('打开已有版本？','未提交的编辑会被替换。',[['打开版本',open]]);else open()
  },'recentItem')
  item.disabled=!!busy
  item.append(el('b','V'+rec.version),el('span',rec.input.a),el('small',rec.input.mode))
  box.append(item)
 }
}
function update(){
 summaryBar()
 $('modes').replaceChildren(...modes.map(([m,s],i)=>{
  const v=button('',()=>{if(busy||mode===m)return;mode=m;if(m==='核对')showB(true);invalidate(false);$('modes').children[i]?.focus()})
  v.disabled=!!busy;v.setAttribute('aria-pressed',String(m===mode))
  v.title=s
  v.innerHTML=['<svg class="dv-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6Z M8 12l3 3 5-6"/></svg>','<svg class="dv-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16l-4-4 M20 17H4l4 4"/></svg>','<svg class="dv-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M21 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M9 5h8a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h8"/></svg>'][i]+'<b>'+m+'</b>'
  return v
 }))
 $('run').innerHTML=(busy?'处理中':'开始'+mode)+'<svg class="dv-icon" aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>'
 $('privacy').textContent=local?'本机处理 · 不上传正文':'已选择服务端 · 将发送 A、B 及全部来源'
 $('replay').disabled=!trace.length||!!busy||reduced()
}
function hideGuide(){
 $('sourceGuide').hidden=true;$('sourceGuide').replaceChildren()
}
function guide(text,label='检索来源'){
 const v=$('sourceGuide');v.hidden=false
 v.replaceChildren(el('span',text),button(label,()=>go('search')))
}
function invalidate(material=true){
 clearSim();hideGuide()
 stopReplay();current=null;dirty=true;result.replaceChildren()
 if(material){draftMeta=null;trace=[];selected=[true,true,true];clearSim();$('deskNotice').textContent='';$('traceInfo').textContent='选择任一节点查看处理内容。'}
 else trace=trace.slice(0,2)
 paint(trace.length-1);if(trace.length)showTrace(trace.length-1)
 update()
}
function listSources(){
 const holder=$('attached')
 holder.replaceChildren()
 holder.hidden=!evidence.length
 if(!evidence.length)return
 holder.append(el('h3','附加来源 · '+evidence.filter(o=>o.include).length+' / '+evidence.length+' 已选'))
 evidence.forEach((o,i)=>{
  const div=el('div','','row source'),label=el('label',''),box=el('input','')
  box.type='checkbox';box.checked=o.include;box.disabled=!!busy
  box.onchange=()=>{o.include=box.checked;invalidate();listSources()}
  label.append(box,el('span','S'+(i+1)+' · '+new URL(o.url).hostname+'　'+o.kind+' '+o.date))
  const remove=button('移除',()=>dialog('移除此来源？','已有版本的报告会保留这条材料。',[['确认移除',()=>{evidence.splice(i,1);invalidate();listSources()}]]))
  div.append(label,el('div','','spacer'),remove,el('small',o.text.slice(0,110)))
  holder.append(div)
 })
}
function retrySource(i,checked){
 if(busy)return
 evidence[i].include=checked
 invalidate();listSources()
 if(page==='compare'){history.pushState(null,'','#dashboard');route()}
 runCheck(true)
}
function selectSource(i,checked){if(busy)return;selected[i]=checked;invalidate(false);if(page==='compare'){history.pushState(null,'','#dashboard');route()}runCheck(true)}
function setBusy(c){
 busy=c
 for(const v of [a,b,...document.querySelectorAll('.desk-compose button,.sampleBox button,#attached input,#modes button,#run,#newTask,[data-evidence],[data-extra]')])v.disabled=!!c
 $('stop').hidden=!c;update();recentView()
}
function cancel(){if(busy){busy.abort();clearSim();paint(trace.length,'halt');$('traceInfo').textContent='已中断，先前完成的节点仍可查看。';setBusy(null);$('deskNotice').textContent='已中断。材料与之前的报告版本已保留。'}if(replaying)stopReplay()}
function delay(signal,ms){return new Promise((ok,fail)=>{const id=setTimeout(ok,ms);signal.addEventListener('abort',()=>{clearTimeout(id);fail(Error('已取消'))},{once:true})})}
async function stage(i,work,signal){
 signal.throwIfAborted()
 paint(i,'working')
 const info=await work()
 signal.throwIfAborted()
 // Yield for the final frame of local steps. Network steps remain active until they settle.
 if(!reduced()&&i!==3)await delay(signal,180)
 signal.throwIfAborted()
 trace[i]=info;showTrace(i);paint(i)
}
async function post(path,payload,signal){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.any([signal,AbortSignal.timeout(16500)])})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('此地址没有服务端接口，请使用在线工作台或 npm start。')
 const o=await res.json();if(!res.ok)throw Error(o.error||'服务暂不可用')
 return o
}
function metaSummary(meta){
 const fmt=x=>[x.chunks.length+' 句',x.dates.length+' 个时间片段',x.numbers.length+' 个数值',x.links.length+' 个链接'].join(' · ')
 return 'A　'+fmt(meta.A)+(b.value.trim()||evidence.some(o=>o.include)?'　 /　B 与摘录　'+fmt(meta.B):'')
}
async function runCheck(full){
 if(busy)return
 if(lookupBusy){guide('来源还在检索中，等待返回后再选取原文。','查看检索');return}
 if(!a.value.trim()){a.focus();$('deskNotice').textContent='请先提供材料 A，或使用预置案例。';return}
 if(full&&mode==='核对'&&!b.value.trim()&&!evidence.some(o=>o.include)){showB(true);b.focus();$('deskNotice').textContent='核对需要对照材料 B。';return}
 if(versions.length>=40&&full)return notify('已达 40 个版本，请先导出再新建任务。')
 clearSim();hideGuide();stopReplay();pathLimit=full?6:3
 current=null;result.replaceChildren()
 if(page==='dashboard'&&($('chain').getBoundingClientRect().bottom>innerHeight-24||$('chain').getBoundingClientRect().top<68))$('chain').scrollIntoView({block:'center',behavior:reduced()?'instant':'smooth'})
 const ctl=new AbortController(),s=ctl.signal
 const input={a:a.value.trim(),b:b.value.trim(),mode,include:[...selected],evidence:structuredClone(evidence)}
 const captured=Date.now()
 setBusy(ctl);trace=[];clearSim();$('deskNotice').textContent=''
 try{
  let parsed,resp,vector=null,joined,extra,pending=null,parts
  await stage(0,async()=>{
   extra=collect(input);joined=[input.b,...extra.refs.map(o=>o.text)].filter(Boolean).join('\n')
   if(input.a.length+input.b.length+extra.total>20000)throw Error('两份材料合计不得超过 2 万字符')
   return '接收 '+((input.b?2:1)+extra.refs.length)+' 份材料，合计 '+(input.a.length+input.b.length+extra.refs.reduce((n,o)=>n+o.text.length,0))+' 个字符。记录接收时间，与发布时间分开。'
  },s)
  await stage(1,async()=>{parsed={A:parseText(input.a),B:parseText(joined)};return metaSummary(parsed)},s)
  await stage(2,async()=>{
   parts=alignmentInputs(input,lookupLog)
   const urls=new Set([...parsed.A.links,...parsed.B.links,...extra.refs.map(o=>o.url)])
   if(full&&semantic&&!local&&joined&&parts.left.length&&parts.right.length)vector=await post('embed',{texts:[input.a,joined]},s)
   return (!evidence.length&&input.a===demo[0]&&input.b===demo[1]?selected.filter(Boolean).length+' 份机构公告 · 预置材料':urls.size+' 个唯一链接 · '+(joined?'已关联对照文本':'尚无对照材料'))+'。'+(vector?'已完成语义向量计算。':'未自动请求外站。')
  },s)
  draftMeta=parsed;$('deskNotice').textContent=metaSummary(parsed)
  if(!full){current=null;result.replaceChildren();$('traceInfo').textContent=trace[2]+' 请选择核验目标。';return}
  if(!parts.left.length||!parts.right.length){
   const missing=!parts.left.length?'材料 A 只有地址或缺少可分析的原文。':'没有选中的对照原文。可以检索来源，或添加对照材料 B。'
   if(!parts.left.length||(!input.b&&!input.evidence.length&&!(mode==='追溯'&&parsed.A.links.length))){
    pathLimit=3;paint(2)
    $('signal').textContent='等待补充原文'
    $('traceInfo').textContent=missing
    $('deskNotice').textContent=missing
    guide(missing)
    return
   }
   trace[3]='没有双侧正文，已跳过相似度计算。'
   showTrace(3)
  }else{
   await stage(3,async()=>{
    const data=await alignPieces(parts,s,matchProgress,()=>delay(s,reduced()?0:65))
    const top=data.edges
    for(const e of top)e.shared=sharedPhrases(data.left[e.i].text,data.right[e.j].text,2)
    if(!top.length)return data.checked?'比对 '+data.checked+' 对片段，均未达到 0.08。':'片段过短，无法比较。'
    pending={...data,pair:similarity(input.a,joined,5)}
    return '比对 '+data.checked+' 对片段，'+data.hits+' 对达到 0.08。等待本轮核验完成。'
   },s)
   $('compareProgress').hidden=true
  }
  await stage(4,async()=>{
   resp=local?inspect(input):await post('inspect',input,s)
   if(!Array.isArray(resp.rows)||resp.mode!==input.mode)throw Error('返回与当前操作不一致')
   return mode+' · '+resp.rows.length+' 项记录，'+resp.rows.filter(r=>r.state==='证据不足').length+' 项证据不足。'
  },s)
  let record
  await stage(5,async()=>{
   record={caseId:runKey,version:(versions.at(-1)?.version||0)+1,captured:new Date(captured).toISOString(),input,result:resp,vector,processing:local?'本机规则':'服务端',scope:structuredClone(lookupLog),method:'DV-5.5',digest:await digestText(JSON.stringify(input))}
   return '已生成 V'+record.version+' · 原文与证据可回查，等待人工复核。'
  },s)
  s.throwIfAborted()
  if(busy!==ctl)return
  if(pending){
   trace[3]='比对 '+pending.checked+' 对片段，'+pending.hits+' 对达到 0.08。点此节点查看本轮匹配。'
   setSimData(pending)
  }else{
   guide(trace[3]+' 本轮没有可显示的连线。','补充来源')
  }
  current=record;current.sim=structuredClone(simState);current.trace=[...trace];versions.push(record);dirty=false;renderRows(result,current)
  if(page==='dashboard'){
   const focus=simOpen?$('simChoice'):simState?$('simChoice'):$('sourceGuide')
   if($('chain').getBoundingClientRect().bottom>0)focus.scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'})
  }
  else route()
 }catch(e){
  if(!s.aborted){clearSim();paint(trace.length,'failed');$('traceInfo').textContent=e.message+'。已保留材料，可重试。';$('deskNotice').textContent=e.message+'。可修改输入后重试。';notify(e.message)}
 }finally{if(busy===ctl)setBusy(null)}
}
function evidenceHTML(rec){
 const r=rec.result
 if(rec.input.evidence?.length)return '<div class="sheet"><h3>选用来源 · 改动后重新计算</h3>'+rec.input.evidence.map((o,i)=>'<div class="source"><label><input type="checkbox" data-extra="'+i+'" '+(o.include?'checked':'')+'>S'+(i+1)+' · '+esc(o.kind)+' '+esc(o.date)+'</label>　'+out(o.url,new URL(o.url).hostname)+'<p>'+esc(o.text)+'</p></div>').join('')+'</div>'
 return r.isDemo?'<div class="sheet"><h3>机构公告 · 中文概述</h3><p>取消勾选可重算。三份记录来自同一合作任务，不能当作三次独立验证。</p>'+sources.map(([name,date,url,desc],i)=>'<div class="source"><label><input type="checkbox" data-evidence="'+i+'" '+(rec.input.include[i]?'checked':'')+'>'+esc(name)+'</label>　'+out(url,date+' · 原文')+'<p>'+esc(desc)+'</p></div>').join('')+'</div>':''
}
function versionNote(rec){
 const prev=versions.find(o=>o.caseId===rec.caseId&&o.version===rec.version-1)
 if(!prev||prev.result.mode!==rec.result.mode)return ''
 const delta=rec.result.rows.flatMap(x=>{
  const before=prev.result.rows.find(y=>y.title===x.title)
  return before&&before.state!==x.state?['<div>'+esc(x.title)+'　<b>'+esc(before.state)+' → '+esc(x.state)+'</b></div>']:[]
 })
 if(!delta.length)return ''
 return '<div class="versionNote">相较 V'+esc(prev.version)+'，有 '+delta.length+' 项判断发生变化'+delta.join('')+'</div>'
}
function rowsHTML(rec){
 const r=rec.result
 return versionNote(rec)+r.rows.map((o,i)=>'<details class="finding" '+(i===0||o.state==='反驳'||o.state==='需核对'?'open':'')+'><summary><span class="state '+(['支持','时间一致','原句命中','字面一致'].includes(o.state)?'ok':o.state==='反驳'?'conflict':'warn')+'">'+esc(o.state)+'</span> '+esc(o.title)+'</summary><p>'+esc(o.reason)+'</p><small>'+out(o.source,o.source)+'</small></details>').join('')
}
function renderRows(target,rec){
 const r=rec.result
 target.innerHTML='<div class="sheet"><div class="row"><h2>'+esc(r.mode)+'结果 · V'+esc(rec.version)+'</h2><div class="spacer"></div><a class="link" href="#compare">查看图谱</a><a href="#report" class="link">完整报告</a></div>'+rowsHTML(rec)+(r.rows.some(o=>o.state==='证据不足')?'<a href="#search" class="link nextSearch">补充公开来源 <svg class="dv-icon" aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></a>':'')+'</div>'+evidenceHTML(rec)
 bindEvidence(target)
}
function bindEvidence(container){container.querySelectorAll('[data-extra]').forEach(v=>v.onchange=()=>retrySource(+v.dataset.extra,v.checked));container.querySelectorAll('[data-evidence]').forEach(v=>v.onchange=()=>selectSource(+v.dataset.evidence,v.checked))}
function loadCase(o){
 cancel();endQuery();hideGuide();runKey=o.caseId;current=o;mode=o.input.mode;selected=[...o.input.include];trace=[...o.trace];if(trace.length===5)trace.splice(3,0,'旧版本记录：未保存相似度分析。');dirty=false
 evidence=structuredClone(o.input.evidence||[]);listSources();a.value=o.input.a;b.value=o.input.b;showB(!!b.value);draftMeta=o.result
 pathLimit=6;clearSim();if(o.sim)setSimData(o.sim,true);paint(5);showTrace(5);update();renderRows(result,o);$('deskNotice').textContent=metaSummary(draftMeta)
}
function startOver(){
 cancel();endQuery();evidence=[];listSources();sourceDraft={url:'',date:'',kind:'时间不明'};excerptDraft='';lookupLog=[];searchText='';hits=[];runKey=crypto.randomUUID();versions=[];a.value=b.value='';mode='查验';showB(false);local=true;semantic=false;invalidate();recentView();dirty=false;go('dashboard');a.focus()
}
function leaveTask(){
 if(!a.value&&!b.value&&!versions.length&&!hits.length&&!evidence.length&&!sourceDraft.url&&!excerptDraft&&!lookupBusy&&!searchText){startOver();return}
 dialog('结束当前任务？','清空本次材料、查询与未导出的版本。手动保存的本机记录和已下载文件会保留。',[['清空本轮',startOver],...(versions.length?[['导出后确认结束',async()=>{await exportRecord(versions,true)},'primary']]:[])])
}
function demoInput(which='claim'){
 const fill=()=>{
  startOver()
  if(which==='numbers'){
   mode='核对';a.value='2025 年 6 月 30 日，示例公司披露营收同比增长 23.5%。'
   b.value='2025 年 6 月 30 日，示例公司披露营收同比增长 25.6%。'
  }else if(which==='time'){
   mode='追溯';a.value='韦布首批图像的预告和发布记录分别出现在什么时候？'
   evidence=sources.map(([,date,url,text])=>({url,date,text,kind:'页面发布',include:true}))
   listSources()
  }else [a.value,b.value]=demo
  showB(!!b.value);invalidate();runCheck(true)
 }
 if(a.value||b.value||versions.length||evidence.length||sourceDraft.url||excerptDraft||lookupBusy)dialog('运行新案例？','将替换当前任务。需保留的报告请先导出。',[['打开案例',fill,'primary']]);else fill()
}
const providerHost={archive:'archive.org',papers:'api.crossref.org',news:'api.gdeltproject.org',wiki:'wikipedia.org'}
const engines={wiki:'百科条目',archive:'网页快照',papers:'学术论文',news:'新闻报道'}
const platforms=['x.com','facebook.com','instagram.com','t.me','douyin.com','xiaohongshu.com','weibo.com','mp.weixin.qq.com','taobao.com','sohu.com','thepaper.cn']
function endQuery(){if(lookupBusy)lookupBusy.abort();lookupBusy=null}
function searchPulse(host,stage,description){
 const tracker=el('div','','lookupTrack')
 const labels=['发送查询','返回索引','选择来源','补录原文']
 for(const [i,label] of labels.entries()){
  const node=el('span',label,i<stage?'past':i===stage?'active':'')
  if(i===stage)node.setAttribute('aria-current','step')
  tracker.append(node)
 }
 host.append(tracker,el('div',description,'lookupState'))
}
function waitForSearch(){
 const v=$('sourceGuide')
 v.hidden=false
 v.replaceChildren(el('span',lookupBusy.note||'正在检索来源…','isSearching'),button('查看检索',()=>go('search')))
}

function showSearch(){
 const arch=activeScope==='archive'
 const defaultTerm=arch?(parseText(a.value+'\n'+b.value).links[0]||''):''
 panel.innerHTML='<div class="sheet"><h2>搜索公开来源</h2><p>免费公开接口：Wikipedia、Crossref、Internet Archive、GDELT，无需密钥。确认后只发送下方查询词或网址；先试浏览器直查，被跨站策略或网络阻止时自动改由本站转查。索引需打开原文并补录后才参与核验。</p><div class="row" id="engines"></div><form id="queryForm" class="row"><input required id="query" aria-label="检索词或公开网址" maxlength="'+(arch?500:160)+'" placeholder="'+(arch?'输入公开网页 URL':'输入关键词、标题或专名')+'"><button class="primary" '+(lookupBusy?'disabled':'')+'>联网检索</button></form><div id="hits" aria-live="polite"></div></div><div class="sheet"><h3>站内公开线索</h3><p>填写关键词后，选择站点打开外部搜索。平台未授权的内容请自行提供有权使用的原文。</p><div id="webLinks" class="row"></div></div><div class="sheet"><h3>补录证据</h3><p>可直接追加到 B，或填写原址后单独保存为一条可排除的来源。日期按页面标记填写。</p><div class="row"><input id="srcUrl" aria-label="来源网址" maxlength="500" placeholder="https://…"><select id="dateKind" aria-label="时间类型"><option>时间不明</option><option>页面发布</option><option>上传</option><option>网页快照</option></select><input type="date" id="srcDate" aria-label="记录日期"></div><textarea id="excerpt" rows="4" placeholder="填写原文摘录" aria-label="补录证据"></textarea><div class="row"><button id="attach" class="primary">添加独立来源</button><button id="append">仅追加正文到 B</button></div></div>'
 const address=$('srcUrl'),kind=$('dateKind'),date=$('srcDate')
 address.value=sourceDraft.url;kind.value=sourceDraft.kind;date.value=sourceDraft.date;date.disabled=kind.value==='时间不明'
 address.oninput=()=>{sourceDraft.url=address.value;delete sourceDraft.lookupId}
 date.oninput=()=>sourceDraft.date=date.value
 kind.onchange=()=>{sourceDraft.kind=kind.value;date.disabled=kind.value==='时间不明';if(date.disabled)sourceDraft.date=date.value=''}
 $('attach').onclick=()=>{
  if(busy||lookupBusy)return notify('请先等待处理结束')
  const o={lookupId:sourceDraft.lookupId,url:safeLink(address.value),text:$('excerpt').value.trim(),date:date.value,kind:kind.value,include:true}
  try{
   const {total}=collect({evidence:[...evidence,o]})
   if(total+a.value.length+b.value.length>20000)throw Error('材料和摘录合计不能超过 2 万字符')
   if(evidence.some(t=>t.text===o.text&&t.url===o.url&&t.date===o.date&&t.kind===o.kind))throw Error('相同来源已经添加')
   evidence.push(o);sourceDraft={url:'',date:'',kind:'时间不明'};excerptDraft='';invalidate();listSources();go('dashboard');notify('已添加来源 S'+evidence.length)
  }catch(e){notify(e.message)}
 }
 $('excerpt').value=excerptDraft
 $('excerpt').oninput=e=>excerptDraft=e.target.value
 $('query').value=searchText||defaultTerm;$('query').disabled=!!lookupBusy
 for(const [k,v] of Object.entries(engines))$('engines').append(button(v,()=>{if(lookupBusy)return;activeScope=k;hits=[];searchText='';showSearch()},activeScope===k?'chosen':''))
 $('query').oninput=e=>{searchText=e.target.value;hits=[];$('hits').replaceChildren();renderHits()}
 for(const host of platforms)$('webLinks').append(button(host,()=>{const val=$('query').value.trim();if(!val)return notify('先输入公开关键词');window.open('https://www.bing.com/search?q='+encodeURIComponent('site:'+host+' '+val),'_blank','noopener,noreferrer')}))
 $('append').onclick=()=>appendEvidence($('excerpt').value)
 $('queryForm').onsubmit=e=>{e.preventDefault();const raw=$('query').value.trim()
 const q=arch?safeLink(raw):raw
 if(!q)return notify('请检查输入')
 const vendor={archive:'Internet Archive',wiki:'Wikipedia',papers:'Crossref',news:'GDELT'}[activeScope]
 dialog('确认外发范围','向 '+vendor+'（'+providerHost[activeScope]+'）提交以下内容。请先移除私人信息和敏感参数。\n\n'+q+'\n\n将先尝试浏览器直查，不经过本站；若被跨站策略或网络阻止，自动改由本站转查。浏览器直查会向来源暴露网络地址。',[['开始检索',()=>doLookup(q),'primary']])
 }
 renderHits()
}
function appendEvidence(text){
 if(busy||lookupBusy||!text.trim())return notify('请等待当前操作完成并填写材料。')
 if(b.value.length+text.length+a.value.length>19999)return notify('材料过长，请先缩短摘录。')
 if(page==='search')excerptDraft='';b.value=(b.value+'\n'+text.trim()).trim();showB(true);invalidate();go('dashboard');notify('已追加至 B，请重新解析或核验。')
}
async function doLookup(q,mode){
 if(lookupBusy)return
 if(busy)return notify('请先停止或完成当前核验。')
 clearSim();stopReplay();hideGuide()
 const ctl=lookupBusy=new AbortController(),kind=activeScope;searchText=q;hits=[];showSearch()
 const steps=mode==='direct'?['direct']:mode==='proxy'?['proxy']:['direct','proxy']
 const log={id:crypto.randomUUID(),kind,q,time:new Date().toISOString(),via:'',status:'请求中',errors:[]}
 const repaint=()=>{if(page==='search'){const v=$('hits');if(v){v.replaceChildren();renderHits()}}}
 try{
  let matches=null
  for(const step of steps){
   if(ctl.signal.aborted)break
   log.via=step==='direct'?'浏览器直查':'本站转查'
   ctl.note=step==='direct'?'正在浏览器直查…':(log.errors.length?'浏览器直查未通，正在由本站转查…':'正在由本站转查…')
   waitForSearch();repaint()
   try{
    matches=step==='direct'
     ?await lookup(kind,q,(url,opts)=>fetch(url,{...opts,credentials:'omit',referrerPolicy:'no-referrer'}),AbortSignal.any([ctl.signal,AbortSignal.timeout(9000)]))
     :(await post('lookup',{q,kind},ctl.signal)).matches
    if(Array.isArray(matches))break
    matches=null;log.errors.push({step,msg:'返回结构无效'})
   }catch(e){
    if(ctl.signal.aborted)throw e
    matches=null;log.errors.push({step,msg:e?.name==='AbortError'||e?.name==='TimeoutError'?'检索超时，9 秒内没有响应':e?.message||'请求失败'})
   }
  }
  if(ctl.signal.aborted){log.status='已取消';return}
  if(Array.isArray(matches)){
   hits=matches
   log.status=matches.length?'取得 '+matches.length+' 条索引':'未命中'
   if(log.errors.length)log.via+='（另一通道未通）'
   log.results=hits
  }else{
   log.status='请求失败'
   log.via=steps.map(step=>step==='direct'?'浏览器直查':'本站转查').join(' → ')+' 均失败'
   log.error=log.errors.map(o=>(o.step==='direct'?'浏览器直查：':'本站转查：')+o.msg).join('　')
  }
 }catch(e){log.status=ctl.signal.aborted?'已取消':'请求失败，命中数未知';log.error=e?.message||''}
 finally{
  if(lookupBusy===ctl){
   lookupBusy=null;lookupLog.push(log);lookupLog=lookupLog.slice(-20)
   if(hits.length)guide('已返回 '+hits.length+' 条索引。选用来源并补录原文后再核验。','选取来源')
   else guide(log.status+'。未加入任何新证据。','返回检索')
   if(page==='search')showSearch()
  }
 }
}
function renderHits(){
 const v=$('hits')
 if(lookupBusy){
  searchPulse(v,0,lookupBusy.note||'正在检索…')
  v.append(button('取消请求',()=>lookupBusy?.abort()))
  return
 }
 const log=lookupLog.at(-1)
 if(log&&log.kind===activeScope&&log.q===$('query').value){
  if(hits.length)searchPulse(v,sourceDraft.lookupId===log.id?3:2,log.via+' · '+log.status+'。索引不能代替原文。')
  else v.append(el('p',log.via+' · '+log.status))
  if(log.status.includes('失败')){
   const term=encodeURIComponent(log.q)
   const links={papers:'https://search.crossref.org/?q='+term,wiki:'https://'+(/[\u3400-\u9fff]/.test(log.q)?'zh':'en')+'.wikipedia.org/wiki/Special:Search?search='+term,news:'https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=html&query='+term,archive:'https://web.archive.org/web/*/'+log.q}
   const box=el('div','','row')
   box.append(button('重试检索',()=>doLookup(log.q)))
   const link=el('a','打开原站检索 ↗','link')
   link.href=links[log.kind];link.target='_blank';link.rel='noopener noreferrer';box.append(link);v.append(box)
   if(log.error)v.append(el('small',log.error))
   v.append(el('small','两个通道都不可用时，可直接打开原站检索并复制原文到下方补录。打开原站会传递上一次查询内容。'))
  }
 }
 for(const hit of hits){
  const div=el('div','','source')
  div.innerHTML=out(hit.url,hit.name)+'<p>'+esc(hit.description)+'</p>'
  const chosen=log?.id&&sourceDraft.lookupId===log.id&&sourceDraft.url===hit.url
  const use=()=>{
   sourceDraft.lookupId=log.id;sourceDraft.url=$('srcUrl').value=hit.url
   excerptDraft=$('excerpt').value=''
   sourceDraft.kind=$('dateKind').value='时间不明'
   sourceDraft.date=$('srcDate').value='';$('srcDate').disabled=true
   v.replaceChildren();renderHits()
   $('excerpt').focus({preventScroll:true})
   $('excerpt').scrollIntoView({block:'center',behavior:reduced()?'instant':'smooth'})
  }
  div.append(button(chosen?'已选中 · 补录原文':'选作补录来源',()=>{
   if(chosen){$('excerpt').focus();return}
   if(excerptDraft||sourceDraft.date)dialog('切换补录来源？','切换将清空尚未加入的摘录和日期。',[['切换来源',use]])
   else use()
  },chosen?'chosen':''))
  v.append(div)
 }
 
 if(activeScope==='archive')v.append(button('打开 Wayback 日历',()=>{const url=safeLink($('query').value);if(url)window.open('https://web.archive.org/web/*/'+url,'_blank','noopener,noreferrer');else notify('需要有效的网页地址')}))
}
function graph(rec){
 const r=rec.result
 const edges=r.isDemo?[[0,0],[0,1],[1,0],[1,1],[1,2]]:[]
 const left=r.isDemo?['首幅图公开','整批资料发布']:(r.A.chunks.length?r.A.chunks:['待核链接']).slice(0,6)
 const right=r.isDemo?sources.map(x=>x[0]):r.refs.length?[...r.refs.map(o=>o.text),...(rec.input.b?[rec.input.b]:[])]:[...r.B.chunks,...r.urls].slice(0,8)
 const titles=!r.isDemo&&r.refs.length?[...r.refs.map(o=>o.name),...(rec.input.b?['对照材料 B']:[])]:right
 if(!r.isDemo)left.forEach((x,i)=>right.forEach((y,j)=>{if(safeLink(y))return;const pair=similarity(x,y,2);if(pair&&pair.similarity>=.08)edges.push([i,j])}))
 const height=62*Math.max(left.length,right.length,2)+20
 const ypos=(i,n)=>Math.round((height-20)*(i+.5)/n+10)
 let chart='<svg viewBox="0 0 840 '+height+'" aria-label="原句及候选材料关联图">'
 for(const [i,j] of edges){
  if(r.isDemo&&!rec.input.include[j])continue
  const y=ypos(i,left.length),z=ypos(j,right.length)
  chart+='<path class="relation '+(!r.isDemo||i===1&&j!==2?'weak':'')+'" d="M284 '+y+' C410 '+y+' 430 '+z+' 556 '+z+'"/>'
 }
 for(const [col,arr] of [left,titles].entries())arr.forEach((label,i)=>{
  const x=col?556:6,y=ypos(i,arr.length)
  chart+='<g role="button" tabindex="0" data-side="'+col+'" data-n="'+i+'" class="'+(col&&r.isDemo&&!rec.input.include[i]?'off':'')+'"><rect x="'+x+'" y="'+(y-22)+'" width="278" height="44" rx="7"/><text x="'+(x+14)+'" y="'+(y+5)+'">'+esc(label.slice(0,15)+(label.length>15?'…':''))+'</text></g>'
 })
 panel.innerHTML='<div class="sheet"><h2>材料与证据的连接</h2><p>'+(r.isDemo?'实线为案例中的直接记录，虚线只代表预告。':'展示前 6 个原句、已选来源或前 8 个片段。虚线表示二字片段 Jaccard ≥ 0.08，仅用于引导阅读。')+' 点击节点回查正文。</p><div class="rail chart">'+chart+'</svg></div><div id="peek" role="status"></div></div>'+evidenceHTML(rec)+summary(rec)
 panel.querySelectorAll('[data-side]').forEach(g=>{
  g.onclick=()=>{const i=+g.dataset.n;$('peek').textContent=+g.dataset.side?(r.isDemo?sources[i][3]:r.refs[i]?r.refs[i].url+"　"+right[i]:right[i]):left[i]}
  g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();g.onclick()}}
 })
 bindEvidence(panel)
}
function summary(rec){
 const r=rec.result
 return '<div class="sheet"><h3>可复查的指标</h3><div class="metrics"><div>五字片段相似度<b>'+pct(r.pair?.similarity)+'</b></div><div>A 在对照材料中的包含率<b>'+pct(r.pair?.containment)+'</b></div><div>首发概率<b>暂不估计</b></div></div><p>对照材料包含 B 和勾选的独立摘录。片段重叠仅衡量文本相似性。未完成独立标定，不能推断首创者。'+(rec.vector?'向量余弦相似度 '+Number(rec.vector.score).toFixed(3)+' · '+esc(rec.vector.model):'未使用嵌入模型。')+'</p></div>'
}
function saveFile(data,name,type='application/json'){
 const link=el('a','');link.href=URL.createObjectURL(new Blob([data],{type}));link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
async function exportRecord(items,exit=false){
 try{
  const bundle=await seal({versions:items,issued:false})
  saveFile(JSON.stringify(bundle),'DV-'+items.at(-1).caseId.slice(0,8)+'-V'+items.at(-1).version+'.json')
  const fp=await digestText(JSON.stringify(bundle.publicKey))
  dialog('核对下载与指纹','请确认文件已下载，另行保留本次公钥指纹。自签名仅用于校验完整性。未提交的草稿不在文件内。\n\n'+fp,exit?[['已下载，清空本轮',startOver,'primary']]:[])
  return true
 }catch{notify('签名不可用，记录已保留。');return false}
}
function csv(rec){
 const quote=s=>'"'+String(s||'').replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 saveFile('\uFEFF'+[['核验项','状态','依据','来源'],...rec.result.rows.map(x=>[x.title,x.state,x.reason,x.source])].map(row=>row.map(quote).join(',')).join('\r\n'),'DeepVerify.csv','text/csv')
}
function report(rec){
 const r=rec.result
 panel.innerHTML='<div class="row noPrint" id="reportButtons"></div><article><div class="sheet"><small>DV-'+esc(rec.caseId.slice(0,8))+'　/　V'+esc(rec.version)+'　/　'+esc(rec.captured)+'</small><h2>信息'+esc(r.mode)+'记录</h2><p>'+esc(rec.processing)+' · '+esc(rec.method)+' · '+(r.isDemo?'预置案例，基于机构公告的中文概述':'用户提供的材料')+' · 未经独立签发</p>'+rowsHTML(rec)+'</div>'+summary(rec)+'<div class="sheet"><h3>材料与来源</h3><h4>材料 A</h4><pre>'+esc(rec.input.a)+'</pre><h4>材料 B</h4><pre>'+esc(rec.input.b||'未提供')+'</pre>'+r.refs.map(o=>'<p>'+out(o.url,o.name)+'　'+esc(o.kind)+' '+esc(o.date)+'　'+esc(o.text)+'</p>').join('')+(rec.input.evidence?.some(v=>!v.include)?'<h3>本版已排除</h3>'+rec.input.evidence.map((v,i)=>v.include?'':'<p>S'+(i+1)+' · '+out(v.url,v.url)+' · 未参加计算</p>').join(''):'')+'<h3>检索范围与缺口</h3>'+(rec.scope.map(l=>'<p>'+esc(engines[l.kind])+' · '+esc(l.via||'本站接口')+' · '+esc(l.time)+' · '+esc(l.q)+' · '+esc(l.status)+'</p>').join('')||'<p>本次未执行外部检索。</p>')+'<p>仅纳入以上材料。未覆盖私域、未索引网页和缺失版本。检索索引不作正文证据。时间戳来自本机，报告无第三方认证效力。</p><small>输入摘要 SHA-256　'+esc(rec.digest)+'</small></div></article>'
 $('reportButtons').append(button('打印 / PDF',()=>{panel.querySelectorAll('details').forEach(x=>x.open=true);window.print()},'primary'),button('签名导出 JSON',()=>exportRecord([rec])),button('导出 CSV',()=>csv(rec)),button('保存到本机',()=>saveLocal(rec)),button('修订材料',()=>go('dashboard')))
}
const cacheKey='deepverify:desk:v5'
function records(){try{const r=JSON.parse(localStorage.getItem(cacheKey)||'[]');return Array.isArray(r)?r:[]}catch{return []}}
function saveLocal(rec){
 dialog('保存至当前浏览器？','将保存原文与检索记录。同一浏览器的其他使用者也可能查看。可从任务历史删除。',[['保存',()=>{
  try{const all=records().filter(x=>x.caseId!==rec.caseId||x.version!==rec.version);all.unshift(rec);localStorage.setItem(cacheKey,JSON.stringify(all));notify('已保存至任务历史')}catch{notify('本地容量不足，请改用文件导出。')}
 },'primary']])
}
function historyView(){
 panel.innerHTML='<div class="sheet"><div class="row"><input id="deskQuery" placeholder="搜索材料或任务编号" aria-label="搜索任务"><button id="allVersions">导出本轮全部版本</button></div><p>本轮版本在退出后清空。仅手动保存的记录会留在本机。</p><div id="recent"></div></div>'
 $('allVersions').disabled=!versions.length;$('allVersions').onclick=()=>exportRecord(versions)
 function show(){
  const list=$('recent');list.replaceChildren()
  for(const [label,arr] of [['当前任务',[...versions].reverse()],['本机记录',records()]]){
   list.append(el('h3',label))
   const q=$('deskQuery').value.trim().toLowerCase()
   const matches=arr.filter(x=>x?.input?.a&&[x.input.a,x.input.b,x.caseId].join(' ').toLowerCase().includes(q))
   if(!matches.length)list.append(el('p','暂无匹配记录'))
   for(const rec of matches){
    const div=el('div','','source row')
    const open=()=>{if(label==='本机记录'){startOver();versions=[rec];lookupLog=[...rec.scope]}loadCase(rec);go('report')}
    div.append(el('small',rec.input.mode+' / V'+esc(rec.version)+' · '+rec.captured.slice(0,10)),button(rec.input.a.slice(0,50),()=>{if(dirty||label==='本机记录'&&versions.length)dialog('切换到历史材料？','未提交的编辑将清除。切换本机任务会替换当前会话。',[['切换',open]]);else open()}))
    if(label==='本机记录')div.append(button('删除',()=>dialog('删除此条本机记录？','已下载的报告不受影响。',[['删除记录',()=>{localStorage.setItem(cacheKey,JSON.stringify(records().filter(x=>x.caseId!==rec.caseId||x.version!==rec.version)));show()}]])))
    list.append(div)
   }
  }
 }
 $('deskQuery').oninput=show;show()
}

function verifyPage(){
 panel.innerHTML='<div class="sheet"><h2>校验已下载的报告</h2><p>选择工作台签名导出的 JSON。仅在本机校验。将下方指纹与独立保存的指纹比对，防止内容和密钥被一并替换。自签名不能认证身份或内容真实性。</p><label>导出文件 <input id="proof" type="file" accept=".json"></label><p id="verifyResult" role="status"></p></div>'
 $('proof').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  const target=$('verifyResult')
  try{
   if(f.size>25000000)throw Error()
   const obj=JSON.parse(await f.text())
   if(!await checkSeal(obj))throw Error()
   const records=JSON.parse(obj.content).versions
   if(!Array.isArray(records)||!records.length||records.length>40)throw Error()
   for(const rec of records)if(await digestText(JSON.stringify(rec.input))!==rec.digest)throw Error()
   target.textContent='文件签名与所附公钥匹配，输入摘要一致。共 '+records.length+' 个版本。公钥指纹 '+await digestText(JSON.stringify(obj.publicKey))
  }catch{target.textContent='无法通过校验。请检查文件是否受损、过大或格式不匹配。'}
 }
}
function research(){
 const list=[...window.dvPapers.map(p=>[p.title,p.year.slice(0,4),'https://aclanthology.org/'+p.id+'/',...p.zh]),...reading].sort((x,y)=>y[1]-x[1])
 panel.innerHTML='<div class="sheet"><h2>核验依据与适用范围</h2><p>旧版访谈覆盖 15 位潜在用户，30 余人试用原型。复核时频繁切换来源、难以重找原文，是工作台保留材料与引用的原因。当前版本不根据相似度判断真假。</p><p>文本按句拆分，优先保留链接、日期、金额和否定词。下方收录 '+list.length+' 项研究，部分为备选方法。</p><input id="filter" aria-label="搜索文献" placeholder="按名称、年份或方法查找"><div id="papers"></div></div>'
 const draw=()=>{$('papers').innerHTML=list.filter(x=>x.join(' ').toLowerCase().includes($('filter').value.toLowerCase())).map(([t,y,u,role,note])=>'<div class="source"><small>'+esc(y)+'</small>　'+out(u,t)+'<p>'+esc(role)+' '+esc(note)+'</p></div>').join('')||'<p>没有匹配结果</p>'}
 $('filter').oninput=draw;draw()
}
function settings(){
 panel.innerHTML='<div class="sheet"><h2>计算与隐私</h2><p>当前任务默认仅用本机。切换服务端会发送材料 A、B、附加来源（包括未选条目）和证据选择，应用不在服务器建档。外部来源需另行确认查询。请去除身份信息、机密和私人链接。</p><label><input id="server" type="checkbox"> 允许本次任务发送正文到本站接口</label><p id="serviceState" role="status">正在检查本站接口…</p><label hidden id="embOpt"><input id="embedding" type="checkbox"> 允许将 A、B 与选中摘录发给已配置的嵌入服务计算语义相似度</label></div><div class="sheet"><h2>动效与键盘</h2><p>动效沿用原工作台网格。路径高亮由处理事件驱动。重放不重新发送请求，系统减少动态效果时自动关闭。</p><p>⌘ / Ctrl + Enter 执行核验。⌘ / Ctrl + K 搜索历史。Esc 收起侧栏。点击报告中的“修订材料”可保留前一版本。</p></div>'
 const toggle=$('server'),emb=$('embedding'),scope=$('embOpt'),status=$('serviceState')
 toggle.checked=!local;toggle.disabled=!!busy;emb.checked=semantic;emb.disabled=local||!!busy
 toggle.onchange=()=>{local=!toggle.checked;emb.disabled=local;if(local)semantic=emb.checked=false;update()}
 emb.onchange=()=>semantic=emb.checked
 fetch('/api/features',{signal:AbortSignal.timeout(5000)}).then(r=>r.json()).then(d=>{scope.hidden=!d.embedding;status.textContent='本站接口可用。'+(d.embedding?'语义模型可选。':'未配置语义模型。使用可复查的文本规则。')}).catch(()=>{status.textContent='本站接口不可用，本机模式仍可用。'})
}
function go(id){if(location.hash==='#'+id)route();else location.hash=id}
function route(){
 const key=location.hash.slice(1)||({ai:'dashboard',crawler:'search',profile:'history'}[new URLSearchParams(location.search).get('tab')]||new URLSearchParams(location.search).get('tab'))
 page=Object.hasOwn(names,key)?key:'dashboard'
 $('sidebar').classList.remove('open');$('sidebarToggle').setAttribute('aria-expanded','false')
 for(const t of tabs){t.classList.toggle('active',t.dataset.tab===page);if(t.dataset.tab===page)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')}
 $('deskPath').textContent=names[page]
 document.querySelector('h1').textContent=names[page]
 document.title=names[page]+' · DeepVerify'
 $('board').hidden=page!=='dashboard';document.body.dataset.page=page
 for(const n of [$('newTask'),$('exitTask')])n.hidden=page==='review'
 summaryBar();recentView()
 const finance=$('finance')
 finance.hidden=page!=='review'
 panel.replaceChildren()
 if(page==='search')showSearch()
 if(page==='compare'||page==='report'){
  if(!current&&busy){panel.innerHTML='<div class="sheet"><h2>核验仍在进行</h2><a class="link" href="#dashboard">返回查看进度</a></div>'}
  else if(!current){panel.innerHTML='<div class="sheet"><h2>先完成本轮核验</h2><p>在工作台补充材料并执行核验，或从历史记录打开已有版本。</p><a class="link" href="#dashboard">返回工作台</a>　<a href="#history">查看历史</a></div>'}
  else if(page==='compare')graph(current);else report(current)
 }
 if(page==='history')historyView()
 if(page==='research')research()
 if(page==='api')settings()
 if(page==='verify')verifyPage()
 if(page==='review'&&!finance.srcdoc)finance.srcdoc=JSON.parse($('financeData').textContent)
 window.scrollTo(0,0)
}
function motionState(){
 $('motion').textContent=mm.matches?'已减少动效':reduced()?'开启动效':'暂停动效'
 $('motion').setAttribute('aria-pressed',String(!reduced()))
 $('motion').disabled=mm.matches;window.dispatchEvent(new Event('dv-motion'));update()
}
$('simToggle').onclick=()=>revealSim(!simOpen)
$('motion').onclick=()=>{document.documentElement.classList.toggle('quiet');if(replaying)stopReplay();motionState()}
mm.addEventListener('change',motionState)
$('deskExample').onclick=()=>demoInput();$('numeric').onclick=()=>demoInput('numbers');$('dates').onclick=()=>demoInput('time');$('deskAdd').onclick=()=>{showB($('second').hidden);if(!$('second').hidden)b.focus()}
$('deskLookup').onclick=()=>go('search')
$('deskRun').onclick=()=>runCheck(false);$('run').onclick=()=>runCheck(true)
$('stop').onclick=cancel;$('replay').onclick=replay
$('exitTask').onclick=$('newTask').onclick=leaveTask
$('deskFind').onclick=()=>{go('history');setTimeout(()=>$('deskQuery')?.focus(),30)}
$('sidebarToggle').onclick=()=>{$('sidebarToggle').setAttribute('aria-expanded',String($('sidebar').classList.toggle('open')))}
$('deskClose').onclick=()=>{$('sidebar').classList.remove('open');$('sidebarToggle').setAttribute('aria-expanded','false')}
document.addEventListener('click',e=>{if(!e.target.closest('#sidebarToggle')&&(!e.target.closest('#sidebar')||e.target.closest('[data-tab]')))$('deskClose').click()})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')$('deskClose').click()
 if($('modal').open)return
 if((e.metaKey||e.ctrlKey)&&!e.isComposing){
  if(e.key.toLowerCase()==='k'){e.preventDefault();$('deskFind').click()}
  if(e.key==='Enter'&&[a,b].includes(e.target)){e.preventDefault();runCheck(true)}
 }
})
a.oninput=b.oninput=()=>invalidate()
$('upload').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return
 try{
  if(f.size>80000||!/\.(txt|csv|md|tsv)$/i.test(f.name))throw Error()
  const t=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
  if(!t.trim()||t.length>20000)throw Error()
  const fill=()=>{a.value=t;invalidate();a.focus()}
  dialog('导入 '+f.name,'选择输入位置。导入 A 将替换当前待核材料。',[['追加到 B',()=>appendEvidence(t)],['填入 A',fill,'primary']])
 }catch{notify('请导入 2 万字符内的 UTF-8 纯文本文件。')}
}
window.addEventListener('hashchange',route)
window.addEventListener('beforeunload',e=>{if(a.value.trim()||b.value.trim()||versions.length||evidence.length||sourceDraft.url||excerptDraft){e.preventDefault();e.returnValue=true}})
drawNetwork();paint(-1);motionState();document.addEventListener('DOMContentLoaded',route)
$('traceInfo').textContent='选择任一节点查看处理内容。运行后可回查各步结果。'
