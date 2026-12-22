/**
 * Odtwarza bazę deweloperską od zera: DROP SCHEMA public → migracje → seed (dane fikcyjne).
 * Usuwa WSZYSTKIE dane z bazy wskazanej przez DATABASE_URL, dlatego wymaga flagi --tak
 * i odmawia działania przy NODE_ENV=production.
 *   npm run db:reset -- --tak
 */
import { execSync } from "node:child_process";
import { loadEnv } from "../tests/env";

loadEnv();
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Brak DATABASE_URL");
if (process.env.NODE_ENV === "production")
  throw new Error("db:reset jest zablokowany w środowisku produkcyjnym.");
if (!process.argv.includes("--tak")) {
  console.error(
    `To polecenie usunie wszystkie dane z bazy ${new URL(url).pathname.slice(1)} na ${new URL(url).host}.\nUruchom ponownie z potwierdzeniem: npm run db:reset -- --tak`,
  );
  process.exit(1);
}
const env = { ...process.env } as NodeJS.ProcessEnv;
execSync("npx prisma db execute --stdin --schema prisma/schema.prisma", {
  input: "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;",
  env,
  stdio: ["pipe", "inherit", "inherit"],
});
execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
execSync("npx tsx prisma/seed.ts", { env, stdio: "inherit" });
console.log("Baza odtworzona i zasilona danymi demonstracyjnymi.");
