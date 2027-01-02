// Request headers to pass on to MuAPI. This site's cookies stay here, as in the
// route handlers under app/api/: the key travels in x-api-key instead.
export function withoutSiteCookies(requestHeaders) {
    const headers = new Headers(requestHeaders);
    headers.delete('cookie');
    return headers;
}
