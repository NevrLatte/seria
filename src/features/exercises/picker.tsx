"use client";

import { useMemo, useState } from "react";
import { FilterPill, Icon, Modal } from "@/components/ui";
import { searchKey } from "@/lib/text";

export interface PickItem {
  id: string;
  nazwa: string;
  grupa: string | null;
  sprzet: string;
  status?: string;
}

const GROUPS = ["Klatka", "Plecy", "Nogi", "Barki", "Ramiona", "Brzuch"];

/** Wybór ćwiczenia z listy (działa offline – lista przekazana z pakietu lub katalogu). */
export function ExercisePicker({
  open,
  onClose,
  items,
  onPick,
  title = "Dodaj ćwiczenie",
  exclude = [],
}: {
  open: boolean;
  onClose: () => void;
  items: PickItem[];
  onPick: (id: string) => void;
  title?: string;
  exclude?: string[];
}) {
  const [q, setQ] = useState("");
  const [g, setG] = useState<string | null>(null);
  const list = useMemo(() => {
    const words = searchKey(q).split(" ").filter(Boolean);
    return items.filter((i) => (!g || i.grupa === g) && words.every((w) => searchKey(i.nazwa).includes(w)));
  }, [items, q, g]);
  return (
    <Modal open={open} onClose={onClose} title={title} size="md" sheet>
      <div className="sticky top-0 bg-card pb-3 z-10">
        <label className="relative block">
          <span className="sr-only">Szukaj ćwiczenia</span>
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            className="field pl-10"
            placeholder="Szukaj, np. przysiad"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <div className="flex gap-2 mt-3 scroll-x pb-1">
          <FilterPill active={!g} onClick={() => setG(null)}>
            Wszystkie
          </FilterPill>
          {GROUPS.map((x) => (
            <FilterPill key={x} active={g === x} onClick={() => setG(x)}>
              {x}
            </FilterPill>
          ))}
        </div>
      </div>
      {list.length === 0 ? (
        <p className="text-muted text-center py-8">Brak ćwiczeń dla tych filtrów.</p>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((i) => {
            const used = exclude.includes(i.id);
            return (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(i.id);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 py-3 text-left hover:bg-raised rounded-[10px] px-2"
                >
                  <span className="w-10 h-10 rounded-[10px] bg-raised text-lime inline-flex items-center justify-center shrink-0">
                    <Icon name="dumbbell" size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold truncate">{i.nazwa}</span>
                    <span className="block text-muted text-[13px]">
                      {[i.grupa, i.sprzet].filter(Boolean).join(" · ")}
                      {i.status && i.status !== "opublikowane" && " · Twoja propozycja"}
                      {used && " · już w treningu"}
                    </span>
                  </span>
                  <Icon name="plus" size={18} className="text-muted" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
