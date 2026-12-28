# Todolist-Push

Verschickt die Push-Nachrichten der **Todolist** (`..\Todolist`). Ein einziges
Skript `sende.mjs`, das bei GitHub alle 15 Minuten läuft
(`.github/workflows/push.yml`). Die App selbst speichert nur die
Geräte-Adressen – Aufbau und Datenbereiche stehen in `..\Todolist\CLAUDE.md`.

**Das GitHub-Projekt ist öffentlich** (sonst reichen die Freiminuten nicht).
Deshalb: keine Mailadressen, Namen oder Schlüssel in die Dateien. Der
Zugang kommt ausschließlich aus dem GitHub-Secret.

## Was verschickt wird

| An | Wann |
|---|---|
| Kind | Erinnerung vor Test/Hausaufgabe/Aufgabe (Feld `erinnerung`, gleiche Rechnung wie `erinnerungenPruefen()` in der App) |
| Kind | neue Aufgabe von den Eltern (`von: eltern`) |
| Kind | Nachricht der Eltern (`nachrichten/<kind>/<id>`, Merkzettel `push/nachrichten`, seit 08.10.2026) |
| Eltern | Kind hat etwas erledigt (`erledigtAm`) |
| Eltern | Kind hat selbst etwas eingetragen – Test, Hausaufgabe oder Termin (seit 08.10.2026; vorher nur Tests) |

Neu/erledigt/eingetragen wird nur gemeldet, wenn es höchstens 3 Stunden her
ist (erster Lauf, GitHub-Aussetzer). Verschicktes merkt sich das Skript unter
`push/gesendet/` in der Datenbank. Geräte, die Firebase als ungültig meldet,
werden aus `geraete/` entfernt.

## Einrichtung (einmalig, 26.09.2026)

1. Firebase → Projekteinstellungen → **Dienstkonten** → „Neuen privaten
   Schlüssel generieren“ → JSON-Datei. **Nie ins Git, nie in den Chat.**
2. GitHub-Projekt `todolist-push` (öffentlich), diese Dateien hochladen.
3. GitHub → Settings → Secrets and variables → Actions → **New repository
   secret** `FIREBASE_SERVICE_ACCOUNT` = kompletter Inhalt der JSON-Datei.
4. Actions → „Push-Nachrichten“ → **Run workflow** zum ersten Test.

## Befehle

| Was | Wie |
|---|---|
| Probelauf lokal (schickt nichts, schreibt nichts) | `set FIREBASE_SERVICE_ACCOUNT_DATEI=<Pfad zur JSON>` dann `npm run probe` |
| Von Hand auslösen | GitHub → Actions → Push-Nachrichten → Run workflow |
| Läuft es? | Datenbank `push/letzterLauf` (Zeitstempel) bzw. GitHub → Actions |

## Fallen

- GitHub schaltet Zeitpläne nach **60 Tagen ohne Änderung** ab. Der Schritt
  „Wachhalten“ im Workflow schaltet ihn bei jedem Lauf wieder ein. Kommt
  trotzdem eine Mail „scheduled workflow disabled“: Actions → Enable workflow.
- GitHub startet `*/15` oft einige Minuten später, bei viel Last auch mal
  ausgelassen. Für Erinnerungen reicht das; auf die Minute genau ist es nicht.
- Jede Push-Nachricht muss am Gerät sichtbar angezeigt werden (macht `sw.js`
  der Todolist) – sonst entzieht Safari am iPhone die Erlaubnis.

## Cloudflare-Wecker (seit 08.10.2026): Versand jede Minute

GitHub startet den 15-Minuten-Takt unzuverlässig. Deshalb stößt ein kostenloser
**Cloudflare Worker** (`cloudflare/worker.js`, Name `todolist-wecker`, Cron jede
Minute) den Workflow per `workflow_dispatch` an – Mitteilungen kommen damit nach
etwa 1–2 Minuten. Der 15-Minuten-Zeitplan bleibt als Rückfall. `concurrency: push`
im Workflow verhindert doppelte Läufe.

- **Der Datenbank-Schlüssel bleibt bei GitHub.** Cloudflare kennt nur das Secret
  `GITHUB_TOKEN`: ein *fine-grained* GitHub-Schlüssel nur für `todolist-push`, nur
  Recht „Actions: Read and write“. Läuft er ab, neuen anlegen und mit
  `CLOUDFLARE-EINRICHTEN.bat` (Schritt 3) bzw. `npx wrangler secret put GITHUB_TOKEN`
  im Ordner `cloudflare` eintragen.
- **Eingerichtet am 08.10.2026 über das Cloudflare-Dashboard** (Konto sitechwn): Worker
  `todolist-wecker` (https://todolist-wecker.sitechwn.workers.dev zeigt nur „läuft“),
  Cron „Every minute“. Im Dashboard steht eine einzeilige Fassung von `worker.js`
  (Repo fest eingetragen) – inhaltlich gleich; bei Änderungen beide angleichen.
  Secret `GITHUB_TOKEN`: Settings → Variables and secrets → Add → Typ *Secret*.
- Alternativ per Kommandozeile: `CLOUDFLARE-EINRICHTEN.bat`
- **Läuft seit 08.10.2026, 12:42 Uhr.** GitHub-Schlüssel `todolist-wecker` (fine-grained, ohne Ablauf).
  Stolperstein beim Anlegen: Repository-Zugriff und Recht wurden nicht übernommen →
  Cloudflare-Log „403 Resource not accessible by personal access token“. Prüfen unter
  github.com/settings/personal-access-tokens → todolist-wecker: muss „Only select
  repositories: todolist-push“ und „Actions: Read and write“ zeigen. (Anmeldung im Browser, Hochladen,
  Schlüssel eingeben). Yasin führt sie selbst aus – Claude gibt keine Schlüssel ein.
- Läuft es? GitHub → Actions: Läufe mit „workflow_dispatch“ im Minutentakt;
  Cloudflare → Workers → todolist-wecker → Logs bei Fehlern.

## Zweiter Versender: Döner-App (08.10.2026)

`sende-doener.mjs` läuft im selben Ablauf (`push.yml`, zweiter Schritt, `if: always()`)
und bedient das Firebase-Projekt **tekke-55b28**: neue Kundenbestellung → alle Geräte mit
`rolle: personal`, Bestellung `fertig` → Gerät mit `rolle: kunde` dieser Bestellung. Die
Entscheidungen stehen in `doener-logik.mjs` (reine Funktion `plane()`), Test: `node
test-doener.mjs`. Merkzettel `push/gesendet/<orderId>` im Döner-Projekt. Eigenes Secret
**`FIREBASE_SERVICE_ACCOUNT_DOENER`** (Dienstkonto-Schlüssel von tekke-55b28); fehlt es,
wird der Schritt übersprungen (kein Fehler). Lokal: `FIREBASE_SERVICE_ACCOUNT_DOENER_DATEI=<Pfad>
node sende-doener.mjs --probe`. Schlüsseldatei nie ins Git (`.gitignore` schließt `*.json` aus).

## Döner: automatischer Tagesabschluss um 00:00 (19.10.2026)

`sende-doener.mjs` räumt am Ende jedes Laufs auf (`doener-abschluss.mjs`, Test `test-abschluss.mjs`): Bestellungen von einem
**früheren Tag** (Berliner Zeit) werden je Tag und Gruppe (ERKEKLER/BAYANLAR) als Bericht nach `archiv/doener/<JJJJ-MM-TT>_0000_<Gruppe>`
geschrieben (`art: auto`, CSV wie in der App, gleiche Produkte mit Menge und Umsatz zusammengefasst) und danach samt
`bestellnummern/` gelöscht. Bestellungen von heute bleiben. Der Zähler `counter` geht nur auf 1, wenn danach nichts mehr da ist.
Das Archiv wird **vor** dem Löschen geschrieben; schlägt es fehl, bleibt alles stehen (Lauf wird rot). Läuft der Wecker um 00:00
nicht, holt der nächste Lauf es nach. Dienstkonto umgeht die Regeln; die Archiv-Regel (nur Mitarbeiter lesen, nur Neues anlegen)
liegt in `memba-fleisch\database.rules.json`. Protokoll bleibt öffentlich-tauglich: nur Zahlen. Probelauf: `--probe` zeigt nur an.
Hochladen: geänderte Dateien (`sende-doener.mjs`, `doener-abschluss.mjs`, `test-abschluss.mjs`) bei GitHub einspielen.

## Goldpreise für die Goldmarkt-App (seit 04.11.2026)

`goldpreise/` + `.github/workflows/goldpreise.yml`: alle 15 Min. wird der **Xetra-Gold-Kurs der Deutschen Börse**
(ISIN DE000A0S9GB0, 1 Stück ≈ 1 g Gold, Euro) über die Schnittstelle der Börse Frankfurt geholt (Datenstrom, erste Zeile `data:`),
gegen den Weltmarktpreis (±3 %) gegengeprüft und als `goldpreise.json` auf den Zweig `daten` geschrieben (je Lauf ein einziger
Commit, Force-Push). Lesbar für den Browser unter
`https://raw.githubusercontent.com/sitechwn-cyber/todolist-push/daten/goldpreise.json` (GitHub-Cache 5 Min.).
Prüfung `node goldpreise/test.mjs`; schlägt das Lesen fehl, bleibt der alte Stand stehen und die App fällt auf den Weltmarktpreis zurück.
Die Schnittstelle der Börse ist nicht offiziell dokumentiert – bricht sie, hier `xetra.mjs` anpassen. Hat nichts mit der Todolist-Push zu tun; keine Secrets.

## Kalender-Abgleich: Aufgaben in die Google Kalender der Kinder (seit 18.12.2026)

`kalender-abgleich.mjs` (Schritt in `push.yml`, jede Minute) trägt Aufgaben mit `kal: true` und Datum ein, ändert sie und
entfernt Erledigtes und Gelöschtes (`verwaist/`). Logik ohne Netz: `kalender-logik.mjs`, Google-Zugang: `google-kalender.mjs`,
Test: `node test-kalender.mjs`, Probelauf (nur Zahlen): `node kalender-abgleich.mjs --probe`.
Einrichtung und Secrets: `GOOGLE-CALENDAR-SETUP.md`.

- Benutzt **dieselben Merker wie die App** (`eventId`, `kalHash`). `kalHash()`, `sollImKalender()` und der Terminaufbau müssen
  mit `..\Todolist\index.html` gleich bleiben – der Test vergleicht beide. Neue Art dort → auch hier in `ART`.
- Neue Einträge erst nach 60 s (die App des Kindes darf zuerst); Vergangenes wird nicht nachgetragen.
- Erinnerungen am Termin gelten bei Google nur für das Konto, das sie setzt; das Kind erinnert die Push-Nachricht.
- Fehler machen den Lauf nicht rot (`continue-on-error`, sonst jede Minute eine Mail): im Protokoll nach „Kalender Kind“ sehen.
- **Protokoll ist öffentlich:** auch `sende.mjs` gibt seit 18.12.2026 nur noch die Art der Nachricht aus.

## Mini-PC-Wache (seit 28.12.2026)

`mini-pc-wache.mjs` (Ablauf `mini-pc-wache.yml`, alle 30 Min.) warnt aufs Handy, wenn der Mini-PC über 90 Minuten kein Lebenszeichen
sendet (Sender: `Werkzeuge\NETZ-WAECHTER.ps1`). Test: `node test-mini-pc-wache.mjs`. Secrets `NTFY_KANAL`, `NTFY_LEBENSZEICHEN`;
läuft nur, wenn die Variable `MINI_PC_WACHE` auf `an` steht. Hat nichts mit der Todolist zu tun.
