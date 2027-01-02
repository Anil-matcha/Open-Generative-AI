// Reads the HTTP status from an error, or from the "<what> failed: 402 ..." messages
// built in muapi.js. A bare search for "402" would also match request IDs, sizes, etc.
function getHttpStatus(err, message) {
  if (Number.isInteger(err?.status)) return err.status;
  // The text after these comes from the model provider, not from an HTTP response.
  if (/^(Generation|Workflow) failed:/i.test(message)) return null;
  const match =
    /^[^:]*\bfailed\b[^:]*:\s*(\d{3})(?!\d)/i.exec(message) ||
    /\b(?:HTTP|status(?: code)?)[\s:]+(\d{3})(?!\d)/i.exec(message);
  return match ? Number(match[1]) : null;
}

/**
 * Format API and studio error messages into clean, user-friendly strings.
 */
export function formatErrorMessage(err, fallback = "Generation failed") {
  if (!err) return fallback;
  let message = typeof err === 'string' ? err : (err.message || fallback);

  // If message contains JSON payload (e.g. `API Request Failed: 402 Payment Required - {...}`)
  if (message.includes('{') && message.includes('}')) {
    try {
      const jsonStart = message.indexOf('{');
      const jsonStr = message.slice(jsonStart);
      const data = JSON.parse(jsonStr);
      if (data.detail && typeof data.detail === 'string') {
        return data.detail;
      }
      if (data.error?.message && typeof data.error.message === 'string') {
        return data.error.message;
      }
      if (data.message && typeof data.message === 'string') {
        return data.message;
      }
    } catch {
      // Ignore JSON parse error
    }
  }

  // Handle common HTTP error codes
  const status = getHttpStatus(err, message);
  if (status === 402 || message.includes('INSUFFICIENT_CREDITS') || message.toLowerCase().includes('insufficient credits')) {
    return "Insufficient credits. Please top up your wallet.";
  }
  if (status === 401 || status === 403) {
    return "Authentication failed. Please check your account session or API key.";
  }
  if (status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }

  // Strip technical prefix like "API Request Failed: 500 Internal Server Error -".
  // HTTP/2 replies have no status text, which leaves "API Request Failed: 500  - ".
  message = message.replace(/^API Request Failed: \d+ .*? - /, '');

  return message.length > 150 ? message.slice(0, 147) + '...' : message;
}
