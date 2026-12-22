"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, ButtonLink, Chip, ErrorState, Icon, Skeleton, cx } from "@/components/ui";
import { formatDayMonthLong, formatLoad, formatNumber, formatSeconds, POZIOM_LABEL } from "@/lib/format";
import { useExercise } from "./queries";
import { AddToPlanDialog } from "./add-to-plan";

const PLACEHOLDER_HOSTS = ["youtube.com", "www.youtube.com", "youtu.be", "vimeo.com"];

export function ExerciseDetail({ slug, compact = false }: { slug: string; compact?: boolean }) {
  const q = useExercise(slug);
  const [add, setAdd] = useState(false);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data)
    return (
      <div className="space-y-4" role="status" aria-label="Ładowanie ćwiczenia">
        <Skeleton className="h-[200px]" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24" />
      </div>
    );
  const { cwiczenie: c, statystyki: st } = q.data;
  const main = c.partie.filter((p) => p.rola === "glowna").map((p) => p.nazwa);
  const aux = c.partie.filter((p) => p.rola === "pomocnicza").map((p) => p.nazwa);
  const rec = st.rekord_e1rm ?? st.rekord_1rm;
  let recText: React.ReactNode = null;
  if (c.typ_pomiaru === "czas" && st.rekord_czasu) recText = formatSeconds(st.rekord_czasu.czas_s);
  else if (c.typ_pomiaru === "powtorzenia" && st.rekord_powtorzen)
    recText = `${st.rekord_powtorzen.powtorzenia} powt.`;
  else if (rec)
    recText = (
      <>
        {formatLoad(rec.ciezar_kg, c.tryb_obciazenia)}{" "}
        <span className="text-[20px]">× {rec.powtorzenia}</span>
      </>
    );
  const isVideo = c.media_url && PLACEHOLDER_HOSTS.some((h) => c.media_url!.includes(h));
  return (
    <article aria-labelledby="cw-tytul">
      <div
        className={cx(
          "rounded-[14px] border border-dashed border-line-strong bg-field flex items-center justify-center text-faint text-[13px] tracking-wide",
          compact ? "h-[180px]" : "h-[210px]",
        )}
      >
        {c.media_url && !isVideo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={c.media_url}
            alt={`Technika: ${c.nazwa}`}
            className="h-full w-full object-cover rounded-[14px]"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : c.media_url ? (
          <a
            href={c.media_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-lime underline inline-flex items-center gap-2"
          >
            <Icon name="play" size={18} /> Film z techniką (otwiera się w nowej karcie)
          </a>
        ) : (
          <span className="uppercase">[animacja / zdjęcie techniki]</span>
        )}
      </div>
      <p className="text-muted text-[13px] mt-5">
        {[c.grupa, c.sprzet.nazwa, POZIOM_LABEL[c.poziom]].filter(Boolean).join(" · ")}
      </p>
      <h2 id="cw-tytul" className="text-[24px] font-bold mt-1">
        {c.nazwa}
      </h2>
      {c.status !== "opublikowane" && (
        <div className="mt-2">
          <Chip tone={c.status === "odrzucone" ? "red" : "orange"}>
            {c.status === "oczekuje"
              ? "Czeka na akceptację"
              : c.status === "odrzucone"
                ? "Odrzucone"
                : c.status === "ukryte"
                  ? "Ukryte w katalogu"
                  : "Szkic"}
          </Chip>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2.5 mt-4">
        <div className="rounded-[12px] bg-raised p-3">
          <p className="text-muted text-[11px]">Mięśnie główne</p>
          <p className="font-semibold text-[14px] mt-1">{main.join(", ") || "—"}</p>
        </div>
        <div className="rounded-[12px] bg-raised p-3">
          <p className="text-muted text-[11px]">Pomocnicze</p>
          <p className="font-semibold text-[14px] mt-1">{aux.join(", ") || "—"}</p>
        </div>
      </div>
      {c.technika.length > 0 && (
        <>
          <h3 className="font-semibold mt-6 mb-2">Technika</h3>
          <ol className="space-y-2 text-[14px] text-ink/90">
            {c.technika.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="text-muted w-4 shrink-0">{i + 1}.</span>
                {t}
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="mt-6 rounded-[14px] bg-orange-soft px-4 py-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] text-orange/80">Twój rekord</p>
          <p className="num text-[30px] text-orange leading-tight">
            {recText ?? (
              <span className="text-[16px] font-sans font-medium">Jeszcze brak – zrób pierwszą serię</span>
            )}
          </p>
          {st.rekord_1rm && c.typ_pomiaru === "ciezar_powtorzenia" && (
            <p className="text-[12px] text-orange/80">
              1RM: {formatLoad(st.rekord_1rm.wartosc, c.tryb_obciazenia)} · e1RM:{" "}
              {st.rekord_e1rm ? formatNumber(st.rekord_e1rm.wartosc, 1) + " kg" : "—"}
            </p>
          )}
        </div>
        <Link
          href={`/postepy?cwiczenie=${c.id}`}
          className="text-lime text-[14px] whitespace-nowrap hover:underline"
        >
          Wykres →
        </Link>
      </div>
      {st.ostatni_trening && (
        <p className="text-muted text-[13px] mt-3">
          Ostatnio {formatDayMonthLong(st.ostatni_trening.data)}:{" "}
          {st.ostatni_trening.serie
            .filter((s) => s.typ === "robocza")
            .map((s) =>
              c.typ_pomiaru === "czas"
                ? formatSeconds(s.czas_s)
                : c.typ_pomiaru === "powtorzenia"
                  ? `${s.powtorzenia}`
                  : `${formatNumber(s.ciezar_kg ?? 0)}×${s.powtorzenia}`,
            )
            .join(", ")}
        </p>
      )}
      <div className="flex gap-2.5 mt-5">
        <Button className="flex-1" disabled={c.status !== "opublikowane"} onClick={() => setAdd(true)}>
          Dodaj do planu
        </Button>
        <ButtonLink
          href={st.ostatni_trening ? `/historia/${st.ostatni_trening.trening_id}` : "/historia"}
          variant="secondary"
        >
          Historia
        </ButtonLink>
      </div>
      <AddToPlanDialog open={add} onClose={() => setAdd(false)} exercise={c} />
    </article>
  );
}
