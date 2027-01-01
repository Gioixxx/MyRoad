import type { ArchivedCareer } from "@/types/career";
import type { ArchivedCoachCareer } from "@/types/coach";
import { APP_VERSION } from "@/constants/app-info";
import { POSITION_LABELS } from "@/lib/career/position-labels";
import type { AwardBreakdownEntry, TrophyBreakdownEntry } from "@/lib/career/trophy-breakdown";
import {
  toLeaderboardListItem,
  type LeaderboardEntryRow,
  type LeaderboardListItem,
  type LeaderboardProfile,
  type LeaderboardTrack,
  type PublishOutcome,
} from "./types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const VIEW = "myroad_career_ranks_public";
const COACH_ROLE_LABEL = "Allenatore";
export const DEFAULT_LIMIT = 20;

export type LeaderboardResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Errori sollevati dalle funzioni SQL, riconosciuti dal testo nella risposta di PostgREST. */
const DATABASE_ERRORS: Record<string, string> = {
  NICKNAME_TAKEN: "nickname-taken",
  NICKNAME_REQUIRED: "nickname-required",
  CODE_INVALID: "code-invalid",
};

/** Guardia per build senza `.env` (es. fork/CI) — la UI mostra "non disponibile" invece di crashare. */
export function isLeaderboardConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function headers(): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY ?? "",
    Authorization: `Bearer ${SUPABASE_ANON_KEY ?? ""}`,
    "Content-Type": "application/json",
  };
}

async function callRpc<T>(name: string, params: object): Promise<LeaderboardResult<T>> {
  if (!isLeaderboardConfigured()) return { ok: false, error: "not-configured" };

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const known = Object.keys(DATABASE_ERRORS).find((code) => body.includes(code));
      return { ok: false, error: known ? DATABASE_ERRORS[known] : `http-${res.status}` };
    }
    return { ok: true, value: (await res.json()) as T };
  } catch {
    return { ok: false, error: "network" };
  }
}

/** Dati di una carriera da pubblicare, con i nomi dei parametri della RPC `myroad_publish_career`.
 * Mapping esplicito campo per campo: un rename nei tipi archivio non rompe in silenzio l'invio. */
export interface CareerSubmission {
  p_track: LeaderboardTrack;
  p_peak_rating: number;
  p_trophy_count: number;
  p_award_count: number;
  p_final_savings_eur: number;
  p_last_name: string;
  p_nationality: string;
  p_role_label: string;
  p_career_title: string;
  p_archetype_id: string | null;
  p_app_version: string;
  p_client_entry_id: string;
  p_trophy_breakdown: TrophyBreakdownEntry[];
  p_award_breakdown: AwardBreakdownEntry<string>[];
}

export function buildPlayerSubmission(entry: ArchivedCareer): CareerSubmission {
  return {
    p_track: "player",
    p_peak_rating: entry.peakOvr,
    p_trophy_count: entry.trophyCount,
    p_award_count: entry.awardCount,
    p_final_savings_eur: entry.finalSavingsEur,
    p_last_name: entry.lastName,
    p_nationality: entry.nationality,
    // Etichetta già tradotta (es. "ATT" non "ST") — stessa label che l'app mostra ovunque altrove
    // (PlayerCard/CareerArchive), la classifica non deve mostrare il codice interno crudo.
    p_role_label: POSITION_LABELS[entry.position],
    p_career_title: entry.careerTitle,
    p_archetype_id: entry.archetypeId ?? null,
    p_app_version: APP_VERSION,
    p_client_entry_id: entry.id,
    p_trophy_breakdown: entry.trophyBreakdown ?? [],
    p_award_breakdown: entry.awardBreakdown ?? [],
  };
}

export function buildCoachSubmission(entry: ArchivedCoachCareer): CareerSubmission {
  return {
    p_track: "coach",
    p_peak_rating: entry.peakReputation,
    p_trophy_count: entry.trophyCount,
    p_award_count: entry.awardCount,
    p_final_savings_eur: entry.finalSavingsEur,
    p_last_name: entry.lastName,
    p_nationality: entry.nationality,
    p_role_label: COACH_ROLE_LABEL,
    p_career_title: entry.careerTitle,
    p_archetype_id: entry.archetypeId ?? null,
    p_app_version: APP_VERSION,
    p_client_entry_id: entry.id,
    p_trophy_breakdown: entry.trophyBreakdown ?? [],
    p_award_breakdown: entry.awardBreakdown ?? [],
  };
}

/** Il nickname conta solo se il dispositivo non ha ancora un profilo. Ripetere l'invio della stessa
 * carriera è innocuo: il database la riconosce da `p_client_entry_id`. */
export function publishCareer(
  submission: CareerSubmission,
  nickname: string,
  deviceId: string,
): Promise<LeaderboardResult<PublishOutcome>> {
  return callRpc("myroad_publish_career", {
    ...submission,
    p_device_id: deviceId,
    p_nickname: nickname.trim(),
  });
}

/** Profilo a cui è collegato il dispositivo, `null` se non ne ha ancora uno. */
export function fetchProfile(deviceId: string): Promise<LeaderboardResult<LeaderboardProfile | null>> {
  return callRpc("myroad_get_profile", { p_device_id: deviceId });
}

/** Riserva il nickname (crea il profilo se manca, altrimenti lo rinomina). */
export function saveProfileNickname(
  nickname: string,
  deviceId: string,
): Promise<LeaderboardResult<LeaderboardProfile>> {
  return callRpc("myroad_save_nickname", { p_device_id: deviceId, p_nickname: nickname.trim() });
}

/** Collega il dispositivo con il codice ricevuto per email. */
export function redeemProfileCode(
  code: string,
  nickname: string,
  deviceId: string,
): Promise<LeaderboardResult<LeaderboardProfile>> {
  return callRpc("myroad_redeem_code", {
    p_device_id: deviceId,
    p_code: code,
    p_nickname: nickname.trim(),
  });
}

/** Chiede alla Edge Function `myroad-send-code` di spedire un codice. Gli errori sono quelli della
 * funzione: `wait`, `limit`, `invalid`, `send_failed`. */
export async function requestProfileCode(email: string, deviceId: string): Promise<LeaderboardResult<true>> {
  if (!isLeaderboardConfigured()) return { ok: false, error: "not-configured" };

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/myroad-send-code`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ email: email.trim(), deviceId }),
    });
    if (res.ok) return { ok: true, value: true };
    const body = (await res.json().catch(() => null)) as { status?: string } | null;
    return { ok: false, error: body?.status ?? `http-${res.status}` };
  } catch {
    return { ok: false, error: "network" };
  }
}

export async function fetchLeaderboard(
  track: LeaderboardTrack,
  limit: number = DEFAULT_LIMIT,
): Promise<LeaderboardResult<LeaderboardListItem[]>> {
  if (!isLeaderboardConfigured()) return { ok: false, error: "not-configured" };

  const url = `${SUPABASE_URL}/rest/v1/${VIEW}?select=*&track=eq.${track}&order=rank_position.asc&limit=${limit}`;

  try {
    const res = await fetch(url, { headers: headers() });
    if (!res.ok) return { ok: false, error: `http-${res.status}` };
    const rows = (await res.json()) as LeaderboardEntryRow[];
    return { ok: true, value: rows.map(toLeaderboardListItem) };
  } catch {
    return { ok: false, error: "network" };
  }
}

/** Riga del proprio profilo, anche fuori dai primi `DEFAULT_LIMIT`. `null` se non ha ancora punteggi. */
export async function fetchMyRanking(
  track: LeaderboardTrack,
  deviceId: string,
): Promise<LeaderboardResult<LeaderboardListItem | null>> {
  const result = await callRpc<LeaderboardEntryRow[]>("myroad_my_ranking", {
    p_device_id: deviceId,
    p_track: track,
  });
  if (!result.ok) return result;
  return { ok: true, value: result.value[0] ? toLeaderboardListItem(result.value[0]) : null };
}
