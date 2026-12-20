/* Search connections UI. Reuses existing browser key storage; never fabricates credentials. */
let searchMetadataReady = false;
let searchProviderMetadata = [];
const searchClient = DeepVerifySearch.createClient({
    readKey: async provider => {
        const fresh = document.getElementById('searchKey-' + provider)?.value?.trim();
        if (fresh) return fresh;
        const stored = await db.getApiKey(provider);
        return stored || workspaceStore.getItem(provider + '_api_key') || '';
    },
    readSetting: async (key, fallback) => {
        const provider = key.split('.')[1];
        if (key.endsWith('.enabled')) {
            const control = document.getElementById('searchEnabled-' + provider);
            if (control) return control.checked;
        }
        if (key === 'search.searxng.instance') {
            const value = document.getElementById('searchSearxngInstance')?.value?.trim();
            if (value) return value;
            return await db.getSetting(key, '') || workspaceStore.getItem('searxng_url') || '';
        }
        return db.getSetting(key, fallback);
    }
});
async function loadSearchMetadata() {
    const data = await searchClient.loadMetadata();
    searchProviderMetadata = data.providers; searchMetadataReady = true; return data;
}
async function initSearchSettings() {
    const panel = document.getElementById('panel-api'); if (!panel) return;
    let box = document.getElementById('searchProvidersSettings');
    if (!box) { box = document.createElement('section'); box.id = 'searchProvidersSettings'; (document.getElementById('dv-connections')||panel).append(box); }
    box.style.cssText = 'border:1px solid var(--border);padding:24px;margin-bottom:24px;background:var(--background)';
    const names = DeepVerifySearch.PROVIDERS;
    box.innerHTML = `<h2 style="font-size:1.2rem;margin:0 0 8px">搜索服务连接</h2><p>密钥仅保留在当前标签页，退出后清除。</p><p style="font-size:.8rem;margin-bottom:20px">搜索、快速验证和连接测试使用同一调用入口。未配置密钥的服务不会发起请求；Wikipedia为百科检索，SearXNG需要可用且支持JSON的实例。</p><div id="search-proxy-status" style="font-size:.75rem;margin-bottom:16px">正在检查本地搜索代理…</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">${names.map(p => `<div style="border:1px solid var(--border);padding:16px"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px"><b>${p.name}</b><label><input type="checkbox" id="searchEnabled-${p.id}" aria-label="启用${p.name}" checked> 启用</label></div>${p.requiresKey ? `<label for="searchKey-${p.id}" style="font-size:.75rem">API密钥</label><input type="password" class="form-input" id="searchKey-${p.id}" autocomplete="off" placeholder="粘贴服务商签发的密钥" style="margin:6px 0 10px">` : `<p style="font-size:.75rem">无需密钥${p.kind==='encyclopedia'?' · 百科范围':''}</p>`}${p.id==='searxng'?'<label for="searchSearxngInstance" style="font-size:.75rem">实例地址</label><input class="form-input" id="searchSearxngInstance" placeholder="https://你的实例 或 http://localhost:8088" style="margin:6px 0 10px">':''}<div id="searchStatus-${p.id}" role="status" style="font-size:.75rem;min-height:36px;margin:8px 0">待检查</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" onclick="saveSearchProvider('${p.id}')">保存</button><button class="btn btn-sm btn-outline" id="searchTest-${p.id}" onclick="testSearchProvider('${p.id}')">测试连接</button><a class="btn btn-sm btn-outline" href="${p.docs}" target="_blank" rel="noopener noreferrer">服务文档</a></div></div>`).join('')}</div><p style="font-size:.72rem;margin-top:16px">测试连接会执行1条查询并使用供应商额度；留空保存不会删除已有密钥。也可在服务端设置对应API_KEY环境变量。此本地原型沿用浏览器密钥存储；公开部署时应由服务端保管凭据。</p>`;
    for (const id of ['bochaApiKey', 'tavilyApiKey', 'searxngUrl']) {
        const legacy = document.getElementById(id)?.closest('.card'); if (legacy) legacy.style.display = 'none';
    }
    try {
        const metadata = await loadSearchMetadata();
        document.getElementById('search-proxy-status').textContent = '本地搜索代理已就绪 · ' + metadata.providers.length + '个渠道';
        for (const p of names) {
            const key = await db.getApiKey(p.id) || workspaceStore.getItem(p.id + '_api_key') || '';
            const input = document.getElementById('searchKey-' + p.id); if (input) input.value = key;
            document.getElementById('searchEnabled-' + p.id).checked = await db.getSetting('search.' + p.id + '.enabled', true);
            const meta = searchProviderMetadata.find(m => m.id === p.id);
            document.getElementById('searchStatus-' + p.id).textContent = p.requiresKey ? (key ? '已配置密钥，尚未测试' : meta?.serverConfigured ? '服务端已配置，尚未测试' : '未配置密钥') : '无需密钥，尚未测试';
        }
        document.getElementById('searchSearxngInstance').value = await db.getSetting('search.searxng.instance', '') || workspaceStore.getItem('searxng_url') || '';
    } catch (_) { document.getElementById('search-proxy-status').textContent = '本地搜索代理未就绪，请重启项目后再测试。'; }
}
async function saveSearchProvider(provider) {
    const input = document.getElementById('searchKey-' + provider);
    const key = input?.value?.trim();
    if (key) await db.saveApiKey(provider, key);
    await db.saveSetting('search.' + provider + '.enabled', document.getElementById('searchEnabled-' + provider)?.checked ?? true);
    if (provider === 'searxng') await db.saveSetting('search.searxng.instance', document.getElementById('searchSearxngInstance').value.trim());
    document.getElementById('searchStatus-' + provider).textContent = '配置已保存，尚未测试';
    if (typeof refreshApiKeysTable === 'function') await refreshApiKeysTable();
    showToast('搜索服务配置已保存', 'success');
}
async function testSearchProvider(provider) {
    const status = document.getElementById('searchStatus-' + provider) || document.getElementById(provider === 'bocha' ? 'connectionTestResult' : 'tavilyConnectionTestResult');
    const button = document.getElementById('searchTest-' + provider);
    if (status) { status.style.display = 'block'; status.textContent = '正在测试…'; }
    if (button) button.disabled = true;
    try {
        if (!searchMetadataReady) await loadSearchMetadata();
        const result = await searchClient.search(provider, '人工智能', { count: 1, language: 'zh' });
        if (status) status.textContent = result.data.empty ? '连接成功，本次查询返回0条结果' : '连接成功 · ' + result.data.count + '条结果' + (result.data.cached ? '（缓存）' : '');
    } catch (error) { if (status) status.textContent = error.message; }
    finally { if (button) button.disabled = false; }
}
document.addEventListener('DOMContentLoaded', () => initSearchSettings());
