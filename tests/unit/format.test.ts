import { describe, expect, it } from "vitest";
import {
  formatKg,
  formatLoad,
  formatMmSs,
  formatNumber,
  parseDecimal,
  parseMmSs,
  plural,
} from "@/lib/format";
import { doneSetsText, targetText } from "@/lib/target";
import { addWeeksTz, dayKey, weekStart } from "@/lib/time";

const nb = (s: string) => s.replace(/ /g, " ");

describe("Formatowanie pl-PL", () => {
  it("liczby z przecinkiem i spacją tysięcy", () => {
    expect(nb(formatNumber(92.5))).toBe("92,5");
    expect(nb(formatNumber(7960))).toBe("7 960");
    expect(nb(formatKg(11420))).toBe("11 420 kg");
  });
  it("para hantli pokazuje ciężar jednej hantli", () => {
    expect(nb(formatLoad(60, "para"))).toBe("2 × 30 kg");
    expect(formatLoad(null, "masa_ciala")).toBe("masa ciała");
    expect(nb(formatLoad(10, "masa_ciala"))).toBe("+10 kg");
  });
  it("parsowanie przecinka i czasu m:ss", () => {
    expect(parseDecimal("92,5")).toBe(92.5);
    expect(parseDecimal("abc")).toBeNull();
    expect(parseMmSs("1:30")).toBe(90);
    expect(parseMmSs("45")).toBe(45);
    expect(formatMmSs(125)).toBe("2:05");
  });
  it("odmiana liczebników", () => {
    expect(plural(1, "trening", "treningi", "treningów")).toBe("trening");
    expect(plural(3, "trening", "treningi", "treningów")).toBe("treningi");
    expect(plural(12, "trening", "treningi", "treningów")).toBe("treningów");
    expect(plural(22, "trening", "treningi", "treningów")).toBe("treningi");
  });
  it("opis celu i wykonanych serii", () => {
    expect(
      nb(
        targetText(
          {
            serie: 5,
            powtorzenia: 5,
            czas_s: null,
            ciezar_kg: 125,
            procent_1rm: null,
            wymaga_referencji: false,
          },
          "ciezar_powtorzenia",
          "calkowity",
        ),
      ),
    ).toBe("5 × 5 · 125 kg");
    const s = (kg: number, r: number) => ({
      typ: "robocza",
      ciezar_kg: kg,
      powtorzenia: r,
      czas_s: null,
      wykonano: "x",
    });
    expect(
      nb(doneSetsText([s(92.5, 5), s(92.5, 5), s(92.5, 5), s(92.5, 5)], "ciezar_powtorzenia", "calkowity")),
    ).toBe("4 × 5 · 92,5 kg");
    expect(nb(doneSetsText([s(60, 10), s(60, 10), s(60, 10)], "ciezar_powtorzenia", "para"))).toBe(
      "3 × 10 · 2 × 30 kg",
    );
    expect(
      doneSetsText(
        [{ typ: "robocza", ciezar_kg: null, powtorzenia: 8, czas_s: null, wykonano: "x" }],
        "powtorzenia",
        "masa_ciala",
      ),
    ).toBe("1 × 8");
  });
});

describe("Kalendarz w strefie Europe/Warsaw", () => {
  it("tydzień zaczyna się w poniedziałek o północy czasu lokalnego, także przy zmianie czasu", () => {
    // 29.03.2026 – zmiana czasu na letni (niedziela)
    const ws = weekStart(new Date("2026-03-29T20:00:00Z"));
    expect(dayKey(ws)).toBe("2026-03-23");
    const next = addWeeksTz(ws, 1);
    expect(dayKey(next)).toBe("2026-03-30");
    expect(next.toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
  it("trening o 23:30 lokalnie należy do tego samego dnia", () => {
    expect(dayKey(new Date("2026-11-09T22:30:00Z"))).toBe("2026-11-09");
    expect(dayKey(new Date("2026-11-09T23:30:00Z"))).toBe("2026-11-10");
  });
});
