"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Trophy as TrophyIcon } from "lucide-react";
import type { AwardType } from "@/types/career";
import type { CoachAwardType } from "@/types/coach";
import { countries } from "@/data/countries";
import { DEFAULT_LIMIT, fetchLeaderboard, fetchMyRanking, isLeaderboardConfigured } from "@/lib/leaderboard/client";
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
  /** Identità anonima del dispositivo, per trovare la propria riga. */
  deviceId: string;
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

interface LeaderboardRowProps {
  entry: LeaderboardListItem;
  track: LeaderboardTrack;
  isMine: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  className?: string;
}

function LeaderboardRow({ entry, track, isMine, isExpanded, onToggle, className }: LeaderboardRowProps) {
  const country = countries.find((c) => c.name === entry.nationality);
  const hasDetail = entry.trophyBreakdown.length > 0 || entry.awardBreakdown.length > 0;
  const isTop = entry.position <= 3;

  return (
    <li
      aria-current={isMine ? "true" : undefined}
      className={cn(
        "flex flex-col gap-2 border-l-4 bg-(--color-surface) px-3 py-3 even:bg-(--color-surface-raised)/60 sm:px-3.5",
        isTop ? "border-(--club-primary)" : "border-(--color-text)/15",
        isMine && "border-(--color-accent) ring-1 ring-(--color-accent) ring-inset",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "md-heading w-8 shrink-0 text-center text-3xl leading-none",
            isTop ? "text-(--color-accent)" : "text-(--color-text-muted)",
          )}
        >
          {entry.position}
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
            {isMine ? <span className={`${CHIP_CLASS} bg-(--color-accent) text-(--color-background)`}>Tu</span> : null}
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
          onClick={onToggle}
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
}

export function Leaderboard({ deviceId, onBack }: LeaderboardProps) {
  const [track, setTrack] = useState<LeaderboardTrack>("player");
  const [status, setStatus] = useState<Status>("loading");
  const [entries, setEntries] = useState<LeaderboardListItem[]>([]);
  const [myEntry, setMyEntry] = useState<LeaderboardListItem | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const latestRequestRef = useRef(0);
  const configured = isLeaderboardConfigured();

  const showMyRow = myEntry !== null && !entries.some((entry) => entry.id === myEntry.id);

  const load = useCallback(
    (t: LeaderboardTrack) => {
      const request = ++latestRequestRef.current;
      setStatus("loading");
      setExpandedId(null);
      // La propria riga è un di più: se manca, la classifica si mostra lo stesso.
      Promise.all([fetchLeaderboard(t), fetchMyRanking(t, deviceId)]).then(([top, mine]) => {
        if (request !== latestRequestRef.current) return;
        setMyEntry(mine.ok ? mine.value : null);
        if (top.ok) {
          setEntries(top.value);
          setStatus("ready");
        } else {
          setStatus("error");
        }
      });
    },
    [deviceId],
  );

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
                {entries.map((entry) => (
                  <LeaderboardRow
                    key={entry.id}
                    entry={entry}
                    track={track}
                    isMine={entry.id === myEntry?.id}
                    isExpanded={expandedId === entry.id}
                    onToggle={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                  />
                ))}
                {showMyRow ? (
                  <LeaderboardRow
                    entry={myEntry}
                    track={track}
                    isMine
                    isExpanded={expandedId === myEntry.id}
                    onToggle={() => setExpandedId(expandedId === myEntry.id ? null : myEntry.id)}
                    className="mt-3"
                  />
                ) : null}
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
