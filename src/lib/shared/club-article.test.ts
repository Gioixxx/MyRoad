import { describe, expect, it } from "vitest";
import { clubs } from "@/data/clubs";
import { FEMININE_CLUB_NAMES, withArticle, withLeagueArticle, WORD_ACRONYM_CLUB_NAMES } from "./club-article";

describe("withArticle", () => {
  it.each([
    ["Napoli", "al Napoli"],
    ["Sevilla", "al Sevilla"],
    ["Sydney FC", "al Sydney FC"],
    ["1. FC Köln", "al 1. FC Köln"],
    ["Estudiantes de La Plata", "all'Estudiantes de La Plata"],
    ["Hull City", "all'Hull City"],
    ["Sporting CP", "allo Sporting CP"],
    ["Zamalek", "allo Zamalek"],
    ["Yokohama F. Marinos", "allo Yokohama F. Marinos"],
    ["Roma", "alla Roma"],
    ["Real Sociedad", "alla Real Sociedad"],
    ["FC Porto", "all'FC Porto"],
    ["PSV Eindhoven", "al PSV Eindhoven"],
    ["FAR Rabat", "al FAR Rabat"],
  ])("dovrebbe scegliere la preposizione giusta se il club è %s", (name, expected) => {
    expect(withArticle(name, "al")).toBe(expected);
  });

  it("dovrebbe declinare ogni forma, maiuscola compresa", () => {
    expect(withArticle("Auxerre", "il")).toBe("l'Auxerre");
    expect(withArticle("Auxerre", "Il")).toBe("L'Auxerre");
    expect(withArticle("Lazio", "del")).toBe("della Lazio");
    expect(withArticle("Strasbourg", "Il")).toBe("Lo Strasbourg");
  });

  it("dovrebbe avere eccezioni solo per club presenti nel catalogo", () => {
    const names = new Set(clubs.map((c) => c.name));
    const unknown = [...FEMININE_CLUB_NAMES, ...WORD_ACRONYM_CLUB_NAMES].filter((n) => !names.has(n));
    expect(unknown).toEqual([]);
  });
});

describe("withLeagueArticle", () => {
  it.each([
    ["Serie A", "sulla Serie A"],
    ["MLS", "sulla MLS"],
    ["La Liga", "sulla Liga"],
    ["LaLiga 2", "sulla LaLiga 2"],
    ["Eredivisie", "sull'Eredivisie"],
    ["A-League Men", "sull'A-League Men"],
    ["Brasileirão Série A", "sul Brasileirão Série A"],
  ])("dovrebbe scegliere la preposizione giusta se il campionato è %s", (name, expected) => {
    expect(withLeagueArticle(name, "sul")).toBe(expected);
  });
});
