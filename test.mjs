import test from 'node:test'
import assert from 'node:assert/strict'
import {apps,run,api} from './engine.mjs'
import './build.mjs'
const worker=(await import('./dist/server/index.js')).default
const make=(project,turns)=>({project,task:'case-1',turns})
for(const [id,[cfg]] of Object.entries(apps)){
 test(id+' shared client and live API contract',async()=>{
  for(const [,s] of cfg.samples){
   const d=make(id,[s])
   const res=await worker.fetch(new Request('https://example.org/api/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}))
   assert.equal(res.status,200)
   assert.deepEqual(await res.json(),run(d))
  }
 })
 test(id+' route is runnable',async()=>{
  const html=await (await worker.fetch(new Request('https://example.org/'+id))).text()
  assert.ok(html.includes(cfg.question))
  new Function(html.split('<script>')[1].split('</script>')[0])
 })
 test(id+' limits',()=>{
  for(const turns of [[],[' '],Array(21).fill('x'),['a'.repeat(2001)],['a\n'.repeat(201)],Array(12).fill('x'.repeat(1800))])
   assert.throws(()=>run(make(id,turns)))
 })
}
test('error contract',()=>{
 assert.equal(api('/api/review','POST','{')[0],422)
 assert.equal(api('/api/review','GET','')[0],405)
 assert.equal(api('/api/health','GET','')[1].version,1)
 assert.equal(api('/missing','GET','')[0],404)
 assert.throws(()=>run(make('__proto__',['foo'])))
})
if(apps.deepverify){
 const check=(...ts)=>run(make('deepverify',ts)).items
 const sample=apps.deepverify[0].samples[0][1]
 test('report',()=>{
  const a=check(sample)
  assert.deepEqual(a.map(x=>x.state),['差异','差异','一致','待核','一致'])
  assert.match(a[0].value,/25\.60%.*2\.10/)
  assert.match(a[1].value,/123\.20.*-2\.40/)
 })
 test('new row supersedes old',()=>{
  const a=check(sample,'P9,2025 估值,市盈率,18,270|15')
  assert.equal(a.length,5);assert.equal(a[3].state,'一致');assert.match(a[3].ref,/第 2 轮/)
 })
 test('quote and provenance',()=>{
  assert.deepEqual(check('引文：投产','来源：P1｜计划投产\n来源：P2｜试运行').map(x=>x.state),['命中','待核'])
 })
 test('malformed and invalid inputs',()=>{
  for(const v of ['毛利率,50%,0|2','收入占比,40%,20|','同比增速,40,7|5','未知,2,4|2','市盈率,2,4|-2','分部合计,1,1|abc','净利率,1%,10|NaN'])
   assert.equal(check('页,项,'+v)[0].state,'待核')
 })
 for(const v of ['毛利率,40%,100|60','平均PE,30,20|40','同比增速,10%,110|100','净利率,20%,20|100','收入占比,30%,30|100','每股收益,2,6|3','市盈率,5,100|20','市值,15,3|5','隐含市值,300,20|15','分部合计,0.3,0.1|0.2'])
  test(v,()=>assert.equal(check('页,项,'+v)[0].state,'一致'))
}
await import('./desk.test.mjs')
