// Zugang zum Google Kalender über das Dienstkonto (Secret GOOGLE_CALENDAR_SA).
// Benutzt von kalender-abgleich.mjs und kalender-test.mjs.
// Das GitHub-Protokoll ist ÖFFENTLICH: nie Antworttexte von Google ausgeben.
import { createSign } from "node:crypto";

export function secretLesen(name) {
  try { return JSON.parse((process.env[name] || "").replace(/^\uFEFF/, "").trim()); }
  catch { console.error(`Secret ${name} fehlt oder ist kein gültiges JSON.`); process.exit(1); }
}

async function zugangHolen(konto) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jetzt = Math.floor(Date.now() / 1000);
  const teil = b64({ alg: "RS256", typ: "JWT" }) + "." + b64({
    iss: konto.client_email, scope: "https://www.googleapis.com/auth/calendar.events",
    aud: "https://oauth2.googleapis.com/token", iat: jetzt, exp: jetzt + 600,
  });
  const unterschrift = createSign("RSA-SHA256").update(teil).sign(konto.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", signal: AbortSignal.timeout(15000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${teil}.${unterschrift}` }),
  });
  if (!r.ok) throw new Error(`Anmeldung des Dienstkontos fehlgeschlagen (${r.status})`);
  return (await r.json()).access_token;
}

// Liefert api(kalenderId, rest, methode, koerper) → { ok, status, grund, daten }
export async function kalenderVerbinden(konto) {
  const token = await zugangHolen(konto);
  return async function api(id, rest, method = "GET", body) {
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events${rest}`, {
      method, signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const daten = r.status === 204 ? {} : await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, grund: daten.error?.errors?.[0]?.reason || "", daten };
  };
}
