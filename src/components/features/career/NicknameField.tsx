"use client";

import { useRef, useState } from "react";
import { saveProfileNickname } from "@/lib/leaderboard/client";
import { isValidNickname } from "@/lib/leaderboard/settings";
import type { LeaderboardProfile } from "@/lib/leaderboard/types";
import { ProfileLinkPanel } from "./ProfileLinkPanel";

export type NicknameState = "idle" | "checking" | "saved" | "taken" | "unknown";

interface NicknameFieldProps {
  id: string;
  label: string;
  placeholder: string;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  deviceId: string;
  state: NicknameState;
  onStateChange: (state: NicknameState) => void;
  /** Nickname riservato o dispositivo collegato: `profile` è la versione del server. */
  onProfile: (profile: LeaderboardProfile) => void;
  /** Errore del form che contiene il campo. */
  error?: string;
}

/** Campo nickname della classifica: uscendo dal campo il nome viene riservato. Se è già in uso offre
 * di collegare il dispositivo, perché spesso è lo stesso giocatore su un altro dispositivo. */
export function NicknameField({
  id,
  label,
  placeholder,
  nickname,
  onNicknameChange,
  deviceId,
  state,
  onStateChange,
  onProfile,
  error,
}: NicknameFieldProps) {
  const [linking, setLinking] = useState(false);
  const latestRef = useRef(nickname);
  const formatError =
    nickname.length > 0 && !isValidNickname(nickname) ? "2-20 caratteri, solo lettere/numeri/spazi/. _ -" : undefined;
  const shownError = error ?? formatError;

  function handleBlur() {
    if (!isValidNickname(nickname) || !deviceId) return;
    latestRef.current = nickname;
    onStateChange("checking");
    saveProfileNickname(nickname, deviceId).then((result) => {
      // Nel frattempo si è ripreso a scrivere: la risposta riguarda un nome vecchio.
      if (latestRef.current !== nickname) return;
      if (result.ok) {
        onStateChange("saved");
        onProfile(result.value);
      } else {
        onStateChange(result.error === "nickname-taken" ? "taken" : "unknown");
      }
    });
  }

  function handleLinked(profile: LeaderboardProfile) {
    setLinking(false);
    onStateChange("saved");
    onProfile(profile);
  }

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="md-label text-sm text-(--color-text-muted)">
        {label}
      </label>
      <input
        id={id}
        value={nickname}
        onChange={(e) => {
          latestRef.current = e.target.value;
          onNicknameChange(e.target.value);
          onStateChange("idle");
          setLinking(false);
        }}
        onBlur={handleBlur}
        maxLength={20}
        placeholder={placeholder}
        className="md-input w-full px-3.5 text-base"
      />
      {shownError ? (
        <p className="text-xs font-medium text-(--color-error)" role="alert">
          {shownError}
        </p>
      ) : null}
      {!shownError && state === "checking" ? (
        <p className="text-xs text-(--color-text-muted)">Controllo disponibilità…</p>
      ) : null}
      {!shownError && state === "saved" ? (
        <p className="text-xs text-(--color-success)">Nickname riservato a te.</p>
      ) : null}
      {state === "taken" ? (
        <div className="flex flex-col gap-2">
          {!shownError ? <p className="text-xs text-(--color-error)">Nickname già in uso.</p> : null}
          {linking ? (
            <div className="border-l-4 border-(--color-accent) pl-3">
              {/* Il nome digitato è di un altro profilo: non va proposto per crearne uno nuovo. */}
              <ProfileLinkPanel nickname="" deviceId={deviceId} onLinked={handleLinked} />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLinking(true)}
              className="min-h-10 self-start text-left text-sm text-(--color-accent) underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none"
            >
              È il tuo? Collega questo dispositivo
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
