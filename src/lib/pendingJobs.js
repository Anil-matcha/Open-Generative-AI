import { isGenerationFinished } from '../../packages/studio/src/utils/pendingGenerations.js';

const PENDING_KEY = 'muapi_pending_jobs';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
// About two minutes at the usual 2s interval, however late the reload is.
const MIN_RESUME_ATTEMPTS = 60;

export function savePendingJob(job) {
    try {
        const jobs = getAllPendingJobs().filter(j => j.requestId !== job.requestId);
        jobs.push(job);
        localStorage.setItem(PENDING_KEY, JSON.stringify(jobs));
    } catch (e) {
        console.warn('[PendingJobs] Failed to save:', e);
    }
}

export function removePendingJob(requestId) {
    try {
        const jobs = getAllPendingJobs().filter(j => j.requestId !== requestId);
        localStorage.setItem(PENDING_KEY, JSON.stringify(jobs));
    } catch (e) {
        console.warn('[PendingJobs] Failed to remove:', e);
    }
}

// Forget a job after an error only if the job itself is over. After a timeout or
// a network, auth or credit error it may still finish, so keep it for next time.
export function removePendingJobIfFinished(requestId, error) {
    if (isGenerationFinished(error)) removePendingJob(requestId);
}

// Checks a saved job by request ID (never resubmits it) and hands its output URL
// to onResult. The job is forgotten once onResult has stored it.
export async function resumePendingJob(job, { pollForResult, onResult }) {
    const elapsedAttempts = Math.floor((Date.now() - job.submittedAt) / job.interval);
    const attempts = Math.max(MIN_RESUME_ATTEMPTS, job.maxAttempts - elapsedAttempts);
    try {
        const result = await pollForResult(job.requestId, attempts, job.interval);
        const url = result.outputs?.[0] || result.url || result.output?.url;
        if (url) onResult(url);
        removePendingJob(job.requestId);
    } catch (error) {
        removePendingJobIfFinished(job.requestId, error);
        throw error;
    }
}

export function getPendingJobs(studioType) {
    const all = getAllPendingJobs();
    return studioType ? all.filter(j => j.studioType === studioType) : all;
}

function getAllPendingJobs() {
    try {
        return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]')
            .filter(j => Date.now() - j.submittedAt < MAX_AGE_MS);
    } catch {
        return [];
    }
}
