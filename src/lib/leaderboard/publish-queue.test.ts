import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CareerSubmission } from "./client";
import { enqueueCareer, flushPublishQueue, loadPublishQueue } from "./publish-queue";

const { publishCareer } = vi.hoisted(() => ({ publishCareer: vi.fn() }));
vi.mock("./client", () => ({ publishCareer }));

const OUTCOME = { careerScore: 900, bestScore: 900, isRecord: true, position: 1 };

function submission(id: string): CareerSubmission {
  return {
    p_track: "player",
    p_peak_rating: 85,
    p_trophy_count: 2,
    p_award_count: 0,
    p_final_savings_eur: 4_000_000,
    p_last_name: "Rossi",
    p_nationality: "Italy",
    p_role_label: "ATT",
    p_career_title: "Campione",
    p_archetype_id: null,
    p_app_version: "0.0.0",
    p_client_entry_id: id,
    p_trophy_breakdown: [],
    p_award_breakdown: [],
  };
}

const queuedIds = () => loadPublishQueue().map((item) => item.p_client_entry_id);

describe("publish-queue", () => {
  beforeEach(() => {
    window.localStorage.clear();
    publishCareer.mockReset();
  });

  it("dovrebbe svuotare la coda se l'invio riesce", async () => {
    publishCareer.mockResolvedValue({ ok: true, value: OUTCOME });
    enqueueCareer(submission("a"));

    const results = await flushPublishQueue("Nick", "device");

    expect(results.get("a")).toEqual({ kind: "done", outcome: OUTCOME });
    expect(queuedIds()).toEqual([]);
  });

  it.each([
    ["network", "queued"],
    ["http-429", "queued"],
    ["nickname-taken", "nickname-taken"],
  ])("dovrebbe tenere la carriera in coda se l'errore è %s", async (error, kind) => {
    publishCareer.mockResolvedValue({ ok: false, error });
    enqueueCareer(submission("a"));

    const results = await flushPublishQueue("Nick", "device");

    expect(results.get("a")).toEqual({ kind });
    expect(queuedIds()).toEqual(["a"]);
  });

  it("dovrebbe scartare solo la carriera che il database rifiuta", async () => {
    publishCareer.mockResolvedValueOnce({ ok: false, error: "http-400" });
    publishCareer.mockResolvedValueOnce({ ok: false, error: "network" });
    enqueueCareer(submission("rotta"));
    enqueueCareer(submission("buona"));

    const results = await flushPublishQueue("Nick", "device");

    expect(results.get("rotta")).toEqual({ kind: "rejected" });
    expect(queuedIds()).toEqual(["buona"]);
  });

  it("dovrebbe inviare ogni carriera una volta sola se due invii partono insieme", async () => {
    publishCareer.mockResolvedValue({ ok: true, value: OUTCOME });
    enqueueCareer(submission("a"));

    await Promise.all([flushPublishQueue("Nick", "device"), flushPublishQueue("Nick", "device")]);

    expect(publishCareer).toHaveBeenCalledTimes(1);
  });

  it("dovrebbe tenere solo le ultime 20 carriere", () => {
    for (let i = 0; i < 25; i++) enqueueCareer(submission(String(i)));
    expect(queuedIds()).toHaveLength(20);
    expect(queuedIds()[0]).toBe("5");
  });

  it("dovrebbe ignorare una coda illeggibile", () => {
    window.localStorage.setItem("carriera:publish-queue", "{rotto");
    expect(loadPublishQueue()).toEqual([]);
  });
});
