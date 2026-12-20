export const deep = {
 id:'deepverify', name:'DeepVerify', label:'研报复核', color:'#08684f', soft:'#e2f2e9',
 question:'报告里写的数字，', emphasis:'能算得回来吗？',
 intro:'发稿前，研究员常要在正文、附表与公告之间来回翻页。贴入待核数据，逐项复算，沿着每处差异找到原文。',
 prompt:'粘贴表格行，或写一条待核引文…', submit:'开始复核', later:'补充复核',
 samples:[
 ['复核一份研报','来源,项目,规则,报告值,计算输入\nP3,2025 营收增长,同比增速,23.5%,125.6|100\nP6,2025 收入,分部合计,125.6,71.2|52\nP8,2025 毛利水平,毛利率,40%,100|60\nP9,2025 估值,市盈率,18,270|0\nP10,同业估值,平均PE,30,24|30|36'],
 ['核对公告引文','引文：计划于第三季度投产\n来源：公告第 3 页｜项目计划于第三季度投产，具体进度视验收而定。\n来源：修订稿｜项目预计年底试产。'],
 ['检查缺失值','表2,主营占比,收入占比,42%,21|\n表3,每股收益,每股收益,1.20,120|100']
 ],
 how:'每行依次填来源、项目、规则、报告值、计算输入，用逗号或制表符分列，多项输入用 | 分隔。百分比要带 %。补交相同来源和项目可替换旧行。计算与报告值均四舍五入至两位后比较。引文按「引文：原话」和「来源：页码｜摘录」分行填写。',
 scope:'支持研报、财报、公告和新闻摘录中的结构化数字与原话。每次只核对一条引文，采用最后提交的引文与各来源的最新摘录。引文只比对连续字串，原句命中仍要查看上下文。不会抓取链接、核实来源真伪或提供投资建议。',
 why:'复核人既要发现差异，也要能告诉作者该回到哪一页。访谈中反复出现的问题是切换来源和找回判断依据。已有公式的单张表格可以直接用电子表格，跨页、跨版本的复核才值得多做一步。',
 method:'每条计算保留页码、报告值、输入和代入式。先把能复算的条目与资料不全的条目分开，再对照原文修订。旧版判断仍可回查。',
 stats:[['15 人','潜在用户访谈'],['30 余人','原型试用'],['2 人','表达继续使用意愿']],
 limit:'访谈与试用人群可能重合，继续使用意愿也无法代替真实留存。下一轮让同一批人交叉使用原流程和工具，比较相同难度材料的复核用时、漏检数和次周主动复用人数。如果时间没有缩短或漏检增加，就先收窄到高频公式。',
 figure:['报告值','23.50%','复算值','25.60%','+2.10 pp','P3  /  营收增长'],
 rules:{'同比增速':'(a ÷ b − 1) × 100','毛利率':'(a − b) ÷ a × 100','净利率':'a ÷ b × 100','收入占比':'a ÷ b × 100','每股收益':'a ÷ b','市盈率':'a ÷ b','市值':'a × b','隐含市值':'a × b','分部合计':'各项求和','平均PE':'各项均值'}
}
function compute(cols,ref,raw){
 const [src,key,rule,shown,input]=cols
 const item={title:src+' · '+key,ref,raw,detail:rule+' · 报告值 '+shown}
 const hold=msg=>({...item,state:'待核',value:msg,fix:raw})
 if(!Object.hasOwn(deep.rules,rule))return hold('请改用支持的规则名称')
 const pct=['同比增速','毛利率','净利率','收入占比'].includes(rule)
 const terms=input.split('|').map(x=>x.trim())
 const num=/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/
 if(!num.test(shown.replace(/%$/,''))||pct!==shown.endsWith('%'))return hold(pct?'报告值需带 %':'请填写数值，不带单位')
 const aggregate=['分部合计','平均PE'].includes(rule)
 if(terms.length<2||(!aggregate&&terms.length!==2)||terms.some(x=>!num.test(x)))return hold('请补全数值并检查输入项数')
 const values=terms.map(Number), [a,b]=values, report=Number(shown.replace('%',''))
 if([report,...values].some(x=>!Number.isFinite(x)||Math.abs(x)>1e12))return hold('请先统一并缩小计量单位')
 const mul=['市值','隐含市值'].includes(rule)
 if(!aggregate&&!mul&&(rule==='毛利率'?a:b)<=0)return hold('分母非正，请核对口径')
 const sum=values.reduce((x,y)=>x+y,0)
 const actual=aggregate?(rule==='平均PE'?sum/values.length:sum):mul?a*b:rule==='毛利率'?(a-b)/a*100:rule==='同比增速'?(a/b-1)*100:a/b*(pct?100:1)
 if(!Number.isFinite(actual)||Math.abs(actual)>1e12)return hold('计算超出范围')
 const round=x=>Math.sign(x)*Math.round((Math.abs(x)+Number.EPSILON*Math.abs(x))*100)
 const delta=(round(actual)-round(report))/100
 const result=(round(actual)/100).toFixed(2)+(pct?'%':'')
 const formula=aggregate?'('+terms.join(' + ')+')'+(rule==='平均PE'?' ÷ '+values.length:''):deep.rules[rule].replace('a',terms[0]).replace('b',terms[1])
 return {...item,state:delta?'差异':'一致',value:result+(delta?'  ·  '+(delta>0?'+':'')+delta.toFixed(2)+(pct?' 个百分点':''):''),detail:item.detail+' ｜ '+formula+' = '+result,fix:raw}
}
export function review(turns){
 const rows=new Map(), quotes=new Map()
 let claim='',origin='',unknown=0
 for(const [i,turn] of turns.entries()){
  for(const [j,line] of turn.split('\n').entries()){
   const raw=line.trim(),ref='第 '+(i+1)+' 轮 · L'+(j+1)
   if(!raw||/^来源[,，\t]项目[,，\t]规则/.test(raw))continue
   if(/^引文[:：].+/.test(raw)){claim=raw.slice(3).trim();origin=ref;continue}
   if(/^来源[:：].+[|｜].+/.test(raw)){
    const [src,...parts]=raw.slice(3).split(/[|｜]/)
    if(src.trim()&&parts.join('|').trim()){quotes.set(src.trim(),{ref,raw,body:parts.join('|')});continue}
   }
   const cols=raw.replaceAll('％','%').split(raw.includes('\t')?'\t':/[,，]/).map(x=>x.trim())
   if(cols.length!==5||!cols[0]||!cols[1]){
    rows.set(ref,{title:'未识别行',raw,ref,state:'待核',value:'请按五列格式整理，或标明引文与来源',detail:deep.how,fix:raw});unknown++;continue
   }
   rows.set(JSON.stringify(cols.slice(0,2)),compute(cols,ref,raw))
  }
 }
 const items=Array.from(rows.values())
 if(claim&&quotes.size){
  for(const [src,q] of quotes){
   const hit=q.body.includes(claim)
   items.push({title:src,ref:q.ref,raw:q.raw,detail:origin+' 引文「'+claim+'」 · 请检查上下文和否定词',state:hit?'命中':'待核',value:hit?'摘录含此字串':'未找到完全相同的表述',fix:q.raw})
  }
 }else if(claim||quotes.size)items.push({title:'引文核对',ref:origin||quotes.values().next().value.ref,raw:claim||quotes.values().next().value.raw,state:'待核',value:claim?'请追加来源摘录':'请补充引文',detail:deep.how,fix:claim?'来源：页码｜':'引文：'})
 if(!items.length)throw Error('请在表头下面添加数据行')
 const n=s=>items.filter(x=>x.state===s).length
 return {items,headline:items.length+' 项核对，'+n('差异')+' 项差异，'+n('待核')+' 项待核',
 next:unknown?'有行无法识别，请返回该轮编辑后重算。':n('待核')||n('差异')?'展开标记项查看依据。核实原始材料后，可补交同名行，或直接修改该轮输入。':'已完成比对。请人工核对单位、期间和原文语境后导出。'}
}
