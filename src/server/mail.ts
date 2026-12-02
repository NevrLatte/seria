import nodemailer from "nodemailer";
import { env } from "./env";

let transport: nodemailer.Transporter | null = null;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.password } : undefined,
  });
  return transport;
}

function layout(title: string, body: string, cta?: { href: string; label: string }) {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${cta.href}" style="background:#c9f25c;color:#111315;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none">${cta.label}</a></p><p style="color:#8b9096;font-size:12px">Jeśli przycisk nie działa, skopiuj link: ${cta.href}</p>`
    : "";
  return `<!doctype html><html lang="pl"><body style="background:#111315;color:#eeeeec;font-family:Inter,Arial,sans-serif;padding:32px">
<div style="max-width:520px;margin:0 auto;background:#1a1d20;border:1px solid #2a2e33;border-radius:16px;padding:28px">
<p style="font-weight:800;letter-spacing:2px;color:#c9f25c;margin:0 0 20px">◎ SERIA</p>
<h1 style="font-size:20px;margin:0 0 12px">${title}</h1>${body}${button}
<p style="color:#8b9096;font-size:12px;margin-top:28px">Każda seria się liczy.</p></div></body></html>`;
}

async function send(to: string, subject: string, html: string, text: string) {
  try {
    await getTransport().sendMail({ from: env.smtp.from, to, subject, html, text });
  } catch (e) {
    // nie logujemy treści (zawiera token), tylko fakt błędu
    console.error("[mail] nie udało się wysłać wiadomości:", e instanceof Error ? e.message : e);
  }
}

export async function sendVerificationMail(to: string, name: string, token: string) {
  const href = `${env.appUrl}/weryfikacja?token=${encodeURIComponent(token)}`;
  await send(
    to,
    "SERIA – potwierdź adres e-mail",
    layout(
      `Cześć ${escapeHtml(name)}!`,
      `<p>Potwierdź adres e-mail, aby aktywować konto. Link jest ważny 24 godziny.</p>`,
      {
        href,
        label: "Potwierdź e-mail",
      },
    ),
    `Potwierdź adres e-mail (link ważny 24 h): ${href}`,
  );
}

export async function sendResetMail(to: string, token: string) {
  const href = `${env.appUrl}/nowe-haslo?token=${encodeURIComponent(token)}`;
  await send(
    to,
    "SERIA – ustaw nowe hasło",
    layout(
      "Reset hasła",
      `<p>Otrzymaliśmy prośbę o zmianę hasła. Link jest jednorazowy i ważny 60 minut. Jeśli to nie Ty, zignoruj wiadomość.</p>`,
      {
        href,
        label: "Ustaw nowe hasło",
      },
    ),
    `Ustaw nowe hasło (link jednorazowy, ważny 60 min): ${href}`,
  );
}

export async function sendAccountExistsMail(to: string) {
  const href = `${env.appUrl}/reset-hasla`;
  await send(
    to,
    "SERIA – próba ponownej rejestracji",
    layout(
      "Masz już konto",
      `<p>Ktoś (być może Ty) próbował założyć konto na ten adres. Jeśli nie pamiętasz hasła, możesz je zresetować.</p>`,
      {
        href,
        label: "Zresetuj hasło",
      },
    ),
    `Masz już konto w SERIA. Reset hasła: ${href}`,
  );
}

function escapeHtml(s: string) {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
