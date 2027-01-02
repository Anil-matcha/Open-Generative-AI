// Client-side routing for the desktop build, standing in for next/navigation.
import { createContext, createElement, useContext, useMemo, useSyncExternalStore } from 'react';

const CHANGE = 'desktop:locationchange';
let installed = false;

// The studio shell also calls history.pushState itself, so watch the history
// API rather than relying on every caller going through useRouter().
function install() {
    if (installed) return;
    installed = true;
    for (const method of ['pushState', 'replaceState']) {
        const original = window.history[method].bind(window.history);
        window.history[method] = (...args) => {
            original(...args);
            queueMicrotask(() => window.dispatchEvent(new Event(CHANGE)));
        };
    }
}

function subscribe(listener) {
    install();
    window.addEventListener(CHANGE, listener);
    window.addEventListener('popstate', listener);
    return () => {
        window.removeEventListener(CHANGE, listener);
        window.removeEventListener('popstate', listener);
    };
}

export function navigate(href, { replace = false, scroll = true } = {}) {
    const url = new URL(href, window.location.href);
    if (url.protocol !== window.location.protocol || url.host !== window.location.host) {
        window.open(url.href, '_blank', 'noopener');
        return;
    }
    install();
    window.history[replace ? 'replaceState' : 'pushState'](null, '', url.pathname + url.search + url.hash);
    // Tell the shell, which only listens for popstate and its own event.
    window.dispatchEvent(new Event('opengen:locationchange'));
    if (scroll) window.scrollTo(0, 0);
}

export const usePathname = () => useSyncExternalStore(subscribe, () => window.location.pathname);

export function useSearchParams() {
    const search = useSyncExternalStore(subscribe, () => window.location.search);
    return useMemo(() => new URLSearchParams(search), [search]);
}

const ParamsContext = createContext({});
export const ParamsProvider = ({ params, children }) => createElement(ParamsContext.Provider, { value: params }, children);
export const useParams = () => useContext(ParamsContext);

const router = {
    push: (href, options) => navigate(href, options),
    replace: (href, options) => navigate(href, { ...options, replace: true }),
    back: () => window.history.back(),
    forward: () => window.history.forward(),
    refresh: () => window.location.reload(),
    prefetch: () => {},
};
export const useRouter = () => router;

export function redirect(href) {
    navigate(href, { replace: true });
}
