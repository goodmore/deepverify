// DeepVerify API Client
const API_CONFIG = {
    GATEWAY_URL: 'http://localhost:8002',
    USER_SERVICE_URL: 'http://localhost:8001',
    API_PREFIX: '/api/v1',
    BOCHA_API_URL: 'https://api.bocha.cn/v1',
    BOCHA_API_KEY: ''
};

// API Error Handler
class APIError extends Error {
    constructor(message, status, details) {
        super(message);
        this.status = status;
        this.details = details;
        this.name = 'APIError';
    }
}

// API Client
const apiClient = {
    // Request utility
    async request(url, options = {}, useAuth = true) {
        const defaultHeaders = {
            'Content-Type': 'application/json',
        };

        if (useAuth) {
            const token = localStorage.getItem('deepverify_token');
            if (token) {
                defaultHeaders['Authorization'] = `Bearer ${token}`;
            }
        }

        const config = {
            ...options,
            headers: {
                ...defaultHeaders,
                ...options.headers
            },
            credentials: 'omit'
        };

        try {
            const response = await fetch(url, config);
            
            if (!response.ok) {
                let errorData;
                try {
                    errorData = await response.json();
                } catch {
                    errorData = { detail: response.statusText };
                }
                throw new APIError(
                    errorData.detail || 'Request failed',
                    response.status,
                    errorData
                );
            }

            return await response.json();
        } catch (error) {
            if (error instanceof APIError) {
                throw error;
            }
            throw new APIError(
                error.message || 'Network error',
                500,
                { originalError: error }
            );
        }
    },

    // Health check
    async healthCheck(service = 'gateway') {
        const url = service === 'user' 
            ? `${API_CONFIG.USER_SERVICE_URL}/health`
            : `${API_CONFIG.GATEWAY_URL}/health`;
        return this.request(url, { method: 'GET' });
    },

    // Auth endpoints
    auth: {
        async register(data) {
            return apiClient.request(`${API_CONFIG.USER_SERVICE_URL}/auth/register`, {
                method: 'POST',
                body: JSON.stringify(data)
            });
        },

        async login(data) {
            return apiClient.request(`${API_CONFIG.USER_SERVICE_URL}/auth/login`, {
                method: 'POST',
                body: JSON.stringify(data)
            });
        },

        async logout() {
            return apiClient.request(`${API_CONFIG.USER_SERVICE_URL}/auth/logout`, {
                method: 'POST',
                body: JSON.stringify({})
            });
        },

        async getProfile() {
            return apiClient.request(`${API_CONFIG.USER_SERVICE_URL}/auth/profile`, {
                method: 'GET'
            });
        }
    },

    // Bocha AI Search API
    bocha: {
        async search(params) {
            const apiKey = localStorage.getItem('bocha_api_key') || API_CONFIG.BOCHA_API_KEY;
            if (!apiKey) {
                throw new APIError('Bocha API key not configured', 400);
            }

            const defaultParams = {
                freshness: 'noLimit',
                summary: false,
                count: 10
            };

            const body = JSON.stringify({query: params.query, count: params.count || defaultParams.count});

            return apiClient.request('/api/search/bocha', {
                method: 'POST',
                body: body,
                headers: {
                    'X-API-Key': apiKey,
                    'Content-Type': 'application/json'
                }
            }, false);
        }
    },

    // Case endpoints (placeholder for future services)
    cases: {
        async create(data) {
            return apiClient.request(`${API_CONFIG.GATEWAY_URL}${API_CONFIG.API_PREFIX}/cases`, {
                method: 'POST',
                body: JSON.stringify(data)
            });
        },

        async list(params = {}) {
            const searchParams = new URLSearchParams(params).toString();
            return apiClient.request(`${API_CONFIG.GATEWAY_URL}${API_CONFIG.API_PREFIX}/cases?${searchParams}`, {
                method: 'GET'
            });
        },

        async get(caseId) {
            return apiClient.request(`${API_CONFIG.GATEWAY_URL}${API_CONFIG.API_PREFIX}/cases/${caseId}`, {
                method: 'GET'
            });
        }
    },

    // Detection endpoints (placeholder)
    detection: {
        async start(caseId) {
            return apiClient.request(`${API_CONFIG.GATEWAY_URL}${API_CONFIG.API_PREFIX}/cases/${caseId}/detection`, {
                method: 'POST'
            });
        },

        async getResults(caseId) {
            return apiClient.request(`${API_CONFIG.GATEWAY_URL}${API_CONFIG.API_PREFIX}/cases/${caseId}/detection/results`, {
                method: 'GET'
            });
        }
    }
};

// Auth utility functions
const authUtils = {
    setAuth(accessToken, refreshToken, user, remember = true) {
        localStorage.setItem('deepverify_token', accessToken);
        localStorage.setItem('deepverify_refresh_token', refreshToken);
        localStorage.setItem('deepverify_user', user.username || user.email || '用户');
        localStorage.setItem('deepverify_role', user.role || 'public');
        localStorage.setItem('deepverify_logged_in', 'true');
        localStorage.setItem('deepverify_user_obj', JSON.stringify(user));
        if (!remember) {
            localStorage.setItem('deepverify_session_only', 'true');
        }
    },

    clearAuth() {
        localStorage.removeItem('deepverify_token');
        localStorage.removeItem('deepverify_refresh_token');
        localStorage.removeItem('deepverify_user');
        localStorage.removeItem('deepverify_logged_in');
        localStorage.removeItem('deepverify_role');
    },

    isAuthenticated() {
        return localStorage.getItem('deepverify_logged_in') === 'true' 
            && !!localStorage.getItem('deepverify_token');
    },

    getUser() {
        try {
            const userJson = localStorage.getItem('deepverify_user');
            return userJson ? JSON.parse(userJson) : null;
        } catch {
            return null;
        }
    },

    getToken() {
        return localStorage.getItem('deepverify_token');
    }
};

// State management (simple)
const appState = {
    currentPage: 'dashboard',
    user: authUtils.getUser(),
    theme: localStorage.getItem('deepverify_theme') || 'dark',
    language: localStorage.getItem('deepverify_lang') || 'zh'
};

// Toast notification system
const toast = {
    element: null,

    init() {
        if (!document.getElementById('toast-container')) {
            const container = document.createElement('div');
            container.id = 'toast-container';
            container.style.cssText = `
                position: fixed;
                top: 24px;
                right: 24px;
                z-index: 9999;
                display: flex;
                flex-direction: column;
                gap: 12px;
            `;
            document.body.appendChild(container);
        }
        this.element = document.getElementById('toast-container');
    },

    show(message, type = 'info', duration = 4000) {
        this.init();
        
        const toastEl = document.createElement('div');
        const colors = {
            success: 'background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); color: #6EE7B7;',
            error: 'background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); color: #FCA5A5;',
            warning: 'background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); color: #FCD34D;',
            info: 'background: rgba(0, 102, 255, 0.15); border: 1px solid rgba(0, 102, 255, 0.3); color: #93C5FD;'
        };

        toastEl.style.cssText = `
            padding: 14px 20px;
            border-radius: 12px;
            font-size: 14px;
            max-width: 360px;
            animation: slideIn 0.3s ease;
            ${colors[type] || colors.info}
        `;
        toastEl.textContent = message;

        this.element.appendChild(toastEl);

        setTimeout(() => {
            toastEl.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => toastEl.remove(), 300);
        }, duration);
    },

    success(message) { this.show(message, 'success'); },
    error(message) { this.show(message, 'error'); },
    warning(message) { this.show(message, 'warning'); },
    info(message) { this.show(message, 'info'); }
};

// Add animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);