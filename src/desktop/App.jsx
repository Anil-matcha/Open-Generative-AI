// The desktop app renders the same pages as the website. This file does the
// job of the app/ route tree, which only Next.js can run.
import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import AppNavbar from '@/components/AppNavbar';
import HomeLanding from '@/components/HomeLanding';
import StandaloneShell from '@/components/StandaloneShell';
import AgentChatClient from '@/app/agents/[agent_id]/AgentChatClient';
import AgentCreateClient from '@/app/agents/create/AgentCreateClient';
import AgentEditClient from '@/app/agents/edit/[id]/AgentEditClient';
import { getLocaleConfig, getLocaleFromPathname } from '@/lib/locales';
import { isLocalAIAvailable } from '../lib/localInferenceClient.js';
import { t } from '../lib/i18n.js';
import LocalModels from './LocalModels.jsx';
import { keepLocale } from './localePath.js';
import { ParamsProvider, redirect, usePathname } from './next/router.js';

// What the server components fetch on the web.
async function getJson(path) {
    const apiKey = localStorage.getItem('muapi_key');
    if (!apiKey) return null;
    try {
        const response = await fetch(path, { cache: 'no-store', headers: { 'x-api-key': apiKey } });
        return response.ok ? await response.json() : null;
    } catch {
        return null;
    }
}

async function getAgent(agentId, suffix = '') {
    const bySlug = await getJson(`/api/agents/by-slug/${encodeURIComponent(agentId)}${suffix}`);
    if (bySlug || agentId.length <= 20) return bySlug;
    return getJson(`/api/agents/${encodeURIComponent(agentId)}${suffix}`);
}

function useLoaded(load, key) {
    const [state, setState] = useState(null);
    useEffect(() => {
        let cancelled = false;
        load().then((value) => { if (!cancelled) setState({ key, value }); });
        return () => { cancelled = true; };
    }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
    return state?.key === key ? state : null;
}

function AgentChat({ agentId, conversationId }) {
    const loaded = useLoaded(() => Promise.all([
        getAgent(agentId),
        conversationId ? getAgent(agentId, `/${encodeURIComponent(conversationId)}`) : null,
        getJson('/api/v1/account/balance'),
    ]), agentId);
    if (!loaded) return null;
    const [agentDetails, initialHistory, userData] = loaded.value;
    return <AgentChatClient agentDetails={agentDetails} initialHistory={initialHistory} userData={userData} />;
}

function WithUser({ component: Component }) {
    const loaded = useLoaded(() => getJson('/api/v1/account/balance'), 'user');
    return loaded ? <Component userData={loaded.value} /> : null;
}

function Redirect({ to }) {
    useEffect(() => redirect(keepLocale(to)), [to]);
    return null;
}

const AGENT_FRAME = 'opengen-studio-shell w-full overflow-hidden bg-black';

// The same options the hosted site (muapi.ai/open-generative-ai) uses: browse
// without a key, ask for one when generating, and no promo banner.
const Shell = (props) => <StandaloneShell {...props} requireApiKey={false} showPromoBanner={false} />;

// Returns [route params, page] for a path without its locale prefix.
function matchRoute(segments, locale) {
    const [first, second, third, fourth] = segments;
    if (!first) return [{}, <HomeLanding locale={locale} />];
    if (first === 'studio') return [{ slug: segments.slice(1) }, <Shell key="studio" locale={locale} />];
    if (first === 'workflow' && second) return [{ id: second, tab: third }, <Shell key="workflow" locale={locale} />];
    if (first === 'local') return [{}, <LocalModels section={second} />];
    if (first === 'agents' && second === 'create') {
        return [{}, <div className={AGENT_FRAME}><WithUser component={AgentCreateClient} /></div>];
    }
    if (first === 'agents' && second === 'edit' && third) {
        return [{ id: third }, <div className={AGENT_FRAME}><WithUser component={AgentEditClient} /></div>];
    }
    if (first === 'agents' && second) {
        // The conversation id appears after the first message, so the chat stays mounted.
        return [
            { agent_id: second, conversation_id: third },
            <div className={AGENT_FRAME}><AgentChat key={second} agentId={second} conversationId={third} /></div>,
        ];
    }
    if (first === 'agents' && !fourth) return [{}, <Redirect to="/studio/agents" />];
    return [{}, <Redirect to="/studio/image" />];
}

export default function App() {
    const pathname = usePathname();
    const locale = getLocaleFromPathname(pathname);
    const [params, page] = useMemo(() => {
        const segments = pathname.split('/').filter(Boolean);
        return matchRoute(segments[0] === locale ? segments.slice(1) : segments, locale);
    }, [pathname, locale]);

    useEffect(() => {
        document.documentElement.lang = getLocaleConfig(locale).htmlLang;
    }, [locale]);

    // The local studios ask for settings when a model still has to be set up.
    useEffect(() => {
        const openLocalModels = (event) => {
            if (event.detail?.page === 'settings') window.history.pushState(null, '', keepLocale('/local/models'));
        };
        window.addEventListener('navigate', openLocalModels);
        return () => window.removeEventListener('navigate', openLocalModels);
    }, []);

    return (
        <ParamsProvider params={params}>
            <AppNavbar
                locale={locale}
                desktopLink={isLocalAIAvailable() ? { href: keepLocale('/local/image', pathname), label: t('settings.localModels') } : null}
            />
            {page}
        </ParamsProvider>
    );
}

// Agent pages send their requests through axios with the saved key.
axios.defaults.withCredentials = false;
