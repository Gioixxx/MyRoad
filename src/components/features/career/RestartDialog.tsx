import { useEffect, useId, useRef } from "react";
import { MdButton } from "./MdButton";

interface RestartDialogProps {
  onConfirm: () => void;
  onCancel: () => void;
}

/** Conferma prima di "Ricomincia": la carriera in corso va persa e non si recupera. */
export function RestartDialog({ onConfirm, onCancel }: RestartDialogProps) {
  const titleId = useId();
  const detailId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => previouslyFocused?.focus?.();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== "Tab") return;
      // Solo due bottoni: Tab e Maiusc+Tab si limitano ad alternarli, il focus non esce.
      event.preventDefault();
      const next = document.activeElement === cancelRef.current ? confirmRef : cancelRef;
      next.current?.focus();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={detailId}
    >
      <div className="md-panel flex w-full max-w-md flex-col gap-4 p-6">
        <h2 id={titleId} className="md-heading text-3xl leading-none text-(--color-text)">
          Ricominciare da capo?
        </h2>
        <p id={detailId} className="text-base text-(--color-text-muted)">
          La carriera in corso andrà persa e non finirà tra le tue carriere. Per uscire senza
          perderla usa “Menu”.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <MdButton ref={cancelRef} onClick={onCancel}>
            Continua a giocare
          </MdButton>
          <MdButton ref={confirmRef} variant="outline" onClick={onConfirm} className="min-h-14">
            Ricomincia
          </MdButton>
        </div>
      </div>
    </div>
  );
}
