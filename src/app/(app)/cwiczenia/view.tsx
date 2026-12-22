"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/layout/app-shell";
import {
  ButtonLink,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  FilterPill,
  Icon,
  Skeleton,
  cx,
} from "@/components/ui";
import { ExerciseDetail } from "@/features/exercises/detail";
import { useCatalog, useDictionaries } from "@/features/exercises/queries";
import { POZIOM_LABEL, plural } from "@/lib/format";
import { searchKey } from "@/lib/text";

export function CatalogView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const catalog = useCatalog();
  const dict = useDictionaries();
  const [q, setQ] = useState(params.get("q") ?? "");
  const grupa = params.get("grupa");
  const sprzet = params.get("sprzet");
  const selected = params.get("c");

  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params.toString());
    if (v) p.set(k, v);
    else p.delete(k);
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) setParam("q", q || null);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const items = useMemo(() => {
    const all = catalog.data?.items ?? [];
    const words = searchKey(q).split(" ").filter(Boolean);
    const g = dict.data?.grupy.find((x) => String(x.id) === grupa);
    return all.filter(
      (c) =>
        words.every((w) => searchKey(c.nazwa).includes(w)) &&
        (!g || c.grupa === g.nazwa || c.partie.some((p) => p.rola === "glowna" && p.grupa === g.nazwa)) &&
        (!sprzet || String(c.sprzet.id) === sprzet),
    );
  }, [catalog.data, q, grupa, sprzet, dict.data]);
  const current = selected ?? items[0]?.slug ?? null;

  return (
    <>
      <AppHeader
        title={
          <>
            <span className="lg:hidden">Ćwiczenia</span>
            <span className="hidden lg:inline">Baza ćwiczeń</span>
          </>
        }
        sub={
          catalog.data
            ? `${items.length} z ${catalog.data.total} ${plural(catalog.data.total, "ćwiczenia", "ćwiczeń", "ćwiczeń")}`
            : " "
        }
        actions={
          <ButtonLink href="/cwiczenia/zaproponuj" variant="secondary" icon="plus">
            Zaproponuj ćwiczenie
          </ButtonLink>
        }
      />
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <label className="relative flex-1">
          <span className="sr-only">Szukaj ćwiczenia</span>
          <Icon name="search" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            className="field pl-11"
            placeholder="Szukaj po nazwie, np. wyciskanie"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-3">
          <span className="text-muted text-[14px]">Sprzęt</span>
          <select
            className="field sm:w-[180px] appearance-none"
            value={sprzet ?? ""}
            onChange={(e) => setParam("sprzet", e.target.value || null)}
          >
            <option value="">Dowolny</option>
            {dict.data?.sprzet.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nazwa}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        className="flex gap-2 scroll-x mb-5 -mx-4 px-4 lg:mx-0 lg:px-0"
        role="group"
        aria-label="Partia mięśniowa"
      >
        <FilterPill active={!grupa} onClick={() => setParam("grupa", null)}>
          Wszystkie
        </FilterPill>
        {dict.data?.grupy.map((g) => (
          <FilterPill
            key={g.id}
            active={grupa === String(g.id)}
            onClick={() => setParam("grupa", String(g.id))}
          >
            {g.nazwa}
          </FilterPill>
        ))}
      </div>

      {catalog.isError && !catalog.data ? (
        <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
      ) : !catalog.data ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon="search" title="Nic nie znaleziono">
          Zmień filtry albo zaproponuj nowe ćwiczenie – administrator je sprawdzi.
        </EmptyState>
      ) : (
        <div className="grid xl:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
          {/* Lista – telefon */}
          <ul className="sm:hidden divide-y divide-line border-t border-line -mx-4 px-4">
            {items.map((c) => (
              <li key={c.id}>
                <Link href={`/cwiczenia/${c.slug}`} className="flex items-center gap-4 py-3.5">
                  <span className="w-12 h-12 rounded-[12px] bg-raised text-lime inline-flex items-center justify-center shrink-0">
                    <Icon name="dumbbell" size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[16px] truncate">{c.nazwa}</span>
                    <span className="block text-muted text-[14px]">
                      {[c.grupa, c.sprzet.nazwa].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Icon name="chevron-right" size={20} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          {/* Siatka – tablet/desktop */}
          <ul className="hidden sm:grid grid-cols-2 gap-3 items-start">
            {items.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/cwiczenia?${new URLSearchParams({ ...Object.fromEntries(params.entries()), c: c.slug }).toString()}`}
                  scroll={false}
                  onClick={(e) => {
                    if (window.matchMedia("(max-width: 1279px)").matches) {
                      e.preventDefault();
                      router.push(`/cwiczenia/${c.slug}`);
                    }
                  }}
                  aria-current={current === c.slug ? "true" : undefined}
                  className={cx(
                    "card block p-4 transition-colors",
                    current === c.slug
                      ? "xl:border-lime xl:border-2 xl:p-[15px]"
                      : "hover:border-line-strong",
                  )}
                >
                  <span className="block font-semibold text-[15px]">{c.nazwa}</span>
                  <span className="flex flex-wrap gap-1.5 mt-2.5">
                    {c.grupa && <Chip>{c.grupa}</Chip>}
                    <Chip>{c.sprzet.nazwa}</Chip>
                    <Chip tone="outline">{POZIOM_LABEL[c.poziom]}</Chip>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <aside className="hidden xl:block sticky top-6" aria-label="Szczegóły ćwiczenia">
            <Card className="p-5">{current && <ExerciseDetail key={current} slug={current} />}</Card>
          </aside>
        </div>
      )}
    </>
  );
}
