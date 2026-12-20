function deskRecords(records, filter='all', query=''){
    const status=r=>r.content?.factCheck?.status||r.content?.status;
    const term=query.trim().toLocaleLowerCase();
    return records.filter(r=>{
        const matches=filter==='all'||(filter==='fact'&&r.content?.factCheck)||
            (filter==='supported'&&status(r)==='SUPPORTED')||
            (filter==='pending'&&['INSUFFICIENT_EVIDENCE','PARTIALLY_SUPPORTED','CONFLICTING_EVIDENCE','NEEDS_CLARIFICATION'].includes(status(r)));
        return matches&&[r.title,r.content?.factCheck?.claim,r.content?.truthLabel].some(v=>String(v||'').toLocaleLowerCase().includes(term));
    }).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
}
if(typeof document!=='undefined') (()=>{
    const $=id=>document.getElementById(id);

    const lang=localStorage.getItem('deepverify_lang')||'zh';
    const t=(zh,en,ja,es)=>({zh,en,ja,es}[lang]||en);
    const claim=$('deskClaim'),urls=$('deskUrls'),search=$('deskQuery'),notice=$('deskNotice');
    const filters=[...document.querySelectorAll('[data-filter]')];
    let records=[],filter='all',limit=6;
    const label=r=>r.content?.factCheck?.claim||r.title||String(r.id);
    function open(r){
        switchTab('report');renderReportDetail(r.id);
    }
    function render(data=records){
        records=data;
        const list=$('factcheckRecentRows');
        const latest=deskRecords(records)[0];
        $('dvContinue').hidden=!latest;
        $('dvContinue').onclick=()=>{if(latest)open(latest)};
        filters.forEach(b=>{
            b.querySelector('.stat-value').textContent=deskRecords(records,b.dataset.filter,search.value).length;
            b.setAttribute('aria-pressed',String(filter===b.dataset.filter));
        });
        const rows=deskRecords(records,filter,search.value);
        $('deskMore').hidden=rows.length<=limit;
        list.replaceChildren();
        if(!rows.length){
            const msg=document.createElement('p');
            msg.textContent=records.length?t('没有匹配的报告，请调整筛选条件。','No matching reports.','該当なし','Sin resultados.'):t('还没有报告。完成首次核验后，报告会保存在这里。','Your first report will appear here.','レポートはまだありません。','Aquí aparecerá tu primer informe.');
            list.append(msg);
        }
        for(const r of rows.slice(0,limit)){
            const row=document.createElement('button');
            row.className='dv-record';row.type='button';row.onclick=()=>open(r);
            const type=({factcheck:t('声明核验','Claim','検証','Verificación'),review:t('研报复核','Financial','財務','Finanzas'),compare:t('来源比对','Comparison','比較','Comparación'),search:t('资料检索','Search','検索','Búsqueda')})[r.type]||t('报告','Report','レポート','Informe');
            const state=r.content?.factCheck?.status||r.content?.status||'';
            const value=r.content?.truthLabel||'—';
            const date=new Date(r.createdAt);
            const cells=[label(r),type,value,Number.isNaN(date.getTime())?'—':date.toLocaleDateString(lang),'›'];
            cells.forEach((v,i)=>{
                const el=document.createElement(i===0?'strong':'span');
                el.textContent=v;
                if(i===0)el.title=v;
                if(i===2)el.className='desk-badge '+(state==='SUPPORTED'?'ok':state==='REFUTED'?'no':state?'wait':'');
                row.append(el);
            });
            list.append(row);
        }
    }
    window.DeepVerifyDesk={render};
    filters.forEach(b=>b.onclick=()=>{filter=b.dataset.filter;limit=6;render()});
    search.oninput=()=>{limit=6;render()};
    $('deskMore').onclick=()=>{limit+=6;render()};
    $('deskFind').onclick=()=>{
        if(!$('panel-dashboard').classList.contains('active'))switchTab('dashboard');
        search.focus();search.select();search.scrollIntoView({block:'center'});
    };
    document.addEventListener('keydown',e=>{
        if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('deskFind').click()}
        if(e.target===claim&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();$('deskRun').click()}
        if(e.key==='Escape')$('sidebar').classList.remove('open');
    });
    if(lang!=='zh'){
        claim.placeholder=t('','Paste a claim, quote or statistic to verify…','検証したい主張や数値を入力…','Escribe una afirmación o una cifra…');
        search.placeholder=t('','Search title or claim','レポートを検索','Buscar informes');
        urls.placeholder=t('','Up to four URLs, one per line','URL は1行に1件、最大4件','Hasta cuatro enlaces, uno por línea');
    }
    $('deskExample').onclick=()=>{
        const example=t('《巴黎协定》于 2016 年 11 月 4 日正式生效。','The Paris Agreement entered into force on 4 November 2016.','パリ協定は2016年11月4日に発効した。','El Acuerdo de París entró en vigor el 4 de noviembre de 2016.');
        if(!claim.value.trim())claim.value=example;
        else if(claim.value!==example){notice.textContent=example;return}
        claim.focus();notice.textContent='';
    };
    $('deskAdd').onclick=()=>{
        urls.hidden=!urls.hidden;
        $('deskAdd').setAttribute('aria-expanded',String(!urls.hidden));
        if(!urls.hidden)urls.focus();
    };
    function submit(lookup){
        const value=claim.value.trim();
        if(!value){claim.focus();notice.textContent=t('请先输入声明。','Enter a claim first.','主張を入力してください。','Introduce una afirmación.');return}
        if(!lookup&&urls.value.split(/\n/).filter(s=>s.trim()).length>4){
            urls.hidden=false;$('deskAdd').setAttribute('aria-expanded','true');urls.focus();
            notice.textContent=t('最多提供 4 个链接。','Use up to four links.','最大4件です。','Máximo cuatro enlaces.');return
        }
        notice.textContent='';
        $('searchInput').value=value.replace(/[\r\n]+/g,' ');
        $('factcheckEvidenceUrls').value=urls.value;
        $('factcheckEvidenceUrls').closest('details').open=!!urls.value.trim();
        switchTab('search');
        if(lookup)performSearch();else runVerify();
    }
    $('deskRun').onclick=()=>submit(false);
    $('deskLookup').onclick=()=>submit(true);
    document.addEventListener('click',event=>{
        if(!matchMedia('(max-width:768px)').matches||!$('sidebar').classList.contains('open'))return;
        if(event.target.closest('#sidebar,#sidebarToggle'))return;
        event.preventDefault();event.stopPropagation();$('sidebar').classList.remove('open');
    },true);
})();
