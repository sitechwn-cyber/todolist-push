# Google Calendar für die Kinder-Aufgaben einrichten

**Ziel:** Aufgaben der Kinder landen automatisch als Termine in ihrem eigenen Google Kalender.
Das Skript läuft später hier in `Todolist-Push` (GitHub Actions, alle 15 Min.).

> **Achtung, öffentliches Repo:** Keine E-Mail-Adressen der Kinder, keine Schlüssel und keine
> Kalender-IDs in diese Datei oder in den Code schreiben. Sie gehören in GitHub-Secrets.

## Wichtig vorab

- Die Kinder haben normale `@gmail.com`-Konten. Ein Service-Konto darf dort **nicht** im Namen des
  Kindes handeln, denn die domänenweite Delegierung gibt es nur bei Google Workspace.
  Stattdessen **teilt jedes Kind seinen Kalender mit dem Service-Konto** (Schritt 5).
- **Kein neues Cloud-Projekt:** Das Firebase-Projekt `todolist-sitech` ist bereits ein
  Google-Cloud-Projekt. Alles dort einrichten.
- **Eigenes Service-Konto ohne Rollen**, nicht das vorhandene `firebase-adminsdk-…`.
  Das Firebase-Konto darf die ganze Datenbank ändern. Das Kalender-Konto bekommt keine Projektrolle
  und darf nur in die Kalender, die mit ihm geteilt wurden. Gerät der Schlüssel in falsche Hände,
  ist der Schaden kleiner.

## Schritt 1: Calendar API aktivieren

1. https://console.cloud.google.com öffnen und mit dem SiTech-Google-Konto anmelden.
2. Oben im Projekt-Auswahlfeld **todolist-sitech** wählen.
3. In der Suchleiste `Google Calendar API` suchen, Ergebnis anklicken, **Aktivieren**.

## Schritt 2: Service-Konto anlegen

1. Menü **IAM und Verwaltung → Dienstkonten** → **Dienstkonto erstellen**.
2. Name: `todolist-calendar-sync`, ID automatisch lassen,
   Beschreibung: `Kalender-Einträge für Kinder-Aufgaben`.
3. **Erstellen und fortfahren**.
4. Bei „Rollen“ **nichts auswählen**, einfach **Fertig** klicken.

## Schritt 3: Schlüssel erstellen

1. Das neue Dienstkonto anklicken → Reiter **Schlüssel**.
2. **Schlüssel hinzufügen → Neuen Schlüssel erstellen → JSON**. Die Datei wird heruntergeladen.
3. Die Adresse des Dienstkontos notieren:
   `todolist-calendar-sync@todolist-sitech.iam.gserviceaccount.com`

## Schritt 4: Schlüssel als GitHub-Secret ablegen

1. GitHub → `sitechwn-cyber/todolist-push` → **Settings → Secrets and variables → Actions**.
2. **New repository secret**, Name `GOOGLE_CALENDAR_SA`, Inhalt: der komplette Text der JSON-Datei.
3. Zweites Secret `KINDER_KALENDER` mit den Kalender-IDs der Kinder (siehe Schritt 5), z. B.
   `{"kind1":"<adresse>","kind2":"<adresse>","kind3":"<adresse>"}`.
4. Die heruntergeladene JSON-Datei danach **löschen** (auch aus „Downloads“ und dem Papierkorb).
   Nie in einen Projektordner legen.

## Schritt 5: Kalender teilen (je Kind einmal)

1. Mit dem Konto des Kindes auf https://calendar.google.com anmelden (am besten Inkognito-Fenster).
2. Links beim eigenen Kalender **⋮ → Einstellungen und Freigabe**.
3. **Für bestimmte Personen freigeben → Personen hinzufügen**: die Dienstkonto-Adresse aus Schritt 3,
   Berechtigung **Änderungen an Terminen vornehmen**.
4. Weiter unten unter **Kalender integrieren** steht die **Kalender-ID**. Beim Hauptkalender ist das
   die Gmail-Adresse des Kindes. Diese gehört in `KINDER_KALENDER`.

Ungeprüft: Laufen die Konten über **Family Link**, kann das Teilen eingeschränkt sein. Das zeigt sich hier.

## Schritt 6: Test

GitHub → Actions → **Kalender-Test** → Run workflow (`kalender-test.mjs`): trägt je Kalender einen Termin ein und löscht ihn sofort.
Im Protokoll muss bei jedem Kind „ok“ stehen (Reihenfolge wie in `KINDER_KALENDER`).

## Wenn der Schlüssel verloren geht

Cloud Console → Dienstkonten → `todolist-calendar-sync` → Schlüssel → alten Schlüssel **löschen**,
neuen erstellen, Secret `GOOGLE_CALENDAR_SA` ersetzen.
