// Prüft, ob das Dienstkonto in die Kalender der Kinder schreiben darf:
// Berechtigung lesen, Probetermin eintragen, sofort wieder löschen.
// Das GitHub-Protokoll ist ÖFFENTLICH: nur „Kind 1/2/3“ ausgeben (Reihenfolge wie im
// Secret KINDER_KALENDER), nie Namen, Adressen oder Antworttexte von Google.
import { secretLesen, kalenderVerbinden } from "./google-kalender.mjs";

const kalender = Object.values(secretLesen("KINDER_KALENDER"));
let api;
try { api = await kalenderVerbinden(secretLesen("GOOGLE_CALENDAR_SA")); }
catch (e) { console.error(e.message); process.exit(1); }
console.log("Dienstkonto angemeldet: ok");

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
