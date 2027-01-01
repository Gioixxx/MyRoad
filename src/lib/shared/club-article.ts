/**
 * Articoli e preposizioni articolate davanti ai nomi dei club ("all'Inter", "alla Roma", "allo
 * Sporting CP") e dei campionati ("sulla Serie A"). Tutti i club sono trattati al singolare, così i verbi delle frasi concordano.
 */

type ArticleForm = "il" | "Il" | "al" | "dal" | "del" | "sul";
type ArticleKind = "il" | "lo" | "la" | "l'";

const FORMS: Record<ArticleKind, Record<ArticleForm, string>> = {
  il: { il: "il ", Il: "Il ", al: "al ", dal: "dal ", del: "del ", sul: "sul " },
  lo: { il: "lo ", Il: "Lo ", al: "allo ", dal: "dallo ", del: "dello ", sul: "sullo " },
  la: { il: "la ", Il: "La ", al: "alla ", dal: "dalla ", del: "della ", sul: "sulla " },
  "l'": { il: "l'", Il: "L'", al: "all'", dal: "dall'", del: "dell'", sul: "sull'" },
};

/** Club femminili che iniziano per consonante: davanti a vocale l'articolo è comunque "l'". */
export const FEMININE_CLUB_NAMES: ReadonlySet<string> = new Set([
  "Carrarese",
  "Chapecoense",
  "Cremonese",
  "Fiorentina",
  "Juventus",
  "Lazio",
  "Ponte Preta",
  "Real Sociedad",
  "Reggiana",
  "Roma",
  "Sampdoria",
  "Triestina",
  "Virtus Entella",
]);

/** Sigle lette come una parola ("il FAR"), non lettera per lettera ("l'FC"). */
export const WORD_ACRONYM_CLUB_NAMES: ReadonlySet<string> = new Set([
  "FAR Rabat",
  "FUS Rabat",
  "LA Galaxy",
]);

/** Sigla iniziale (FC, PSV, HFX…): si legge lettera per lettera, conta il nome della prima. */
const ACRONYM = /^[A-Z]{2,}(?!\p{L})/u;
/** Lettere il cui nome inizia per vocale: effe, acca, elle, erre… */
const VOWEL_SOUNDING_LETTER = /^[AEFHILMNORSUX]/;
/** L'acca iniziale è muta nell'uso italiano ("l'Hoffenheim"). */
const VOWEL_START = /^[aeiouh]/;
/** S seguita da consonante, z, x, y e i gruppi gn, pn, ps. */
const LO_START = /^(s[^aeiouy]|[zxy]|gn|pn|ps)/;

function articleKind(clubName: string): ArticleKind {
  if (FEMININE_CLUB_NAMES.has(clubName)) return "la";
  if (ACRONYM.test(clubName) && !WORD_ACRONYM_CLUB_NAMES.has(clubName)) {
    return VOWEL_SOUNDING_LETTER.test(clubName) ? "l'" : "il";
  }
  const plain = clubName.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (VOWEL_START.test(plain)) return "l'";
  return LO_START.test(plain) ? "lo" : "il";
}

/**
 * Nome del campionato preceduto dall'articolo giusto: `withLeagueArticle("Serie A", "sul")` →
 * "sulla Serie A". Sono tutti femminili (serie, lega, liga) tranne il Brasileirão; "La Liga" ha già
 * l'articolo nel nome, che si fonde con la preposizione ("sulla Liga").
 */
export function withLeagueArticle(leagueName: string, form: ArticleForm): string {
  const name = leagueName.replace(/^La /, "");
  if (name.startsWith("Brasileirão")) return `${FORMS.il[form]}${name}`;
  return `${FORMS[/^[AEIOU]/.test(name) ? "l'" : "la"][form]}${name}`;
}

/** Nome del club preceduto dall'articolo giusto: `withArticle("Inter", "al")` → "all'Inter". */
export function withArticle(clubName: string, form: ArticleForm): string {
  return `${FORMS[articleKind(clubName)][form]}${clubName}`;
}
