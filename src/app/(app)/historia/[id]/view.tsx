"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import { useUser } from "@/components/providers/session";
import {
  Banner,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  ErrorState,
  IconButton,
  Input,
  Textarea,
  cx,
  useToast,
} from "@/components/ui";
import {
  RepeatButton,
  WorkoutDetailSkeleton,
  WorkoutHead,
  useInvalidateHistory,
  useWorkoutDetail,
  type WorkoutDetail,
} from "@/features/history/shared";
import { NumField } from "@/features/workout/fields";
import { ApiClientError, api, errorMessage } from "@/lib/api";
import { formatLoad, formatNumber, formatSeconds } from "@/lib/format";
import { tzDate } from "@/lib/time";
import { TZDate } from "@date-fns/tz";

type EditSet = {
  id?: string;
  key: string;
  typ: "robocza" | "rozgrzewkowa";
  ciezar_kg: number | null;
  powtorzenia: number | null;
  czas_s: number | null;
  rpe: number | null;
};
type EditEx = { id: string; nazwa: string; typ: string; tryb: string; notatka: string; serie: EditSet[] };

const toLocalInput = (iso: string, tz: string) => {
  const t = tzDate(iso, tz);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`;
};
const fromLocalInput = (v: string, tz: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  return new Date(new TZDate(y, mo - 1, d, h, mi, 0, tz).getTime()).toISOString();
};

export function WorkoutHistoryView() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const q = useWorkoutDetail(id);
  const [editing, setEditing] = useState(search.get("edycja") === "1");
  const w = q.data;

  return (
    <>
      <AppHeader
        title={editing ? "Edycja treningu" : "Trening"}
        back={{ href: "/historia", label: "Historia" }}
      />
      {q.isError && !w ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !w ? (
        <Card className="p-5">
          <WorkoutDetailSkeleton />
        </Card>
      ) : w.status === "w_toku" ? (
        <Banner
          tone="orange"
          icon="play"
          action={
            <Button size="sm" onClick={() => (window.location.href = "/trening")}>
              Przejdź
            </Button>
          }
        >
          Ten trening jeszcze trwa – edytujesz go na ekranie treningu.
        </Banner>
      ) : editing ? (
        <WorkoutEditor key={w.wersja} w={w} onDone={() => setEditing(false)} />
      ) : (
        <WorkoutReadOnly w={w} onEdit={() => setEditing(true)} />
      )}
    </>
  );
}

function WorkoutReadOnly({ w, onEdit }: { w: WorkoutDetail; onEdit: () => void }) {
  const prSets = new Set(w.rekordy.map((r) => r.seria_id));
  return (
    <div className="grid gap-5 max-w-[880px]">
      <Card className="p-5 lg:p-6">
        <WorkoutHead
          w={w}
          actions={
            <>
              <RepeatButton w={w} />
              <Button variant="secondary" icon="pencil" onClick={onEdit}>
                Edytuj
              </Button>
            </>
          }
        />
        <div className="mt-2 divide-y divide-line">
          {w.cwiczenia.map((c) => {
            const done = c.serie.filter((s) => s.wykonano);
            const typ = c.migawka.typ_pomiaru;
            return (
              <section key={c.id} className="py-4" aria-label={c.migawka.nazwa_cwiczenia}>
                <h3 className="font-semibold text-[16px]">{c.migawka.nazwa_cwiczenia}</h3>
                {c.notatka && <p className="text-muted text-[13px] italic mt-0.5">„{c.notatka}”</p>}
                {done.length === 0 ? (
                  <p className="text-muted text-[13px] mt-2">Brak wykonanych serii</p>
                ) : (
                  <table className="w-full mt-2 text-[14px]">
                    <thead className="sr-only">
                      <tr>
                        <th>Seria</th>
                        <th>Wynik</th>
                        <th>RPE</th>
                        <th>Rekord</th>
                      </tr>
                    </thead>
                    <tbody>
                      {done.map((s, i) => (
                        <tr key={s.id} className="[&>td]:py-1.5">
                          <td className="text-muted w-10">
                            {s.typ === "rozgrzewkowa"
                              ? "R"
                              : i + 1 - done.slice(0, i).filter((x) => x.typ === "rozgrzewkowa").length}
                          </td>
                          <td className="num text-[17px]">
                            {typ === "czas"
                              ? formatSeconds(s.czas_s)
                              : typ === "powtorzenia"
                                ? `${s.powtorzenia} powt.${s.ciezar_kg ? ` · ${formatLoad(s.ciezar_kg, c.migawka.tryb_obciazenia)}` : ""}`
                                : `${formatLoad(s.ciezar_kg, c.migawka.tryb_obciazenia)} × ${s.powtorzenia}`}
                          </td>
                          <td className="text-muted text-[13px]">
                            {s.rpe !== null ? `RPE ${formatNumber(s.rpe, 1)}` : ""}
                          </td>
                          <td className="text-right">{prSets.has(s.id) && <Chip tone="orange">PR</Chip>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

let keySeq = 0;
const nextKey = () => `n${++keySeq}`;

function WorkoutEditor({ w, onDone }: { w: WorkoutDetail; onDone: () => void }) {
  const user = useUser();
  const tz = user.strefa_czasowa;
  const toast = useToast();
  const router = useRouter();
  const invalidate = useInvalidateHistory();
  const [tytul, setTytul] = useState(w.tytul);
  const [notatki, setNotatki] = useState(w.notatki ?? "");
  const [start, setStart] = useState(toLocalInput(w.rozpoczeto, tz));
  const [end, setEnd] = useState(toLocalInput(w.zakonczono ?? w.rozpoczeto, tz));
  const [ex, setEx] = useState<EditEx[]>(() =>
    w.cwiczenia.map((c) => ({
      id: c.id,
      nazwa: c.migawka.nazwa_cwiczenia,
      typ: c.migawka.typ_pomiaru,
      tryb: c.migawka.tryb_obciazenia,
      notatka: c.notatka ?? "",
      serie: c.serie
        .filter((s) => s.wykonano)
        .map((s) => ({
          id: s.id,
          key: s.id,
          typ: s.typ as EditSet["typ"],
          ciezar_kg: s.ciezar_kg,
          powtorzenia: s.powtorzenia,
          czas_s: s.czas_s,
          rpe: s.rpe,
        })),
    })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const patchEx = (id: string, f: (e: EditEx) => EditEx) => {
    setDirty(true);
    setEx((l) => l.map((e) => (e.id === id ? f(e) : e)));
  };
  const patchSet = (exId: string, key: string, ch: Partial<EditSet>) =>
    patchEx(exId, (e) => ({ ...e, serie: e.serie.map((s) => (s.key === key ? { ...s, ...ch } : s)) }));

  const invalidSet = (e: EditEx, s: EditSet) => {
    if (e.typ === "czas") return !s.czas_s;
    if (!s.powtorzenia) return true;
    if (e.typ === "ciezar_powtorzenia" && e.tryb !== "masa_ciala" && s.ciezar_kg === null) return true;
    return false;
  };
  const hasInvalid = ex.some((e) => e.serie.some((s) => invalidSet(e, s)));

  const save = async () => {
    setError(null);
    const s = fromLocalInput(start, tz);
    const en = fromLocalInput(end, tz);
    if (!tytul.trim()) return setError("Podaj tytuł treningu.");
    if (!s || !en) return setError("Podaj poprawną datę rozpoczęcia i zakończenia.");
    if (hasInvalid) return setError("Uzupełnij wartości zaznaczonych serii albo je usuń.");
    if (!ex.some((e) => e.serie.length))
      return setError("Trening musi mieć co najmniej jedną serię. Jeśli chcesz, usuń cały trening.");
    setBusy(true);
    try {
      await api.put(`/api/history/${w.id}`, {
        wersja: w.wersja,
        tytul: tytul.trim(),
        notatki: notatki.trim() || null,
        rozpoczeto: s,
        zakonczono: en,
        cwiczenia: ex.map((e) => ({
          id: e.id,
          notatka: e.notatka.trim() || null,
          serie: e.serie.map((x) => ({
            id: x.id,
            typ: x.typ,
            ciezar_kg: x.ciezar_kg,
            powtorzenia: x.powtorzenia,
            czas_s: x.czas_s,
            rpe: x.rpe,
          })),
        })),
      });
      setDirty(false);
      await invalidate();
      toast("Zapisano zmiany w treningu. Rekordy przeliczono ponownie.");
      onDone();
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "konflikt_wersji") {
        setError(
          "Ten trening został w międzyczasie zmieniony na innym urządzeniu. Odśwież stronę, aby zobaczyć aktualną wersję.",
        );
      } else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await api.del(`/api/history/${w.id}`);
      setDirty(false);
      await invalidate();
      toast("Usunięto trening z historii.");
      router.replace("/historia");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };

  return (
    <div className="grid gap-5 max-w-[880px]">
      <Card className="p-5 lg:p-6 space-y-4">
        <Input
          label="Tytuł"
          value={tytul}
          maxLength={80}
          onChange={(e) => {
            setTytul(e.target.value);
            setDirty(true);
          }}
        />
        <div className="grid sm:grid-cols-2 gap-4">
          <Input
            label="Rozpoczęcie"
            type="datetime-local"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              setDirty(true);
            }}
          />
          <Input
            label="Zakończenie"
            type="datetime-local"
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setDirty(true);
            }}
          />
        </div>
        <Textarea
          label="Notatka do treningu"
          rows={3}
          maxLength={2000}
          value={notatki}
          onChange={(e) => {
            setNotatki(e.target.value);
            setDirty(true);
          }}
        />
        {w.zalicza_dzien && (
          <p className="text-muted text-[13px]">
            Ten trening zaliczył dzień planu. Korekta nie cofa zaliczenia ani progresji – zmiany przeliczą
            tylko statystyki i rekordy.
          </p>
        )}
      </Card>

      {ex.map((e) => {
        const factor = e.tryb === "para" ? 2 : 1;
        return (
          <Card key={e.id} className="p-5 lg:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold text-[17px]">{e.nazwa}</h2>
              <IconButton
                icon="trash"
                label={`Usuń ćwiczenie ${e.nazwa} z treningu`}
                onClick={() => {
                  setDirty(true);
                  setEx((l) => l.filter((x) => x.id !== e.id));
                }}
              />
            </div>
            <div className="mt-3 space-y-2">
              <div className="hidden sm:grid grid-cols-[44px_1fr_1fr_90px_40px] gap-2 text-muted text-[12px] px-1">
                <span>Seria</span>
                <span>{e.typ === "czas" ? "Czas" : e.tryb === "para" ? "kg (1 hantla)" : "kg"}</span>
                <span>{e.typ === "czas" ? "" : "Powt."}</span>
                <span>RPE</span>
                <span />
              </div>
              {e.serie.map((s, i) => {
                const bad = invalidSet(e, s);
                const n =
                  s.typ === "rozgrzewkowa"
                    ? "R"
                    : String(i + 1 - e.serie.slice(0, i).filter((x) => x.typ === "rozgrzewkowa").length);
                return (
                  <div
                    key={s.key}
                    className="grid grid-cols-[44px_1fr_1fr_72px_40px] sm:grid-cols-[44px_1fr_1fr_90px_40px] gap-2 items-center"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        patchSet(e.id, s.key, { typ: s.typ === "robocza" ? "rozgrzewkowa" : "robocza" })
                      }
                      aria-label={`Seria ${n}: ${s.typ === "robocza" ? "robocza" : "rozgrzewkowa"}. Zmień typ`}
                      className={cx(
                        "h-12 rounded-[10px] font-semibold",
                        s.typ === "rozgrzewkowa" ? "bg-orange-soft text-orange" : "bg-raised",
                      )}
                    >
                      {n}
                    </button>
                    {e.typ === "czas" ? (
                      <>
                        <NumField
                          kind="time"
                          label={`Seria ${n}: czas`}
                          value={s.czas_s}
                          invalid={bad}
                          min={1}
                          onCommit={(v) => patchSet(e.id, s.key, { czas_s: v })}
                        />
                        <span />
                      </>
                    ) : (
                      <>
                        <NumField
                          kind="kg"
                          label={`Seria ${n}: ciężar`}
                          factor={factor}
                          value={s.ciezar_kg}
                          max={1000}
                          invalid={
                            bad &&
                            s.ciezar_kg === null &&
                            e.typ === "ciezar_powtorzenia" &&
                            e.tryb !== "masa_ciala"
                          }
                          placeholder={e.tryb === "masa_ciala" ? "MC" : "—"}
                          onCommit={(v) => patchSet(e.id, s.key, { ciezar_kg: v })}
                        />
                        <NumField
                          kind="int"
                          label={`Seria ${n}: powtórzenia`}
                          value={s.powtorzenia}
                          min={1}
                          max={1000}
                          invalid={bad && !s.powtorzenia}
                          onCommit={(v) => patchSet(e.id, s.key, { powtorzenia: v })}
                        />
                      </>
                    )}
                    <NumField
                      kind="rpe"
                      label={`Seria ${n}: RPE`}
                      value={s.rpe}
                      min={1}
                      max={10}
                      onCommit={(v) => patchSet(e.id, s.key, { rpe: v })}
                    />
                    <IconButton
                      icon="x"
                      label={`Usuń serię ${n}`}
                      onClick={() =>
                        patchEx(e.id, (x) => ({ ...x, serie: x.serie.filter((y) => y.key !== s.key) }))
                      }
                    />
                  </div>
                );
              })}
              <Button
                variant="outline"
                size="sm"
                icon="plus"
                onClick={() =>
                  patchEx(e.id, (x) => {
                    const last = x.serie[x.serie.length - 1];
                    return {
                      ...x,
                      serie: [
                        ...x.serie,
                        {
                          key: nextKey(),
                          typ: "robocza",
                          ciezar_kg: last?.ciezar_kg ?? null,
                          powtorzenia: last?.powtorzenia ?? null,
                          czas_s: last?.czas_s ?? null,
                          rpe: null,
                        },
                      ],
                    };
                  })
                }
              >
                Dodaj serię
              </Button>
            </div>
            <Input
              wrapClass="mt-4"
              label="Notatka do ćwiczenia"
              value={e.notatka}
              maxLength={1000}
              onChange={(ev) => patchEx(e.id, (x) => ({ ...x, notatka: ev.target.value }))}
            />
          </Card>
        );
      })}

      {error && (
        <Banner tone="red" icon="alert">
          {error}
        </Banner>
      )}

      <div className="flex flex-wrap items-center gap-3 sticky bottom-[96px] lg:bottom-4 z-10 rounded-[16px] bg-bg/90 backdrop-blur py-2">
        <Button size="lg" icon="check" loading={busy} onClick={save}>
          Zapisz zmiany
        </Button>
        <Button
          size="lg"
          variant="ghost"
          onClick={() => {
            if (dirty && !confirm("Porzucić niezapisane zmiany?")) return;
            onDone();
          }}
        >
          Anuluj
        </Button>
        <Button variant="danger" className="ml-auto" icon="trash" onClick={() => setConfirmDelete(true)}>
          Usuń trening
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Usunąć trening?"
        confirmLabel="Usuń trening"
        danger
      >
        Trening zniknie z historii, a rekordy osobiste zostaną przeliczone bez niego. Zaliczenie dnia w planie
        nie zostanie cofnięte. Tej operacji nie można cofnąć.
      </ConfirmDialog>
    </div>
  );
}
