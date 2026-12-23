import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync,copyFileSync} from 'node:fs'
import {apps} from './engine.mjs'
const get=f=>read(f,'utf8')
const pure=f=>get(f).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const modules=['deep.mjs','crm.mjs'].filter(existsSync).map(pure).join('\n')+'\n'+pure('engine.mjs')
const pages={}
for(const [id,[a]] of Object.entries(apps)){
 const other=id==='deepverify'?'crm-lead-agent':'deepverify'
 const map={APPID:id,APPNAME:a.name,APPLABEL:a.label,APPINTRO:a.intro,QUESTION:a.question,EMPHASIS:a.emphasis,PROMPT:a.prompt,SUBMIT:a.submit,WHY:a.why,METHOD:a.method,LIMIT:a.limit,SCOPE:a.scope,HOW:a.how,OTHERLABEL:id==='deepverify'?'商机助手':'研报复核',OTHERURL:apps[other]?'/'+other:'https://wu-tianhao-ai-lab.awu55955.chatgpt.site/'+other,STYLEHERE:':root{--ink:'+a.color+';--soft:'+a.soft+'}'+get('style.css'),SCRIPTHERE:"'use strict';const project="+JSON.stringify(id)+';\n'+modules+'\n'+get('ui.js')}
 pages['/'+id]=get('page.html').replace(new RegExp(Object.keys(map).join('|'),'g'),m=>map[m])
}

const core=pure('evidence.mjs')
const scripts=[core,pure('js/sim.mjs'),pure('attest.mjs'),get('js/papers.js'),get('js/path.js'),get('js/reading.js'),get('js/workspace.js'),get('js/flow-grid.js')].join(';\n')
const css=get('desk.css')+'\n'+get('workspace-v5.css')
const finance=pages['/deepverify'].replace('<style>','<style>header,footer,#story,#hero{display:none!important}body{background:white}main{width:98%;max-width:100%}')
const home=get('desk-shell.html').replace('/*DESKCSS*/',()=>css).replace('/*DESKJS*/',()=>scripts).replace('FINANCE_PAYLOAD',()=>JSON.stringify(finance).replaceAll('<','\\u003c'))
pages['/deepverify']=pages['/']=pages['/index.html']=pages['/dashboard.html']=home
pages['/review']=finance

mkdirSync('dist/server',{recursive:true})
if(existsSync('.openai/hosting.json')){
 mkdirSync('dist/.openai',{recursive:true})
 copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
}
write('dist/server/index.js',modules+'\n'+core+'\n'+pure('services.mjs')+'\nconst pages='+JSON.stringify(pages)+';\n'+get('worker.js'))
write('index.html',pages['/'])
