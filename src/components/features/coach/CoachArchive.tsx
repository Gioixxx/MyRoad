import { Trophy as TrophyIcon } from "lucide-react";
import type { ArchivedCoachCareer } from "@/types/coach";
import { countries } from "@/data/countries";
import { ARCHETYPE_LABELS } from "@/lib/career/traits";
import { computeCoachHallOfFame } from "@/lib/coach-career/coach-satisfaction";
import { CountryFlag } from "@/components/features/career/CountryFlag";
import { MdButton } from "@/components/features/career/MdButton";

interface CoachArchiveProps {
  entries: ArchivedCoachCareer[];
  onBack: () => void;
}

const SAVINGS_FORMATTER = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});

const CHIP_CLASS = "md-label shrink-0 px-1.5 py-0.5 text-xs tracking-[0.06em]";

export function CoachArchive({ entries, onBack }: CoachArchiveProps) {
  const hof = computeCoachHallOfFame(entries);

  return (
    <div className="animate-step-in flex min-w-0 flex-col gap-5 pb-4 lg:min-h-0 lg:overflow-y-auto">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="md-heading text-3xl text-(--color-text) sm:text-[2.875rem] sm:leading-none">
          Le mie carriere da allenatore
        </h1>
        <span className="md-fill md-slant md-label py-1 pr-6 pl-2.5 text-[15px]">Archivio</span>
      </div>

      {entries.length > 0 ? (
        <section aria-labelledby="coach-archive-hof" className="flex flex-col gap-2">
          <h2 id="coach-archive-hof" className="md-label text-sm text-(--color-text-muted)">
            Hall of Fame
          </h2>
          <ul className="grid grid-cols-2 gap-1 drop-shadow-lg lg:grid-cols-4">
            <HofCell
              label="Reputazione più alta"
              entry={hof.highestReputation}
              detail={hof.highestReputation ? `Rep. ${hof.highestReputation.peakReputation}` : null}
              highlight
            />
            <HofCell
              label="Più trofei"
              entry={hof.mostTrophies}
              detail={hof.mostTrophies ? `${hof.mostTrophies.trophyCount} ${hof.mostTrophies.trophyCount === 1 ? "trofeo" : "trofei"}` : null}
            />
            <HofCell
              label="Più ricco"
              entry={hof.richest}
              detail={hof.richest ? SAVINGS_FORMATTER.format(hof.richest.finalSavingsEur) : null}
            />
            <HofCell
              label="Più popolare"
              entry={hof.mostPopular}
              detail={hof.mostPopular ? `Pop ${hof.mostPopular.finalPopularity}` : null}
            />
          </ul>
        </section>
      ) : null}

      {entries.length === 0 ? (
        <div className="md-panel flex flex-col items-center gap-1.5 px-6 py-10 text-center">
          <TrophyIcon size={22} aria-hidden="true" className="text-(--color-text-muted)/60" />
          <p className="text-sm text-(--color-text-muted)">Nessuna carriera allenatore conclusa finora.</p>
        </div>
      ) : (
        <section aria-labelledby="coach-archive-list" className="flex min-w-0 flex-col">
          <h2
            id="coach-archive-list"
            className="md-heading bg-(--color-text) px-3.5 py-2.5 text-[1.375rem] text-(--color-background)"
          >
            Carriere concluse
          </h2>
          <ul>
            {entries.map((entry) => {
              const country = countries.find((c) => c.name === entry.nationality);
              const isHof =
                entry.id === hof.highestReputation?.id ||
                entry.id === hof.mostTrophies?.id ||
                entry.id === hof.richest?.id ||
                entry.id === hof.mostPopular?.id;
              return (
                <li
                  key={entry.id}
                  className="flex flex-col gap-2 border-l-4 border-(--club-primary) bg-(--color-surface) px-3.5 py-3 even:bg-(--color-surface-raised)/60 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {country ? (
                        <CountryFlag
                          code={country.code}
                          name={country.name}
                          fallbackEmoji={country.flag}
                          size={18}
                        />
                      ) : null}
                      <span className="md-heading min-w-0 truncate text-2xl leading-none text-(--color-text)">
                        {entry.lastName.toUpperCase()}
                      </span>
                      {isHof ? <span className={`${CHIP_CLASS} md-fill`}>HoF</span> : null}
                      {entry.archetypeId ? (
                        <span className={`${CHIP_CLASS} bg-(--color-accent)/15 text-(--color-accent)`}>
                          {ARCHETYPE_LABELS[entry.archetypeId]}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-(--color-text-muted)">
                      {entry.careerTitle ? `${entry.careerTitle} · ` : ""}
                      Ritirato a {entry.retiredAge} anni · {entry.clubsManaged}{" "}
                      {entry.clubsManaged === 1 ? "club allenato" : "club allenati"} · {entry.trophyCount}{" "}
                      {entry.trophyCount === 1 ? "trofeo" : "trofei"} · {entry.awardCount}{" "}
                      {entry.awardCount === 1 ? "premio" : "premi"} · Pop {entry.finalPopularity} ·{" "}
                      {SAVINGS_FORMATTER.format(entry.finalSavingsEur)}
                    </p>
                  </div>
                  <div
                    className="md-fill md-segment flex shrink-0 items-center gap-2 self-start py-1 pr-4 pl-6 sm:self-center"
                    aria-label={`Reputazione massima ${entry.peakReputation}`}
                  >
                    <span className="md-label text-xs" aria-hidden="true">
                      REP
                    </span>
                    <span className="md-heading text-3xl leading-none" aria-hidden="true">
                      {entry.peakReputation}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <MdButton variant="outline" onClick={onBack} className="self-start">
        Torna
      </MdButton>
    </div>
  );
}

function HofCell({
  label,
  entry,
  detail,
  highlight,
}: {
  label: string;
  entry: ArchivedCoachCareer | null;
  detail: string | null;
  highlight?: boolean;
}) {
  return (
    <li className={highlight ? "md-fill px-4 py-3" : "bg-(--color-surface-raised) px-4 py-3"}>
      <p className={highlight ? "md-label text-sm" : "md-label text-sm text-(--color-text-muted)"}>
        {label}
      </p>
      {entry ? (
        <>
          <p className="md-heading truncate text-2xl leading-tight">{entry.lastName.toUpperCase()}</p>
          {detail ? <p className="text-sm opacity-80">{detail}</p> : null}
        </>
      ) : (
        <p className="md-heading text-2xl leading-tight opacity-60">—</p>
      )}
    </li>
  );
}
