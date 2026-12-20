(function () {
    const AUTH_KEYS = [
        'deepverify_token',
        'deepverify_refresh_token',
        'deepverify_user',
        'deepverify_user_obj',
        'deepverify_role',
        'deepverify_logged_in',
        'deepverify_guest',
        'deepverify_session_only',
        // Remove legacy keys written by older builds.
        'token',
        'user'
    ];

    async function request(url, options = {}) {
        const response = await fetch(url, {
            ...options,
            headers: { 'Content-Type': 'application/json', ...options.headers }
        });
        let data = {};
        try {
            data = await response.json();
        } catch (_) {
            data = {};
        }
        if (!response.ok) {
            const detail = Array.isArray(data.detail)
                ? data.detail.map(item => item.msg || String(item)).join('; ')
                : data.detail;
            throw new Error(detail || data.error || `Request failed (${response.status})`);
        }
        return data;
    }

    function saveSession(data, { remember = true } = {}) {
        if(!data?.user?.id || !(data.authenticated || data.access_token))throw new Error('未收到有效登录信息');
        const storage = remember ? localStorage : sessionStorage;
        clearSession();

        storage.setItem('deepverify_user', data.user?.username || data.user?.email || 'User');
        storage.setItem('deepverify_user_obj', JSON.stringify(data.user || {}));
        storage.setItem('deepverify_role', data.user?.role || 'public');
        storage.setItem('deepverify_logged_in', 'true');
    }

    function saveGuestSession() {
        clearSession();
        sessionStorage.setItem('deepverify_logged_in', 'true');
        sessionStorage.setItem('deepverify_guest', 'true');
        sessionStorage.setItem('deepverify_user', 'Guest');
        sessionStorage.setItem('deepverify_role', 'guest');
    }

    function clearSession() {
        for (const key of Object.keys(sessionStorage)) {
            if (key.startsWith('dv4:')) sessionStorage.removeItem(key);
        }
        for (const key of AUTH_KEYS) {
            localStorage.removeItem(key);
            sessionStorage.removeItem(key);
        }
    }

    function get(key) {
        return sessionStorage.getItem(key) ?? localStorage.getItem(key);
    }

    function goToDashboard() {
        const next = new URLSearchParams(location.search).get('next') || '';
        const target = /^(index|review|operations)(?:[.]html)?(?:[?]tab=(?:search|dashboard|report|profile|compare|crawler|ai|api|review|research))?$/.test(next);
        window.location.replace(target ? next : 'dashboard.html');
    }

    if (typeof document !== 'undefined') {
        const meta = document.querySelector('meta[name="dv-account"]');
        if (meta) {
            const user = JSON.parse(meta.content);
            if (get('deepverify_user_obj') !== JSON.stringify(user))
                saveSession({user,authenticated:true},{remember:false});
            const verify = async () => {
                try {
                    const res = await fetch('/api/auth/profile',{cache:'no-store'});
                    if (res.status === 401 || (res.ok && (await res.json()).id !== user.id))
                        location.reload();
                } catch {}
            };
            window.addEventListener('pageshow',e=>{if(e.persisted)verify()});
            window.addEventListener('storage',e=>{if(e.key==='dv-session-change')verify()});
            document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});
            setInterval(verify,60000);
        }
    }
    window.DeepVerifyAuth = {
        clearSession,
        get,
        goToDashboard,
        request,
        saveGuestSession,
        saveSession
    };
})();
