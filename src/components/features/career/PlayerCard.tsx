"use client";

import { useEffect, useRef, useState } from "react";
import {
  Award as AwardIcon,
  ChevronDown,
  HeartCrack,
  Target,
  Trophy as TrophyIcon,
} from "lucide-react";
import type { Player, AttributeKey } from "@/types/career";
import { countries } from "@/data/countries";
import { useCountUp } from "@/hooks/useMotion";
import { ARCHETYPE_LABELS, deriveArchetype } from "@/lib/career/traits";
import { SHADOW_RUMOR_THRESHOLD } from "@/lib/career/shadow";
import { ATTRIBUTE_LABELS } from "@/lib/career/attributes";
import { PLAY_STYLE_LABELS } from "@/lib/career/playstyles";
import { POSITION_LABELS } from "@/lib/career/position-labels";
import { tacticalFit, TACTICAL_FIT_LABELS } from "@/lib/career/tactics";
import { prospectStatusLine } from "@/lib/career/decisions";
import { RELATION_LABELS, formatAffinity } from "@/lib/career/relations";
import { clubKit } from "@/lib/career/kits";
import { cn } from "@/lib/utils";
import { AttributesPanel } from "./AttributesPanel";
import { ClubCrest } from "./ClubCrest";
import { Jersey } from "./Jersey";
import { OvrBadge } from "./OvrBadge";
import { PopularityMeter } from "./PopularityMeter";

interface PlayerCardProps {
  player: Player;
  /** Compact layout for mobile playing shell */
  compact?: boolean;
  /** Label dei record appena battuti (flash UI). */
  flashRecords?: string[];
  onTrainingFocus?: (key: AttributeKey | null) => void;
}

const VALUE_FORMATTER = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Il cognome (max 15 lettere) sta tra maglia e OVR: i più lunghi si rimpiccioliscono, non si tagliano. */
function lastNameSizeClass(lastName: string, compact: boolean): string {
  if (lastName.length > 12) return "text-lg";
  if (lastName.length > 9) return "text-xl";
  return compact ? "text-3xl lg:text-2xl xl:text-3xl" : "text-3xl";
}

export function PlayerCard({
  player,
  compact = false,
  flashRecords,
  onTrainingFocus,
}: PlayerCardProps) {
  const country = countries.find((c) => c.name === player.nationality);
  const trophyCount = player.trophies.length;
  const awardCount = player.awards.length;

  const isGoalkeeper = player.position === "GK";
  const archetype = deriveArchetype(player.traits, player.shadow);
  // `cyclesPlayed` (cicli di carriera, non stagioni/stint) invece di `clubHistory.length`: dal
  // wiring "Due classifiche" una stint è per stagione, non per ciclo — vedi piano, criticità 1.
  const showArchetypeChip = (player.cyclesPlayed ?? 0) >= 4 && archetype.primary !== null;
  const showRumorsChip = player.shadow >= SHADOW_RUMOR_THRESHOLD;
  const clubFit = player.club ? tacticalFit(player, player.club) : null;
  const prospectLine = compact ? null : prospectStatusLine(player);
  const displayOvr = useCountUp(player.ovr, 800);
  const displayApps = useCountUp(player.career.apps, 800);
  const displayGoals = useCountUp(player.career.goals, 800);
  const displayAssists = useCountUp(player.career.assists, 800);
  const displayGoalsAgainst = useCountUp(player.career.goalsAgainst ?? 0, 800);
  const displayCleanSheets = useCountUp(player.career.cleanSheets ?? 0, 800);

  const prevCounts = useRef({ trophies: trophyCount, awards: awardCount });
  const [flashTrophies, setFlashTrophies] = useState(false);
  const [flashAwards, setFlashAwards] = useState(false);
  const recordsFlashKey = flashRecords?.join("|") ?? "";
  // Su mobile il cartellino apre di default solo gli essenziali (nome/club/età/OVR/obiettivo);
  // il resto (valore, attributi, record, trofei) sta dietro questo toggle. A `lg:` (layout
  // desktop a 3 colonne) resta sempre espanso, il toggle stesso è nascosto — vedi wrapper sotto.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const showDetails = !compact || detailsOpen;

  useEffect(() => {
    const prev = prevCounts.current;
    let trophyTimer: ReturnType<typeof setTimeout> | undefined;
    let awardTimer: ReturnType<typeof setTimeout> | undefined;

    if (trophyCount > prev.trophies) {
      setFlashTrophies(true);
      trophyTimer = setTimeout(() => setFlashTrophies(false), 1200);
    }
    if (awardCount > prev.awards) {
      setFlashAwards(true);
      awardTimer = setTimeout(() => setFlashAwards(false), 1200);
    }
    prevCounts.current = { trophies: trophyCount, awards: awardCount };

    return () => {
      if (trophyTimer) clearTimeout(trophyTimer);
      if (awardTimer) clearTimeout(awardTimer);
    };
  }, [trophyCount, awardCount]);

  return (
    <div
      className={cn(
        "md-panel relative isolate flex flex-col overflow-hidden",
        compact ? "gap-2.5 p-3 sm:p-4 lg:gap-4 lg:p-5" : "gap-4 p-5"
      )}
    >
      <span
        aria-hidden="true"
        className="md-heading md-watermark pointer-events-none absolute -top-6 -right-3 -z-10 text-[11rem] leading-none select-none"
      >
        {player.number}
      </span>
      <div className="flex items-center gap-3 sm:gap-4">
        <Jersey
          kit={clubKit(player.club?.id)}
          number={player.number}
          lastName={player.lastName}
          country={country}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-(--color-surface) px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-(--color-text-muted) uppercase">
              {POSITION_LABELS[player.position]}
            </span>
            {player.injury ? (
              <span
                className="inline-flex items-center gap-1 rounded bg-(--color-error)/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-(--color-error) uppercase"
                title={`${player.injury.label} — fuori per ${
                  player.injury.turnsRemaining
                } ${player.injury.turnsRemaining === 1 ? "stagione" : "stagioni"}`}
              >
                <HeartCrack size={10} aria-hidden="true" />
                Infortunato
              </span>
            ) : null}
            {showArchetypeChip ? (
              <span className="rounded bg-(--color-accent)/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-(--color-accent) uppercase">
                Stile: {ARCHETYPE_LABELS[archetype.primary!]}
              </span>
            ) : null}
            {showRumorsChip ? (
              <span
                className="rounded bg-(--color-warning)/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-(--color-warning) uppercase"
                title="Girano voci poco lusinghiere sul tuo conto"
              >
                Rumors
              </span>
            ) : null}
            {player.trainingFocus ? (
              <span
                className="rounded bg-(--color-accent)/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-(--color-accent) uppercase"
                title="Attributo su cui ti stai concentrando in allenamento"
              >
                Focus: {ATTRIBUTE_LABELS[player.trainingFocus]}
              </span>
            ) : null}
            {player.playStyles.length > 0 ? (
              <span
                className="rounded bg-(--color-ovr-gold)/15 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-(--color-accent) uppercase"
                title={player.playStyles
                  .map((id) => PLAY_STYLE_LABELS[id])
                  .join(", ")}
              >
                {player.playStyles.length === 1
                  ? PLAY_STYLE_LABELS[player.playStyles[0]]
                  : `${player.playStyles.length} stili di gioco`}
              </span>
            ) : null}
            {clubFit && clubFit !== "neutro" ? (
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap uppercase",
                  clubFit === "ottimo"
                    ? "bg-(--color-success)/15 text-(--color-success)"
                    : "bg-(--color-error)/15 text-(--color-error)"
                )}
                title="Compatibilità tra il tuo stile e il sistema di gioco del club"
              >
                Fit tattico: {TACTICAL_FIT_LABELS[clubFit]}
              </span>
            ) : null}
            {player.relations.map((rel) => (
              <span
                key={rel.id}
                className={cn(
                  "rounded bg-(--color-surface) px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap text-(--color-text-muted) uppercase",
                  compact && "hidden sm:inline-flex"
                )}
                title={`${rel.name} · affinità ${formatAffinity(rel.affinity)}`}
              >
                {RELATION_LABELS[rel.id]} {formatAffinity(rel.affinity)}
              </span>
            ))}
          </div>
          <p
            className={cn(
              "md-heading truncate leading-none text-(--color-text)",
              lastNameSizeClass(player.lastName, compact)
            )}
          >
            {player.lastName.toUpperCase()}
          </p>
          <p className="flex min-w-0 items-center gap-1.5 text-xs text-(--color-text-muted)">
            {player.club ? (
              <ClubCrest
                crestUrl={player.club.crestUrl}
                clubName={player.club.name}
                size={14}
              />
            ) : null}
            <span className="truncate">{player.club ? player.club.name : "Svincolato"}</span>
            <span className="shrink-0">· {player.age} anni</span>
          </p>
          {prospectLine ? (
            <p className="truncate text-[11px] text-(--color-text-muted)">
              {prospectLine}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <OvrBadge ovr={displayOvr} />
          {player.potential > player.ovr ? (
            <span
              className="text-[10px] font-semibold tracking-wide text-(--color-text-muted)"
              title="Potenziale massimo raggiungibile"
            >
              pot. {player.potential}
            </span>
          ) : null}
        </div>
      </div>

      {player.currentObjective ? (
        <div className="flex items-start gap-2 border-l-4 border-(--color-success) bg-(--color-text)/5 px-3 py-2">
          <Target
            size={14}
            className="mt-0.5 shrink-0 text-(--color-success)"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="md-label text-xs text-(--color-success)">
              Obiettivo
            </p>
            <p className="truncate text-xs text-(--color-text)">
              {player.currentObjective.label}
            </p>
          </div>
        </div>
      ) : null}

      {compact ? (
        <button
          type="button"
          onClick={() => setDetailsOpen((open) => !open)}
          aria-expanded={detailsOpen}
          className="flex items-center gap-1 self-start text-xs font-semibold tracking-wide text-(--color-text-muted) uppercase lg:hidden"
        >
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={cn("transition-transform", detailsOpen && "rotate-180")}
          />
          Dettagli
        </button>
      ) : null}

      <div
        className={cn(
          "flex flex-col gap-3",
          !showDetails ? "hidden lg:flex" : "flex"
        )}
      >
        <div className="flex flex-col gap-1.5 rounded-sm bg-(--color-text)/5 px-3 py-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-(--color-text-muted)">Valore</span>
            <span className="font-semibold text-(--color-text)">
              {VALUE_FORMATTER.format(player.marketValueEur)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-(--color-text-muted)">Patrimonio</span>
            <span className="font-semibold text-(--color-text)">
              {VALUE_FORMATTER.format(player.wallet.savingsEur)}
            </span>
          </div>
          {player.club && player.releaseClauseEur > 0 ? (
            <div className="flex items-center justify-between">
              <span className="text-(--color-text-muted)">Clausola</span>
              <span className="font-semibold text-(--color-text)">
                {VALUE_FORMATTER.format(player.releaseClauseEur)}
              </span>
            </div>
          ) : null}
          <PopularityMeter value={player.popularity} />
        </div>

        <AttributesPanel
          attributes={player.attributes}
          trainingFocus={player.trainingFocus}
          onTrainingFocus={onTrainingFocus}
        />

        <div
          key={recordsFlashKey || "records"}
          className="grid grid-cols-3 gap-2 text-center"
        >
          <div className="rounded-sm bg-(--color-text)/5 py-2">
            <p
              className={cn(
                "md-heading text-2xl leading-none",
                (
                  isGoalkeeper
                    ? recordsFlashKey.includes("clean sheet")
                    : recordsFlashKey.includes("gol")
                )
                  ? "text-(--color-accent)"
                  : "text-(--color-text)"
              )}
            >
              {isGoalkeeper
                ? player.records.bestSeasonCleanSheets ?? 0
                : player.records.bestSeasonGoals}
            </p>
            <p className="text-[11px] tracking-wide text-(--color-text-muted) uppercase">
              {isGoalkeeper ? "Rec. inviolate" : "Rec. gol"}
            </p>
          </div>
          <div className="rounded-sm bg-(--color-text)/5 py-2">
            <p
              className={cn(
                "md-heading text-2xl leading-none",
                recordsFlashKey.includes("assist")
                  ? "text-(--color-accent)"
                  : "text-(--color-text)"
              )}
            >
              {player.records.bestSeasonAssists}
            </p>
            <p className="text-[11px] tracking-wide text-(--color-text-muted) uppercase">
              Rec. assist
            </p>
          </div>
          <div className="rounded-sm bg-(--color-text)/5 py-2">
            <p
              className={cn(
                "md-heading text-2xl leading-none",
                recordsFlashKey.includes("presenze")
                  ? "text-(--color-accent)"
                  : "text-(--color-text)"
              )}
            >
              {player.records.bestSeasonApps}
            </p>
            <p className="text-[11px] tracking-wide text-(--color-text-muted) uppercase">
              Rec. pres.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-sm bg-(--color-text)/5 py-2">
            <p className="md-heading text-2xl leading-none text-(--color-text)">
              {displayApps}
            </p>
            <p className="text-[11px] tracking-wide text-(--color-text-muted) uppercase">
              Pres.
            </p>
          </div>
          <div className="rounded-sm bg-(--color-text)/5 py-2">
            <p className="md-heading text-2xl leading-none text-(--color-text)">
              {isGoalkeeper ? displayGoalsAgainst : displayGoals}
            </p>
            <p className="text-[11px] tracking-wide text-(--color-text-muted) uppercase">
              {isGoalkeeper ? "Gol subiti" : "Gol"}
            </p>
          </div>
          <div className="rounded-sm bg-(--color-text)/5 py-2">
            <p className="md-heading text-2xl leading-none text-(--color-text)">
              {isGoalkeeper ? displayCleanSheets : displayAssists}
            </p>
            <p className="text-[11px] tracking-wide text-(--color-text-muted) uppercase">
              {isGoalkeeper ? "Clean sheet" : "Assist"}
            </p>
          </div>
        </div>

        <div
          className={cn(
            "flex items-center gap-4 border-t border-(--color-border) text-xs",
            compact ? "pt-2 lg:pt-3" : "pt-3"
          )}
        >
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors",
              flashTrophies && "animate-count-flash bg-(--color-ovr-gold)/20"
            )}
            title={
              trophyCount > 0
                ? `${trophyCount} trofei vinti`
                : "Nessun trofeo vinto finora"
            }
          >
            <TrophyIcon
              size={14}
              aria-hidden="true"
              className={
                trophyCount > 0
                  ? "text-(--color-accent)"
                  : "text-(--color-text-muted)"
              }
            />
            <span
              className={
                trophyCount > 0
                  ? "font-semibold text-(--color-text)"
                  : "text-(--color-text-muted)"
              }
            >
              {trophyCount} {trophyCount === 1 ? "trofeo" : "trofei"}
            </span>
          </span>
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors",
              flashAwards && "animate-count-flash bg-(--color-ovr-gold)/20"
            )}
            title={
              awardCount > 0
                ? `${awardCount} premi individuali`
                : "Nessun premio individuale finora"
            }
          >
            <AwardIcon
              size={14}
              aria-hidden="true"
              className={
                awardCount > 0
                  ? "text-(--color-accent)"
                  : "text-(--color-text-muted)"
              }
            />
            <span
              className={
                awardCount > 0
                  ? "font-semibold text-(--color-text)"
                  : "text-(--color-text-muted)"
              }
            >
              {awardCount} {awardCount === 1 ? "premio" : "premi"}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
