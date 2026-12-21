import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inspect,parseText,timeLabel,safeLink,demo,similarity,lookup} from './evidence.mjs'
import {checkSeal,seal,digestText} from './attest.mjs'
import './build.mjs'
const worker=(await import('./dist/server/index.js')).default
const basic={a:demo[0],b:demo[1],mode:'查验',include:[true,true,true]}
const evidence=[{text:'今年增长 3%。',url:'https://example.com/a',date:'2025-06-03',kind:'上传',include:true},{text:'待发布',url:'https://example.com/b',date:'2025-06-02',kind:'网页快照',include:true}]
const mine={...basic,a:'今年增长 3%。',b:'',evidence}
const post=(path,data,env={})=>worker.fetch(new Request('https://example.org/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env)
for(const mode of ['查验','核对','追溯']){
 test('shared rules · '+mode,async()=>{
  for(const o of [basic,mine]){
   const input={...o,mode}
   const res=await post('inspect',input)
   assert.equal(res.status,200)
   assert.deepEqual(await res.json(),inspect(input))
  }
 })
}
test('withdrawing the dated record leaves a plan only',()=>{
 assert.deepEqual(inspect(basic).rows.map(o=>o.state),['支持','反驳'])
 assert.equal(inspect({...basic,include:[true,true,false]}).rows[1].state,'证据不足')
 assert.equal(inspect({...basic,a:basic.a+'其他情况'}).isDemo,false)
})
test('ordinary sources: retract, re-run and attribute',()=>{
 assert.match(inspect(mine).rows[0].source,/S1/)
 assert.equal(inspect({...mine,evidence:evidence.slice(1)}).rows[0].state,'证据不足')
 assert.equal(inspect({...mine,evidence:evidence.map(v=>({...v,include:false}))}).refs.length,0)
})
test('time type preserved, no assertion of earliest origin',()=>{
 const d=inspect({...mine,mode:'追溯'})
 assert.deepEqual(d.rows.map(v=>v.state),['网页快照','上传','证据不足'])
 assert.throws(()=>inspect({...mine,evidence:[{...evidence[0],date:'2025-02-29'}]}))
})
test('numbers, dates and links remain distinct',()=>{
 const p=parseText('2025-10-11 预计 34.88%，计划 12 万元。没有 12 34 https://example.org/s?token=private#frag')
 assert.deepEqual(p.numbers,['34.88%','12 万元'])
 assert.deepEqual(p.dates,['2025-10-11'])
 assert.equal(p.links[0],'https://example.org/s')
 assert.ok(p.planned&&p.negated)
 assert.equal(safeLink('javascript:void(0)'),'')
 assert.equal(safeLink('https://user:password@example.org'),'')
})
test('do not infer timezone when CST ambiguous',()=>{
 assert.equal(timeLabel('10:30 EDT'),timeLabel('16:30 CEST'))
 assert.equal(timeLabel('17:30 CST'),'17:30 CST')
 assert.equal(timeLabel('01:30 CEST'),'前一日 23:30 UTC')
})
test('text metrics do not invent matches',()=>{
 assert.equal(similarity('短句','短句'),null)
 assert.deepEqual(similarity('abcde','ABCDEF'),{similarity:.5,containment:1})
 assert.equal(inspect({...mine,a:'example',b:'https://example.org/'}).rows[0].state,'证据不足')
})
test('empty pair, excessive content, invalid provider and absent embedding',async()=>{
 for(const x of [{...mine,mode:'核对',evidence:[]},{...mine,a:'y'.repeat(20001)},{...mine,include:[1,2,3]}])assert.equal((await post('inspect',x)).status,422)
 assert.equal((await post('lookup',{kind:'not-available',q:'X'})).status,422)
 assert.equal((await post('embed',{texts:['a','b']})).status,503)
})
test('archive distinguishes closest capture, no result and error',async()=>{
 const query=f=>lookup('archive','https://example.org?token=abc',async uri=>{
  assert.equal(new URL(uri).host,'archive.org')
  assert.ok(!uri.includes('abc'))
  return Response.json(f)
 })
 assert.deepEqual(await query({archived_snapshots:{}}),[])
 assert.equal((await query({archived_snapshots:{closest:{available:true,status:'200',url:'http://web.archive.org/web/20250101/https://example.org',timestamp:'20250101'}}}))[0].url.startsWith('https://web.archive.org/'),true)
 await assert.rejects(query({}))
})
test('search adapters limit output to safe public links',async()=>{
 const fake=x=>async()=>Response.json(x)
 assert.equal((await lookup('papers','Webb',fake({message:{items:[{title:['A'],URL:'javascript:void(0)'},{title:['B'],URL:'https://doi.org/b'}]}}))).length,1)
 assert.equal((await lookup('wiki','中文',fake({query:{search:[{title:'词',pageid:5}]}})))[0].url,'https://zh.wikipedia.org/?curid=5')
 assert.equal((await lookup('news','Webb',fake({articles:Array(9).fill({url:'https://example.org/a'})}))).length,5)
})
test('free sources: rate limit text, network mapping and language fallback',async()=>{
 await assert.rejects(lookup('news','Webb',async()=>new Response('Please limit requests to one every 5 seconds',{status:200})),/限流/)
 await assert.rejects(lookup('wiki','Webb',async()=>{throw new TypeError('fetch failed')}),/无法连接/)
 const seen=[]
 const rows=await lookup('wiki','中文',async uri=>{seen.push(uri);return Response.json(uri.includes('zh.wikipedia')?{query:{search:[]}}:{query:{search:[{title:'T',pageid:9}]}})})
 assert.equal(seen.length,2);assert.equal(rows.length,1);assert.match(rows[0].url,/en\.wikipedia\.org/)
})
test('signature binds the exact snapshot',async()=>{
 const snapshot=await seal({versions:[mine]})
 assert.ok(await checkSeal(snapshot))
 assert.equal(await checkSeal({...snapshot,content:'{}'}),false)
 assert.equal((await digestText(snapshot.content)).length,64)
})
test('generated entrypoints contain the working desk and original review',async()=>{
 for(const page of ['/','/deepverify','/dashboard.html','/index.html']){
  const html=await (await worker.fetch(new Request('https://example.org'+page))).text()
  assert.match(html,/id="neural"/)
  assert.match(html,/id="financeData"/)
  new Function(html.match(/<script>([\s\S]+?)<\/script>/)[1])
 }
})
