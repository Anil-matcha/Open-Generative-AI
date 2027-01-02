// Decides whether an outgoing axios request may carry the user's MuAPI key.
//
// The interceptors used to attach the key to any URL that merely *contained*
// "/api/v1", "/api/app", "/api/workflow", "/api/agents" or "/api/api", so a
// request to e.g. https://third-party.example/api/v1/… received the user's
// key. The key now goes only to this app's own origin (the /api/* proxy
// routes) or straight to MuAPI over HTTPS.

const MUAPI_HOSTS = new Set(['api.muapi.ai']);

export function shouldAttachApiKey(url, { baseURL, origin } = {}) {
    if (!origin) return false;

    let pageOrigin;
    let target;
    try {
        pageOrigin = new URL(origin);
        const base = baseURL ? new URL(baseURL, pageOrigin) : pageOrigin;
        target = new URL(url || '', base);
    } catch {
        return false;
    }

    // Not `.origin`: it is "null" for the desktop app's app:// scheme, which
    // would match every other non-web URL.
    if (target.protocol === pageOrigin.protocol && target.host === pageOrigin.host) return true;
    return target.protocol === 'https:' && MUAPI_HOSTS.has(target.hostname);
}

// Installs a request interceptor on an axios instance that adds the key only
// where shouldAttachApiKey allows it. Returns the interceptor id for eject().
export function installApiKeyInterceptor(axiosInstance, apiKey) {
    return axiosInstance.interceptors.request.use((config) => {
        const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
        if (shouldAttachApiKey(config.url, { baseURL: config.baseURL, origin })) {
            config.headers = config.headers || {};
            config.headers['x-api-key'] = apiKey;
        }
        return config;
    });
}
