// Remembers submitted generations so a page reload can pick them up by request
// ID instead of losing them (and tempting the user into a second paid submit).
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function readJobs(storageKey) {
  try {
    const jobs = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(jobs) ? jobs.filter((job) => job?.requestId) : [];
  } catch {
    return [];
  }
}

function writeJobs(storageKey, jobs) {
  try {
    if (jobs.length > 0) localStorage.setItem(storageKey, JSON.stringify(jobs));
    else localStorage.removeItem(storageKey);
  } catch (error) {
    console.warn("Failed to save pending generations:", error);
  }
}

export function getPendingGenerations(storageKey) {
  return readJobs(storageKey).filter((job) => Date.now() - job.submittedAt < MAX_AGE_MS);
}

export function savePendingGeneration(storageKey, job) {
  const others = getPendingGenerations(storageKey).filter((item) => item.requestId !== job.requestId);
  writeJobs(storageKey, [...others, { ...job, submittedAt: Date.now() }]);
}

export function removePendingGenerations(storageKey, requestIds) {
  const finished = new Set(requestIds);
  const jobs = readJobs(storageKey);
  const remaining = jobs.filter((job) => !finished.has(job.requestId));
  if (remaining.length !== jobs.length) writeJobs(storageKey, remaining);
}

// True only when the job itself is over. Timeouts, network errors, and auth,
// credit or rate-limit responses say nothing about the job, so it stays recoverable.
export function isGenerationFinished(error) {
  return Boolean(error?.generationResult) || [400, 404, 410, 422].includes(error?.status);
}

// Checks each saved job by request ID. Never submits a new one. A completed job
// stays saved until the caller has persisted its result.
export async function resumePendingGenerations({ storageKey, fetchResult, onResult, onError }) {
  await Promise.all(getPendingGenerations(storageKey).map(async (job) => {
    try {
      const result = await fetchResult(job.requestId);
      if (!result?.url) {
        removePendingGenerations(storageKey, [job.requestId]);
        throw new Error("The generation finished without a result.");
      }
      onResult(job, result);
    } catch (error) {
      if (isGenerationFinished(error)) removePendingGenerations(storageKey, [job.requestId]);
      onError(error, job);
    }
  }));
}
