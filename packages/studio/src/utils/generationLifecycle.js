const SUCCESS_STATUSES = new Set(["completed", "succeeded", "success"]);
const FAILURE_STATUSES = new Set(["failed", "error", "cancelled", "canceled"]);

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const UNKNOWN_ERROR = "Unknown error";

function getGenerationErrorDetail(result) {
  if (typeof result?.error === "string") return result.error;
  if (typeof result?.error?.message === "string") return result.error.message;
  if (typeof result?.message === "string") return result.message;
  return UNKNOWN_ERROR;
}

// The reason inside an error reply, e.g. {"detail": {"error": "…"}}. Cutting the
// raw JSON short would leave it unreadable, so only other bodies are shortened.
function readPollError(body) {
  try {
    const parsed = JSON.parse(body);
    const detail = parsed?.detail ?? parsed;
    const reason = typeof detail === "string" ? detail : getGenerationErrorDetail(detail);
    if (reason !== UNKNOWN_ERROR) return reason;
  } catch {
    // Not JSON.
  }
  return body.slice(0, 100);
}

function createGenerationError(result, requestId) {
  const error = new Error(`Generation failed: ${getGenerationErrorDetail(result)}`);
  error.requestId = requestId;
  error.generationResult = result;
  return error;
}

export function appendGenerationRefundNotice(message, error) {
  const cost = error?.generationResult?.cost;
  if (cost?.refunded !== true) return message;

  const credits = cost.amount_credits;
  const notice = Number.isFinite(credits)
    ? `Refunded ${credits} credit${credits === 1 ? "" : "s"}.`
    : "The generation cost was refunded.";
  return `${message} ${notice}`;
}

export async function pollForGenerationResult({
  baseUrl,
  requestId,
  apiKey,
  maxAttempts = 900,
  interval = 2000,
  onAuthRequired,
  fetchImpl = fetch,
}) {
  const pollUrl = `${baseUrl}/api/v1/predictions/${requestId}/result`;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await wait(interval);

    let response;
    try {
      response = await fetchImpl(pollUrl, {
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      });
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      continue;
    }

    if (!response.ok) {
      const detail = await response.text();
      const error = new Error(`Poll Failed: ${response.status} - ${readPollError(detail)}`);
      error.requestId = requestId;
      error.status = response.status;

      // A rate limit or server error says nothing about the job itself: keep waiting.
      const isTemporary = response.status === 429 || response.status >= 500;
      if (isTemporary && attempt < maxAttempts) continue;
      onAuthRequired?.(response.status, detail);
      throw error;
    }

    let result;
    try {
      result = await response.json();
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      continue;
    }

    const status = result.status?.toLowerCase();
    if (SUCCESS_STATUSES.has(status)) return result;
    if (FAILURE_STATUSES.has(status)) throw createGenerationError(result, requestId);
  }

  const error = new Error(`Generation timed out after polling. Request ID: ${requestId}`);
  error.requestId = requestId;
  throw error;
}

// Polls a workflow run until it finishes. Only network errors, rate limits,
// 5xx responses and unreadable bodies are retried; a failed run or any other
// 4xx response is final and is reported right away instead of being retried
// until the timeout.
export async function pollForWorkflowResult({
  baseUrl,
  runId,
  apiKey,
  maxAttempts = 900,
  interval = 2000,
  onAuthRequired,
  fetchImpl = fetch,
}) {
  const pollUrl = `${baseUrl}/workflow/run/${runId}/api-outputs`;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await wait(interval);

    let response;
    try {
      response = await fetchImpl(pollUrl, {
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      });
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      continue;
    }

    if (!response.ok) {
      // A rate limit or server error says nothing about the run itself: keep waiting.
      const isTemporary = response.status === 429 || response.status >= 500;
      if (isTemporary && attempt < maxAttempts) continue;
      const detail = await response.text().catch(() => "");
      onAuthRequired?.(response.status, detail);
      const error = new Error(`Poll Failed: ${response.status} - ${readPollError(detail)}`);
      error.status = response.status;
      throw error;
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      continue;
    }

    const status = data?.status?.toLowerCase();
    if (SUCCESS_STATUSES.has(status)) return data;
    if (FAILURE_STATUSES.has(status)) {
      throw new Error(`Workflow failed: ${getGenerationErrorDetail(data)}`);
    }
  }

  throw new Error("Workflow timed out after polling.");
}
