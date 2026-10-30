"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Trophy as TrophyIcon } from "lucide-react";
import type { AwardType } from "@/types/career";
import type { CoachAwardType } from "@/types/coach";
import { countries } from "@/data/countries";
import { DEFAULT_LIMIT, fetchLeaderboard, isLeaderboardConfigured } from "@/lib/leaderboard/client";
import {
  LEADERBOARD_TRACK_LABELS,
  type LeaderboardListItem,
  type LeaderboardTrack,
} from "@/lib/leaderboard/types";
import { ARCHETYPE_LABELS } from "@/lib/career/traits";
import { AWARD_LABELS } from "@/lib/career/award-labels";
import { COACH_AWARD_LABELS } from "@/lib/coach-career/coach-satisfaction";
import { cn } from "@/lib/utils";
import { CountryFlag } from "./CountryFlag";
import { MdButton } from "./MdButton";

function awardLabelFor(type: string, track: LeaderboardTrack): string {
  if (track === "coach") return COACH_AWARD_LABELS[type as CoachAwardType] ?? type;
  return AWARD_LABELS[type as AwardType] ?? type;
}

interface LeaderboardProps {
  onBack: () => void;
}

const TRACKS: LeaderboardTrack[] = ["player", "coach"];

const SAVINGS_FORMATTER = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});

type Status = "loading" | "error" | "ready";

const CHIP_CLASS = "md-label px-1.5 py-0.5 text-[11px] tracking-[0.06em]";

export function Leaderboard({ onBack }: LeaderboardProps) {
  const [track, setTrack] = useState<LeaderboardTrack>("player");
  const [status, setStatus] = useState<Status>("loading");
  const [entries, setEntries] = useState<LeaderboardListItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const configured = isLeaderboardConfigured();

  const load = useCallback((t: LeaderboardTrack) => {
    setStatus("loading");
    setExpandedId(null);
    fetchLeaderboard(t).then((result) => {
      if (result.ok) {
        setEntries(result.value);
        setStatus("ready");
      } else {
        setStatus("error");
      }
    });
  }, []);

  useEffect(() => {
    if (!configured) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch al cambio pista
    load(track);
  }, [track, configured, load]);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {!configured ? (
        <div className="md-panel flex flex-col items-center gap-1.5 px-6 py-10 text-center">
          <TrophyIcon size={22} aria-hidden="true" className="text-(--color-text-muted)/60" />
          <p className="text-sm text-(--color-text-muted)">Classifica non disponibile in questa build.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Pista della classifica" className="grid grid-cols-2 gap-1.5 sm:w-80">
              {TRACKS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={t === track}
                  onClick={() => setTrack(t)}
                  className={cn(
                    "md-heading min-h-12 px-4 text-[1.375rem] transition-colors duration-150",
                    "focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none",
                    t === track
                      ? "md-fill md-slant"
                      : "bg-(--color-text)/6 text-(--color-text) hover:bg-(--color-text)/10",
                  )}
                >
                  {LEADERBOARD_TRACK_LABELS[t]}
                </button>
              ))}
            </div>
            <p className="md-label text-sm text-(--color-text-muted)">Top {DEFAULT_LIMIT}</p>
          </div>

          <section aria-label="Classifica" className="flex min-w-0 flex-col">
            <h2 className="md-heading bg-(--color-text) px-3.5 py-2.5 text-[1.375rem] text-(--color-background)">
              {LEADERBOARD_TRACK_LABELS[track]}
            </h2>
            {status === "loading" ? (
              <p className="bg-(--color-surface) px-3 py-8 text-center text-sm text-(--color-text-muted)">
                Carico la classifica…
              </p>
            ) : status === "error" ? (
              <div className="flex flex-col items-center gap-3 bg-(--color-surface) px-3 py-8 text-center">
                <p className="text-sm text-(--color-text-muted)">Impossibile caricare la classifica.</p>
                <MdButton variant="outline" onClick={() => load(track)}>
                  Riprova
                </MdButton>
              </div>
            ) : entries.length === 0 ? (
              <p className="bg-(--color-surface) px-3 py-8 text-center text-sm text-(--color-text-muted)">
                Nessun punteggio pubblicato ancora. Sii il primo!
              </p>
            ) : (
              <ol>
                {entries.map((entry, i) => {
                  const country = countries.find((c) => c.name === entry.nationality);
                  const isExpanded = expandedId === entry.id;
                  const hasDetail = entry.trophyBreakdown.length > 0 || entry.awardBreakdown.length > 0;
                  return (
                    <li
                      key={entry.id}
                      className={cn(
                        "flex flex-col gap-2 border-l-4 bg-(--color-surface) px-3 py-3 even:bg-(--color-surface-raised)/60 sm:px-3.5",
                        i < 3 ? "border-(--club-primary)" : "border-(--color-text)/15",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            "md-heading w-8 shrink-0 text-center text-3xl leading-none",
                            i < 3 ? "text-(--color-accent)" : "text-(--color-text-muted)",
                          )}
                        >
                          {i + 1}
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex min-w-0 items-center gap-2">
                            {country ? (
                              <CountryFlag
                                code={country.code}
                                name={country.name}
                                fallbackEmoji={country.flag}
                                size={16}
                              />
                            ) : null}
                            <span className="md-heading min-w-0 truncate text-xl leading-none text-(--color-text) normal-case!">
                              {entry.nickname}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-(--color-text-muted)">
                            <span>{entry.lastName.toUpperCase()}</span>
                            <span className={`${CHIP_CLASS} bg-(--color-text)/8`}>{entry.roleLabel}</span>
                            {entry.archetypeId ? (
                              <span className={`${CHIP_CLASS} bg-(--color-accent)/15 text-(--color-accent)`}>
                                {ARCHETYPE_LABELS[entry.archetypeId]}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end">
                          <p className="md-heading text-2xl leading-none text-(--color-accent) sm:text-3xl">
                            {entry.careerScore.toLocaleString("it-IT")}
                          </p>
                          <p className="text-right text-[11px] text-(--color-text-muted)">
                            {entry.peakRating} · {entry.trophyCount}{" "}
                            {entry.trophyCount === 1 ? "trofeo" : "trofei"}
                            <span className="hidden sm:inline">
                              {" "}
                              · {SAVINGS_FORMATTER.format(entry.finalSavingsEur)}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? "Nascondi dettaglio trofei" : "Mostra dettaglio trofei"}
                          className="flex size-9 shrink-0 items-center justify-center text-(--color-text-muted) transition-colors hover:text-(--color-text) focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none"
                        >
                          <ChevronDown
                            size={18}
                            aria-hidden="true"
                            className={cn("transition-transform", isExpanded && "rotate-180")}
                          />
                        </button>
                      </div>
                      {isExpanded ? (
                        <div className="flex flex-col gap-2 border-t border-(--color-border) pt-2 pl-11 text-sm">
                          {!hasDetail ? (
                            <p className="text-(--color-text-muted)">
                              Dettaglio non disponibile per questa pubblicazione.
                            </p>
                          ) : (
                            <>
                              {entry.trophyBreakdown.length > 0 ? (
                                <div>
                                  <p className="md-label mb-1 text-xs text-(--color-text-muted)">Trofei</p>
                                  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-(--color-text)">
                                    {entry.trophyBreakdown.map((t) => (
                                      <li key={t.competition}>
                                        {t.count}× {t.competition}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                              {entry.awardBreakdown.length > 0 ? (
                                <div>
                                  <p className="md-label mb-1 text-xs text-(--color-text-muted)">Premi</p>
                                  <ul className="flex flex-wrap gap-x-3 gap-y-1 text-(--color-text)">
                                    {entry.awardBreakdown.map((a) => (
                                      <li key={a.type}>
                                        {a.count}× {awardLabelFor(a.type, track)}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}

      <MdButton variant="outline" onClick={onBack} className="self-start">
        Torna
      </MdButton>
    </div>
  );
}
