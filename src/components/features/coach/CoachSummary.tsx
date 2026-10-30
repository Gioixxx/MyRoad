import type { ReactNode } from "react";
import { Award as AwardIcon, Trophy as TrophyIcon } from "lucide-react";
import type { ArchivedCoachCareer, Coach } from "@/types/coach";
import { countryLabel } from "@/data/country-labels";
import { deriveShadowTitle } from "@/lib/career/shadow";
import { ARCHETYPE_LABELS, deriveArchetype } from "@/lib/career/traits";
import { summarizeAwards, summarizeTrophies } from "@/lib/career/trophy-breakdown";
import { buildCoachArchiveEntry } from "@/lib/coach-career/storage";
import {
  COACH_AWARD_LABELS,
  coachHallOfFameWinsFor,
  pickBestCoachCareerTitle,
} from "@/lib/coach-career/coach-satisfaction";
import { isLeaderboardConfigured } from "@/lib/leaderboard/client";
import type { PublishStatus } from "@/lib/leaderboard/types";
import { cn } from "@/lib/utils";
import { ClubCrest } from "@/components/features/career/ClubCrest";
import { CompetitionBadge } from "@/components/features/career/CompetitionBadge";
import { MdButton } from "@/components/features/career/MdButton";
import { PopularityMeter } from "@/components/features/career/PopularityMeter";
import { CoachHistoryTable } from "./CoachHistoryTable";

const AMOUNT_FORMATTER = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });

/** Patrimonio diviso in cifra e unità — copia di quella in CareerSummary (domini paralleli). */
function splitSavings(eur: number): { amount: string; unit: string } {
  if (eur >= 1e9) return { amount: AMOUNT_FORMATTER.format(eur / 1e9), unit: "Mld €" };
  if (eur >= 1e6) return { amount: AMOUNT_FORMATTER.format(eur / 1e6), unit: "M€" };
  if (eur >= 1e3) return { amount: AMOUNT_FORMATTER.format(eur / 1e3), unit: "K€" };
  return { amount: AMOUNT_FORMATTER.format(eur), unit: "€" };
}

const HOF_WIN_LABELS: Record<"highestReputation" | "mostTrophies" | "richest" | "mostPopular", string> = {
  highestReputation: "reputazione più alta",
  mostTrophies: "più trofei",
  richest: "patrimonio più alto",
  mostPopular: "popolarità più alta",
};

const PUBLISH_STATUS_TEXT: Partial<Record<PublishStatus, string>> = {
  loading: "Pubblico il tuo punteggio in classifica…",
  done: "Punteggio pubblicato in classifica ✓",
  error: "Impossibile pubblicare il punteggio in classifica.",
  "error-nickname-taken":
    "Questo nickname è già usato da un altro giocatore. Cambialo nelle Impostazioni per comparire in classifica.",
  "skipped-no-nickname": "Imposta un nickname per comparire in classifica.",
};

const CHIP_CLASS = "md-label px-2.5 py-0.5 text-[15px] tracking-[0.08em]";

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="md-heading bg-(--color-text) px-3.5 py-2.5 text-[1.375rem] text-(--color-background)">
      {children}
    </h3>
  );
}

function StatCell({
  label,
  value,
  highlight,
  className,
}: {
  label: string;
  value: ReactNode;
  highlight?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("px-5 py-3.5", highlight ? "md-fill" : "bg-(--color-surface-raised)", className)}>
      <p className={cn("md-label text-sm", !highlight && "text-(--color-text-muted)")}>{label}</p>
      <p className="md-heading text-5xl leading-none sm:text-[4rem]">{value}</p>
    </div>
  );
}

interface CoachSummaryProps {
  coach: Coach;
  onRestart: () => void;
  onShowArchive?: () => void;
  /** Torna al menu principale (come "Menu" nello scoreboard durante la partita). */
  onMenu?: () => void;
  archive?: ArchivedCoachCareer[];
  /** Pubblicazione automatica in classifica alla fine della carriera — vedi CoachCareerGame.tsx. */
  publishStatus: PublishStatus;
}

export function CoachSummary({
  coach,
  onRestart,
  onShowArchive,
  onMenu,
  archive = [],
  publishStatus,
}: CoachSummaryProps) {
  const trophyGroups = summarizeTrophies(coach.trophies);
  const awardGroups = summarizeAwards(coach.awards);
  const bestTitle = pickBestCoachCareerTitle(coach.seasonTitles);
  const recentTitles = [...coach.seasonTitles].slice(-4).reverse();
  const archetype = deriveArchetype(coach.traits, coach.shadow);
  const shadowTitle = deriveShadowTitle(coach.shadow, coach.shadowFlags?.redeemed ?? false);
  const clubsManaged = new Set(coach.clubHistory.map((s) => s.club.id)).size;
  const lastClub = coach.clubHistory.at(-1)?.club ?? coach.club;
  const firstAge = coach.clubHistory[0]?.ageFrom ?? coach.age;
  const savings = splitSavings(coach.wallet.savingsEur);

  const provisionalEntry: ArchivedCoachCareer = buildCoachArchiveEntry(coach);
  const hofWins = coachHallOfFameWinsFor(provisionalEntry, archive);
  const publishStatusText = isLeaderboardConfigured() ? PUBLISH_STATUS_TEXT[publishStatus] : undefined;

  return (
    <div className="animate-step-in flex min-w-0 flex-1 flex-col gap-5 pb-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
      <section className="flex flex-wrap items-center gap-6">
        <div className="flex min-w-0 flex-[999_1_28rem] flex-col gap-3">
          <span className="md-fill md-slant md-label self-start py-1 pr-7 pl-3 text-base">
            Carriera conclusa · Allenatore
          </span>
          <h2 className="md-heading truncate text-6xl leading-[0.85] text-(--color-text) sm:text-8xl lg:text-[7.25rem]">
            {coach.lastName}
          </h2>
          <div className="flex flex-wrap items-center gap-2.5 text-base text-(--color-text-muted)">
            <span>
              {countryLabel(coach.nationality)} · in panchina dai {firstAge} ai {coach.age} anni
            </span>
            <span className={cn(CHIP_CLASS, "bg-(--color-accent)/15 text-(--color-accent)")}>{bestTitle}</span>
            {archetype.primary ? (
              <span className={cn(CHIP_CLASS, "bg-(--color-accent)/15 text-(--color-accent)")}>
                Stile: {ARCHETYPE_LABELS[archetype.primary]}
              </span>
            ) : null}
            {shadowTitle ? (
              <span className={cn(CHIP_CLASS, "bg-(--color-text)/8 text-(--color-text)")}>{shadowTitle}</span>
            ) : null}
          </div>
        </div>
        {lastClub ? (
          <ClubCrest
            crestUrl={lastClub.crestUrl}
            clubName={lastClub.name}
            size={176}
            className="size-32 drop-shadow-xl sm:size-44"
          />
        ) : null}
      </section>

      <section
        aria-label="Numeri della carriera"
        className="grid grid-cols-2 gap-1 drop-shadow-lg sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]"
      >
        <StatCell label="Reputazione max" value={coach.records.peakReputation} highlight />
        <StatCell label="Club allenati" value={clubsManaged} />
        <StatCell label="Trofei" value={coach.trophies.length} />
        <StatCell label="Premi" value={coach.awards.length} />
        <StatCell
          label="Patrimonio"
          className="col-span-2 sm:col-span-1"
          value={
            <>
              {savings.amount}
              <span className="text-2xl sm:text-[1.75rem]"> {savings.unit}</span>
            </>
          }
        />
      </section>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-(--color-text-muted)">
        <span className="flex min-w-48 items-center gap-2">
          Popolarità finale
          <PopularityMeter value={coach.popularity} className="min-w-24 flex-1" />
        </span>
        {recentTitles.length > 0 ? (
          <span>
            Titoli di stagione:{" "}
            <span className="text-(--color-text)">
              {recentTitles.map((t) => `${t.label} (${t.age})`).join(" · ")}
            </span>
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section aria-label="Storico" className="flex min-w-0 flex-[1_1_28rem] flex-col">
          <SectionTitle>Storico</SectionTitle>
          {coach.clubHistory.length > 0 ? (
            <CoachHistoryTable coach={coach} />
          ) : (
            <p className="py-3 text-sm text-(--color-text-muted)">Nessun club nella carriera.</p>
          )}
        </section>

        <section aria-label="Trofei e premi" className="flex min-w-0 flex-[1_1_24rem] flex-col gap-2.5">
          <SectionTitle>Trofei e premi</SectionTitle>
          {trophyGroups.length === 0 && awardGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-(--color-border) px-3 py-5 text-center">
              <TrophyIcon size={18} aria-hidden="true" className="text-(--color-text-muted)/60" />
              <p className="text-xs text-(--color-text-muted)">Nessun trofeo o premio vinto in carriera.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {trophyGroups.map((t) => (
                <li
                  key={t.competition}
                  className="flex min-w-0 items-center gap-3 border-t-[3px] border-(--club-primary) bg-(--color-surface-raised) p-3.5"
                >
                  <span className="md-heading text-[2.75rem] leading-none text-(--color-accent)">{t.count}×</span>
                  <CompetitionBadge competition={t.competition} size={22} />
                  <span className="min-w-0 font-semibold text-(--color-text)">{t.competition}</span>
                </li>
              ))}
              {awardGroups.map((a) => (
                <li
                  key={a.type}
                  className="flex min-w-0 items-center gap-3 border-t-[3px] border-(--color-text) bg-(--color-surface-raised) p-3.5"
                >
                  <span className="md-heading text-[2.75rem] leading-none text-(--color-text)">{a.count}×</span>
                  <AwardIcon size={22} aria-hidden="true" className="shrink-0 text-(--color-accent)" />
                  <span className="min-w-0 font-semibold text-(--color-text)">{COACH_AWARD_LABELS[a.type]}</span>
                </li>
              ))}
            </ul>
          )}

          {hofWins.length > 0 ? (
            <p className="flex items-center gap-3 border-l-4 border-(--club-primary) bg-(--color-accent)/12 px-3.5 py-2.5 text-sm text-(--color-text)">
              <span className="md-fill md-label shrink-0 px-2 py-0.5 text-[15px] tracking-normal">HoF</span>
              <span>
                {hofWins.length === 1 ? "Nuovo record personale" : "Nuovi record personali"} tra le tue
                carriere da allenatore: <strong>{hofWins.map((win) => HOF_WIN_LABELS[win]).join(", ")}</strong>
              </span>
            </p>
          ) : null}
        </section>
      </div>

      <footer className="flex flex-wrap items-center gap-2.5">
        <MdButton variant="gold" onClick={onRestart}>
          Nuova carriera
        </MdButton>
        {onShowArchive ? (
          <MdButton variant="outline" onClick={onShowArchive} className="min-h-14">
            Le mie carriere
          </MdButton>
        ) : null}
        {onMenu ? (
          <MdButton variant="outline" onClick={onMenu} className="min-h-14">
            Menu
          </MdButton>
        ) : null}
        {publishStatusText ? (
          <p
            className={cn(
              "text-sm sm:ml-auto",
              publishStatus === "error" || publishStatus === "error-nickname-taken"
                ? "text-(--color-error)"
                : publishStatus === "done"
                  ? "text-(--color-success)"
                  : "text-(--color-text-muted)",
            )}
          >
            {publishStatusText}
          </p>
        ) : null}
      </footer>
    </div>
  );
}
