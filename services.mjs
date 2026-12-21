// Only fixed public search services may be queried. The provided URL is never fetched directly.
export async function service(path,body,env,request){
 const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
 if(request.method!=='POST')return json({error:'请使用 POST'},405)
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请发送 JSON'},415)
 let input
 try{input=JSON.parse(body)}catch{return json({error:'JSON 无效'},422)}
 if(path==='/api/inspect'){
  try{return json(inspect(input))}catch(e){return json({error:e.message},422)}
 }
 if(path==='/api/lookup'){
  try{validateQuery(input.kind,input.q)}catch(e){return json({error:'无效查询或检索词过长'},422)}
  try{
   const ctl=new AbortController()
   const clock=setTimeout(()=>ctl.abort(),14000)
   let matches
   try{
    matches=await lookup(input.kind,input.q,(url,opts)=>fetch(url,{...opts,headers:{...opts.headers,'User-Agent':'DeepVerify/5.2 (https://github.com/goodmore/deepverify)'}}),ctl.signal)
   }finally{clearTimeout(clock)}
   return json({matches,kind:input.kind})
  }catch(e){
   const timeout=['AbortError','TimeoutError'].includes(e.name)
   return json({error:timeout?'检索超时':e?.name==='LookupError'?e.message:'来源暂不可用，无法确定命中数',kind:input.kind},502)
  }
 }
 if(path==='/api/embed'){
  if(!env?.DV_EMBED_URL||!env?.DV_EMBED_MODEL)return json({error:'此部署尚未配置嵌入模型'},503)
  if(!Array.isArray(input?.texts)||input.texts.length!==2||input.texts.some(x=>typeof x!=='string'||!x.trim()||x.length>4000))return json({error:'请提交两段各不超过 4000 字的文字'},422)
  try{
   const res=await fetch(env.DV_EMBED_URL,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',...(env.DV_EMBED_KEY?{Authorization:'Bearer '+env.DV_EMBED_KEY}:{})},body:JSON.stringify({model:env.DV_EMBED_MODEL,input:input.texts}),signal:AbortSignal.timeout(14000)})
   if(!res.ok)throw Error()
   const [a,b]=(await res.json()).data.map(item=>item.embedding)
   if(!a.length||a.length!==b.length||![...a,...b].every(Number.isFinite))throw Error()
   const dot=(x,y)=>x.reduce((t,n,i)=>t+n*y[i],0)
   const score=dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b))
   if(!Number.isFinite(score))throw Error()
   return json({score,model:env.DV_EMBED_MODEL})
  }catch{return json({error:'嵌入服务暂不可用'},502)}
 }
 return json({error:'未知接口'},404)
}
