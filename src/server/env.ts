/** Konfiguracja z zmiennych środowiskowych (bez sekretów w kodzie). */
export const env = {
  appUrl: process.env.APP_URL ?? "http://localhost:3000",
  isProd: process.env.NODE_ENV === "production",
  smtp: {
    host: process.env.SMTP_HOST ?? "localhost",
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || undefined,
    password: process.env.SMTP_PASSWORD || undefined,
    from: process.env.MAIL_FROM ?? "SERIA <no-reply@seria.local>",
  },

  disableRateLimit: process.env.SERIA_DISABLE_RATE_LIMIT === "1", // TYLKO testy E2E – nigdy na produkcji
};
