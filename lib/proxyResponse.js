// Relays an upstream (api.muapi.ai) response back to the browser unchanged.
//
// The proxy routes used to call `response.json()` on every upstream reply.
// When MuAPI answered with an empty body (204 No Content) or a non-JSON body
// (an HTML 502/504 page from a load balancer, a plain-text error) that threw,
// and the route replied 500 "Unexpected token…" — hiding the real status and
// message from the client. Passing the body through as-is keeps both.
//
// Only Content-Type is copied: fetch() has already decoded any
// Content-Encoding, and hop-by-hop headers must not be forwarded.

const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

export async function relayUpstreamResponse(upstream) {
    const headers = new Headers();
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('content-type', contentType);

    if (NULL_BODY_STATUSES.has(upstream.status)) {
        return new Response(null, { status: upstream.status, headers });
    }

    const body = await upstream.arrayBuffer();
    return new Response(body, { status: upstream.status, headers });
}

// Reply for a request that never reached MuAPI (DNS, TLS, connection reset).
export function proxyErrorResponse(error) {
    return Response.json({ error: error?.message || 'Upstream request failed' }, { status: 500 });
}
