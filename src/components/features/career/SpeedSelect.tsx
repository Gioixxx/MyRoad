"use client";

import { useState } from "react";
import type { GameSpeed } from "@/types/career";
import { cn } from "@/lib/utils";
import { MdButton } from "./MdButton";

interface SpeedSelectProps {
  onSelect: (speed: GameSpeed) => void;
}

const SPEED_ORDER: GameSpeed[] = ["intense", "normal", "express"];

export const SPEED_LABELS: Record<GameSpeed, string> = {
  intense: "Intensa",
  normal: "Normale",
  express: "Rapida",
};

/** Stagioni giocate tra una decisione e l'altra, per il numero grande della card. */
const SPEED_SEASONS: Record<GameSpeed, number> = {
  intense: 1,
  normal: 2,
  express: 3,
};

const SPEED_DESCRIPTIONS: Record<GameSpeed, string> = {
  intense:
    "Una decisione ogni stagione: il ritmo più serrato, per vivere ogni singolo bivio della carriera.",
  normal: "Una decisione ogni 2 stagioni: un'esperienza bilanciata tra ritmo e profondità.",
  express: "Una decisione ogni 3 stagioni: scorri veloce verso i momenti che contano davvero.",
};

export function SpeedSelect({ onSelect }: SpeedSelectProps) {
  const [speed, setSpeed] = useState<GameSpeed>("normal");

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div role="radiogroup" aria-label="Ritmo di carriera" className="grid gap-2 sm:grid-cols-3">
        {SPEED_ORDER.map((option) => {
          const selected = option === speed;
          const seasons = SPEED_SEASONS[option];
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setSpeed(option)}
              className={cn(
                "flex flex-col gap-2 border-t-4 p-4 text-left transition-[background-color,transform] duration-150 sm:p-5",
                "focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none",
                selected
                  ? "md-fill border-(--color-text)/25 shadow-lg"
                  : "border-(--club-primary) bg-(--color-surface-raised) text-(--color-text) hover:-translate-y-0.5",
              )}
            >
              <span className="flex items-baseline justify-between gap-3">
                <span className="md-heading text-3xl leading-none">{SPEED_LABELS[option]}</span>
                <span className="flex items-baseline gap-1.5">
                  <span className="md-heading text-5xl leading-none">{seasons}</span>
                  <span className={cn("md-label text-xs", !selected && "text-(--color-text-muted)")}>
                    {seasons === 1 ? "stagione" : "stagioni"}
                  </span>
                </span>
              </span>
              <span className={cn("text-sm leading-snug", !selected && "text-(--color-text-muted)")}>
                {SPEED_DESCRIPTIONS[option]}
              </span>
            </button>
          );
        })}
      </div>

      <MdButton onClick={() => onSelect(speed)} className="w-full sm:w-auto sm:self-start">
        Inizia la carriera
      </MdButton>
    </div>
  );
}
