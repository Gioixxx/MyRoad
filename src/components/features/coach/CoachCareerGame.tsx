"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ArchivedCareer, GameSpeed } from "@/types/career";
import type { ArchivedCoachCareer, Coach, CoachDecision, CoachIdentity } from "@/types/coach";
import { useCoachCareerGame, type CoachCycleOutcomeSummary } from "@/hooks/useCoachCareerGame";
import { useLeaderboardSettings } from "@/hooks/useLeaderboardSettings";
import { seedCoachFromArchivedCareer } from "@/lib/coach-career/bridge";
import { buildCoachArchiveEntry, loadCoachArchive } from "@/lib/coach-career/storage";
import { TACTICAL_SYSTEM_LABELS, type TacticalSystem } from "@/lib/career/tactics";
import { deriveArchetype, ARCHETYPE_LABELS } from "@/lib/career/traits";
import { SHADOW_RUMOR_THRESHOLD } from "@/lib/career/shadow";
import { formatAffinity } from "@/lib/career/relations";
import { COACH_RELATION_HINTS, COACH_RELATION_LABELS } from "@/lib/coach-career/coach-relations";
import { checkNicknameAvailable, isLeaderboardConfigured, submitCoachCareerRank } from "@/lib/leaderboard/client";
import { isValidNickname } from "@/lib/leaderboard/settings";
import type { PublishStatus } from "@/lib/leaderboard/types";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { NationalitySelect } from "@/components/features/career/NationalitySelect";
import { ClubCrest } from "@/components/features/career/ClubCrest";
import { MdButton } from "@/components/features/career/MdButton";
import { clubStyle } from "@/components/features/career/club-style";
import { CoachArchive } from "./CoachArchive";
import { CoachHistoryTable } from "./CoachHistoryTable";
import { buildCoachMoments, CoachMomentOverlay, type CoachMoment } from "./CoachMomentOverlay";
import { CoachSummary } from "./CoachSummary";

interface CoachCareerGameProps {
  onBack: () => void;
  /** Carriera calciatore archiviata da cui continuare (Fase C — continuità), o null/undefined per
   * una carriera allenatore standalone da zero. */
  seedEntry?: ArchivedCareer | null;
}

const TACTICAL_SYSTEMS: TacticalSystem[] = ["possesso", "pressing", "contropiede", "diretto"];
const DEFAULT_SPEED: GameSpeed = "normal";

type NicknameAvailability = "idle" | "checking" | "available" | "taken" | "unknown";

const FIELD_LABEL = "md-label text-sm text-(--color-text-muted)";
const SCOREBOARD_LINK =
  "md-label min-h-10 px-2 text-xs text-(--color-text-muted) transition-colors hover:text-(--color-text) focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none";

function CoachIdentityStep({
  seedEntry,
  onSubmit,
  onBack,
  onShowArchive,
  nickname,
  onNicknameChange,
  deviceId,
}: {
  seedEntry?: ArchivedCareer | null;
  onSubmit: (identity: CoachIdentity) => void;
  onBack: () => void;
  onShowArchive?: () => void;
  /** Nickname per la classifica globale — già obbligatorio per iniziare una carriera calciatore,
   * qui riusato in silenzio se già impostato. Il campo compare solo quando manca (allenatore
   * standalone su un dispositivo nuovo, vedi piano "Due classifiche" Fase 5). */
  nickname: string;
  onNicknameChange: (nickname: string) => void;
  deviceId: string;
}) {
  const [lastName, setLastName] = useState(seedEntry?.lastName ?? "");
  const [nationality, setNationality] = useState<string | null>(seedEntry?.nationality ?? null);
  const [preferredSystem, setPreferredSystem] = useState<TacticalSystem>("possesso");
  const [nicknameAvailability, setNicknameAvailability] = useState<NicknameAvailability>("idle");
  const [nicknameError, setNicknameError] = useState<string | undefined>();

  const needsNickname = isLeaderboardConfigured() && !nickname.trim();

  function handleNicknameBlur() {
    if (!needsNickname || !isValidNickname(nickname)) return;
    setNicknameAvailability("checking");
    checkNicknameAvailable(nickname, deviceId).then((result) => {
      setNicknameAvailability(!result.ok ? "unknown" : result.value ? "available" : "taken");
    });
  }

  const canSubmit =
    lastName.trim().length > 0 &&
    nationality !== null &&
    (!needsNickname || (isValidNickname(nickname) && nicknameAvailability !== "taken"));

  function handleSubmit() {
    if (needsNickname && !isValidNickname(nickname)) {
      setNicknameError("Inserisci un nickname (2-20 caratteri) per la classifica globale.");
      return;
    }
    if (nationality) onSubmit({ lastName: lastName.trim(), nationality, preferredSystem });
  }

  return (
    <div className="animate-step-in flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="md-label min-h-10 text-sm text-(--color-text-muted) transition-colors hover:text-(--color-text) focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none"
        >
          ← Menu
        </button>
        <ThemeToggle />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="md-heading text-3xl text-(--color-text) sm:text-[2.875rem] sm:leading-none">
          Crea il tuo profilo da allenatore
        </h1>
        <span className="md-fill md-slant md-label py-1 pr-6 pl-2.5 text-[15px]">Nuovo incarico</span>
      </div>

      <div className="md-panel flex max-w-3xl flex-col gap-5 p-4 sm:p-6">
        {seedEntry ? (
          <p className="border-l-4 border-(--club-primary) bg-(--color-text)/4 px-3.5 py-2.5 text-sm text-(--color-text-muted)">
            Continui la carriera di <strong className="text-(--color-text)">{seedEntry.lastName.toUpperCase()}</strong>,
            ex calciatore: patrimonio e popolarità ereditati, prima panchina con qualche credito in più.
          </p>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="coach-last-name" className={FIELD_LABEL}>
            Cognome
          </label>
          <input
            id="coach-last-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Es. Bianchi"
            className="md-input w-full px-3.5 text-base"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="coach-nationality" className={FIELD_LABEL}>
            Nazionalità
          </label>
          <NationalitySelect
            id="coach-nationality"
            value={nationality}
            onChange={setNationality}
            className="md-input px-3.5 text-base"
          />
        </div>

        {needsNickname ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="coach-nickname" className={FIELD_LABEL}>
              Nickname (classifica globale)
            </label>
            <input
              id="coach-nickname"
              value={nickname}
              onChange={(e) => {
                onNicknameChange(e.target.value);
                setNicknameAvailability("idle");
                setNicknameError(undefined);
              }}
              onBlur={handleNicknameBlur}
              maxLength={20}
              placeholder="Es. Mister99"
              className="md-input w-full px-3.5 text-base"
            />
            {nicknameError ? <p className="text-xs text-(--color-error)">{nicknameError}</p> : null}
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
        ) : null}

        <fieldset className="m-0 flex flex-col border-0 p-0">
          <legend className={cn(FIELD_LABEL, "mb-1.5")}>Identità tattica di partenza</legend>
          <div className="grid grid-cols-2 gap-1.5">
            {TACTICAL_SYSTEMS.map((system) => {
              const selected = system === preferredSystem;
              return (
                <button
                  key={system}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPreferredSystem(system)}
                  className={cn(
                    "md-heading min-h-12 text-xl transition-colors duration-150",
                    "focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none",
                    selected
                      ? "md-fill md-slant"
                      : "bg-(--color-text)/6 text-(--color-text) hover:bg-(--color-text)/10",
                  )}
                >
                  {TACTICAL_SYSTEM_LABELS[system]}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <MdButton disabled={!canSubmit} onClick={handleSubmit}>
          Inizia la carriera
        </MdButton>
        {onShowArchive ? (
          <MdButton variant="outline" onClick={onShowArchive} className="min-h-14">
            Le mie carriere
          </MdButton>
        ) : null}
      </div>
    </div>
  );
}

function CoachDecisionPanel({ decision, onChoose }: { decision: CoachDecision; onChoose: (optionId: string) => void }) {
  return (
    <div className="animate-step-in flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-stretch gap-3">
          <span className="md-slant md-fill w-3 shrink-0" aria-hidden="true" />
          <p className="md-heading text-2xl leading-tight text-(--color-text) sm:text-3xl">{decision.title}</p>
        </div>
        <p className="text-base text-(--color-text-muted)">{decision.description}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {decision.options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onChoose(option.id)}
            className={cn(
              "flex min-w-0 flex-col items-start gap-1.5 border-l-4 border-(--color-text)/20 bg-(--color-text)/5 p-4 text-left",
              "transition-all duration-150 hover:translate-x-1 hover:border-(--club-primary) hover:bg-(--color-text)/10",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus-glow)",
            )}
          >
            {option.club ? (
              <ClubCrest crestUrl={option.club.crestUrl} clubName={option.club.name} size={28} />
            ) : null}
            <span className="md-heading max-w-full text-xl leading-tight break-words text-(--color-text)">
              {option.label}
            </span>
            {option.hint ? <span className="text-xs text-(--color-text-muted)">{option.hint}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

function CoachOutcomeBanner({ outcome, onContinue }: { outcome: CoachCycleOutcomeSummary; onContinue: () => void }) {
  const reputationAfter = outcome.reputationBefore + outcome.reputationDelta;
  return (
    <div className="md-panel animate-step-in flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex flex-col items-start gap-2">
        <p className="md-slant md-fill md-label py-1 pr-6 pl-3 text-xs">
          {outcome.seasonTitle ? outcome.seasonTitle.label : "Esito"}
        </p>
        <p className="md-heading text-2xl text-(--color-text) sm:text-3xl">{outcome.optionLabel}</p>
        <p className="mt-1 text-sm text-(--color-text-muted)">{outcome.outcomeText}</p>
      </div>

      <div className="flex flex-wrap gap-1">
        <div className="bg-(--color-surface-raised) px-4 py-2.5">
          <p className="md-label text-xs text-(--color-text-muted)">Reputazione</p>
          <p className="md-heading text-3xl leading-none text-(--color-text)">
            {reputationAfter}{" "}
            <span
              className={cn(
                "text-lg",
                outcome.reputationDelta > 0 && "text-(--color-success)",
                outcome.reputationDelta < 0 && "text-(--color-error)",
                outcome.reputationDelta === 0 && "text-(--color-text-muted)",
              )}
            >
              {outcome.reputationDelta > 0 ? "▲" : outcome.reputationDelta < 0 ? "▼" : "="}{" "}
              {outcome.reputationDelta !== 0 ? Math.abs(outcome.reputationDelta) : ""}
            </span>
          </p>
        </div>
        {outcome.popularityDelta !== 0 ? (
          <div className="bg-(--color-surface-raised) px-4 py-2.5">
            <p className="md-label text-xs text-(--color-text-muted)">Popolarità</p>
            <p
              className={cn(
                "md-heading text-3xl leading-none",
                outcome.popularityDelta > 0 ? "text-(--color-success)" : "text-(--color-error)",
              )}
            >
              {outcome.popularityDelta > 0 ? "+" : ""}
              {outcome.popularityDelta}
            </p>
          </div>
        ) : null}
      </div>

      <MdButton onClick={onContinue} className="self-start">
        Continua
      </MdButton>
    </div>
  );
}

/** Barra "scoreboard" dell'allenatore: club, piazzamento, stagione, reputazione e comandi. */
function CoachScoreboard({
  coach,
  onShowArchive,
  onMenu,
}: {
  coach: Coach;
  onShowArchive?: () => void;
  onMenu: () => void;
}) {
  const lastStint = coach.clubHistory.at(-1);
  const finish =
    lastStint?.outcome.position !== undefined
      ? `${lastStint.club.competitions.league} · ${lastStint.outcome.position}°`
      : coach.club?.competitions.league;

  return (
    <header className="flex shrink-0 flex-wrap items-stretch gap-y-2 drop-shadow-lg">
      <div className="md-slant flex min-w-0 items-center gap-2 bg-(--color-text) py-1.5 pr-7 pl-3 text-(--color-background)">
        {coach.club ? <ClubCrest crestUrl={coach.club.crestUrl} clubName={coach.club.name} size={26} /> : null}
        <span className="md-heading truncate text-xl sm:text-2xl">{coach.club?.name ?? "Svincolato"}</span>
      </div>
      {finish ? (
        <div className="md-segment md-label -ml-3 hidden items-center bg-(--color-surface-raised) px-7 text-sm text-(--color-text) sm:flex">
          {finish}
        </div>
      ) : null}
      <div className="md-segment md-label -ml-3 hidden items-center bg-(--color-surface-raised) px-7 text-sm text-(--color-text-muted) md:flex">
        Allenatore · {coach.age} anni
      </div>
      <div className="min-w-2 flex-1" />
      <div className="md-segment md-fill flex items-center gap-2 py-1 pr-5 pl-7" aria-label={`Reputazione ${coach.reputation}`}>
        <span className="md-label text-xs" aria-hidden="true">REP</span>
        <span className="md-heading text-3xl leading-none" aria-hidden="true">{coach.reputation}</span>
      </div>
      <nav className="ml-2 flex items-center gap-1 sm:gap-2">
        {onShowArchive ? (
          <button type="button" onClick={onShowArchive} className={SCOREBOARD_LINK}>
            Le mie carriere
          </button>
        ) : null}
        <button type="button" onClick={onMenu} className={SCOREBOARD_LINK}>
          Menu
        </button>
        <ThemeToggle />
      </nav>
    </header>
  );
}

function CoachStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-(--color-surface-raised) px-3 py-2">
      <p className="md-label text-[11px] text-(--color-text-muted)">{label}</p>
      <p className="md-heading text-3xl leading-none text-(--color-text)">{value}</p>
    </div>
  );
}

export function CoachCareerGame({ onBack, seedEntry }: CoachCareerGameProps) {
  const { state, startCareer, chooseOption, restart, isResuming } = useCoachCareerGame();
  const [moments, setMoments] = useState<CoachMoment[]>([]);
  const [momentIndex, setMomentIndex] = useState(0);
  const [awaitingOutcome, setAwaitingOutcome] = useState(false);
  const seenOutcome = useRef<CoachCycleOutcomeSummary | null>(null);
  const { nickname, deviceId, setNickname } = useLeaderboardSettings();
  const [publishStatus, setPublishStatus] = useState<PublishStatus>("idle");
  const autoPublishRef = useRef(false);

  // Cattura seedEntry una sola volta al mount: "Nuova carriera" dopo un ritiro non deve
  // ri-applicare il bonus di continuità Fase C una seconda volta (page.tsx non rimonta mai
  // CoachCareerGame tra un ritiro e il successivo "Nuova carriera").
  const [activeSeed, setActiveSeed] = useState<ArchivedCareer | null | undefined>(seedEntry);
  const [archiveEntries, setArchiveEntries] = useState<ArchivedCoachCareer[]>([]);
  const [showArchive, setShowArchive] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window non esiste in SSR, stesso motivo di useCoachCareerGame
    setArchiveEntries(loadCoachArchive());
  }, []);

  // Pubblicazione automatica in classifica al ritiro — stesso pattern guard-via-ref di
  // CareerGame.tsx (calciatore), qui per la prima volta per l'allenatore (vedi piano "Due
  // classifiche" Fase 5, prima non pubblicava affatto).
  useEffect(() => {
    if (!state?.retired || autoPublishRef.current) return;
    autoPublishRef.current = true;

    if (!isValidNickname(nickname)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- invio automatico, vedi sopra
      setPublishStatus("skipped-no-nickname");
      return;
    }

    setPublishStatus("loading");
    const entry = buildCoachArchiveEntry(state.coach);
    submitCoachCareerRank(entry, nickname, deviceId).then((result) => {
      if (result.ok) {
        setPublishStatus("done");
      } else {
        setPublishStatus(result.error === "nickname-taken" ? "error-nickname-taken" : "error");
      }
    });
  }, [state?.retired, state?.coach, nickname, deviceId]);

  const handleStart = useCallback(
    (identity: CoachIdentity) => {
      autoPublishRef.current = false;
      setPublishStatus("idle");
      const seed = activeSeed ? seedCoachFromArchivedCareer(activeSeed) : undefined;
      startCareer(identity, DEFAULT_SPEED, seed);
    },
    [startCareer, activeSeed],
  );

  const handleRestart = useCallback(() => {
    restart();
    setActiveSeed(null);
    setArchiveEntries(loadCoachArchive());
  }, [restart]);

  const handleShowArchiveView = useCallback(() => {
    setArchiveEntries(loadCoachArchive());
    setShowArchive(true);
  }, []);

  const handleBackFromArchive = useCallback(() => setShowArchive(false), []);

  useEffect(() => {
    const outcome = state?.lastOutcome ?? null;
    if (outcome === seenOutcome.current) return;
    seenOutcome.current = outcome;

    if (!outcome) {
      setMoments([]);
      setMomentIndex(0);
      setAwaitingOutcome(false);
      return;
    }

    const nextMoments = buildCoachMoments({
      newTrophies: outcome.newTrophies,
      newAward: outcome.newAward,
      objectiveResult: outcome.objectiveResult,
      clubTierChange: outcome.clubTierChange,
      sacked: outcome.sacked,
      clubName: outcome.clubName,
      crestUrl: outcome.crestUrl,
    });
    setMoments(nextMoments);
    setMomentIndex(0);
    setAwaitingOutcome(true);
  }, [state?.lastOutcome]);

  const handleChoose = useCallback(
    (optionId: string) => {
      chooseOption(optionId);
    },
    [chooseOption],
  );

  const handleMomentContinue = useCallback(() => setMomentIndex((i) => i + 1), []);
  const handleOutcomeContinue = useCallback(() => setAwaitingOutcome(false), []);

  if (showArchive) {
    return <CoachArchive entries={archiveEntries} onBack={handleBackFromArchive} />;
  }

  if (isResuming) {
    return <p className="text-center text-sm text-(--color-text-muted)">Caricamento…</p>;
  }

  if (!state) {
    return (
      <CoachIdentityStep
        seedEntry={activeSeed}
        onSubmit={handleStart}
        onBack={onBack}
        onShowArchive={archiveEntries.length > 0 ? handleShowArchiveView : undefined}
        nickname={nickname}
        onNicknameChange={setNickname}
        deviceId={deviceId}
      />
    );
  }

  if (state.retired) {
    // Lettura fresca (non lo stato `archiveEntries`, aggiornato solo al mount/restart/apertura
    // archivio): la carriera appena ritirata è già stata archiviata dall'effect di
    // useCoachCareerGame prima di questo render, e "Le mie carriere" deve comparire subito.
    const freshArchive = loadCoachArchive();
    return (
      <CoachSummary
        coach={state.coach}
        onRestart={handleRestart}
        onShowArchive={freshArchive.length > 0 ? handleShowArchiveView : undefined}
        onMenu={onBack}
        archive={freshArchive}
        publishStatus={publishStatus}
      />
    );
  }

  const { coach } = state;
  const archetype = deriveArchetype(coach.traits, coach.shadow);
  // `cyclesPlayed` (cicli di carriera, non stagioni/stint) invece di `clubHistory.length`: dal
  // wiring "Due classifiche" una stint è per stagione, non per ciclo — vedi piano, criticità 1.
  const showArchetypeChip = (coach.cyclesPlayed ?? 0) >= 4 && archetype.primary !== null;
  const showRumorsChip = coach.shadow >= SHADOW_RUMOR_THRESHOLD;
  const activeMoment = awaitingOutcome && momentIndex < moments.length ? moments[momentIndex] : null;
  const showOutcomeBanner = awaitingOutcome && !activeMoment && state.lastOutcome;

  return (
    <div style={clubStyle(coach.club?.id)} className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0">
      {activeMoment ? (
        <CoachMomentOverlay
          key={`moment-${momentIndex}-${activeMoment.kind}`}
          moment={activeMoment}
          onContinue={handleMomentContinue}
        />
      ) : null}

      <CoachScoreboard
        coach={coach}
        onShowArchive={archiveEntries.length > 0 ? handleShowArchiveView : undefined}
        onMenu={onBack}
      />

      <div className="grid min-w-0 flex-1 gap-3 lg:min-h-0 lg:grid-cols-[20rem_1fr_16rem] lg:items-stretch xl:grid-cols-[23rem_1fr_18rem]">
        <div className="min-w-0 shrink-0 lg:max-h-full lg:overflow-y-auto">
          <div className="md-panel flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              {coach.club ? <ClubCrest crestUrl={coach.club.crestUrl} clubName={coach.club.name} size={44} /> : null}
              <div className="min-w-0">
                <p className="md-heading truncate text-3xl leading-none text-(--color-text)">{coach.lastName}</p>
                <p className="text-sm text-(--color-text-muted)">
                  {coach.club?.name ?? "Svincolato"} · {coach.age} anni
                </p>
              </div>
            </div>
            {showArchetypeChip || showRumorsChip ? (
              <div className="flex flex-wrap gap-1.5">
                {showArchetypeChip ? (
                  <span className="md-label bg-(--color-accent)/15 px-1.5 py-0.5 text-xs text-(--color-accent)">
                    Stile: {ARCHETYPE_LABELS[archetype.primary!]}
                  </span>
                ) : null}
                {showRumorsChip ? (
                  <span
                    className="md-label bg-(--color-warning)/15 px-1.5 py-0.5 text-xs text-(--color-warning)"
                    title="Girano voci poco lusinghiere sul tuo conto"
                  >
                    Rumors
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="grid grid-cols-3 gap-1">
              <CoachStat label="Reputazione" value={coach.reputation} />
              <CoachStat label="Fiducia" value={coach.boardConfidence} />
              <CoachStat label="Popolarità" value={coach.popularity} />
            </div>
            {coach.currentObjective ? (
              <div className="border-l-4 border-(--club-primary) bg-(--color-text)/4 px-3 py-2">
                <p className="md-label text-xs text-(--color-text-muted)">Obiettivo della società</p>
                <p className="text-sm text-(--color-text)">{coach.currentObjective.label}</p>
              </div>
            ) : null}
            {coach.relations.length > 0 ? (
              <div className="flex flex-col gap-1.5 border-t border-(--color-border) pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {coach.relations.map((rel) => (
                    <span
                      key={rel.id}
                      className="md-label bg-(--color-text)/6 px-1.5 py-0.5 text-xs text-(--color-text-muted)"
                      title={`${rel.name} · ${COACH_RELATION_HINTS[rel.id]}`}
                      aria-label={`${COACH_RELATION_LABELS[rel.id]} ${formatAffinity(rel.affinity)}. ${COACH_RELATION_HINTS[rel.id]}`}
                    >
                      {COACH_RELATION_LABELS[rel.id]} {formatAffinity(rel.affinity)}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] leading-snug text-(--color-text-muted)">
                  {coach.relations
                    .map((rel) => `${COACH_RELATION_LABELS[rel.id]}: ${COACH_RELATION_HINTS[rel.id]}`)
                    .join(" · ")}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:min-h-0">
          <div className="min-w-0 shrink-0">
            {showOutcomeBanner && state.lastOutcome ? (
              <CoachOutcomeBanner outcome={state.lastOutcome} onContinue={handleOutcomeContinue} />
            ) : !awaitingOutcome && state.currentDecision ? (
              <div className="md-panel p-4 sm:p-5">
                <CoachDecisionPanel decision={state.currentDecision} onChoose={handleChoose} />
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-2 lg:min-h-0 lg:max-h-full">
          <p className="md-heading shrink-0 bg-(--color-text) px-3 py-2 text-lg text-(--color-background)">Storico</p>
          <div className="min-w-0 flex-1 overflow-y-auto lg:min-h-0">
            {coach.clubHistory.length > 0 ? <CoachHistoryTable coach={coach} compact /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
