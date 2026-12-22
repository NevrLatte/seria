const PL: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

/** Klucz wyszukiwania: małe litery, bez polskich znaków i diakrytyków, pojedyncze spacje. */
export function searchKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (c) => PL[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(s: string): string {
  return (
    searchKey(s)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "cwiczenie"
  );
}

/** Ochrona przed CSV formula injection + poprawne cudzysłowy. */
export function csvCell(v: unknown, sep = ";"): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
  if (s.includes(sep) || s.includes('"') || s.includes("\n") || s.includes("\r"))
    s = `"${s.replace(/"/g, '""')}"`;
  return s;
}
