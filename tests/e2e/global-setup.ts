import { resetTestDb } from "../reset-db";

export default async function globalSetup() {
  resetTestDb({ seed: true });
}
