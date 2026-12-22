/** Przed testami integracyjnymi: czysta baza testowa (TEST_DATABASE_URL) + migracje + seed. Baza deweloperska nie jest dotykana. */
import { resetTestDb } from "../reset-db";

export default function setup() {
  resetTestDb({ seed: true });
}
