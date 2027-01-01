import { ClipboardList, Trophy as TrophyIcon } from "lucide-react";
import type { ArchivedCareer } from "@/types/career";
import { countries } from "@/data/countries";
import { computeHallOfFame } from "@/lib/career/satisfaction";
import { ARCHETYPE_LABELS } from "@/lib/career/traits";
import { POSITION_LABELS } from "@/lib/career/position-labels";
import { isEligibleForCoachContinuity } from "@/lib/coach-career/bridge";
import { CountryFlag } from "./CountryFlag";
import { MdButton } from "./MdButton";

interface CareerArchiveProps {
  entries: ArchivedCareer[];
  onBack: () => void;
  /** Fase C — continuità: azione secondaria per iniziare una carriera allenatore da questa
   * carriera calciatore, mostrata solo per le entry idonee (vedi `isEligibleForCoachContinuity`). */
  onContinueAsCoach?: (entry: ArchivedCareer) => void;
}

const SAVINGS_FORMATTER = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});

const CHIP_CLASS = "md-label shrink-0 px-1.5 py-0.5 text-xs tracking-[0.06em]";

export function CareerArchive({ entries, onBack, onContinueAsCoach }: CareerArchiveProps) {
  const hof = computeHallOfFame(entries);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {entries.length > 0 ? (
        <section aria-labelledby="archive-hof" className="flex flex-col gap-2">
          <h2 id="archive-hof" className="md-label text-sm text-(--color-text-muted)">
            Hall of Fame
          </h2>
          <ul className="grid grid-cols-2 gap-1 drop-shadow-lg lg:grid-cols-4">
            <HofCell
              label="OVR più alto"
              entry={hof.highestOvr}
              detail={hof.highestOvr ? `OVR ${hof.highestOvr.peakOvr}` : null}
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
          <p className="text-sm text-(--color-text-muted)">Nessuna carriera conclusa finora.</p>
        </div>
      ) : (
        <section aria-labelledby="archive-list" className="flex min-w-0 flex-col">
          <h2
            id="archive-list"
            className="md-heading bg-(--color-text) px-3.5 py-2.5 text-[1.375rem] text-(--color-background)"
          >
            Carriere concluse
          </h2>
          <ul>
            {entries.map((entry) => {
              const country = countries.find((c) => c.name === entry.nationality);
              const isHof =
                entry.id === hof.highestOvr?.id ||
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
                      <span className={`${CHIP_CLASS} bg-(--color-text)/8 text-(--color-text-muted)`}>
                        {POSITION_LABELS[entry.position]}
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
                      Ritirato a {entry.retiredAge} anni · {entry.trophyCount}{" "}
                      {entry.trophyCount === 1 ? "trofeo" : "trofei"} · {entry.awardCount}{" "}
                      {entry.awardCount === 1 ? "premio" : "premi"} · Pop {entry.finalPopularity} ·{" "}
                      {SAVINGS_FORMATTER.format(entry.finalSavingsEur)}
                    </p>
                    {onContinueAsCoach && isEligibleForCoachContinuity(entry) ? (
                      <button
                        type="button"
                        onClick={() => onContinueAsCoach(entry)}
                        className="md-label inline-flex min-h-9 items-center gap-1.5 self-start text-sm text-(--color-accent) hover:underline focus-visible:ring-2 focus-visible:ring-(--color-focus-glow) focus-visible:outline-none"
                      >
                        <ClipboardList size={14} aria-hidden="true" />
                        Inizia carriera da allenatore
                      </button>
                    ) : null}
                  </div>
                  <div
                    className="md-fill md-segment flex shrink-0 items-center gap-2 self-start py-1 pr-4 pl-6 sm:self-center"
                    aria-label={`OVR massimo ${entry.peakOvr}`}
                  >
                    <span className="md-label text-xs" aria-hidden="true">
                      OVR
                    </span>
                    <span className="md-heading text-3xl leading-none" aria-hidden="true">
                      {entry.peakOvr}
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
  entry: ArchivedCareer | null;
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
