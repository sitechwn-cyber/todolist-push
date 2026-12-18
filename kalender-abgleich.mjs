// Trägt die Aufgaben der Todolist in die Google Kalender der Kinder ein, ändert und löscht sie.
// Läuft nach sende.mjs im selben Ablauf (.github/workflows/push.yml).
// Entscheidungen: kalender-logik.mjs · Einrichtung: GOOGLE-CALENDAR-SETUP.md
//   --probe  zeigt nur die Zahl der anstehenden Einträge (braucht nur den Firebase-Zugang).
// Das GitHub-Protokoll ist ÖFFENTLICH: nur „Kind 1/2/3“ und Zahlen ausgeben.
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { secretLesen, kalenderVerbinden } from "./google-kalender.mjs";
import { mailKey, wasTun, hatArbeit, abgleichen } from "./kalender-logik.mjs";

const PROBE = process.argv.includes("--probe");
const zugang = process.env.FIREBASE_SERVICE_ACCOUNT
  || (process.env.FIREBASE_SERVICE_ACCOUNT_DATEI && readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_DATEI, "utf8"));
if (!zugang) { console.error("Kein Dienstkonto-Schlüssel (FIREBASE_SERVICE_ACCOUNT)."); process.exit(1); }

let fehler = 0;
// Nur die Fehlerart ausgeben: Meldungen von Firebase enthalten Pfade mit Mailadressen.
const melde = (wer, e) => { fehler++; console.log(`::warning::Kalender ${wer}: ${e.name || "Fehler"} ${e.code || ""}`.trim()); };

try {
  initializeApp({ credential: cert(JSON.parse(zugang)), databaseURL: "https://todolist-sitech-default-rtdb.europe-west1.firebasedatabase.app" });
  const datenbank = getDatabase();
  const lies = async (p) => (await datenbank.ref(p).get()).val() || {};
  const [erlaubt, aufgaben, verwaist] = await Promise.all(["erlaubt", "aufgaben", "verwaist"].map(lies));
  const jetzt = Date.now();
  const zeit = { jetzt, heute: new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(jetzt) };

  if (PROBE) {
    Object.keys(erlaubt).forEach((k, i) => {
      const n = {};
      for (const a of Object.values(aufgaben[k] || {})) { const t = wasTun(a, zeit); if (t) n[t] = (n[t] || 0) + 1; }
      console.log(`PROBE Freigeschaltetes Kind ${i + 1}: ${Object.keys(aufgaben[k] || {}).length} Einträge, zu tun ${JSON.stringify(n)}, verwaist ${Object.keys(verwaist[k] || {}).length}`);
    });
  } else {
    let verbindung; // erst anmelden, wenn es wirklich etwas zu tun gibt
    for (const [i, kalender] of Object.values(secretLesen("KINDER_KALENDER")).entries()) {
      const wer = `Kind ${i + 1}`, kind = mailKey(kalender);
      if (!erlaubt[kind]) { console.log(`::warning::Kalender ${wer}: Kalender-Adresse passt zu keinem freigeschalteten Kind`); fehler++; continue; }
      if (!hatArbeit(aufgaben[kind], verwaist[kind], zeit)) { console.log(`${wer}: nichts zu tun`); continue; }
      try {
        verbindung ??= await kalenderVerbinden(secretLesen("GOOGLE_CALENDAR_SA"));
        // Transaktion auf die ganze Aufgabe: ein einfaches update() würde eine inzwischen
        // gelöschte Aufgabe als Rest wieder anlegen. Beim ersten Versuch kann x null sein,
        // obwohl es Daten gibt – null zurückgeben, dann fragt Firebase mit dem echten Stand nach.
        const aendern = async (id, f) => (await datenbank.ref(`aufgaben/${kind}/${id}`).transaction((x) => x && f(x), undefined, false)).snapshot.val();
        const z = await abgleichen({
          aufgaben: aufgaben[kind], verwaist: verwaist[kind], zeit,
          api: (rest, methode, koerper) => verbindung(kalender, rest, methode, koerper),
          db: {
            merken: async (id, eventId, kalHash) => (await aendern(id, (x) => (x.eventId ? x : { ...x, eventId, kalHash })))?.eventId === eventId,
            hashSetzen: (id, eventId, kalHash) => aendern(id, (x) => (x.eventId === eventId ? { ...x, kalHash } : x)),
            loesen: (id, eventId) => aendern(id, (x) => (x.eventId === eventId ? { ...x, eventId: null, kalHash: null } : x)),
            verwaistWeg: (eventId) => datenbank.ref(`verwaist/${kind}/${eventId}`).remove(),
          },
        });
        console.log(`${wer}: ${z.angelegt} angelegt, ${z.geaendert} geändert, ${z.entfernt} entfernt`);
        if (z.fehler.length) { fehler++; console.log(`::warning::Kalender ${wer}: ${z.fehler.length} Fehler (${[...new Set(z.fehler)].join("; ")})`); }
      } catch (e) { melde(wer, e); }
    }
  }
} catch (e) { melde("Abgleich", e); }
process.exit(fehler ? 1 : 0);
