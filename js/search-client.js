/* Shared search client: one request contract for search, verification and connection tests. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.DeepVerifySearch=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const PROVIDERS=Object.freeze([
  {id:'bocha',name:'Bocha',requiresKey:true,docs:'https://github.com/BochaAI/bocha-search-mcp'},
  {id:'tavily',name:'Tavily',requiresKey:true,docs:'https://docs.tavily.com/documentation/api-reference/endpoint/search'},
  {id:'brave',name:'Brave Search',requiresKey:true,docs:'https://api-dashboard.search.brave.com/documentation'},
  {id:'exa',name:'Exa',requiresKey:true,docs:'https://exa.ai/docs/reference/search'},
  {id:'serper',name:'Serper',requiresKey:true,docs:'https://serper.dev/playground'},
  {id:'serpapi',name:'SerpApi',requiresKey:true,docs:'https://serpapi.com/search-api'},
  {id:'searxng',name:'SearXNG',requiresKey:false,docs:'https://docs.searxng.org/dev/search_api.html'},
  {id:'wikipedia',name:'Wikipedia',requiresKey:false,kind:'encyclopedia',docs:'https://www.mediawiki.org/wiki/API:Search'}
 ]);
 class SearchError extends Error{constructor(code,message,status=0){super(message);this.name='SearchError';this.code=code;this.status=status;}}
 function createClient({fetchImpl=globalThis.fetch,readKey=async()=>'',readSetting=async(_k,fallback)=>fallback,timeoutMs=20000}={}){
  let metadata=new Map();
  async function loadMetadata(){const response=await fetchImpl('/api/search/providers');if(!response.ok)throw new SearchError('PROXY_UNAVAILABLE','本地搜索代理未就绪。',response.status);const data=await response.json();metadata=new Map((data.providers||[]).map(p=>[p.id,p]));return data;}
  async function configuration(provider){const p=PROVIDERS.find(p=>p.id===provider);if(!p)throw new SearchError('UNKNOWN_PROVIDER','不支持的搜索服务。');return{provider,enabled:await readSetting('search.'+provider+'.enabled',true),key:await readKey(provider),serverConfigured:!!metadata.get(provider)?.serverConfigured,requiresKey:p.requiresKey};}
  async function search(provider,query,options={}){
   if(!PROVIDERS.some(p=>p.id===provider))throw new SearchError('UNKNOWN_PROVIDER','不支持的搜索服务。');
   const key=options.key!==undefined?options.key:await readKey(provider);
   const controller=new AbortController(),outer=options.signal;
   const abort=()=>controller.abort();if(outer?.aborted)abort();else outer?.addEventListener('abort',abort,{once:true});
   let timedOut=false;const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
   try{
    const headers={'Content-Type':'application/json'};if(key)headers['X-API-Key']=key;
    const payload={query,count:options.count??10,language:options.language||'zh'};
    if(provider==='searxng')payload.instance=options.instance??await readSetting('search.searxng.instance','');
    const response=await fetchImpl('/api/search/'+provider,{method:'POST',headers,body:JSON.stringify(payload),signal:controller.signal});
    let data;try{data=await response.json();}catch(_){throw new SearchError('INVALID_JSON','本地搜索代理返回了无效JSON，请重启项目并检查服务。',response.status);}
    if(!response.ok||!data.ok)throw new SearchError(data.error?.code||'SEARCH_FAILED',data.error?.message||'搜索请求失败。',response.status);
    if(data.provider!==provider||!Array.isArray(data.results))throw new SearchError('INVALID_RESPONSE','搜索返回的服务标识或结果结构不匹配。');
    return{engine:provider,provider,data,ok:true,status:data.results.length?'success':'empty'};
   }catch(error){
    if(controller.signal.aborted)throw new SearchError(timedOut?'TIMEOUT':'CANCELLED',timedOut?'搜索超时，请检查网络或更换渠道。':'查询已取消。');
    if(error instanceof SearchError)throw error;
    throw new SearchError('NETWORK_ERROR','无法访问本地搜索代理，请确认项目已经启动。');
   }finally{clearTimeout(timer);outer?.removeEventListener('abort',abort);}
  }
  async function runAll(query,{onProgress=()=>{},signal,language='zh',count=10}={}){
   const tasks=PROVIDERS.map(async p=>{
    const cfg=await configuration(p.id);
    const progress=(status,detail='')=>onProgress(p.id,{status,detail});
    if(!cfg.enabled){progress('disabled','已关闭');return{engine:p.id,ok:false,status:'disabled'};}
    if(cfg.requiresKey&&!cfg.key&&!cfg.serverConfigured){progress('not_configured','未配置密钥');return{engine:p.id,ok:false,status:'not_configured'};}
    if(signal?.aborted){progress('cancelled','查询已取消');return{engine:p.id,ok:false,status:'cancelled'};}
    progress('running','检索中');
    try{const result=await search(p.id,query,{key:cfg.key,signal,language,count});progress(result.status,result.data.count+'条结果'+(result.data.cached?'（缓存）':''));return result;}
    catch(error){const status=error.code==='CANCELLED'?'cancelled':'error';progress(status,error.message);return{engine:p.id,ok:false,status,error:{code:error.code,message:error.message,httpStatus:error.status}};}
   });
   return Promise.allSettled(tasks);
  }
  return{loadMetadata,configuration,search,runAll};
 }
 return Object.freeze({PROVIDERS,SearchError,createClient});
});
