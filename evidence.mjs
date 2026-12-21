// Text normalization is only for comparison. Keep unmodified excerpts in the report.
export const sources=[
 ['NASA · 22-070','2022-07-11','https://www.nasa.gov/news-release/president-biden-reveals-first-image-from-nasas-webb-telescope/','白宫在 7 月 11 日公开韦布首幅全彩图，整批资料预定于 7 月 12 日 10:30 EDT 发布。'],
 ['ESA · 特别简报','2022-07-12','https://www.esa.int/Newsroom/Press_Releases/Webb_Delivers_Deepest_Infrared_Image_of_Universe_Yet_in_Special_Briefing','白宫于 7 月 11 日公开首幅图像，整批资料预定于 7 月 12 日 16:30 CEST 发布。'],
 ['NASA · 22-071','2022-07-12','https://www.nasa.gov/news-release/nasa-reveals-webb-telescopes-first-images-of-unseen-universe/','韦布首批完整图像及光谱数据已于 7 月 12 日发布。']
]
export const demo=['2022 年 7 月 11 日，白宫公开了韦布首幅全彩图。当天也发布了整批资料。','ESA 页面标注 7 月 12 日。首批完整图像与光谱数据于 7 月 12 日发布。']
export function safeLink(value){
 try{
  const url=new URL(value)
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return ''
  url.hash=''
  for(const key of [...url.searchParams.keys()])if(/token|auth|session|sig|secret|key|password|code|^utm_|^fbclid/i.test(key))url.searchParams.delete(key)
  return url.href
 }catch{return ''}
}
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,'')
function grams(s,n){
 const a=new Set()
 for(let i=0;i<=s.length-n;i++)a.add(s.slice(i,i+n))
 return a
}
export function similarity(x,y,n=5){
 const a=grams(norm(x),n),b=grams(norm(y),n)
 if(!a.size||!b.size)return null
 let hits=0
 for(const x of a)if(b.has(x))hits++
 return {similarity:hits/(a.size+b.size-hits),containment:hits/a.size}
}
export function parseText(raw){
 const links=[...raw.matchAll(/https?:\/\/[^\s<>，。；！？、）)]{1,2048}/giu)]
 const clean=raw.replace(/https?:\/\/[^\s<>，。；！？、）)]{1,2048}/giu,' ')
 const chunks=Array.from(clean.matchAll(/[^。！？!?\n；;]+/g),m=>m[0].trim()).filter(Boolean)
 const numbers=[...clean.matchAll(/[-+]?\d+(?:\.\d+)?\s*(?:个百分点|万亿|百万|亿元|万元|美元|亿|万|元|%|％|倍|人|吨|件|台|例)/g)].map(m=>m[0].trim())
 const dates=[...clean.matchAll(/(?<!\d)(?:(?:\d{4}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}\s*日?|\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}:\d{2}(?:\s*(?:EDT|CEST|UTC|CST))?)(?!\d)/gi)].map(m=>m[0].trim())
 return {chunks,dates,numbers,links:[...new Set(links.map(l=>safeLink(l[0])).filter(Boolean))],negated:/没有|未曾|并非|尚未|否认|\b(?:no|not|never)\b/i.test(clean),planned:/拟|预定|预计|计划|将于|\bwill\b/i.test(clean)}
}
export function timeLabel(s){
 return s.replace(/(\d{1,2}):(\d\d)\s*(EDT|CEST|UTC|CST)\b/gi,(t,h,m,zone)=>{
  if(+h>23||+m>59||zone.toUpperCase()==='CST')return t
  const hour=+h-({EDT:-4,CEST:2,UTC:0})[zone.toUpperCase()]
  return (hour<0?'前一日 ':hour>=24?'次日 ':'')+String((hour+24)%24).padStart(2,'0')+':'+m+' UTC'
 })
}
export function collect(input){
 const items=input.evidence??[]
 if(!Array.isArray(items)||items.length>12)throw Error('最多附加 12 条来源')
 const refs=[]
 let total=0
 for(const o of items){
  if(!o||typeof o.text!=='string'||!o.text.trim()||typeof o.url!=='string'||o.url.length>500||!safeLink(o.url)||typeof o.include!=='boolean'||typeof o.date!=='string'||!['页面发布','上传','网页快照','时间不明'].includes(o.kind))throw Error('请检查来源、日期类型和摘录')
  if(o.kind==='时间不明'?o.date!=='':!/^\d{4}-\d\d-\d\d$/.test(o.date)||!Number.isFinite(Date.parse(o.date))||new Date(o.date).toISOString().slice(0,10)!==o.date)throw Error('请检查日期，或选时间不明')
  total+=o.text.length
  if(o.include)refs.push({name:'S'+(items.indexOf(o)+1)+' · '+new URL(o.url).hostname,date:o.date,kind:o.kind,text:o.text,url:safeLink(o.url)})
 }
 return {refs,total}
}
export function inspect(input){
 if(!input||!['查验','核对','追溯'].includes(input.mode))throw Error('需要选择核验目标')
 const {a,mode}=input
 const extra=collect(input)
 if(typeof input.b!=='string'||typeof a!=='string'||a.length+input.b.length+extra.total>20000)throw Error('材料与摘录合计不超过 2 万字符')
 const b=[input.b,...extra.refs.map(o=>o.text)].filter(Boolean).join('\n')
 if(typeof a!=='string'||!a.trim())throw Error('请输入材料，合计不超过 2 万字符')
 if(mode==='核对'&&!b.trim())throw Error('核对需要材料 B')
 const A=parseText(a),B=parseText(b)
 if(!Array.isArray(input.include)||input.include.length!==3||input.include.some(x=>typeof x!=='boolean'))throw Error('证据选择无效')
 const isDemo=!input.evidence?.length&&demo[0]===a&&demo[1]===b
 const refs=isDemo?sources.filter((x,i)=>input.include[i]).map(x=>({name:x[0],date:x[1],url:x[2],text:x[3]})):extra.refs
 const rows=[]
 const add=(title,state,reason,source)=>rows.push({title,state,reason,source})
 const selected=refs.map(x=>x.name).join('、')||'无入选材料'
 if(isDemo){
  const [p,q,r]=input.include
  if(mode==='查验'){
   add('白宫在 7 月 11 日公开首幅图',p||q?'支持':'证据不足',p||q?'正文指向 7 月 11 日的白宫活动。':'需补充首幅公开的直接记录。',[p&&sources[0][0],q&&sources[1][0]].filter(Boolean).join('、')||'无直接证据')
   add('整批资料也在 7 月 11 日发布',r?'反驳':'证据不足',r?'NASA 的事后记录明确为 7 月 12 日。':p||q?'只有预告，不能确认实际发布时间。':'还需事后记录。',selected)
  }
  if(mode==='核对')add('整批发布计划',p&&q?'时间一致':'证据不足',p&&q?timeLabel('10:30 EDT')+' = '+timeLabel('16:30 CEST')+'，相差 0 分钟。预告不能证明实际上传时间。':'同时勾选前两条记录才能换算。',[p&&sources[0][0],q&&sources[1][0]].filter(Boolean).join('、')||'缺预告')
 }
 const pair=b.trim()?similarity(a,b):null
 if(mode==='核对'){
  for(const [k,title] of [['dates','日期与时间'],['numbers','数值与单位']]){
   const left=A[k].map(timeLabel),right=B[k].map(timeLabel)
   add(title,!left.length||!right.length?'待补充':left.join('|')===right.join('|')?'字面一致':'需核对','A  '+(left.join('、')||'未提取')+'   /   B  '+(right.join('、')||'未提取'),'A、B · 按出现顺序。口径或时间角色不同不可直接比较。')
  }
  add('措辞与上下文',A.negated!==B.negated||A.planned!==B.planned?'需核对':'人工复核',[A.negated!==B.negated?'否定表达有差异。':'',A.planned!==B.planned?'计划与实际状态可能不同。':'','请核对主体、量词与段落语境。'].join(''),'A、B')
 }
 if(mode==='查验'&&!isDemo){
  const sentences=A.chunks.slice(0,12)
  for(const s of sentences){
   const target=grams(norm(s),2)
   let candidate=null
   for(const t of B.chunks){
    const other=grams(norm(t),2)
    let common=0
    for(const x of other)if(target.has(x))common++
    const score=common/(target.size+other.size-common)
    if(score>0&&(!candidate||score>candidate[1]))candidate=[t,score]
   }
   const hit=B.chunks.some(t=>t.includes(s))
   const found=refs.filter(o=>o.text.includes(s)).map(o=>o.name)
   add(s,hit?'原句命中':'证据不足',hit?'对照材料中出现相同字串，仍须检查否定、引述和出处。':candidate?.[1]>0?'最接近的片段为「'+candidate[0].slice(0,230)+'」。语义关系待确认。':'未找到可定位的对照片段。',hit?(found.join('、')||'B · 字符起点 '+(b.indexOf(s)+1)):'A · 材料自述')
  }
  if(!sentences.length)add('待核内容','证据不足','链接不能代替原文。请补充正文后复核。','材料 A')
  if(A.chunks.length>12)add('未覆盖的句子','待补充','超过本轮 12 句上限，请分批核验。','A')
 }
 const urls=[...new Set([...A.links,...B.links,...refs.map(r=>r.url)])]
 if(mode==='追溯'){
  const ordered=[...refs].sort((x,y)=>(x.date||'~').localeCompare(y.date||'~'))
  for(const item of ordered)add((item.date||'日期待补')+' · '+item.name,item.kind||'页面日期',item.text,item.url)
  for(const url of urls.filter(u=>!refs.some(x=>x.url===u)))add(new URL(url).hostname,'待核对','用户提供的地址。未证明原始发布时刻。',url)
  add('全网最早来源','证据不足',ordered[0]?.date?'记录中最早日期为 '+ordered[0].date+'（'+(ordered[0].kind||'页面日期')+'）。不同时间类型不能互相替代，仍可能有更早版本。':'未取得可比较的版本链。正文日期不能代替网页发布时间。',selected)
 }
 return {A,B,mode,refs,urls,isDemo,rows,pair}
}
export function validateQuery(kind,q){
 if(!['archive','wiki','papers','news'].includes(kind)||typeof q!=='string'||!q.trim()||q.length>500)throw Error('查询参数无效')
 if(kind==='archive'&&!safeLink(q))throw Error('请填写有效的公开 URL')
 if(kind!=='archive'&&q.length>160)throw Error('检索词最多 160 字')
}
class LookupError extends Error{constructor(message,code='UPSTREAM'){super(message);this.name='LookupError';this.code=code}}
function lookupSignal(signal,ms){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),ms)
 if(timer.unref)timer.unref()
 const relay=()=>ctl.abort()
 if(signal){if(signal.aborted)relay();else signal.addEventListener('abort',relay,{once:true})}
 return{signal:ctl.signal,release(){clearTimeout(timer);signal?.removeEventListener('abort',relay)}}
}
// 四个免费公开接口：Wikipedia、Crossref、Internet Archive、GDELT。逐个尝试语言与多通道，错误分类后再抛出。
export async function lookup(kind,q,transport=fetch,signal){
 validateQuery(kind,q)
 const v=encodeURIComponent(kind==='archive'?safeLink(q):q.trim())
 const langs=/[\u3400-\u9fff]/.test(q)?['zh','en']:['en','zh']
 const urls=kind==='archive'?['https://archive.org/wayback/available?url='+v]
  :kind==='papers'?['https://api.crossref.org/works?rows=5&select=title,URL,publisher&query.bibliographic='+v]
  :kind==='wiki'?langs.map(l=>'https://'+l+'.wikipedia.org/w/api.php?action=query&list=search&srlimit=5&format=json&origin=*&srsearch='+v)
  :['https://api.gdeltproject.org/api/v2/doc/doc?mode=artlist&format=json&maxrecords=5&query='+v]
 let last=null
 for(let i=0;i<urls.length;i++){
  const uri=urls[i],host=new URL(uri).host,one=lookupSignal(signal,urls.length>1?6500:9000)
  try{
   const res=await transport(uri,{signal:one.signal,redirect:'error',headers:{Accept:'application/json'}})
   if(!res.ok)throw new LookupError(kind==='news'&&res.status===429?'GDELT 限流，请 5 秒后再试':'检索服务返回 '+res.status,'HTTP')
   const text=await res.text()
   let data
   try{data=JSON.parse(text)}catch{
    // GDELT 在限流时会用 200 返回一段纯文本说明
    if(/limit requests|one every 5 seconds|too many requests/i.test(text))throw new LookupError('GDELT 限流，请 5 秒后再试','RATE')
    throw new LookupError('检索服务返回了无法解析的响应','FORMAT')
   }
   let records=[]
   if(kind==='archive'){
    if(!data?.archived_snapshots)throw new LookupError('存档服务响应异常','FORMAT')
    const m=data.archived_snapshots.closest
    if(m?.available&&m.status=='200'&&/^https?:\/\/web\.archive\.org\//.test(m.url))records.push(['Wayback · '+m.timestamp+' UTC',m.url.replace(/^http:/,'https:'),'最近可用快照，非首次发布时间'])
   }else if(kind==='papers')records=(data?.message?.items||[]).map(i=>[i.title?.[0],i.URL,i.publisher])
   else if(kind==='wiki')records=(data?.query?.search||[]).map(i=>[i.title,uri.split('/w/')[0]+'/?curid='+i.pageid,'百科条目'])
   else records=(data?.articles||[]).map(i=>[i.title,i.url,i.seendate])
   const out=records.slice(0,5).map(([name,url,description])=>({name:String(name||'未命名').slice(0,220),url:safeLink(url),description:String(description||'').slice(0,100)})).filter(x=>x.url)
   if(out.length||i===urls.length-1)return out
  }catch(e){
   if(signal?.aborted)throw e
   const unreachable=e?.name==='AbortError'||e?.name==='TimeoutError'||e?.name==='TypeError'
   if(e?.name==='AbortError'||e?.name==='TimeoutError')last=new LookupError('检索超时，可重试或改用另一通道','TIMEOUT')
   else if(e?.name==='TypeError')last=new LookupError('无法连接 '+host+'（网络或跨站策略阻止）','NETWORK')
   else last=e instanceof LookupError?e:new LookupError('来源暂不可用，无法确定命中数','UPSTREAM')
   if(unreachable||i===urls.length-1)throw last
  }finally{one.release()}
 }
 throw last||new LookupError('来源暂不可用，无法确定命中数')
}
