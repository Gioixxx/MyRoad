"use client";

import { useId, useState, type FormEvent } from "react";
import { redeemProfileCode, requestProfileCode } from "@/lib/leaderboard/client";
import type { LeaderboardProfile } from "@/lib/leaderboard/types";
import { MdButton } from "./MdButton";

interface ProfileLinkPanelProps {
  /** Nickname del dispositivo, usato solo se non ha ancora un profilo. */
  nickname: string;
  deviceId: string;
  onLinked: (profile: LeaderboardProfile) => void;
}

type Step = "email" | "code";

const GENERIC_ERROR = "Qualcosa non ha funzionato. Controlla la connessione e riprova.";

const ERROR_TEXT: Record<string, string> = {
  invalid: "Controlla l'indirizzo email.",
  wait: "Ti abbiamo appena scritto. Aspetta un minuto prima di chiedere un altro codice.",
  limit: "Troppi codici richiesti oggi. Riprova domani.",
  send_failed: "Non siamo riusciti a spedire l'email. Riprova tra poco.",
  "code-invalid": "Codice non valido. Vale solo quello dell'ultima email ricevuta.",
  "nickname-required": "Questa email non è ancora di un profilo. Scegli un nickname libero, poi riprova.",
  "nickname-taken": "Il nickname scelto è già in uso. Cambialo, poi riprova.",
};

const LABEL_CLASS = "md-label text-sm text-(--color-text-muted)";

/** Collega il dispositivo a un profilo: email, codice ricevuto, conferma. Lo stesso percorso salva un
 * profilo nuovo, aggiunge un dispositivo e recupera un profilo perso. */
export function ProfileLinkPanel({ nickname, deviceId, onLinked }: ProfileLinkPanelProps) {
  const fieldId = useId();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await requestProfileCode(email, deviceId);
    setBusy(false);
    if (!result.ok) {
      setError(ERROR_TEXT[result.error] ?? GENERIC_ERROR);
      return;
    }
    setSentTo(email.trim());
    setStep("code");
  }

  async function handleRedeem(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await redeemProfileCode(code, nickname, deviceId);
    setBusy(false);
    if (!result.ok) {
      setError(ERROR_TEXT[result.error] ?? GENERIC_ERROR);
      return;
    }
    onLinked(result.value);
  }

  function handleStepChange(next: Step) {
    setStep(next);
    setError(null);
  }

  const errorLine = error ? (
    <p className="text-sm text-(--color-error)" role="alert">
      {error}
    </p>
  ) : null;

  if (step === "email") {
    return (
      <form onSubmit={handleSend} className="flex flex-col gap-2.5">
        <label htmlFor={fieldId} className={LABEL_CLASS}>
          Email
        </label>
        <input
          id={fieldId}
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nome@esempio.it"
          className="md-input w-full px-3.5 text-base"
        />
        <p className="text-[13px] text-(--color-text-muted)">
          Ti mandiamo un codice. L&apos;indirizzo serve solo a questo e non viene salvato in chiaro.
        </p>
        {errorLine}
        <div className="flex flex-wrap gap-2">
          <MdButton type="submit" disabled={busy}>
            {busy ? "Invio…" : "Inviami il codice"}
          </MdButton>
          <MdButton variant="outline" onClick={() => handleStepChange("code")}>
            Ho già il codice
          </MdButton>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleRedeem} className="flex flex-col gap-2.5">
      {sentTo ? (
        <p className="text-sm text-(--color-text)" role="status">
          Codice inviato a <strong className="break-all">{sentTo}</strong>. Se non arriva, guarda nello spam.
        </p>
      ) : null}
      <label htmlFor={fieldId} className={LABEL_CLASS}>
        Codice ricevuto per email
      </label>
      <input
        id={fieldId}
        required
        autoComplete="one-time-code"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={20}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="XXXX-XXXX-XXXX"
        className="md-input w-full px-3.5 text-base uppercase"
      />
      <p className="text-[13px] text-(--color-text-muted)">
        Se l&apos;email è già di un tuo profilo, questo dispositivo ne prende il nickname. I punteggi fatti qui
        senza email si uniscono agli altri.
      </p>
      {errorLine}
      <div className="flex flex-wrap gap-2">
        <MdButton type="submit" disabled={busy}>
          {busy ? "Controllo…" : "Collega"}
        </MdButton>
        <MdButton variant="outline" onClick={() => handleStepChange("email")}>
          Chiedi un altro codice
        </MdButton>
      </div>
    </form>
  );
}
