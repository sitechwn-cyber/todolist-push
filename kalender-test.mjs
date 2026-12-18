// Prüft, ob das Dienstkonto in die Kalender der Kinder schreiben darf:
// Berechtigung lesen, Probetermin eintragen, sofort wieder löschen.
// Das GitHub-Protokoll ist ÖFFENTLICH: nur „Kind 1/2/3“ ausgeben (Reihenfolge wie im
// Secret KINDER_KALENDER), nie Namen, Adressen oder Antworttexte von Google.
import { createSign } from "node:crypto";

const lies = (name) => {
  try { return JSON.parse((process.env[name] || "").replace(/^\uFEFF/, "").trim()); }
  catch { console.error(`Secret ${name} fehlt oder ist kein gültiges JSON.`); process.exit(1); }
};
const konto = lies("GOOGLE_CALENDAR_SA");
const kalender = Object.values(lies("KINDER_KALENDER"));

async function zugangHolen() {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jetzt = Math.floor(Date.now() / 1000);
  const teil = b64({ alg: "RS256", typ: "JWT" }) + "." + b64({
    iss: konto.client_email, scope: "https://www.googleapis.com/auth/calendar.events",
    aud: "https://oauth2.googleapis.com/token", iat: jetzt, exp: jetzt + 600,
  });
  const unterschrift = createSign("RSA-SHA256").update(teil).sign(konto.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${teil}.${unterschrift}` }),
  });
  if (!r.ok) { console.error(`Anmeldung des Dienstkontos fehlgeschlagen (${r.status}).`); process.exit(1); }
  return (await r.json()).access_token;
}

const token = await zugangHolen();
console.log("Dienstkonto angemeldet: ok");

async function api(id, rest, method = "GET", body) {
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events${rest}`, {
    method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const daten = r.status === 204 ? {} : await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, grund: daten.error?.errors?.[0]?.reason || "", daten };
}

let fehler = 0;
for (const [i, id] of kalender.entries()) {
  const wer = `Kind ${i + 1}`;
  const lesen = await api(id, "?maxResults=1&fields=accessRole");
  if (!lesen.ok) {
    console.log(`${wer}: NICHT freigegeben (${lesen.status} ${lesen.grund})`); fehler++; continue;
  }
  if (!["writer", "owner"].includes(lesen.daten.accessRole)) {
    console.log(`${wer}: freigegeben, aber nur „${lesen.daten.accessRole}“ – es fehlt „Änderungen an Terminen vornehmen“`); fehler++; continue;
  }
  const start = new Date(Date.now() + 24 * 3600e3), ende = new Date(start.getTime() + 15 * 60e3);
  const neu = await api(id, "?sendUpdates=none", "POST", {
    summary: "Test Todolist (wird gleich gelöscht)",
    start: { dateTime: start.toISOString() }, end: { dateTime: ende.toISOString() },
    reminders: { useDefault: false },
  });
  if (!neu.ok) { console.log(`${wer}: Eintragen fehlgeschlagen (${neu.status} ${neu.grund})`); fehler++; continue; }
  const weg = await api(id, `/${neu.daten.id}?sendUpdates=none`, "DELETE");
  if (!weg.ok) { console.log(`${wer}: eingetragen, aber Löschen fehlgeschlagen (${weg.status} ${weg.grund})`); fehler++; continue; }
  console.log(`${wer}: ok (eingetragen und wieder gelöscht)`);
}
process.exit(fehler ? 1 : 0);
