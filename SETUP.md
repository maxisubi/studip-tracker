# Stud.IP Tracker – 5-Minuten-Setup (Uni Göttingen + Telegram + iPhone)

Dieses Setup verbindet deinen **Stud.IP-Account (trotz 2FA über Academic Cloud)** kostenlos über **GitHub Pages + GitHub Actions** mit deinem **Laptop & iPhone 16** inkl. **Telegram-Push-Benachrichtigungen**.

---

## Schritt 1: Stud.IP vorbereiten (ca. 2 Minuten)

### A) Persönlichen iCal-Link kopieren (für Termine & Fristen)
1. Logge dich wie gewohnt über eCampus in **Stud.IP** ein.
2. Gehe zu **Planer → Kalender → Terminexport / iCal-Export**.
3. Kopiere deine persönliche **iCal-Abo-URL** (beginnt mit `https://studip.uni-goettingen.de/...`).

### B) Benachrichtigungsmails aktivieren (für neue Dateien, Ankündigungen & Aufgaben)
1. Klicke in Stud.IP oben rechts auf **Einstellungen → Benachrichtigung**.
2. Wähle das aktuelle Semester und setze für deine 4 Kurse (`MATHE`, `INF1`, `DIGI`, `BWL`) Haken bei **Ankündigungen, Dateien, Aufgaben, Forum** → **Übernehmen**.
3. Prüfe unter **Einstellungen → Nachrichteneinstellungen**, dass **E-Mail-Weiterleitung** aktiviert ist.
4. *(Empfohlen)* Richte in deinem Uni-Webmail (`@stud.uni-goettingen.de`) eine **Weiterleitung** für Stud.IP-Mails an ein separates kostenloses Gmail-Postfach ein (und erstelle dort unter *Google-Konto → Sicherheit → 2-Faktor-Authentifizierung → App-Passwörter* ein **App-Passwort** für IMAP). So braucht das Skript niemals dein Uni-Passwort!

---

## Schritt 2: Telegram-Bot erstellen (ca. 2 Minuten, kein Drittanbieter)

1. Öffne **Telegram** auf deinem iPhone 16 und starte einen Chat mit **`@BotFather`**.
2. Sende `/newbot`, vergib einen Namen (z. B. `Mein Stud.IP Tracker`) und einen Benutzernamen (endet auf `bot`, z. B. `max_studip_tracker_bot`).
3. Kopiere den **Bot-Token** (sieht ungefähr so aus: `123456789:ABCdef...`).
4. Öffne deinen neuen Bot in Telegram und klicke auf **Starten** (schreibe kurz „Hi“).
5. Finde deine **Chat-ID**, indem du im Browser aufrufst:  
   `https://api.telegram.org/botDEIN_BOT_TOKEN/getUpdates`  
   Dort steht unter `"chat":{"id": 123456789}` deine persönliche **Chat-ID**.

---

## Schritt 3: Auf GitHub hochladen & Secrets eintragen (ca. 2 Minuten)

1. Erstelle auf [github.com](https://github.com) ein neues **privates oder öffentliches** Repository (Hinweis: GitHub Pages im kostenlosen Tarif funktioniert am einfachsten mit einem **öffentlichen** Repo – deine Zugangsdaten stehen aber ausschließlich geschützt in den **GitHub Secrets**!).
   > **Datenschutz-Tipp:** Da `data/items.json` bei einem öffentlichen Repo lesbar wäre, speichert das Skript nur Titel, Modul, Datum und kurze Vorschauen – niemals Passwörter oder iCal-Links. Wenn du GitHub Pro (z. B. kostenlos über das **GitHub Student Developer Pack** mit deiner Uni-Göttingen-Mail!) aktivierst, kannst du GitHub Pages auch mit einem **privaten** Repo nutzen!
2. Lade alle Dateien aus diesem Ordner ins Repo hoch (oder per `git push`).
3. Aktiviere **GitHub Pages**:  
   *Repository → Settings → Pages → Source: „Deploy from a branch“ → Branch: `main` / `/ (root)` → Save*.  
   Deine App-URL lautet dann z. B. `https://DEIN-USERNAME.github.io/DEIN-REPO/`.
4. Trage unter *Repository → Settings → Secrets and variables → Actions → New repository secret* folgende Secrets ein:

| Secret-Name | Wert | Pflicht? |
|---|---|---|
| `STUDIP_ICAL_URL` | Dein Stud.IP iCal-Abo-Link | Empfohlen |
| `IMAP_HOST` | z. B. `imap.gmail.com` | Für Mails/Dateien/Ankündigungen |
| `IMAP_USER` | Deine E-Mail-Adresse (z. B. Gmail) | Für Mails/Dateien/Ankündigungen |
| `IMAP_PASS` | Dein IMAP-App-Passwort | Für Mails/Dateien/Ankündigungen |
| `TELEGRAM_BOT_TOKEN` | Token von `@BotFather` | Für Telegram-Push |
| `TELEGRAM_CHAT_ID` | Deine Telegram Chat-ID | Für Telegram-Push |
| `APP_URL` | Deine GitHub-Pages-URL | Optional (Link in Push-Nachricht) |

5. Starte den ersten Sync zum Testen:  
   *Repository → Actions → „Stud.IP Sync & Telegram Push“ → „Run workflow“*.  
   Nach ca. 10 Sekunden bekommst du deine erste Bestätigungs-Nachricht auf Telegram! Ab dann läuft alles automatisch **alle 30 Minuten**.

---

## Schritt 4: Als App auf dem iPhone 16 installieren (30 Sekunden)

1. Öffne deine GitHub-Pages-URL in **Safari** auf dem iPhone 16.
2. Tippe unten auf das **Teilen-Symbol** → **Zum Home-Bildschirm** → **Hinzufügen**.
3. Fertig! Die App öffnet sich im Vollbildmodus und lädt beim Öffnen immer automatisch den neuesten Stud.IP-Stand.
