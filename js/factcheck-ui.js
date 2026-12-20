/* Production UI for claim-centred fact checking, separate from source comparison. */
let lastFactCheck = null;
const FACT_COLORS={SUPPORTED:'#26734d',REFUTED:'#b42318',PARTIALLY_SUPPORTED:'#996000',INSUFFICIENT_EVIDENCE:'#6b7280',CONFLICTING_EVIDENCE:'#996000'};
const factClient=DeepVerifyFacts.createClient({searchClient,
 readKey:async()=>document.getElementById('deepseekFactKey')?.value?.trim()||await db.getApiKey('deepseek')||'',
 readModel:async()=>document.getElementById('deepseekFactModel')?.value?.trim()||await db.getSetting('factcheck.model','')||''});
function factEscape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function factLink(v){try{const p=new URL(v);return ['http:','https:'].includes(p.protocol)&&!p.username&&!p.password?factEscape(p.href):'';}catch(_){return'';}}
function renderFactCheckResult(result){
 const esc=factEscape,color=FACT_COLORS[result.status]||'#6b7280';
 let html='<div class="card"><div class="card-header"><b>事实核查结果</b></div><div class="card-body"><p>'+esc(result.claim)+'</p><h2 style="color:'+color+'">'+esc(result.label)+'</h2>';
 if(result.status==='NEEDS_CLARIFICATION')return html+'<p>'+esc(result.clarification)+'</p></div></div>';
 if(result.summary){
  const s=result.summary;
  html+='<div class="dv-line"><b>支持 '+esc(s.counts?.SUPPORTED||0)+' / '+esc(s.total)+' 条子声明</b><span>正文 '+esc(s.fullTexts)+' 页 · 去重后 '+esc(s.groups)+' 组</span><a href="research.html#rules">判定依据 ↗</a></div>';
 }
 html+='<p>'+esc(result.meaning)+'</p></div></div>';
 for(const f of result.findings||[]){html+='<div class="card"><div class="card-header"><b>'+esc(f.claimId)+' · '+esc(f.claim)+'</b></div><div class="card-body"><b style="color:'+(FACT_COLORS[f.status]||'#666')+'">'+esc(f.label)+'</b><p>'+esc(f.analysis)+'</p>';
  if(f.trace){
   html+='<div class="dv-line">支持 '+esc(f.trace.support.groups.length)+' 组 · 反驳 '+esc(f.trace.refute.groups.length)+' 组 · '+esc(f.reason)+'</div>';
  }
  for(const c of f.citations||[]){html+='<blockquote style="border-left:3px solid #777;padding:8px 16px;margin:12px 0">'+esc(c.quote)+'</blockquote><p><a href="'+factLink(c.url)+'" target="_blank" rel="noopener noreferrer">'+esc(c.evidenceId)+(c.group?' / 分组 '+esc(c.group):'')+' · 查看原始证据</a> <button class="archive-link" type="button" data-archive="'+factLink(c.url)+'">Wayback ↗</button> · '+esc({support:'支持',refute:'反驳',context:'背景材料'}[c.relation])+(c.eligible?'':' · 未满足明确判定条件')+'</p><p>'+esc(c.explanation)+'</p>';}
  if(f.gaps?.length)html+='<p style="color:#996000">'+esc(f.gaps.join('；'))+'</p>';html+='</div></div>';
 }
 html+='<div class="card"><div class="card-header"><b>证据材料与缺口</b></div><div class="card-body">';
 for(const e of result.evidence||[]){html+='<details style="margin:12px 0"><summary>'+esc(e.id+' · '+(e.title||e.publisherHost)+' · '+(e.kind==='full_text'?'已获取正文':'仅有线索'))+'</summary><p><a href="'+factLink(e.url)+'" target="_blank" rel="noopener noreferrer">'+esc(e.url)+'</a> <button class="archive-link" type="button" data-archive="'+factLink(e.url)+'">Wayback ↗</button></p><p>发布时间：'+esc(e.publishedAt||'未知')+' · 检索时间：'+esc(e.retrievedAt)+'</p>'+(e.fetchError?'<p>'+esc(e.fetchError)+'</p>':'')+'<p style="white-space:pre-wrap">'+esc(e.text)+'</p></details>';}
 html+='<ul>'+(result.limitations||[]).map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul></div></div>';return html;
}
function factReportCSV(result){
 const safe=v=>{let s=String(v??'');if(/^[=+@-]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"';};
 const rows=[['claim_id','claim','verdict','evidence_id','url','quote','relation','eligible','evaluated_at','group','decision_reason','algorithm_version']];
 for(const f of result.findings||[])for(const c of f.citations?.length?f.citations:[{}])rows.push([f.claimId,f.claim,f.status,c.evidenceId,c.url,c.quote,c.relation,c.eligible??'',result.evaluatedAt,c.group,f.reason,result.algorithmVersion]);
 return'\uFEFF'+rows.map(r=>r.map(safe).join(',')).join('\n');
}
function saveFactCheckReport(result){
 const snapshot=JSON.parse(JSON.stringify(result));
 const report={id:'FACT-'+Date.now().toString(36).toUpperCase(),title:'事实核查：'+result.claim,type:'factcheck',status:'complete',createdAt:new Date().toISOString(),
  content:{factCheck:snapshot,algorithmVersion:result.algorithmVersion,status:result.status,truthLabel:result.label,truthColor:FACT_COLORS[result.status]||'#666',query:result.claim,scoreMeaning:result.meaning,needManualReview:true}};
 reportStore.unshift(report);saveReports();loadReports();return report;
}
async function startFactCheck(){
 const claim=document.getElementById('searchInput').value.trim();if(!claim){showToast('请输入需要判断真假的具体声明','warning');return;}
 activeSearchController?.abort();const ctl=new AbortController();activeSearchController=ctl;const run=++activeSearchRun;lastFactCheck=null;lastSearchQuery=claim;
 searchResultsByProvider={};searchDataCache=null;searxngDataCache=null;tavilyDataCache=null;
 const box=document.getElementById('searchResults');box.innerHTML='<div class="card"><div class="card-header"><b>事实核查</b><button class="btn btn-sm btn-outline" onclick="cancelFactCheck()">取消核查</button></div><div class="card-body"><p id="factcheckProgress">正在检查核查服务…</p><div id="factcheckPlan"></div><div id="factcheckChannels"></div></div></div>';
 const states={};
 try{
  const manualUrls=document.getElementById('factcheckEvidenceUrls').value.split(/\n/).map(s=>s.trim()).filter(Boolean);
  if(manualUrls.length>4)throw new DeepVerifyFacts.FactError('TOO_MANY_URLS','最多补充4个原始证据链接。');
  const {result,plan}=await factClient.run(claim,{signal:ctl.signal,manualUrls,onProgress:progress=>{
   if(run!==activeSearchRun)return;
   if(progress.message)document.getElementById('factcheckProgress').textContent=progress.message;
   if(progress.plan)document.getElementById('factcheckPlan').innerHTML='<p>待核查子声明：</p><ol>'+progress.plan.atomicClaims.map(a=>'<li>'+factEscape(a.text)+'</li>').join('')+'</ol>';
   if(progress.provider){states[progress.provider]=progress.state;document.getElementById('factcheckChannels').innerHTML=Object.entries(states).map(([p,s])=>'<p>'+factEscape(p+'：'+s.detail)+'</p>').join('');}
  }});
  if(run!==activeSearchRun||ctl.signal.aborted)return;
  lastFactCheck={...result,searchQueries:plan.searchQueries};box.innerHTML=renderFactCheckResult(lastFactCheck);
  if(result.status!=='NEEDS_CLARIFICATION'){try{
    saveFactCheckReport(lastFactCheck);await db.addSearchHistory(claim);refreshDashboardStats();
   }catch{
    box.insertAdjacentHTML('afterbegin','<p role="alert">未能完整保存本地记录，请先导出结果。</p>');
   }}
  showToast(result.label,'info');
 }catch(e){if(run!==activeSearchRun)return;box.innerHTML='<div class="card"><div class="card-body"><h3>'+(e.code==='CANCELLED'?'已取消核查':'事实核查未完成')+'</h3><p>'+factEscape(e.message)+'</p>'+(e.code==='MISSING_MODEL_KEY'?'<button class="btn btn-primary" onclick="switchTab(\'api\')">配置DeepSeek</button>':'')+'</div></div>';}
}
function cancelFactCheck(){activeSearchController?.abort();}
function refreshFactDashboard(){ window.DeepVerifyDesk?.render(reportStore); }
async function initFactCheckSettings(){
 const panel=document.getElementById('panel-api');if(!panel)return;
 const section=document.createElement('section');section.id='factcheckSettings';section.style.cssText='border:1px solid var(--border);padding:24px;margin-bottom:24px';
 section.innerHTML='<h2>DeepSeek事实核查</h2><p>核查将向启用的搜索服务发送查询，并向DeepSeek发送声明及获取的证据。每次最多2条检索查询、2次模型调用；连接测试也使用模型额度。</p><label for="deepseekFactKey">DeepSeek API密钥</label><input id="deepseekFactKey" type="password" autocomplete="off" class="form-input" placeholder="粘贴DeepSeek签发的真实密钥"><label for="deepseekFactModel">模型ID</label><input id="deepseekFactModel" class="form-input" placeholder="deepseek-flash"><p id="deepseekFactStatus" role="status">正在检查本地服务…</p><button class="btn btn-primary" onclick="saveDeepSeekConfig()">保存配置</button> <button id="deepseekFactTest" class="btn btn-outline" onclick="testDeepSeekConnection()">测试连接</button> <a class="btn btn-outline" href="https://api-docs.deepseek.com/" target="_blank" rel="noopener noreferrer">官方文档</a><p style="font-size:.75rem">未保存的密钥仅用于当前页面；保存后沿用本地浏览器存储。也可由服务端DEEPSEEK_API_KEY提供，配置接口不返回密钥。留空保存不会删除已有密钥。</p>';
 (document.getElementById('dv-connections')||panel).prepend(section);
 for(const card of panel.querySelectorAll('.card'))if(card.querySelector('[data-i18n="llmSettings"]'))card.style.display='none';
 try{const cfg=await factClient.configuration();const stored=await db.getApiKey('deepseek')||'';document.getElementById('deepseekFactKey').value=stored;document.getElementById('deepseekFactModel').value=await db.getSetting('factcheck.model','')||cfg.model;document.getElementById('deepseekFactStatus').textContent=(stored?'浏览器已配置密钥':cfg.serverConfigured?'服务端已配置密钥':'尚未配置DeepSeek密钥')+' · '+(cfg.extractorReady?'正文抽取已就绪':'正文抽取依赖未就绪')+' · 尚未测试';}
 catch(e){document.getElementById('deepseekFactStatus').textContent=e.message;}
}
async function saveDeepSeekConfig(){const key=document.getElementById('deepseekFactKey').value.trim();if(key)await db.saveApiKey('deepseek',key);await db.saveSetting('factcheck.model',document.getElementById('deepseekFactModel').value.trim());document.getElementById('deepseekFactStatus').textContent='配置已保存，尚未测试';showToast('DeepSeek配置已保存','success');}
async function testDeepSeekConnection(){const button=document.getElementById('deepseekFactTest'),status=document.getElementById('deepseekFactStatus');button.disabled=true;status.textContent='正在调用DeepSeek测试…';try{const cfg=await factClient.configuration();const result=await factClient.call('test',{model:document.getElementById('deepseekFactModel').value.trim()||cfg.model});status.textContent='连接成功 · '+result.modelInfo.model;}catch(e){status.textContent=e.message;}finally{button.disabled=false;}}
const DeepVerifyFactUI={render:renderFactCheckResult,csv:factReportCSV,saveReport:saveFactCheckReport};
document.addEventListener('DOMContentLoaded',initFactCheckSettings);
document.addEventListener('DOMContentLoaded',refreshFactDashboard);
