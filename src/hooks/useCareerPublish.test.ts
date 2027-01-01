import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CareerSubmission } from "@/lib/leaderboard/client";
import { enqueueCareer, loadPublishQueue } from "@/lib/leaderboard/publish-queue";
import { useCareerPublish } from "./useCareerPublish";

const { publishCareer } = vi.hoisted(() => ({ publishCareer: vi.fn() }));
vi.mock("@/lib/leaderboard/client", () => ({ publishCareer, isLeaderboardConfigured: () => true }));

const OUTCOME = { careerScore: 900, bestScore: 900, isRecord: true, position: 1 };
const SUBMISSION = { p_client_entry_id: "a", p_track: "player" } as CareerSubmission;

describe("useCareerPublish", () => {
  beforeEach(() => {
    window.localStorage.clear();
    publishCareer.mockReset();
    publishCareer.mockResolvedValue({ ok: true, value: OUTCOME });
  });

  it("dovrebbe riportare l'esito della carriera pubblicata", async () => {
    const { result } = renderHook(() => useCareerPublish("Nick", "device"));
    act(() => result.current.publish(SUBMISSION));
    await waitFor(() => expect(result.current.publishStatus).toEqual({ kind: "done", outcome: OUTCOME }));
  });

  it("dovrebbe inviare all'avvio le carriere rimaste in coda, senza mostrare un esito", async () => {
    enqueueCareer(SUBMISSION);
    const { result } = renderHook(() => useCareerPublish("Nick", "device"));
    await waitFor(() => expect(loadPublishQueue()).toEqual([]));
    expect(result.current.publishStatus).toEqual({ kind: "idle" });
  });

  it("dovrebbe conservare la carriera senza nickname e pubblicarla appena c'è", async () => {
    const { result } = renderHook(() => useCareerPublish("", "device"));
    act(() => result.current.publish(SUBMISSION));
    expect(result.current.publishStatus).toEqual({ kind: "nickname-missing" });
    expect(publishCareer).not.toHaveBeenCalled();

    act(() => result.current.retry("Nick"));
    await waitFor(() => expect(result.current.publishStatus.kind).toBe("done"));
  });
});
