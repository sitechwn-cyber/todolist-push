// Prüft kalender-logik.mjs ohne Netz: node test-kalender.mjs
// Liegt die Todolist daneben, wird zusätzlich verglichen, ob App und Skript gleich rechnen.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mailKey, kalHash, sollImKalender, eventKoerper, wasTun, hatArbeit, abgleichen } from "./kalender-logik.mjs";

const zeit = { jetzt: 10_000_000, heute: "2026-12-18" };
const A = (x = {}) => ({ titel: "T", art: "test", von: "eltern", faellig: "2026-12-20", erinnerung: 60, kal: true, erledigt: false, erstellt: 1, ...x });

// Nachgebauter Kalender + Datenbank
function welt(aufgaben, verwaist = {}, termine = {}) {
  const w = { aufgaben, verwaist, termine, n: 0, stoerung: null, vorMerken: null };
  w.api = async (rest, methode, koerper) => {
    if (w.stoerung) return { ok: false, status: w.stoerung, grund: "x", daten: {} };
    const id = rest.split("?")[0].slice(1);
    if (methode === "POST") { const neu = "e" + ++w.n; termine[neu] = koerper; return { ok: true, status: 200, daten: { id: neu } }; }
    if (!termine[id]) return { ok: false, status: 404, grund: "notFound", daten: {} };
    if (methode === "PUT") termine[id] = koerper; else delete termine[id];
    return { ok: true, status: 200, daten: {} };
  };
  w.db = {
    merken: async (id, eventId, hash) => {
      w.vorMerken?.(); const x = aufgaben[id];
      if (x && !x.eventId) Object.assign(x, { eventId, kalHash: hash });
      return x?.eventId === eventId;
    },
    hashSetzen: async (id, e, hash) => { if (aufgaben[id]?.eventId === e) aufgaben[id].kalHash = hash; },
    loesen: async (id, e) => { if (aufgaben[id]?.eventId === e) { delete aufgaben[id].eventId; delete aufgaben[id].kalHash; } },
    verwaistWeg: async (e) => { delete verwaist[e]; },
  };
  w.lauf = () => abgleichen({ aufgaben, verwaist, zeit, api: w.api, db: w.db });
  return w;
}
const anzahl = (w) => Object.keys(w.termine).length;

const faelle = {
  "anlegen, zweiter Lauf ändert nichts": async () => {
    const w = welt({ a: A() }); await w.lauf(); assert.equal(anzahl(w), 1);
    const z = await w.lauf(); assert.deepEqual([z.angelegt, z.geaendert, z.entfernt], [0, 0, 0]); assert.equal(anzahl(w), 1);
    assert.equal(hatArbeit(w.aufgaben, w.verwaist, zeit), false);
  },
  "ändern": async () => {
    const w = welt({ a: A() }); await w.lauf(); w.aufgaben.a.titel = "Neu"; await w.lauf();
    assert.equal(w.termine.e1.summary, "📝 Test: Neu"); assert.equal(anzahl(w), 1);
  },
  "erledigt entfernt, wieder offen legt neu an": async () => {
    const w = welt({ a: A() }); await w.lauf(); w.aufgaben.a.erledigt = true; await w.lauf();
    assert.equal(anzahl(w), 0); assert.equal(w.aufgaben.a.eventId, undefined);
    w.aufgaben.a.erledigt = false; await w.lauf(); assert.equal(anzahl(w), 1);
  },
  "gelöschte Aufgabe (verwaist), auch wenn der Termin schon fehlt": async () => {
    const w = welt({}, { e1: true, e9: true }, { e1: {}, fremd: {} }); await w.lauf();
    assert.deepEqual(Object.keys(w.termine), ["fremd"]); assert.deepEqual(w.verwaist, {});
  },
  "im Kalender gelöschter Termin kommt nach Änderung wieder": async () => {
    const w = welt({ a: A() }); await w.lauf(); delete w.termine.e1; w.aufgaben.a.titel = "Neu";
    await w.lauf(); await w.lauf(); assert.equal(anzahl(w), 1);
  },
  "kein Doppel, wenn die App gleichzeitig einträgt": async () => {
    const w = welt({ a: A() }, {}, { app: {} }); w.vorMerken = () => { w.aufgaben.a.eventId = "app"; };
    await w.lauf(); assert.deepEqual(Object.keys(w.termine), ["app"]);
  },
  "kein Rest, wenn die Aufgabe währenddessen gelöscht wird": async () => {
    const w = welt({ a: A() }); w.vorMerken = () => { delete w.aufgaben.a; };
    await w.lauf(); assert.equal(anzahl(w), 0); assert.deepEqual(w.aufgaben, {});
  },
  "Datenbankfehler nach dem Anlegen nimmt den Termin zurück": async () => {
    const w = welt({ a: A() }); w.vorMerken = () => { throw new Error("db"); };
    await assert.rejects(w.lauf()); assert.equal(anzahl(w), 0);
  },
  "Störung bei Google: Merker bleiben stehen": async () => {
    const w = welt({ a: A({ eventId: "e1", kalHash: "alt" }), b: A({ erledigt: true, eventId: "e2" }) }, { e3: true });
    w.stoerung = 403; const z = await w.lauf();
    assert.equal(z.fehler.length, 3); assert.equal(w.aufgaben.a.eventId, "e1"); assert.equal(w.aufgaben.b.eventId, "e2"); assert.deepEqual(w.verwaist, { e3: true });
  },
  "nicht eintragen: ohne Haken, ohne Datum, vergangen, ganz frisch": () => {
    for (const x of [{ kal: false }, { faellig: undefined }, { faellig: "2026-12-17" }, { erstellt: zeit.jetzt - 5000 }]) assert.equal(wasTun(A(x), zeit), null);
    assert.equal(wasTun(A({ faellig: "2026-12-18" }), zeit), "anlegen");
  },
  "Zeiten: ganztägig über Jahreswechsel, 30 Minuten über Mitternacht": () => {
    assert.deepEqual(eventKoerper(A({ faellig: "2026-12-31" })).end, { date: "2027-01-01" });
    const b = eventKoerper(A({ faellig: "2026-12-31", uhrzeit: "23:45" }));
    assert.equal(b.start.dateTime, "2026-12-31T23:45:00"); assert.equal(b.end.dateTime, "2027-01-01T00:15:00");
  },
  "App und Skript rechnen gleich": () => {
    const datei = new URL("../Todolist/index.html", import.meta.url);
    if (!existsSync(datei)) { console.log("   (Todolist nicht daneben – übersprungen)"); return; }
    const html = readFileSync(datei, "utf8").replace(/\r\n/g, "\n");
    const stueck = (von, bis) => { const i = html.indexOf(von), j = html.indexOf(bis, i); assert.ok(i > 0 && j > i, von); return html.slice(i, j); };
    const zeileMit = (s) => html.split("\n").find((z) => z.startsWith(s)) || assert.fail(s);
    const app = new Function(`const pad = (n) => String(n).padStart(2, "0");
      const datumKey = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      ${zeileMit("function addTage")}\n${zeileMit("const mailKey")}\n${stueck("function momentVon", "\n}")}\n}
      ${stueck("const ART = {", "};")}};\n${zeileMit("const kalHash")}\n${zeileMit("const sollImKalender")}
      ${stueck("function kalErinnerungen", "function eventKoerper")}
      ${stueck("function eventKoerper", "\n}")}\n}
      return { mailKey, kalHash, sollImKalender, eventKoerper };`)();
    assert.equal(mailKey(" A.b@C.de "), app.mailKey(" A.b@C.de "));
    for (const art of ["hausaufgabe", "test", "aufgabe", "termin"]) for (const x of [{}, { uhrzeit: "08:05" }, { uhrzeit: "23:45", fach: "Mathe", notiz: "N" }, { erledigt: true }, { kal: false }, { erinnerung: -1 }]) {
      const a = A({ art, ...x });
      assert.equal(kalHash(a), app.kalHash(a)); assert.equal(sollImKalender(a), app.sollImKalender(a));
      const { status, reminders, ...wir } = eventKoerper(a), { reminders: r2, ...sie } = app.eventKoerper(a);
      assert.deepEqual(wir, sie);
    }
  },
};
for (const [name, f] of Object.entries(faelle)) { await f(); console.log("ok  " + name); }
