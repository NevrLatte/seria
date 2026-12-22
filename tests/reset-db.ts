/** Czyści bazę testową (DROP SCHEMA), wdraża migracje i (opcjonalnie) ładuje seed. Używane przez testy integracyjne i E2E. */
import { execSync } from "node:child_process";
import { testDbUrl } from "./env";

export function resetTestDb({ seed }: { seed: boolean }) {
  const url = testDbUrl();
  const env = { ...process.env, DATABASE_URL: url, NODE_ENV: "test" } as NodeJS.ProcessEnv;
  execSync("npx prisma db execute --stdin --schema prisma/schema.prisma", {
    input: "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;",
    env,
    stdio: ["pipe", "ignore", "inherit"],
  });
  execSync("npx prisma migrate deploy", { env, stdio: ["ignore", "ignore", "inherit"] });
  if (seed) execSync("npx tsx prisma/seed.ts", { env, stdio: ["ignore", "ignore", "inherit"] });
}

if (process.argv[1]?.endsWith("reset-db.ts")) resetTestDb({ seed: process.argv.includes("--seed") });
