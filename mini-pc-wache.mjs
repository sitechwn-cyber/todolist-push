// Wache von außen: Der Mini-PC sendet alle 30 Minuten ein Lebenszeichen an einen geheimen ntfy-Kanal.
// Bleibt es länger als 90 Minuten aus (Strom, Internet, Windows), bekommt Yasin eine Warnung aufs Handy,
// danach eine Entwarnung. Marker "alarm"/"entwarnt" im selben Kanal verhindern Wiederholungen.
// ntfy hebt Nachrichten 12 Stunden auf – bei längerem Ausfall erinnert die Wache also etwa zweimal am Tag.
// Kanalnamen kommen nur aus den GitHub-Secrets und werden nie ausgegeben (Projekt ist öffentlich).
import { pathToFileURL } from "node:url";

const GRENZE_MIN = 90;

// nachrichten: [{time (Sekunden), title}] · Ergebnis: "alarm" | "entwarnt" | null
export function entscheide(nachrichten, jetztSek, stunde) {
  if (stunde < 7 || stunde >= 21) return null; // nachts nicht stören
  const letzte = (t) => Math.max(0, ...nachrichten.filter((n) => n.title === t).map((n) => n.time));
  const lebt = letzte("lebt"), alarm = letzte("alarm"), entwarnt = letzte("entwarnt");
  const alarmOffen = alarm > entwarnt;
  const still = jetztSek - lebt > GRENZE_MIN * 60;
  if (still && !alarmOffen) return "alarm";
  if (!still && alarmOffen) return "entwarnt";
  return null;
}

async function sende(topic, title, message, priority, tag) {
  const a = await fetch("https://ntfy.sh/", { method: "POST", signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ topic, title, message, priority, tags: [tag] }) });
  if (!a.ok) throw new Error("ntfy antwortet mit " + a.status);
}

async function lauf() {
  const kanal = process.env.NTFY_KANAL, leben = process.env.NTFY_LEBENSZEICHEN;
  if (!kanal || !leben) throw new Error("Secret NTFY_KANAL oder NTFY_LEBENSZEICHEN fehlt");
  const a = await fetch(`https://ntfy.sh/${encodeURIComponent(leben)}/json?poll=1&since=12h`, { signal: AbortSignal.timeout(20000) });
  if (!a.ok) throw new Error("ntfy antwortet mit " + a.status); // nicht als Ausfall des Mini-PC werten
  const liste = (await a.text()).split("\n").filter(Boolean).map((z) => JSON.parse(z)).filter((n) => n.event === "message");
  const jetzt = new Date();
  const stunde = Number(new Intl.DateTimeFormat("de-DE", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" }).formatToParts(jetzt).find((t) => t.type === "hour").value);
  const was = entscheide(liste, jetzt.getTime() / 1000, stunde);
  if (was === "alarm")
    await sende(kanal, "Mini-PC meldet sich nicht", "Seit über 90 Minuten kein Lebenszeichen. Bitte Strom und Internet am Mini-PC prüfen. Umleitung und Sicherungen laufen solange nicht.", 4, "rotating_light");
  if (was === "entwarnt")
    await sende(kanal, "Mini-PC ist wieder da", "Das Lebenszeichen kommt wieder.", 3, "white_check_mark");
  if (was) await sende(leben, was, "Marker", 1, "bell"); // erst nach erfolgreicher Meldung merken
  console.log("Ergebnis:", was ?? "nichts zu melden", "· Nachrichten:", liste.length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await lauf();
