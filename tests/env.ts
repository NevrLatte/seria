/** Minimalny loader .env dla narzędzi testowych (bez zależności). Nie nadpisuje zmiennych już ustawionych. */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function loadEnv(file = path.join(process.cwd(), ".env")) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trimStart().startsWith("#")) continue;
    const v = m[2].replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

export function testDbUrl() {
  loadEnv();
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Ustaw TEST_DATABASE_URL (osobna baza – zostanie wyczyszczona).");
  if (url === process.env.DATABASE_URL)
    throw new Error("TEST_DATABASE_URL nie może wskazywać na bazę deweloperską.");
  return url;
}
