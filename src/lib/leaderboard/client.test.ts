import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ArchivedCareer } from "@/types/career";
import type { ArchivedCoachCareer } from "@/types/coach";
import { buildCoachSubmission, buildPlayerSubmission } from "./client";

const PLAYER_ENTRY: ArchivedCareer = {
  id: "rossi-123",
  lastName: "Rossi",
  nationality: "Italy",
  position: "ST",
  peakOvr: 88,
  trophyCount: 4,
  awardCount: 1,
  retiredAge: 34,
  retiredAtIso: "2026-01-01T00:00:00.000Z",
  careerApps: 320,
  careerGoals: 210,
  careerAssists: 60,
  finalSavingsEur: 5_000_000,
  finalPopularity: 82,
  careerTitle: "Leggenda",
  archetypeId: "leader",
  shadowTitle: null,
  trophyBreakdown: [{ competition: "Serie A", count: 3, isNational: false }],
  awardBreakdown: [{ type: "ballon-dor", count: 1 }],
};

const COACH_ENTRY: ArchivedCoachCareer = {
  id: "bianchi-456",
  lastName: "Bianchi",
  nationality: "Italy",
  peakReputation: 72,
  trophyCount: 2,
  awardCount: 1,
  retiredAge: 68,
  retiredAtIso: "2026-01-01T00:00:00.000Z",
  finalSavingsEur: 3_000_000,
  finalPopularity: 55,
  careerTitle: "Stratega",
  clubsManaged: 3,
  bestLeagueFinish: "title",
  archetypeId: "leader",
  shadowTitle: null,
  trophyBreakdown: [{ competition: "Champions League", count: 1, isNational: false }],
  awardBreakdown: [{ type: "manager-of-the-year", count: 1 }],
};

describe("leaderboard/client — buildPlayerSubmission", () => {
  it("mappa ogni campo di ArchivedCareer sui parametri della RPC (pista player)", () => {
    const payload = buildPlayerSubmission(PLAYER_ENTRY);

    expect(payload).toEqual({
      p_track: "player",
      p_peak_rating: 88,
      p_trophy_count: 4,
      p_award_count: 1,
      p_final_savings_eur: 5_000_000,
      p_last_name: "Rossi",
      p_nationality: "Italy",
      p_role_label: "ATT",
      p_career_title: "Leggenda",
      p_archetype_id: "leader",
      p_app_version: expect.any(String),
      p_client_entry_id: "rossi-123",
      p_trophy_breakdown: [{ competition: "Serie A", count: 3, isNational: false }],
      p_award_breakdown: [{ type: "ballon-dor", count: 1 }],
    });
  });

  it("normalizza archetypeId assente a null", () => {
    const payload = buildPlayerSubmission({ ...PLAYER_ENTRY, archetypeId: undefined });
    expect(payload.p_archetype_id).toBeNull();
  });

  it("normalizza trophyBreakdown/awardBreakdown assenti ad array vuoti (voci d'archivio precedenti a questo campo)", () => {
    const payload = buildPlayerSubmission({
      ...PLAYER_ENTRY,
      trophyBreakdown: undefined,
      awardBreakdown: undefined,
    });
    expect(payload.p_trophy_breakdown).toEqual([]);
    expect(payload.p_award_breakdown).toEqual([]);
  });
});

describe("leaderboard/client — buildCoachSubmission", () => {
  it("mappa ogni campo di ArchivedCoachCareer sui parametri della RPC (pista coach)", () => {
    const payload = buildCoachSubmission(COACH_ENTRY);

    expect(payload).toEqual({
      p_track: "coach",
      p_peak_rating: 72,
      p_trophy_count: 2,
      p_award_count: 1,
      p_final_savings_eur: 3_000_000,
      p_last_name: "Bianchi",
      p_nationality: "Italy",
      p_role_label: "Allenatore",
      p_career_title: "Stratega",
      p_archetype_id: "leader",
      p_app_version: expect.any(String),
      p_client_entry_id: "bianchi-456",
      p_trophy_breakdown: [{ competition: "Champions League", count: 1, isNational: false }],
      p_award_breakdown: [{ type: "manager-of-the-year", count: 1 }],
    });
  });

  it("normalizza archetypeId assente a null", () => {
    const payload = buildCoachSubmission({ ...COACH_ENTRY, archetypeId: undefined });
    expect(payload.p_archetype_id).toBeNull();
  });

  it("normalizza trophyBreakdown/awardBreakdown assenti ad array vuoti (voci d'archivio precedenti a questo campo)", () => {
    const payload = buildCoachSubmission({
      ...COACH_ENTRY,
      trophyBreakdown: undefined,
      awardBreakdown: undefined,
    });
    expect(payload.p_trophy_breakdown).toEqual([]);
    expect(payload.p_award_breakdown).toEqual([]);
  });
});

describe("leaderboard/client — rete (env stubbate, modulo reimportato)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("isLeaderboardConfigured è false senza le env vars", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
    const mod = await import("./client");
    expect(mod.isLeaderboardConfigured()).toBe(false);
  });

  describe("con env configurate", () => {
    beforeEach(() => {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://test.supabase.co");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
    });

    it("isLeaderboardConfigured è true", async () => {
      const mod = await import("./client");
      expect(mod.isLeaderboardConfigured()).toBe(true);
    });

    const OUTCOME = { careerScore: 940, bestScore: 1200, isRecord: false, position: 4 };

    function stubFetch(response: object) {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "", ...response });
      vi.stubGlobal("fetch", fetchMock);
      return fetchMock;
    }

    it("publishCareer chiama la RPC con chiave, dispositivo e nickname ripulito", async () => {
      const fetchMock = stubFetch({ json: async () => OUTCOME });
      const mod = await import("./client");
      const result = await mod.publishCareer(buildPlayerSubmission(PLAYER_ENTRY), "  Nick  ", "device-abc");

      expect(result).toEqual({ ok: true, value: OUTCOME });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("https://test.supabase.co/rest/v1/rpc/myroad_publish_career");
      expect(init.headers.apikey).toBe("test-anon-key");
      expect(JSON.parse(init.body)).toEqual({
        ...buildPlayerSubmission(PLAYER_ENTRY),
        p_nickname: "Nick",
        p_device_id: "device-abc",
      });
    });

    it.each([
      [409, "NICKNAME_TAKEN", "nickname-taken"],
      [400, "NICKNAME_REQUIRED", "nickname-required"],
      [400, "CODE_INVALID", "code-invalid"],
      [400, "altro", "http-400"],
      [429, "RATE_LIMITED", "http-429"],
    ])("traduce la risposta %i %s in %s", async (status, message, error) => {
      stubFetch({ ok: false, status, text: async () => JSON.stringify({ message }) });
      const mod = await import("./client");
      await expect(mod.redeemProfileCode("CODE", "Nick", "device-abc")).resolves.toEqual({ ok: false, error });
    });

    it("saveProfileNickname ritorna ok:false su errore di rete, senza lanciare", async () => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
      const mod = await import("./client");
      await expect(mod.saveProfileNickname("Nick", "device-abc")).resolves.toEqual({ ok: false, error: "network" });
    });

    it("requestProfileCode chiama la funzione di invio con l'email ripulita", async () => {
      const fetchMock = stubFetch({});
      const mod = await import("./client");
      await expect(mod.requestProfileCode(" gioco@example.test ", "device-abc")).resolves.toEqual({
        ok: true,
        value: true,
      });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe("https://test.supabase.co/functions/v1/myroad-send-code");
      expect(JSON.parse(init.body)).toEqual({ email: "gioco@example.test", deviceId: "device-abc" });
    });

    it("requestProfileCode riporta il motivo del rifiuto", async () => {
      stubFetch({ ok: false, status: 429, json: async () => ({ status: "wait" }) });
      const mod = await import("./client");
      await expect(mod.requestProfileCode("gioco@example.test", "device-abc")).resolves.toEqual({
        ok: false,
        error: "wait",
      });
    });

    it("fetchMyRanking ritorna null se il profilo non ha punteggi", async () => {
      stubFetch({ json: async () => [] });
      const mod = await import("./client");
      await expect(mod.fetchMyRanking("player", "device-abc")).resolves.toEqual({ ok: true, value: null });
    });

    it("fetchLeaderboard costruisce la query string corretta per pista", async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
      vi.stubGlobal("fetch", fetchMock);

      const mod = await import("./client");
      await mod.fetchLeaderboard("coach", 10);

      const [url] = fetchMock.mock.calls[0];
      expect(url).toBe(
        "https://test.supabase.co/rest/v1/myroad_career_ranks_public?select=*&track=eq.coach&order=rank_position.asc&limit=10",
      );
    });

    it("fetchLeaderboard punta alla vista pubblica, non alla tabella base", async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [] });
      vi.stubGlobal("fetch", fetchMock);

      const mod = await import("./client");
      await mod.fetchLeaderboard("player");

      const [url] = fetchMock.mock.calls[0] as [string];
      expect(url).toContain("/rest/v1/myroad_career_ranks_public?");
      expect(url).not.toContain("myroad_career_ranks?");
    });

    it("fetchLeaderboard mappa le righe raw in LeaderboardListItem", async () => {
      const row = {
        id: "row-1",
        created_at: "2026-01-01T00:00:00.000Z",
        nickname: "Nick",
        track: "player",
        peak_rating: 88,
        trophy_count: 4,
        award_count: 1,
        final_savings_eur: 5_000_000,
        last_name: "Rossi",
        nationality: "Italy",
        role_label: "ATT",
        career_title: "Leggenda",
        archetype_id: "leader",
        app_version: "0.16.0",
        career_score: 2200,
        rank_position: 1,
        trophy_breakdown: [{ competition: "Serie A", count: 3, isNational: false }],
        award_breakdown: [{ type: "ballon-dor", count: 1 }],
      };
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [row] }));

      const mod = await import("./client");
      const result = await mod.fetchLeaderboard("player");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value[0]).toEqual({
          id: "row-1",
          nickname: "Nick",
          lastName: "Rossi",
          nationality: "Italy",
          roleLabel: "ATT",
          peakRating: 88,
          trophyCount: 4,
          awardCount: 1,
          finalSavingsEur: 5_000_000,
          careerTitle: "Leggenda",
          archetypeId: "leader",
          careerScore: 2200,
          position: 1,
          trophyBreakdown: [{ competition: "Serie A", count: 3, isNational: false }],
          awardBreakdown: [{ type: "ballon-dor", count: 1 }],
        });
      }
    });

    it("fetchLeaderboard ritorna ok:false su risposta non-ok, senza lanciare", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
      const mod = await import("./client");
      const result = await mod.fetchLeaderboard("coach");
      expect(result).toEqual({ ok: false, error: "http-500" });
    });

    it("fetchLeaderboard normalizza trophy_breakdown/award_breakdown assenti ad array vuoti (righe pubblicate prima di questo campo)", async () => {
      const row = {
        id: "row-old",
        created_at: "2026-01-01T00:00:00.000Z",
        nickname: "Vecchio",
        track: "player",
        peak_rating: 80,
        trophy_count: 2,
        award_count: 0,
        final_savings_eur: 1_000_000,
        last_name: "Verdi",
        nationality: "Italy",
        role_label: "DC",
        career_title: "Onesto",
        archetype_id: null,
        app_version: "0.16.0",
        career_score: 1600,
        // trophy_breakdown/award_breakdown assenti: riga pre-esistente al cambio schema.
      };
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [row] }));

      const mod = await import("./client");
      const result = await mod.fetchLeaderboard("player");

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value[0].trophyBreakdown).toEqual([]);
        expect(result.value[0].awardBreakdown).toEqual([]);
      }
    });
  });
});
