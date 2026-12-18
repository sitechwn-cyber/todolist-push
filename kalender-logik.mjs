// Abgleich Todolist → Google Kalender eines Kindes. Ohne Netz- und Datenbankzugriff
// (beides wird hereingereicht), damit test-kalender.mjs alles prüfen kann.
//
// WICHTIG: kalHash(), sollImKalender() und der Aufbau des Termins sind dieselbe Rechnung
// wie in ..\Todolist\index.html. Beide Seiten arbeiten mit denselben Merkern
// (eventId, kalHash) – weichen sie ab, überschreiben sie sich gegenseitig die Termine.

const ART = {
  hausaufgabe: "📚 Hausaufgabe", test: "📝 Test", aufgabe: "🏠 Aufgabe", termin: "🗓️ Termin",
};
export const mailKey = (mail) => String(mail || "").trim().toLowerCase().replace(/\./g, ",");
export const kalHash = (a) => JSON.stringify([a.titel, a.art, a.fach || "", a.notiz || "", a.faellig || "", a.uhrzeit || "", a.erinnerung]);
export const sollImKalender = (a) => !!(a.kal && a.faellig && !a.erledigt);

// Die App auf dem Gerät des Kindes trägt eigene Einträge sofort selbst ein. So lange
// warten, damit nicht beide gleichzeitig einen Termin anlegen.
export const WARTEN = 60000;

export function eventKoerper(a) {
  const b = {
    status: "confirmed",
    summary: `${ART[a.art] || ART.aufgabe}: ${a.titel}`,
    description: [a.fach ? "Fach: " + a.fach : "", a.notiz || "", "Aus der Todolist-App"].filter(Boolean).join("\n"),
    // Erinnerungen gelten bei Google nur für das Konto, das sie setzt – hier also nur für das
    // Dienstkonto, nie für das Kind. Das Kind wird über die Push-Nachricht erinnert (sende.mjs).
    reminders: { useDefault: false, overrides: [] },
  };
  const [y, m, d] = a.faellig.split("-").map(Number);
  if (a.uhrzeit) {
    const [h, mi] = a.uhrzeit.split(":").map(Number);
    const lokal = (min) => new Date(Date.UTC(y, m - 1, d, h, mi + min)).toISOString().slice(0, 19);
    b.start = { dateTime: lokal(0), timeZone: "Europe/Berlin" };
    b.end = { dateTime: lokal(30), timeZone: "Europe/Berlin" };
  } else {
    b.start = { date: a.faellig };
    b.end = { date: new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10) };
  }
  return b;
}

// Was ist für eine Aufgabe zu tun? "anlegen" | "aendern" | "entfernen" | null
export function wasTun(a, { jetzt, heute }) {
  if (!a || !a.titel) return null;
  if (!sollImKalender(a)) return a.eventId ? "entfernen" : null;
  if (a.eventId) return a.kalHash === kalHash(a) ? null : "aendern";
  if (a.faellig < heute) return null;                       // Vergangenes nicht nachtragen
  if (a.erstellt && jetzt - a.erstellt < WARTEN) return null;
  return "anlegen";
}

export const hatArbeit = (aufgaben, verwaist, zeit) =>
  Object.keys(verwaist || {}).length > 0 || Object.values(aufgaben || {}).some((a) => wasTun(a, zeit));

// api(rest, methode, koerper) → { ok, status, grund, daten }   (Kalender dieses Kindes)
// db: merken(id, eventId, hash) → true, wenn der Termin jetzt an der Aufgabe hängt
//     hashSetzen(id, eventId, hash), loesen(id, eventId), verwaistWeg(eventId)
export async function abgleichen({ aufgaben, verwaist, zeit, api, db }) {
  const z = { angelegt: 0, geaendert: 0, entfernt: 0, fehler: [] };
  const weg = (r) => r.ok || r.status === 404 || r.status === 410;
  const loeschen = (eventId) => api(`/${encodeURIComponent(eventId)}?sendUpdates=none`, "DELETE");
  const fehler = (was, r) => z.fehler.push(`${was} ${r.status} ${r.grund}`.trim());

  for (const eventId of Object.keys(verwaist || {})) {
    const r = await loeschen(eventId);
    if (weg(r)) { await db.verwaistWeg(eventId); z.entfernt++; } else fehler("Löschen", r);
  }
  for (const [id, a] of Object.entries(aufgaben || {})) {
    const tun = wasTun(a, zeit);
    if (tun === "anlegen") {
      const r = await api("?sendUpdates=none", "POST", eventKoerper(a));
      if (!r.ok) { fehler("Anlegen", r); continue; }
      // Inzwischen gelöscht oder von der App selbst eingetragen → unseren Termin zurücknehmen.
      let haengt = false;
      try { haengt = await db.merken(id, r.daten.id, kalHash(a)); }
      catch (e) { await loeschen(r.daten.id); throw e; }
      if (haengt) z.angelegt++;
      else { const l = await loeschen(r.daten.id); if (!weg(l)) fehler("Zurücknehmen", l); }
    } else if (tun === "aendern") {
      // PUT ersetzt komplett – PATCH behielte beim Wechsel ganztägig <-> Uhrzeit beides.
      const r = await api(`/${encodeURIComponent(a.eventId)}?sendUpdates=none`, "PUT", eventKoerper(a));
      if (r.ok) { await db.hashSetzen(id, a.eventId, kalHash(a)); z.geaendert++; }
      else if (weg(r)) await db.loesen(id, a.eventId);      // Termin fehlt → nächster Lauf legt neu an
      else fehler("Ändern", r);
    } else if (tun === "entfernen") {
      const r = await loeschen(a.eventId);
      if (weg(r)) { await db.loesen(id, a.eventId); z.entfernt++; } else fehler("Löschen", r);
    }
  }
  return z;
}
