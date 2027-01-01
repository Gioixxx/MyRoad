"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isLeaderboardConfigured } from "@/lib/leaderboard/client";
import type { LeaderboardProfile } from "@/lib/leaderboard/types";
import { VersionBadge } from "@/components/VersionBadge";
import { cn } from "@/lib/utils";
import { MdButton } from "./MdButton";
import { NicknameField, type NicknameState } from "./NicknameField";
import { ProfileLinkPanel } from "./ProfileLinkPanel";

interface SettingsPanelProps {
  volume: number;
  muted: boolean;
  onVolumeChange: (volume: number) => void;
  onMutedChange: (muted: boolean) => void;
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  /** Identità anonima del dispositivo. */
  deviceId: string;
  /** true se il profilo ha già un'email collegata. */
  emailLinked: boolean;
  onProfile: (profile: LeaderboardProfile) => void;
  onBack: () => void;
}

export function SettingsPanel({
  volume,
  muted,
  onVolumeChange,
  onMutedChange,
  nickname,
  onNicknameChange,
  deviceId,
  emailLinked,
  onProfile,
  onBack,
}: SettingsPanelProps) {
  const [nicknameState, setNicknameState] = useState<NicknameState>("idle");
  const [linking, setLinking] = useState(false);
  const [justLinked, setJustLinked] = useState(false);

  function handleLinked(profile: LeaderboardProfile) {
    setLinking(false);
    setJustLinked(true);
    setNicknameState("idle");
    onProfile(profile);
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
          <NicknameField
            id="leaderboard-nickname"
            label="Nickname"
            placeholder="Es. Fenomeno99"
            nickname={nickname}
            onNicknameChange={onNicknameChange}
            deviceId={deviceId}
            state={nicknameState}
            onStateChange={setNicknameState}
            onProfile={onProfile}
          />
        </section>
      ) : null}

      {isLeaderboardConfigured() ? (
        <section aria-labelledby="settings-profile" className="md-panel flex flex-col gap-3 p-4 sm:p-6">
          <div>
            <p className="md-label text-sm text-(--color-text-muted)">Profilo</p>
            <h2 id="settings-profile" className="md-heading text-2xl text-(--color-text)">
              I tuoi dispositivi
            </h2>
            <p className="mt-1 text-sm text-(--color-text-muted)">
              {emailLinked
                ? "Il profilo è al sicuro. Su un altro dispositivo apri le Impostazioni e inserisci la stessa email: ti arriverà il codice."
                : "Collega un'email per usare lo stesso nickname su più dispositivi e non perderlo."}
            </p>
          </div>
          {justLinked ? (
            <p className="text-sm text-(--color-success)" role="status">
              Dispositivo collegato al profilo {nickname}.
            </p>
          ) : null}
          {linking ? (
            <ProfileLinkPanel nickname={nickname} deviceId={deviceId} onLinked={handleLinked} />
          ) : (
            <MdButton
              variant={emailLinked ? "outline" : undefined}
              onClick={() => {
                setLinking(true);
                setJustLinked(false);
              }}
              className="self-start"
            >
              {emailLinked ? "Cambia email o profilo" : "Collega con l'email"}
            </MdButton>
          )}
        </section>
      ) : null}

      <MdButton variant="outline" onClick={onBack} className="self-start">
        Torna al menu
      </MdButton>

      <VersionBadge variant="inline" className="lg:hidden" />
    </div>
  );
}
