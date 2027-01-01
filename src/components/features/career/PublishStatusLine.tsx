import type { PublishOutcome, PublishStatus } from "@/lib/leaderboard/types";
import { cn } from "@/lib/utils";

interface PublishStatusLineProps {
  status: PublishStatus;
}

const SCORE_FORMATTER = new Intl.NumberFormat("it-IT");

function describeOutcome({ careerScore, bestScore, isRecord, position }: PublishOutcome): string {
  const score = SCORE_FORMATTER.format(careerScore);
  return isRecord
    ? `${score} punti: è il tuo record, sei al n. ${position} in classifica ✓`
    : `${score} punti. Il tuo record resta ${SCORE_FORMATTER.format(bestScore)}, al n. ${position} in classifica.`;
}

function describeStatus(status: PublishStatus): string | null {
  switch (status.kind) {
    case "idle":
      return null;
    case "loading":
      return "Pubblico il tuo punteggio in classifica…";
    case "done":
      return describeOutcome(status.outcome);
    case "queued":
      return "Classifica non raggiungibile: il punteggio è salvato e lo invieremo al prossimo avvio.";
    case "nickname-missing":
      return "Punteggio salvato. Scegli un nickname nelle Impostazioni per pubblicarlo.";
    case "nickname-taken":
      return "Punteggio salvato, ma il nickname è già in uso. Cambialo nelle Impostazioni o collega il tuo profilo.";
    case "rejected":
      return "La classifica non ha accettato questo punteggio.";
  }
}

/** Esito della pubblicazione in fondo al riepilogo di fine carriera. */
export function PublishStatusLine({ status }: PublishStatusLineProps) {
  const text = describeStatus(status);
  if (!text) return null;

  const isError = status.kind === "nickname-taken" || status.kind === "rejected";
  const isRecord = status.kind === "done" && status.outcome.isRecord;
  return (
    <p
      role="status"
      className={cn(
        "text-sm sm:ml-auto",
        isError ? "text-(--color-error)" : isRecord ? "text-(--color-success)" : "text-(--color-text-muted)",
      )}
    >
      {text}
    </p>
  );
}
