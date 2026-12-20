(()=>{
    const sample=document.body.hasAttribute('data-sample');
    const locale=localStorage.getItem('deepverify_lang')||'zh';
    const t=(zh,en,ja,es)=>({zh,en,ja,es}[locale]||en);
    const title=t('网页快照','Web snapshots','ウェブアーカイブ','Capturas web');
    const dialog=document.createElement('dialog');
    dialog.id='archiveDialog';
    dialog.setAttribute('aria-labelledby','archiveHeading');
    dialog.innerHTML=`<form>
        <header><div><small>INTERNET ARCHIVE / WAYBACK MACHINE</small><h2 id="archiveHeading">${title}</h2></div><button type="button" aria-label="Close">×</button></header>
        <label>${t('新闻或声明的公开网址','Public source URL','公開ページの URL','URL pública')}<input required type="url" maxlength="3000" name="page" placeholder="https://…" autocomplete="off"></label>
        <label>${t('参考日期（选填）','Target date (optional)','基準日（任意）','Fecha opcional')}<input type="date" name="day"></label>
        <p>${t('只提交公开网址和日期给 Internet Archive。请勿粘贴含凭证或私人信息的链接。快照仅用于对照，不参与自动判定。','Only the public URL and date go to Internet Archive. Avoid private links. Snapshots are for comparison only.','公開 URL と日付のみを Internet Archive に送信します。非公開リンクは入力しないでください。判定には使いません。','Solo se envían la URL pública y la fecha a Internet Archive. Evita enlaces privados. Las capturas no afectan al veredicto.')}</p>
        <button type="submit">${sample?t('在 Wayback 中查看 ↗','View on Wayback ↗','Wayback で見る ↗','Ver en Wayback ↗'):t('查询快照','Find snapshot','検索','Buscar')}</button>
        <div role="status" aria-live="polite"></div></form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form'),page=form.elements.page,day=form.elements.day;
    const output=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]');
    let active;
    const reset=()=>{active?.abort();active=null;submit.disabled=false;output.replaceChildren();page.setCustomValidity('')};
    dialog.querySelector('header button').onclick=()=>dialog.close();
    dialog.onclose=reset;
    form.oninput=reset;
    document.querySelectorAll('[data-archive=""]').forEach(b=>b.textContent=title);
    document.addEventListener('click',ev=>{
        const b=ev.target.closest('[data-archive]');
        if(!b)return;
        ev.preventDefault();
        const desk=b.closest('#panel-dashboard');
        const values=desk?['deskUrls','deskClaim']:['factcheckEvidenceUrls','searchInput'];
        const input=values.map(id=>document.getElementById(id)?.value||'').join('\n');
        reset();
        page.value=b.dataset.archive||input.match(/https?:\/\/[^\s，。；）】]+/i)?.[0]||'';
        day.value='';
        dialog.showModal();
        page.focus();
    });
    function link(url,label){
        const a=document.createElement('a');
        a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;
        output.append(a);
    }
    form.onsubmit=async ev=>{
        ev.preventDefault();reset();
        let url;
        try{
            url=new URL(page.value.trim());url.hash='';
            if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.')||
                /(?:^|[&;])(?:[^&;=]*(?:token|signature|password|secret|session|api[_-]?key)|sig|auth|key|code)=/i.test(decodeURIComponent(url.search.slice(1))))throw Error();
        }catch{
            page.setCustomValidity(t('请使用不含私密参数的公开网址。','Use a public URL without credentials.','公開 URL を入力してください。','Usa una URL pública sin credenciales.'));
            page.reportValidity();return;
        }
        const history='https://web.archive.org/web/*/'+url.href;
        if(sample){
            window.open(day.value?'https://web.archive.org/web/'+day.value.replaceAll('-','')+'/'+url.href:history,'_blank','noopener,noreferrer');
            link(history,t('全部历史版本 ↗','All captures ↗','全履歴 ↗','Historial ↗'));return;
        }
        const controller=active=new AbortController();
        submit.disabled=true;
        output.textContent=t('查询中…','Searching…','検索中…','Buscando…');
        const timer=setTimeout(()=>controller.abort(),9500);
        try{
            const res=await fetch('/api/archive/available',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:url.href,date:day.value}),signal:controller.signal});
            const data=await res.json();
            if(active!==controller)return;
            if(res.status===401){output.textContent=t('请重新登录。','Please sign in again.','再ログインしてください。','Accede de nuevo.');return}
            if(res.status===400){output.textContent=t('请检查公开网址及日期。','Check the URL and date.','URL と日付を確認してください。','Comprueba URL y fecha.');return}
            if(res.status===429)output.textContent=t('请求频繁，请稍后再试。','Try again later.','後で再試行してください。','Inténtalo más tarde.');
            else if(!res.ok)throw Error();
            else if(!data.found)output.textContent=t('未找到可用快照。','No capture found.','記録なし。','Sin capturas.');
            else{
                const stamp=data.captured.slice(0,19).replace('T',' ')+' UTC';
                output.textContent=t('实际抓取时间 ','Captured ','保存日時 ','Captura ')+stamp;
                if(day.value&&day.value!==data.captured.slice(0,10))output.append(t(' · 非指定当天',' · Different day',' · 別の日付',' · Otro día'));
                const source=document.createElement('p');source.textContent=data.original;output.append(source);
                link(data.snapshot,t('打开快照 ↗','Open snapshot ↗','開く ↗','Abrir captura ↗'));
            }
        }catch{
            if(active!==controller)return;
            output.textContent=t('归档服务暂不可用，可直接查看历史版本。','Service unavailable. Try the archive calendar.','サービスに接続できません。','Servicio no disponible.');
        }finally{
            clearTimeout(timer);
            if(active===controller){submit.disabled=false;active=null}
        }
        link(history,t('全部历史版本 ↗','All captures ↗','全履歴 ↗','Historial ↗'));
    };
})();
