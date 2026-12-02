import { api } from "@/server/http";
import { dictionaries } from "@/server/exercises";

export const GET = api.user(async () => dictionaries());
