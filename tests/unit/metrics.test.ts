import { describe, expect, it } from "vitest";
import {
  bestSet,
  doneSetsCount,
  doneWorkingSetsCount,
  epley,
  loadStep,
  meetsProgressionGoal,
  recordCandidates,
  replayRecords,
  resolveTarget,
  roundToStep,
  setE1rm,
  workoutDurationMs,
  workoutVolume,
  type ChronoSet,
} from "@/lib/metrics";

const set = (p: Partial<ChronoSet>): ChronoSet => ({
  id: p.id ?? Math.random().toString(36).slice(2),
  numer: p.numer ?? 1,
  typ: p.typ ?? "robocza",
  ciezar_kg: p.ciezar_kg ?? null,
  powtorzenia: p.powtorzenia ?? null,
  czas_s: p.czas_s ?? null,
  wykonano: p.wykonano === undefined ? "2026-11-01T10:00:00Z" : p.wykonano,
  at: p.at ?? "2026-11-01T10:00:00Z",
});

describe("e1RM (Epley)", () => {
  it("liczy wzór Epleya i zwraca ciężar przy 1 powtórzeniu", () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 5)).toBeCloseTo(116.667, 3);
    expect(epley(92.5, 5)).toBeCloseTo(107.917, 3);
  });
  it("kwalifikuje tylko wykonane serie robocze z 1–10 powtórzeniami", () => {
    expect(setE1rm(set({ ciezar_kg: 100, powtorzenia: 10 }), "ciezar_powtorzenia")).toBeCloseTo(133.333, 3);
    expect(setE1rm(set({ ciezar_kg: 100, powtorzenia: 11 }), "ciezar_powtorzenia")).toBeNull();
    expect(setE1rm(set({ ciezar_kg: 100, powtorzenia: 0 }), "ciezar_powtorzenia")).toBeNull();
    expect(
      setE1rm(set({ ciezar_kg: 100, powtorzenia: 5, typ: "rozgrzewkowa" }), "ciezar_powtorzenia"),
    ).toBeNull();
    expect(setE1rm(set({ ciezar_kg: 100, powtorzenia: 5, wykonano: null }), "ciezar_powtorzenia")).toBeNull();
    expect(setE1rm(set({ ciezar_kg: 0, powtorzenia: 5 }), "ciezar_powtorzenia")).toBeNull();
    expect(setE1rm(set({ ciezar_kg: 100, powtorzenia: 5 }), "powtorzenia")).toBeNull();
  });
});

describe("Objętość i liczniki", () => {
  it("objętość = Σ ciężar × powtórzenia wszystkich wykonanych serii (z rozgrzewką, bez niewykonanych i serii na czas)", () => {
    const v = workoutVolume([
      {
        typ_pomiaru: "ciezar_powtorzenia",
        serie: [
          set({ ciezar_kg: 100, powtorzenia: 5 }),
          set({ ciezar_kg: 60, powtorzenia: 5, typ: "rozgrzewkowa" }),
          set({ ciezar_kg: 100, powtorzenia: 5, wykonano: null }),
        ],
      },
      { typ_pomiaru: "czas", serie: [set({ czas_s: 60 })] },
    ]);
    expect(v).toBe(800);
  });
  it("przykłady z wymagań: 100 kg × 8 = 800 kg; para 2 × 20 kg (zapis 40 kg) × 10 = 400 kg", () => {
    expect(
      workoutVolume([
        { typ_pomiaru: "ciezar_powtorzenia", serie: [set({ ciezar_kg: 100, powtorzenia: 8 })] },
      ]),
    ).toBe(800);
    expect(
      workoutVolume([
        { typ_pomiaru: "ciezar_powtorzenia", serie: [set({ ciezar_kg: 40, powtorzenia: 10 })] },
      ]),
    ).toBe(400);
  });
  it("liczy wykonane serie i wykonane serie robocze", () => {
    const ex = [
      {
        typ_pomiaru: "ciezar_powtorzenia" as const,
        serie: [
          set({ ciezar_kg: 1, powtorzenia: 1 }),
          set({ typ: "rozgrzewkowa", ciezar_kg: 1, powtorzenia: 1 }),
          set({ wykonano: null }),
        ],
      },
    ];
    expect(doneSetsCount(ex)).toBe(2);
    expect(doneWorkingSetsCount(ex)).toBe(1);
  });
  it("czas trwania nie jest ujemny", () => {
    expect(workoutDurationMs("2026-11-01T10:00:00Z", "2026-11-01T11:05:00Z")).toBe(65 * 60_000);
    expect(workoutDurationMs("2026-11-01T10:00:00Z", "2026-11-01T09:00:00Z")).toBe(0);
  });
});

describe("Rekordy osobiste", () => {
  it("1RM tylko z serii z 1 powtórzeniem; maks. powtórzeń i czasu dla innych typów", () => {
    expect(recordCandidates(set({ ciezar_kg: 140, powtorzenia: 1 }), "ciezar_powtorzenia")).toEqual({
      jeden_rm: 140,
      e1rm: 140,
    });
    expect(recordCandidates(set({ ciezar_kg: 100, powtorzenia: 5 }), "ciezar_powtorzenia")).toEqual({
      e1rm: epley(100, 5),
    });
    expect(recordCandidates(set({ powtorzenia: 12 }), "powtorzenia")).toEqual({ max_powtorzen: 12 });
    expect(recordCandidates(set({ czas_s: 90 }), "czas")).toEqual({ max_czas: 90 });
    expect(
      recordCandidates(set({ ciezar_kg: 200, powtorzenia: 1, typ: "rozgrzewkowa" }), "ciezar_powtorzenia"),
    ).toEqual({});
  });
  it("odtwarza rekordy chronologicznie – remis nie jest nowym rekordem", () => {
    const ev = replayRecords(
      [
        set({ id: "c", ciezar_kg: 100, powtorzenia: 5, at: "2026-11-03T10:00:00Z" }),
        set({ id: "a", ciezar_kg: 100, powtorzenia: 5, at: "2026-11-01T10:00:00Z" }),
        set({ id: "b", ciezar_kg: 105, powtorzenia: 5, at: "2026-11-02T10:00:00Z" }),
      ],
      "ciezar_powtorzenia",
    );
    expect(ev.map((e) => e.seria_id)).toEqual(["a", "b"]);
  });
});

describe("Najlepsza seria", () => {
  it("wybiera najwyższy e1RM, a przy remisie większy ciężar", () => {
    const best = bestSet(
      [
        set({ id: "x", ciezar_kg: 100, powtorzenia: 3 }),
        set({ id: "y", ciezar_kg: 90, powtorzenia: 6 }),
        set({ id: "z", ciezar_kg: 110, powtorzenia: 1 }),
      ],
      "ciezar_powtorzenia",
    );
    // 100×3 = 110, 90×6 = 108, 110×1 = 110 → remis 110: większy ciężar wygrywa
    expect(best?.id).toBe("z");
  });
  it("dla czasu wybiera najdłuższy czas", () => {
    expect(bestSet([set({ id: "a", czas_s: 40 }), set({ id: "b", czas_s: 75 })], "czas")?.id).toBe("b");
  });
});

describe("Cele planu i progresja", () => {
  const base = {
    docelowe_serie: 5,
    docelowe_powtorzenia: 5,
    docelowy_ciezar_kg: 100,
    procent_1rm: null,
    docelowy_czas_s: null,
    przerwa_s: 180,
  };
  it("modyfikacja tygodnia nadpisuje cel bazowy", () => {
    const t = resolveTarget(
      base,
      {
        docelowe_serie: 3,
        docelowe_powtorzenia: 3,
        docelowy_ciezar_kg: 110,
        procent_1rm: null,
        docelowy_czas_s: null,
        przerwa_s: null,
      },
      { typ_pomiaru: "ciezar_powtorzenia", tryb: "calkowity" },
    );
    expect(t).toMatchObject({ serie: 3, powtorzenia: 3, ciezar_kg: 110, przerwa_s: 180 });
  });
  it("%1RM liczy ciężar z rekordu i zaokrągla do kroku 2,5 kg", () => {
    const t = resolveTarget({ ...base, procent_1rm: 75, docelowy_ciezar_kg: null }, null, {
      typ_pomiaru: "ciezar_powtorzenia",
      tryb: "calkowity",
      oneRm: { wartosc: 141, zrodlo: "e1rm" },
    });
    expect(t.ciezar_kg).toBe(105); // 105,75 → 105
    expect(t.podstawa).toContain("75%");
  });
  it("%1RM bez rekordu prosi o ciężar ręcznie", () => {
    const t = resolveTarget({ ...base, procent_1rm: 80, docelowy_ciezar_kg: null }, null, {
      typ_pomiaru: "ciezar_powtorzenia",
      tryb: "calkowity",
      oneRm: null,
    });
    expect(t.ciezar_kg).toBeNull();
    expect(t.wymaga_referencji).toBe(true);
  });
  it("indywidualna progresja realizacji ma pierwszeństwo przed ciężarem z planu", () => {
    expect(
      resolveTarget(base, null, { typ_pomiaru: "ciezar_powtorzenia", tryb: "calkowity", progresjaKg: 102.5 })
        .ciezar_kg,
    ).toBe(102.5);
  });
  it("progresja wymaga wykonania wszystkich planowanych serii roboczych", () => {
    const target = { cel_serie: 3, cel_powtorzenia: 5, cel_ciezar_kg: 100 };
    const ok = [1, 2, 3].map((n) => set({ numer: n, ciezar_kg: 100, powtorzenia: 5 }));
    expect(meetsProgressionGoal(ok, target)).toBe(true);
    expect(
      meetsProgressionGoal([...ok.slice(0, 2), set({ numer: 3, ciezar_kg: 100, powtorzenia: 4 })], target),
    ).toBe(false);
    expect(meetsProgressionGoal(ok.slice(0, 2), target)).toBe(false);
    expect(
      meetsProgressionGoal(
        [set({ numer: 0, typ: "rozgrzewkowa", ciezar_kg: 50, powtorzenia: 5 }), ...ok],
        target,
      ),
    ).toBe(true);
  });
  it("kroki obciążenia: 2,5 kg, para hantli 2 kg (2 × 1 kg)", () => {
    expect(loadStep("calkowity")).toBe(2.5);
    expect(loadStep("para")).toBe(2);
    expect(roundToStep(41, 2)).toBe(42);
    expect(roundToStep(103.7, 2.5)).toBe(102.5);
  });
});
