"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { checkNicknameAvailable, isLeaderboardConfigured } from "@/lib/leaderboard/client";
import { isValidNickname } from "@/lib/leaderboard/settings";
import { VersionBadge } from "@/components/VersionBadge";
import { cn } from "@/lib/utils";
import { MdButton } from "./MdButton";

interface SettingsPanelProps {
  volume: number;
  muted: boolean;
  onVolumeChange: (volume: number) => void;
  onMutedChange: (muted: boolean) => void;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  /** Identità anonima per-dispositivo, per il controllo di disponibilità del nickname. */
  deviceId: string;
  onBack: () => void;
}

type NicknameAvailability = "idle" | "checking" | "available" | "taken" | "unknown";

export function SettingsPanel({
  volume,
  muted,
  onVolumeChange,
  onMutedChange,
  nickname,
  onNicknameChange,
  deviceId,
  onBack,
}: SettingsPanelProps) {
  const [nicknameAvailability, setNicknameAvailability] = useState<NicknameAvailability>("idle");
  const nicknameError =
    nickname.length > 0 && !isValidNickname(nickname)
      ? "2-20 caratteri, solo lettere/numeri/spazi/. _ -"
      : undefined;

  function handleNicknameBlur() {
    if (!isValidNickname(nickname)) return;
    setNicknameAvailability("checking");
    checkNicknameAvailable(nickname, deviceId).then((result) => {
      if (!result.ok) {
        setNicknameAvailability("unknown");
      } else {
        setNicknameAvailability(result.value ? "available" : "taken");
      }
    });
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <section aria-labelledby="settings-audio" className="md-panel flex flex-col gap-4 p-4 sm:p-6">
        <div>
          <p className="md-label text-sm text-(--color-text-muted)">Audio</p>
          <h2 id="settings-audio" className="md-heading text-2xl text-(--color-text)">
            Musica di sottofondo
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onMutedChange(!muted)}
            aria-label={muted ? "Riattiva l'audio" : "Disattiva l'audio"}
            aria-pressed={muted}
            className={cn(
              "flex size-11 shrink-0 items-center justify-center bg-(--color-text)/6 text-(--color-text-muted) transition-colors duration-150",
              "hover:text-(--color-accent) focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none",
            )}
          >
            {muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(volume * 100)}
            disabled={muted}
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            aria-label="Volume musica di sottofondo"
            className="h-2 flex-1 cursor-pointer appearance-none bg-(--color-text)/15 accent-(--color-accent) disabled:cursor-not-allowed disabled:opacity-40"
          />

          <span className="md-heading w-14 shrink-0 text-right text-2xl tabular-nums text-(--color-text)">
            {muted ? "Off" : `${Math.round(volume * 100)}%`}
          </span>
        </div>
      </section>

      {isLeaderboardConfigured() ? (
        <section aria-labelledby="settings-nickname" className="md-panel flex flex-col gap-3 p-4 sm:p-6">
          <div>
            <p className="md-label text-sm text-(--color-text-muted)">Classifica</p>
            <h2 id="settings-nickname" className="md-heading text-2xl text-(--color-text)">
              Nickname
            </h2>
            <p className="mt-1 text-sm text-(--color-text-muted)">
              Usato per pubblicare i tuoi punteggi nella classifica globale.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="leaderboard-nickname" className="md-label text-sm text-(--color-text-muted)">
              Nickname
            </label>
            <input
              id="leaderboard-nickname"
              value={nickname}
              onChange={(e) => {
                onNicknameChange(e.target.value);
                setNicknameAvailability("idle");
              }}
              onBlur={handleNicknameBlur}
              maxLength={20}
              placeholder="Es. Fenomeno99"
              className="md-input w-full px-3.5 text-base"
            />
            {nicknameError ? (
              <p className="text-xs font-medium text-(--color-error)" role="alert">
                {nicknameError}
              </p>
            ) : null}
            {!nicknameError && nicknameAvailability === "checking" ? (
              <p className="text-xs text-(--color-text-muted)">Controllo disponibilità…</p>
            ) : null}
            {!nicknameError && nicknameAvailability === "taken" ? (
              <p className="text-xs text-(--color-error)">Nickname già in uso da un altro giocatore.</p>
            ) : null}
            {!nicknameError && nicknameAvailability === "available" ? (
              <p className="text-xs text-(--color-success)">Nickname disponibile.</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <MdButton variant="outline" onClick={onBack} className="self-start">
        Torna al menu
      </MdButton>

      <VersionBadge variant="inline" className="lg:hidden" />
    </div>
  );
}
