# Wöchentliche Cards – Einrichtung auf dem Server

Anleitung für die Person (oder den Claude) auf dem Produktionsserver. Das Feature selbst liegt im Repository und kommt mit dem normalen Deployment. Auf dem Server sind nur Konfiguration, ein Zeitplan und eine Prüfung nötig.

## Was das Feature tut

Einmal pro Woche sammelt `scripts/weekly-cards.mjs` Meldungen der letzten 7 Tage aus Hacker News (Algolia-API, mind. 150 Punkte) und 20 RSS/Atom-Feeds (`config/cardDigest.js`). Ein LLM wählt höchstens 5 Meldungen aus, die zu den Blog-Themen passen (Programmierung, KI/LLMs, Wissenschaft, Philosophie, Gesellschaft). Daraus entstehen **unveröffentlichte** Cards. Veröffentlicht wird von Hand unter `/cards/manage` (Bearbeiten, „Veröffentlicht“ anhaken). Es wird nichts automatisch veröffentlicht.

**Aufräumen:** Zu Beginn jedes Laufs werden automatisch erzeugte Cards gelöscht, die nach 30 Tagen noch unveröffentlicht sind, samt ihren Bilddateien. Die Cards tragen dafür die Markierung `auto_generated`. Sobald eine Card veröffentlicht wird, verliert sie die Markierung und bleibt für immer erhalten, auch wenn sie später wieder versteckt wird. Von Hand angelegte Cards werden nie gelöscht.

Bild je Card, in dieser Reihenfolge:

1. Ein Bild der verlinkten Seite, **nur** wenn eine freie Lizenz maschinenlesbar belegt ist (Wikimedia Commons mit CC0/Public Domain, oder die Seite erklärt sich per `rel="license"`/JSON-LD zu CC0/Public Domain). Es wird lokal gespeichert, nie hotgelinkt.
2. Sonst eine KI-Illustration (Gemini-Bildmodell), im einheitlichen Stil des Themes, ohne Text, Logos und Personen.
3. Wenn auch das scheitert: das statische Standardbild `public/assets/img/card-default.webp`.

Gespeicherte Bilder liegen unter `public/assets/media/cards/` (`lic-…` = lizenziert, `ai-…` = KI-generiert), jeweils mit den Varianten `-344.webp` und `-688.webp`, die die Startseite erwartet.

## Was auf dem Server zu tun ist

Annahmen laut `deploy-production.yml` und `docker-compose.yml`: Projektverzeichnis `/var/www/speculumx/blog`, Container `speculumx_app`, Konfiguration in `.env.production`, rootless Docker unter dem Deploy-User.

### 1. Deployment abwarten

Das Feature ist mit dem Merge nach `main` und dem Deploy aktiv. Prüfen, dass das Skript im Container liegt:

```bash
docker exec speculumx_app ls scripts/weekly-cards.mjs public/assets/img/card-default.webp
```

### 2. Konfiguration in `.env.production`

Es sind keine neuen Variablen zwingend. Vorhanden sein muss ein KI-Schlüssel, den die App schon nutzt: `GEMINI_API_KEY` (oder `ANTHROPIC_API_KEY`, dann wird Claude vorgezogen).

Optional (Standardwerte in Klammern):

| Variable | Wirkung |
| --- | --- |
| `CARD_DIGEST_MAX_CARDS` (5) | Entwürfe pro Lauf, 1–10 |
| `CARD_DIGEST_DRAFT_TTL_DAYS` (30) | Tage, nach denen unveröffentlichte Auto-Entwürfe gelöscht werden, `0` schaltet das Löschen ab |
| `CARD_DIGEST_DAYS` (7) | Alter der Meldungen in Tagen |
| `CARD_DIGEST_HN_MIN_POINTS` (150) | Mindestpunkte für Hacker-News-Meldungen |
| `CARD_DIGEST_MAX_CANDIDATES` (100) | Höchstzahl der Meldungen, die an das LLM gehen, 20–400. Weniger heißt kürzerer Prompt und schnellere Antwort, aber weniger Auswahl |
| `CARD_DIGEST_LLM_TIMEOUT_SECONDS` (240) | Zeitlimit pro LLM-Modell in Sekunden, 30–290. Danach wird das nächste Gemini-Modell probiert. Höchstens 290, weil Node selbst nach 300 s ohne Antwort-Header abbricht (`UND_ERR_HEADERS_TIMEOUT`). Schlechtester Fall: 5 Modelle × Limit |
| `CARD_DIGEST_GEMINI_THINKING_LEVEL` (`LOW`) | Wie lange Gemini vor der Auswahl nachdenkt: `MINIMAL`, `LOW`, `MEDIUM`, `HIGH` oder `DEFAULT` (Standard des Modells, bei `gemini-3.8-flash` `MEDIUM`). `MINIMAL` lehnt `gemini-3.8-flash` ab, dann wird es übersprungen |
| `CARD_DIGEST_LANGUAGE` (Deutsch) | Sprache von Titel und Untertitel |
| `CARD_DIGEST_LICENSED_IMAGES` (true) | `false`: nie nach lizenzierten Bildern suchen |
| `CARD_DIGEST_AI_IMAGES` (true) | `false`: nie KI-Bilder erzeugen, immer das Standardbild |
| `CARD_DIGEST_IMAGE_MODELS` (`gemini-2.5-flash-image`) | Gemini-Bildmodelle, kommagetrennt, das erste funktionierende zählt |

Die Datei wird beim Containerstart gelesen. Nach einer Änderung: `docker compose --env-file .env.production up -d` im Projektverzeichnis.

### 3. Ausgehendes Netz prüfen

Der Container braucht HTTPS nach außen zu `hn.algolia.com`, den Feed-Hosts (Liste in `config/cardDigest.js`), `commons.wikimedia.org`, `upload.wikimedia.org` und `generativelanguage.googleapis.com`. Standard-Docker erlaubt das. Bei einer Egress-Firewall diese Hosts freigeben.

### 4. Funktion prüfen (in dieser Reihenfolge)

Im Container nicht `npm run` verwenden: das Root-Dateisystem ist read-only, npm will einen Cache schreiben. Immer `node` direkt:

```bash
# Quellen: welche Feeds antworten? (kein LLM, keine Datenbank)
docker exec speculumx_app node scripts/weekly-cards.mjs --check-sources

# Bildmodell: kann der API-Schlüssel Bilder erzeugen?
docker exec speculumx_app node scripts/weekly-cards.mjs --test-image

# Aufräumen vorab ansehen: welche Entwürfe würden gelöscht?
docker exec speculumx_app node scripts/weekly-cards.mjs --cleanup-only --dry-run

# Trockenlauf: wählt aus und zeigt die Cards, schreibt nichts
docker exec speculumx_app node scripts/weekly-cards.mjs --dry-run

# Echter Lauf: legt Entwürfe an
docker exec speculumx_app node scripts/weekly-cards.mjs
```

Erwartung und Maßnahmen:

- `--check-sources`: Feeds, die `FAIL` melden, sind eingestellt oder haben eine neue URL. Die URL in `config/cardDigest.js` korrigieren oder den Eintrag entfernen (per Pull Request, nicht auf dem Server). Ein einzelner ausgefallener Feed bricht den Lauf nicht ab, nur wenn **alle** Quellen ausfallen. Die Feed-URLs wurden bei der Entwicklung nicht live geprüft, ein paar Korrekturen sind beim ersten Lauf zu erwarten.
- `--test-image`: Meldet `FAIL`, wenn das Modell unbekannt ist oder der Schlüssel keine Bilder erzeugen darf (Bildgenerierung ist nicht in jedem kostenlosen Kontingent enthalten). Dann entweder `CARD_DIGEST_IMAGE_MODELS` auf ein verfügbares Bildmodell setzen oder `CARD_DIGEST_AI_IMAGES=false`. Die Cards bekommen in beiden Fällen ein Bild, nämlich das Standardbild. Ein `429 RESOURCE_EXHAUSTED` mit `limit: 0` heißt: Im kostenlosen Kontingent ist das Bildmodell gar nicht enthalten, Warten hilft nicht. Dann `CARD_DIGEST_AI_IMAGES=false` setzen oder für das Google-Projekt die Abrechnung aktivieren.
- Datenbank: Die Spalten `auto_generated` und `created_at` in der Tabelle `cards` legt die App beim Start selbst an (`created_at` fehlt in Tabellen aus der Anfangszeit; ohne sie meldet das Aufräumen `Unknown column 'created_at'`) (`ALTER TABLE … ADD COLUMN IF NOT EXISTS`), das Skript sichert sie zusätzlich ab. Eine Migration ist nicht nötig. Prüfen: `docker exec speculumx_db mariadb -u<DB_USER> -p -e "SHOW COLUMNS FROM cards LIKE 'auto_generated'" <DB_NAME>`.
- Echter Lauf: Danach unter `/cards/manage` prüfen, ob die Entwürfe mit Bild und Quelle erscheinen. Eine Bilddatei abrufen und prüfen, dass sie über den Webserver ausgeliefert wird:

  ```bash
  curl -I https://<domain>/assets/media/cards/<datei>-344.webp   # erwartet: 200 und image/webp
  ```

  Bei 403/404: Rechte auf `public/assets/media/cards` prüfen. Der Container-User (uid 1000 im Container) muss schreiben können, der Webserver lesen. Das gilt wie für die Uploads in `public/assets/media`.
- Während des ersten echten Laufs `docker stats speculumx_app` beobachten. Das Skript läuft im Speicherlimit des App-Containers (512 MB). Erwartet ist eine kurze Spitze, kein Problem für die laufende App.

### 5. Zeitplan einrichten

Empfohlen ist ein systemd-User-Timer unter dem Deploy-User, weil er die Umgebung für rootless Docker mitbringt. Einmalig `loginctl enable-linger <deploy-user>` ausführen, damit der Timer ohne Login läuft.

`~/.config/systemd/user/speculumx-weekly-cards.service`

```ini
[Unit]
Description=speculumx: weekly card drafts
# Mail an office@, wenn der Lauf scheitert (siehe "Benachrichtigung bei Fehlschlag")
OnFailure=speculumx-notify-failure@%n.service

[Service]
Type=oneshot
ExecStart=/usr/bin/docker exec speculumx_app node scripts/weekly-cards.mjs
```

`~/.config/systemd/user/speculumx-weekly-cards.timer`

```ini
[Unit]
Description=speculumx: weekly card drafts, Mondays

[Timer]
OnCalendar=Mon *-*-* 06:30:00 Europe/Vienna
Persistent=true
RandomizedDelaySec=300

[Install]
WantedBy=timers.target
```

```bash
systemctl --user daemon-reload
systemctl --user enable --now speculumx-weekly-cards.timer
systemctl --user list-timers speculumx-weekly-cards.timer     # nächster Lauf
systemctl --user start speculumx-weekly-cards.service          # sofort testen
journalctl --user -u speculumx-weekly-cards.service -n 80      # Ausgabe des Laufs
```

Alternative Cron-Zeile (rootless Docker braucht `DOCKER_HOST`):

```cron
30 6 * * 1 DOCKER_HOST=unix:///run/user/<uid>/docker.sock docker exec speculumx_app node scripts/weekly-cards.mjs >> $HOME/weekly-cards.log 2>&1
```

Der Lauf beendet sich mit Exit-Code 1, wenn alle Quellen, das LLM oder die Datenbank ausfallen. `systemctl --user status speculumx-weekly-cards.service` zeigt dann `failed`.

### 6. Benachrichtigung bei Fehlschlag

Scheitert der Lauf, startet systemd über `OnFailure=` in der **Service**-Unit (oben) eine zweite Unit. Diese schickt die letzten Zeilen des Journals per Mail. In der Timer-Unit würde `OnFailure=` nicht auslösen, weil dort nur der Service scheitert. Die Mail geht über das `sendmail` des Hosts, also über denselben Mailserver, den die App per `SMTP_HOST=host.docker.internal` nutzt. Fehlt `/usr/sbin/sendmail` auf dem Host, ist dieser Weg so nicht nutzbar.

`~/bin/speculumx-notify-failure.sh` (ausführbar, `chmod 750`). Empfänger und Absender an die Domain anpassen:

```sh
#!/bin/sh
# $1: Name der gescheiterten Unit, z. B. speculumx-weekly-cards.service
unit="$1"
{
  printf 'From: speculumx <no-reply@<DOMAIN>>\n'
  printf 'To: office@<DOMAIN>\n'
  printf 'Subject: [speculumx] %s fehlgeschlagen\n' "$unit"
  printf 'Content-Type: text/plain; charset=UTF-8\n\n'
  printf 'Der Lauf von %s auf %s ist gescheitert. Letzte Zeilen des Journals:\n\n' "$unit" "$(hostname)"
  journalctl --user -u "$unit" -n 60 --no-pager -o short-iso
} | /usr/sbin/sendmail -t
```

`~/.config/systemd/user/speculumx-notify-failure@.service`

```ini
[Unit]
Description=speculumx: mail about failed %i

[Service]
Type=oneshot
ExecStart=%h/bin/speculumx-notify-failure.sh %i
```

```bash
systemctl --user daemon-reload
# Testmail, ohne den Card-Lauf (und ohne Gemini) zu starten:
systemctl --user start speculumx-notify-failure@speculumx-weekly-cards.service
journalctl --user -u 'speculumx-notify-failure@*' -n 20   # Fehler beim Versand?
```

Danach prüfen, ob die Testmail bei office@ angekommen ist, auch im Spam-Ordner.

## Betrieb

- Abgelehnte Entwürfe müssen nicht gelöscht werden: Unveröffentlichte Auto-Entwürfe verschwinden nach 30 Tagen von selbst. Ein gelöschter Entwurf kommt nicht als neue Meldung zurück, weil die Meldung dann älter ist als das 7-Tage-Fenster. Bis dahin überspringt der Job jede URL, die schon als Card existiert (auch unveröffentlicht).
- Eine Card dauerhaft behalten, ohne sie zu veröffentlichen, geht nicht: Sie muss einmal veröffentlicht werden (danach darf sie wieder versteckt werden).
- Ein zweiter Lauf in derselben Woche legt weitere Entwürfe aus dem Rest der Meldungen an. Vorher `--dry-run` nutzen.
- Das Standardbild lässt sich ersetzen, indem die drei Dateien `card-default.webp`, `-344.webp` und `-688.webp` in `public/assets/img/` ausgetauscht werden (Größen 1032×930, 344×310, 688×620). `npm run cards:default-image` rendert das mitgelieferte Bild neu.
- KI-Bilder tragen das unsichtbare SynthID-Wasserzeichen von Google. Eine sichtbare Kennzeichnung gibt es nicht. Die Dateinamen mit `ai-` zeigen, welche Bilder generiert sind.
- Von Hand eingetragene externe Bild-URLs werden beim Speichern der Card heruntergeladen und als `ext-…` in `public/assets/media/cards/` abgelegt, damit Browser der Leser keine fremden Server kontaktieren. Lässt sich ein Bild nicht laden, wird die Card nicht gespeichert und das Formular nennt den Grund.
- Ältere Cards mit externen Bildern einmalig umstellen (gibt die alten URLs aus, kann wiederholt werden):

  ```bash
  docker exec speculumx_app node scripts/rehost-card-images.mjs --dry-run   # nur prüfen
  docker exec speculumx_app node scripts/rehost-card-images.mjs             # umstellen
  ```
