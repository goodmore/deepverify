/* Claim → retrieval → full-text evidence → grounded verdict. No lexical truth score. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DeepVerifyFacts=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 class FactError extends Error{constructor(code,message){super(message);this.name='FactError';this.code=code;}}
 const HTTP={'http:':1,'https:':1},TRACKING=/^utm_|^(fbclid|gclid)$/i,VERDICTS=new Set(['SUPPORTED','REFUTED','PARTIALLY_SUPPORTED','INSUFFICIENT_EVIDENCE','CONFLICTING_EVIDENCE']);
 function cleanHttpUrl(parsed){if(!HTTP[parsed.protocol]||parsed.username||parsed.password)return '';parsed.hash='';for(const key of [...parsed.searchParams.keys()])if(TRACKING.test(key))parsed.searchParams.delete(key);parsed.searchParams.sort();return parsed.href;}
 function readHttpUrl(value){try{return cleanHttpUrl(new URL(value));}catch(_){return '';}}
 function candidatesFromResults(batches,manualUrls=[]){
  const merged=new Map();
  for(const batch of Array.isArray(batches)?batches:[])for(const item of Array.isArray(batch)?batch:[]){
   if(item?.status!=='fulfilled'||!item.value?.ok)continue;
   const {engine,data}=item.value,rows=Array.isArray(data?.results)?data.results:[],seen=new Set();
   rows.forEach((row,rank)=>{
    const url=readHttpUrl(row?.url);
    if(!url||seen.has(url))return;
    seen.add(url);
    const prior=merged.get(url)||{...row,url,score:0,searchEngines:[]};
    prior.score+=1/(60+rank+1);prior.searchEngines=[...new Set([...prior.searchEngines,engine])];merged.set(url,prior);
   });
  }
  const manual=[],manualSeen=new Set();
  for(const value of (Array.isArray(manualUrls)?manualUrls:[]).slice(0,4)){
   let parsed;try{parsed=new URL(value);}catch(_){throw new FactError('INVALID_URL','补充证据需要完整的HTTP/HTTPS链接。');}
   const url=cleanHttpUrl(parsed);if(!url)throw new FactError('INVALID_URL','补充证据链接格式无效。');
   if(manualSeen.has(url))continue;manualSeen.add(url);manual.push({url,title:'用户提供的原始材料',snippet:'',searchEngines:['manual'],score:1});
  }
  const ordered=[...manual,...[...merged.values()].sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url))],selected=[],hosts=new Map(),seen=new Set();
  for(const row of ordered){const {hostname}=new URL(row.url);if(seen.has(row.url)||(hosts.get(hostname)||0)>=2)continue;selected.push(row);seen.add(row.url);hosts.set(hostname,(hosts.get(hostname)||0)+1);if(selected.length===6)break;}
  return selected.map(({score,...row})=>row);
 }
 function createClient({fetchImpl=globalThis.fetch,searchClient,readKey=async()=>'',readModel=async()=>'',timeoutMs=110000}={}){
  if(typeof fetchImpl!=='function')throw new FactError('PROXY_UNAVAILABLE','事实核查服务未就绪，请重启项目。');
  const searchReady=!!searchClient&&typeof searchClient.loadMetadata==='function'&&typeof searchClient.runAll==='function';
  async function configuration(){
   let response;
   try{response=await fetchImpl('/api/factcheck/config');}catch(e){throw e instanceof FactError?e:new FactError('NETWORK_ERROR','无法连接本地事实核查服务。');}
   if(!response.ok)throw new FactError('PROXY_UNAVAILABLE','事实核查服务未就绪，请重启项目。');
   let data;try{data=await response.json();}catch(_){throw new FactError('INVALID_JSON','事实核查服务返回无效JSON。');}
   if(!data||typeof data!=='object'||!data.ok)throw new FactError('PROXY_UNAVAILABLE','事实核查配置不可用。');
   return data;
  }
  async function call(operation,body,{key,signal}={}){
   key=key===undefined?await readKey():key;
   const controller=new AbortController(),abort=()=>controller.abort();let timedOut=false;
   if(signal?.aborted)abort();else signal?.addEventListener?.('abort',abort,{once:true});
   const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
   try{
    const headers={'Content-Type':'application/json'};if(key)headers['X-API-Key']=key;
    const response=await fetchImpl('/api/factcheck/'+operation,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal});
    let data;try{data=await response.json();}catch(_){throw new FactError('INVALID_JSON','事实核查服务返回无效JSON。');}
    if(!data||typeof data!=='object')throw new FactError('INVALID_JSON','事实核查服务返回无效JSON。');
    if(!response.ok||!data.ok)throw new FactError(data.error?.code||'REQUEST_FAILED',data.error?.message||'事实核查失败。');
    return data;
   }catch(e){
    if(controller.signal.aborted)throw new FactError(timedOut?'TIMEOUT':'CANCELLED',timedOut?'事实核查超时，请稍后重试。':'已取消核查。');
    if(e instanceof FactError)throw e;
    throw new FactError('NETWORK_ERROR','无法连接本地事实核查服务。');
   }finally{clearTimeout(timer);signal?.removeEventListener?.('abort',abort);}
  }
  async function run(claim,{signal,onProgress=()=>{},manualUrls=[]}={}){
   if(typeof claim!=='string'||!claim.trim()||claim.length>1500)throw new FactError('INVALID_CLAIM','请输入1至1500字的具体声明。');
   const progress=event=>{try{onProgress(event);}catch(_){/* a UI callback must not abort the run */}};
   const cfg=await configuration(),key=await readKey(),model=await readModel()||cfg.model;
   if(!key&&!cfg.serverConfigured)throw new FactError('MISSING_MODEL_KEY','请在API管理中配置DeepSeek密钥后开始事实核查。');
   progress({stage:'plan',message:'正在拆解待核查声明…'});
   const plan=await call('plan',{claim,model},{key,signal});
   if(plan.checkable===false&&plan.status==='NEEDS_CLARIFICATION')return{result:plan,plan,batches:[]};
   if(plan.checkable!==true||!Array.isArray(plan.atomicClaims)||!Array.isArray(plan.searchQueries)||plan.searchQueries.length>2)throw new FactError('INVALID_PLAN','核查计划结构无效。');
   if(!searchReady)throw new FactError('PROXY_UNAVAILABLE','搜索渠道未就绪，请刷新页面。');
   try{await searchClient.loadMetadata();}catch(_){throw new FactError('PROXY_UNAVAILABLE','搜索渠道未就绪，请刷新页面。');}
   const batches=[];
   for(const [index,query]of plan.searchQueries.entries()){
    if(signal?.aborted)throw new FactError('CANCELLED','已取消核查。');
    progress({stage:'search',message:'检索证据 '+(index+1)+'/'+plan.searchQueries.length+'：'+query,plan});
    let rows;try{rows=await searchClient.runAll(query,{signal,language:/[\u3400-\u9fff]/.test(claim)?'zh':'en',count:8,
     onProgress:(provider,state)=>progress({stage:'search',provider,state,query,plan})});}catch(_){throw new FactError('SEARCH_FAILED','检索渠道请求失败，请稍后重试。');}
    batches.push(rows);
   }
   if(signal?.aborted)throw new FactError('CANCELLED','已取消核查。');
   const candidates=candidatesFromResults(batches,manualUrls);
   progress({stage:'verify',message:'正在获取 '+candidates.length+' 个证据页面并核查引用、时间与口径…',plan});
   const result=await call('verify',{claim,model,atomicClaims:plan.atomicClaims,candidates},{key,signal});
   if(!result||typeof result!=='object'||!VERDICTS.has(result.status)||!Array.isArray(result.findings)||result.findings.length!==plan.atomicClaims.length||!Array.isArray(result.evidence))throw new FactError('INVALID_VERDICT','核查结论结构无效，本次不展示真假结论。');
   return{result,plan,batches};
  }
  return{configuration,call,run};
 }
 return Object.freeze({FactError,createClient,candidatesFromResults});
});
