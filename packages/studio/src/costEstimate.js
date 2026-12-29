"use client";

import { createContext, createElement, useContext, useEffect, useRef, useState } from 'react';

// Passed as the apiKey to any generate function in muapi.js to get the request
// it would send ({ quote: { endpoint, payload } }) without submitting or billing.
export const QUOTE_KEY = '__quote_only__';

const CostQuoteContext = createContext(null);

// Hosts that bill their own credits pass `quote(endpoint, payload, signal)`,
// resolving to { credits }. Without a provider no price is shown.
export function CostQuoteProvider({ quote, children }) {
    return createElement(CostQuoteContext.Provider, { value: quote }, children);
}

// Price of the request `generate(apiKey, params)` would make, times `count`.
export function GenerationCost({ generate, params, count = 1, className = '' }) {
    const quote = useContext(CostQuoteContext);
    const [credits, setCredits] = useState(null);
    const latest = useRef(params);
    latest.current = params;
    const signature = quote && params ? JSON.stringify(params) : '';

    useEffect(() => {
        setCredits(null);
        if (!signature) return undefined;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            let request;
            try {
                const current = latest.current;
                const result = await generate(QUOTE_KEY, { ...current, prompt: current.prompt || 'preview' });
                request = result?.quote;
            } catch {
                return; // inputs still incomplete
            }
            if (!request) return;
            try {
                const { credits: value } = await quote(request.endpoint, request.payload, controller.signal);
                if (!controller.signal.aborted) setCredits(value);
            } catch {
                if (!controller.signal.aborted) setCredits(false);
            }
        }, 400);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [quote, generate, signature]);

    if (credits === null) return null;
    const total = credits === false ? null : Math.ceil(credits * count - 1e-9);
    return createElement(
        'span',
        { className: `whitespace-nowrap text-[11px] font-bold opacity-70 ${className}` },
        total === null ? 'price unavailable' : `${total.toLocaleString()} ${total === 1 ? 'credit' : 'credits'}`,
    );
}
