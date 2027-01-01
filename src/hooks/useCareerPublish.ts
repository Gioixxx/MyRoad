"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isLeaderboardConfigured, type CareerSubmission } from "@/lib/leaderboard/client";
import { enqueueCareer, flushPublishQueue, loadPublishQueue } from "@/lib/leaderboard/publish-queue";
import { isValidNickname } from "@/lib/leaderboard/settings";
import type { PublishStatus } from "@/lib/leaderboard/types";

const IDLE: PublishStatus = { kind: "idle" };

export interface UseCareerPublish {
  publishStatus: PublishStatus;
  publish: (submission: CareerSubmission) => void;
  /** Riprova le carriere in coda, per esempio dopo aver corretto il nickname. */
  retry: (nickname: string) => void;
  reset: () => void;
}

/** Pubblicazione in classifica con coda locale, condivisa da calciatore e allenatore. */
export function useCareerPublish(nickname: string, deviceId: string): UseCareerPublish {
  const [publishStatus, setPublishStatus] = useState<PublishStatus>(IDLE);
  const currentEntryRef = useRef<string | null>(null);
  const startupFlushRef = useRef(false);

  const flush = useCallback(
    (name: string) => {
      if (!isLeaderboardConfigured() || !deviceId || loadPublishQueue().length === 0) return;

      const entryId = currentEntryRef.current;
      if (!isValidNickname(name)) {
        if (entryId) setPublishStatus({ kind: "nickname-missing" });
        return;
      }

      if (entryId) setPublishStatus({ kind: "loading" });
      flushPublishQueue(name, deviceId).then((results) => {
        const status = entryId ? results.get(entryId) : undefined;
        if (status && currentEntryRef.current === entryId) setPublishStatus(status);
      });
    },
    [deviceId],
  );

  // Carriere rimaste in coda da una sessione precedente: un tentativo solo, appena letto il
  // dispositivo. Non a ogni cambio di nickname, che arriva lettera per lettera.
  useEffect(() => {
    if (!deviceId || startupFlushRef.current) return;
    startupFlushRef.current = true;
    flush(nickname);
  }, [deviceId, nickname, flush]);

  const publish = useCallback(
    (submission: CareerSubmission) => {
      if (!isLeaderboardConfigured()) return;
      enqueueCareer(submission);
      currentEntryRef.current = submission.p_client_entry_id;
      flush(nickname);
    },
    [flush, nickname],
  );

  const reset = useCallback(() => {
    currentEntryRef.current = null;
    setPublishStatus(IDLE);
  }, []);

  return { publishStatus, publish, retry: flush, reset };
}
