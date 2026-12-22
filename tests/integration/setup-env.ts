/** Ustawia DATABASE_URL na bazę testową, zanim moduły serwera utworzą klienta Prisma. */
import { testDbUrl } from "../env";

if (!process.env.SERIA_TEST_DB_READY) {
  process.env.DATABASE_URL = testDbUrl();
  process.env.SERIA_TEST_DB_READY = "1";
}
// NODE_ENV=test – bez logów zapytań; Prisma globalny klient współdzielony w obrębie pliku
