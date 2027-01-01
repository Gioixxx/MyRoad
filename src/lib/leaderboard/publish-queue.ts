import { publishCareer, type CareerSubmission } from "./client";
import type { PublishStatus } from "./types";

const STORAGE_KEY = "carriera:publish-queue";
const MAX_QUEUED = 20;

/** Esito per id di carriera (`p_client_entry_id`). */
export type FlushResults = Map<string, PublishStatus>;

export function loadPublishQueue(): CareerSubmission[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CareerSubmission[]) : [];
  } catch {
    return [];
  }
}

function savePublishQueue(queue: CareerSubmission[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
}

/** Mette la carriera in coda prima di inviarla: se la rete manca o l'app si chiude non va persa. */
export function enqueueCareer(submission: CareerSubmission): void {
  if (typeof window === "undefined") return;
  savePublishQueue([...loadPublishQueue(), submission].slice(-MAX_QUEUED));
}

function removeFromQueue(entryId: string): void {
  savePublishQueue(loadPublishQueue().filter((item) => item.p_client_entry_id !== entryId));
}

let activeFlush: Promise<FlushResults> = Promise.resolve(new Map());

async function sendQueue(nickname: string, deviceId: string): Promise<FlushResults> {
  const results: FlushResults = new Map();

  for (const submission of loadPublishQueue()) {
    const entryId = submission.p_client_entry_id;
    const result = await publishCareer(submission, nickname, deviceId);

    if (result.ok) {
      removeFromQueue(entryId);
      results.set(entryId, { kind: "done", outcome: result.value });
    } else if (result.error === "http-400") {
      // Dati rifiutati dai controlli del database: riprovare darebbe sempre lo stesso esito.
      removeFromQueue(entryId);
      results.set(entryId, { kind: "rejected" });
    } else if (result.error === "nickname-taken") {
      results.set(entryId, { kind: "nickname-taken" });
    } else {
      results.set(entryId, { kind: "queued" });
    }
  }

  return results;
}

/** Invia le carriere in coda, una chiamata alla volta: una seconda richiesta aspetta la prima. */
export function flushPublishQueue(nickname: string, deviceId: string): Promise<FlushResults> {
  activeFlush = activeFlush.then(() => sendQueue(nickname, deviceId));
  return activeFlush;
}
