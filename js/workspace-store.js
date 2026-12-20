// Per-account browser storage. Guest workspaces live only in the current tab.
const workspaceStore = (() => {
    const auth = window.DeepVerifyAuth;
    const user = JSON.parse(auth.get('deepverify_user_obj') || '{}');
    const guest = !user.id || user.email==='demo@deepverify.local' || auth.get('deepverify_guest') === 'true';
    const storage = guest ? sessionStorage : localStorage;
    const prefix = 'dv4:' + (guest ? 'guest' : user.id) + ':';
    const key = name => prefix + name;
    const storeFor = name => ['apiKeys','deepverify_ai_config'].includes(name) ? sessionStorage : storage;
    const read = name => storeFor(name).getItem(key(name));
    const write = (name, value) => storeFor(name).setItem(key(name),value);
    // Refresh a restored tab after logout or account switching.
    const currentUser=()=>JSON.parse(auth.get('deepverify_user_obj')||'{}').id;
    const refresh=()=>{if(currentUser()!==user.id) location.reload()};
    window.addEventListener('pageshow',refresh);
    window.addEventListener('storage',event=>{
        if(event.key==='deepverify_user_obj'||event.key===null)refresh();
    });
    function table(name) {
        const list = () => JSON.parse(read(name) || '[]');
        const save = rows => write(name,JSON.stringify(rows));
        const id = name === 'settings' ? 'key' : 'id';
        function put(row) {
            const rows = list();
            const item = {...row};
            if (item[id] == null) item[id] = Date.now();
            const i = rows.findIndex(v => v[id] === item[id]);
            if (i < 0) rows.push(item); else rows[i] = item;
            save(rows);
            return item[id];
        }
        return {
            count: async () => list().length, clear: async () => storeFor(name).removeItem(key(name)),
            delete: async value => save(list().filter(row => row[id] !== value)),
            toArray: async () => list(), get: async value => list().find(row => row[id] === value),
            put: async row => put(row), bulkPut: async rows => rows.forEach(put),
            add: async row => {
                if (name !== 'settings') row = {...row,id:Math.max(0,...list().map(r=>r.id))+1};
                return put(row);
            },
            update: async (value, changes) => {
                const row = list().find(r=>r[id]===value);
                if(row)put({...row,...changes});
            },
            where: field => ({equals: value => ({first: async()=>list().find(row=>row[field]===value)})}),
            orderBy: field => ({reverse:()=>({limit:n=>({toArray:async()=>list().sort((a,b)=>String(b[field]).localeCompare(String(a[field]))).slice(0,n)})})})
        };
    }
    return {getItem:read,setItem:write,removeItem:name=>storeFor(name).removeItem(key(name)),table};
})();
