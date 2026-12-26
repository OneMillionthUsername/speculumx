# ExpressBlog

Moderne Blog-Plattform auf Basis von Node.js, Express 5 und MariaDB mit SSR (EJS), Admin-Authentifizierung, CSRF-Schutz, Rate-Limiting und Docker-Setup.

## Status

- **Repository:** ExpressBlog
- **Node.js:** empfohlen 22.x (laut Docker/CI), mindestens `>=20` (laut `package.json`)
- **Runtime:** ESM (`"type": "module"`)
- **Datenbank:** MariaDB (über `mysql2` + Knex)
- **Aktualisiert:** März 2026

## Kernfunktionen

- Blogposts mit Slugs, Archiv, Kategorie-Filter und „Most Read“
- Kommentar-Funktion (SSR + API)
- Volltextsuche über Titel, Inhalt und Tags (SSR + Live-Vorschläge)
- Wählbare Themes (`boxes`, `soft`, `radical`)
- Karten-/Info-Elemente (Cards) inkl. API und SSR-Routen
- Wöchentlich automatisch erzeugte Card-Entwürfe aus Hacker News und RSS-Feeds (siehe unten)
- KI-Assistent im Beitragseditor: ein Knopf öffnet ein kleines Fenster, in das man schreibt, was man braucht. Vorschläge für Titel, Tags und Text (Gemini, nur kostenlose Modelle) kommen erst per Knopf ins Formular
- Untertitel einer Card per Knopf vorschlagen lassen („Mit KI beschreiben“ im Card-Formular): Der Server liest die verlinkte Seite, Gemini (nur kostenlose Modelle) fasst sie zusammen; gespeichert wird erst mit der Card
- Medien-Upload mit Multer + Dateityp-Prüfung
- Admin-Login über JWT (Cookie-basiert)
- AI-Endpoint für Textgenerierung (`/api/ai/generate`, admin-geschützt)
- Sitemap/Robots-Auslieferung
- RSS-Feed unter `/feed.xml` mit den 20 neuesten Beiträgen im Volltext

## Design (Themes)

Das Aussehen der öffentlichen Seiten wird über eine Theme-Registry (`config/themes.js`) gewählt. `views/layout.ejs` bindet nur ein, was das aktive Theme dort auflistet (Schriften, Stylesheets, Skripte, Navbar).

| Variable | Werte | Standard |
| --- | --- | --- |
| `BLOG_THEME` | `boxes` (weiße Kästen mit 1-Pixel-Rahmen auf Petrol, im Stil früher CSS-Layouts) · `soft` (hell, weich, matt) · `radical` (das ursprüngliche dunkle Design) | `boxes` |
| `BLOG_BACKDROP` | nur für `soft`: `herbst` (Allee) · `herbst-himmel` · `herbst-wald` · `herbst-baeume` · `winter` · `nebel` · `fruehling` · `sommer` | `herbst` |

Ungültige Werte fallen auf den Standard zurück und werden beim Start im Log gemeldet. Umgeschaltet wird per Umgebungsvariable und Neustart, z. B. `BLOG_THEME=radical` für das alte Design.

- **Theme `boxes`:** volle Seitenbreite mit Menü links und Seitenleiste rechts (Themen, Fundstücke = Cards, je drei mit Blättern), Schrift Verdana ohne Webfonts. Die Startseite ist die vollständige, chronologische Beitragsliste (`postsOnHome`): `/posts` leitet dorthin weiter, und das Archiv ist ein Verzeichnis aller Beiträge nach Jahr. Die Daten der Seitenleiste lädt `middleware/sidebarMiddleware.js`. Alle Farben stehen als Variablen in `public/assets/css/themes/boxes/tokens.css`, der Dunkelmodus ist dort der zweite Block mit anderen Werten. Er folgt der Einstellung des Systems; umgeschaltet wird mit dem Gespenst im Menü der Klammer unten rechts, und nur diese Wahl wird im Browser gespeichert (`localStorage`, `scheme`). Gestaltungselemente der Beiträge und Admin-Seiten nutzen die Stylesheets von `soft` mit.
- **Easter Egg (`boxes`):** Bei etwa 8 % der Seitenaufrufe kommt nach 10–40 Sekunden Besuch: Eine Pixel-Katze oder ein Pixel-Dino läuft durch den gelben Kopf und zeigt eine von je fünf Handlungen, oder ein Gespenst fliegt quer über den Bildschirm. Es wird nichts im Browser gespeichert; bei „Bewegung reduzieren“ und auf Admin-Seiten bleiben sie weg. Zum Ansehen `#katze`, `#dino` oder `#geist` an die Adresse hängen. Wahrscheinlichkeit und Wartezeit: `public/assets/js/themes/boxes/visitors.js`, Figuren: `pets.js` daneben.
- **Hintergrund tauschen (`soft`):** Jeder Hintergrund ist ein Farbblock in `public/assets/css/themes/soft/backdrops.css` (`[data-backdrop="…"]`). Seiten, Flächen, Akzente und Text leiten sich daraus ab. Ein neuer Hintergrund ist ein kopierter Block plus ein Eintrag in `config/themes.js`.
- **Foto als Hintergrund:** Ein Hintergrund kann zusätzlich ein Foto tragen (`--bd-photo-lg`, optional `--bd-photo-sm` für schmale Bildschirme, `--bd-photo-y`, `--bd-veil` in `backdrops.css`). Das Foto liegt unter den Farbflächen und wird von ihnen weich getönt. Die Herbst-Varianten tragen Fotos von Pexels (Pexels-Lizenz). Fotos importiert `npm run import:backdrops` aus `scripts/backdrop-photos.json` (in eingeschränkten Umgebungen mit `NODE_USE_ENV_PROXY=1`) (Download, WebP in zwei Größen, Helligkeitsprüfung); den Bildnachweis (`credit` in `config/themes.js`) zeigt der Footer. Nur lizenzfreie Fotos verwenden (z. B. Pexels-, Unsplash- oder Pixabay-Lizenz, CC0).
- **Neues Theme:** CSS unter `public/assets/css/themes/<id>/` anlegen, Eintrag in `THEMES` ergänzen, Navbar-Partial bei Bedarf eigenständig (`views/partials/navbar<Name>.ejs`).
- **CSP:** Theme-Skripte liegen als externe Dateien unter `/assets/js/…` (keine Inline-Handler, Inline-Skripte nur mit Nonce).

## Gestaltung von Beiträgen

- **Layout pro Beitrag** (Editor, Auswahl „Layout“): *Klassisch* (ruhige Lesespalte), *Breit* (breitere Seite und Textspalte) oder *Magazin* (breite Seite um eine klassische Spalte; umflossene Bilder, Zitate und Randnotizen ragen in den Rand, der erste Absatz beginnt mit Initiale und Kapitälchen, am Ende steht ein Schlusszeichen). Gespeichert in `posts.layout`; die Spalte legt die App beim Start selbst an (`ALTER TABLE … ADD COLUMN IF NOT EXISTS`), eine Migration ist nicht nötig. Fehlt sie, erscheinen alle Beiträge im klassischen Layout.
- **Menü „Gestaltung“** in der Werkzeugleiste des Editors:
  - *Absatz*: Einleitung, Initiale, Kapitälchen-Auftakt, Schlusszeichen
  - *Kasten*: Hinweis, Kernsatz, Randnotiz, Zwei Spalten, Exkurs (aufklappbar; im Beitrag zunächst zugeklappt)
  - *Zitat*: herausgestelltes Zitat (mittig oder rechts mit umfließendem Text), Motto mit Quelle
  - *Bild*: links oder rechts mit umfließendem Text, mittig, breit (über die Textspalte hinaus), Größe klein/normal/groß
  - *Trenner*: Ranke, Blätter, Sterne, Rauten; dazu der Textmarker
- **Bilder**: Ein Klick auf ein Bild zeigt eine kleine Leiste (links/mittig/rechts, S/M/L, Breit). Bildunterschriften über den Bild-Dialog („Bildunterschrift anzeigen“). Auf schmalen Bildschirmen stehen umflossene Bilder und Randnotizen als eigene Zeile.
- **Ausrichtung** (auch Blocksatz) wird als Klasse gespeichert; die früheren Inline-Styles gingen beim Speichern verloren.
- **Silbentrennung**: Fließtext, Anrisse und Kommentare trennt der Browser automatisch (`hyphens: auto`, nur Wörter ab sechs Buchstaben), Überschriften nur auf schmalen Bildschirmen. Englische Beiträge werden erkannt und mit `lang="en"` ausgezeichnet, damit die englischen Trennregeln gelten.
- **Technik**: Alles ist klassenbasiert, weil der Server `style`-Attribute entfernt. Stile in `public/assets/css/themes/soft/content.css` (auch im Editor geladen) und `public/assets/css/content.css` (Theme `radical`), Editor-Logik in `public/assets/js/tinymce/modules/design.js`, Ornamente in `public/assets/ornaments/`.

## Suche

- `GET /search?q=…` durchsucht veröffentlichte Posts nach Titel, Inhalt und Tags (alle Wörter müssen vorkommen; Groß-/Kleinschreibung und Akzente werden ignoriert), sortiert nach Relevanz (Titel vor Tags vor Inhalt), paginiert und mit hervorgehobenen Treffern.
- `GET /api/blogpost/search?q=…` liefert Vorschläge für die Live-Suche in der Navigation der Themes `boxes` und `soft` (`/` fokussiert das Suchfeld).
- Die bestehende Tag-Suche (`/blogpost/tag/:tag`) bleibt erhalten.

## Wöchentliche Cards

`scripts/weekly-cards.mjs` sammelt einmal pro Woche die wichtigsten Meldungen (Hacker News ab 150 Punkten plus RSS/Atom-Feeds aus `config/cardDigest.js`), lässt ein LLM die zu den Blog-Themen passenden auswählen und legt sie als **unveröffentlichte** Cards an. Freigegeben wird unter `/cards/manage`.

- Übersicht: `/cards/manage` zeigt jedes Bild im gleichen festen Rahmen (172 × 155 px, zugeschnitten), unabhängig vom Seitenverhältnis der Quelle.
- Aufräumen: Automatisch erzeugte Cards, die nach 30 Tagen (`CARD_DIGEST_DRAFT_TTL_DAYS`) noch unveröffentlicht sind, werden samt Bilddateien gelöscht. Veröffentlichte und von Hand angelegte Cards bleiben immer erhalten.
- Bild: ein Bild mit maschinenlesbar belegter freier Lizenz (CC0/Public Domain, lokal gespeichert), sonst eine KI-Illustration, sonst ein gezeichnetes Pixelbild passend zum Titel (`public/assets/js/shared/cardMotifs.js`).
- Aufruf: `node scripts/weekly-cards.mjs [--dry-run | --check-sources | --test-image] [--limit n] [--days n]`; in Entwicklung auch als `npm run cards:weekly:dry`, `cards:check-sources`, `cards:test-image`.
- Einrichtung auf dem Server (Zeitplan, Variablen, Prüfung): `docs/weekly-cards-server-setup.md`.

## Sicherheit

- `helmet` mit CSP
- CSRF-Schutz via `@dr.pogodin/csurf`
- Rate-Limits (global, strict, login)
- Input-Sanitizing (DOMPurify für Rich-Text-Felder wie `content`/`description`) + Output-Escaping in den EJS-Views
- `httpOnly` Auth-Cookies, `sameSite: strict`, `secure` in Production
- Validierung mit `celebrate`/`Joi`

## Projektstruktur (Auszug)

```text
config/         Laufzeit-Konfiguration
controllers/    Route-Handler
middleware/     Auth, Security, Logging, Upload
models/         Datenzugriff
routes/         SSR- und API-Router
services/       Business-Logik
utils/          Helper (Limiter, CSRF, Logger, ...)
migrations/     Knex-Migrationen
tests/          Unit/Integrationstests
integrationTests/
```

## Architektur & Request-Flow

### Komponentenübersicht

```mermaid
flowchart TD
  Client[Browser / API Client] --> Nginx[Nginx Reverse Proxy]
  Nginx --> Server[server.js]
  Server --> App[app.js]

  App --> MW["Globale Middleware<br/>helmet, nonce, compression, cookieParser,<br/>json/urlencoded, sanitize, rate-limit, logger"]
  App --> Public["Public Mounts<br/>/legalRoutes, sitemapRouter, express.static, /health"]
  App --> EarlyApi["Early API Mounts<br/>/api/ai, /api utility, /debug/headers"]

  App --> Init["initializeApp()<br/>init DB, test conn, init schema"]
  Init --> DB[(MariaDB Pool / Mock Pool)]
  Init -->|nach Ready| DbRouter[dbRouter via createDbRouter]

  DbRouter --> RequireDB[requireDatabase middleware]
  RequireDB --> SSR["SSR Router<br/>staticRoutes, postRoutes, commentsRoutes, cardRoutes"]
  RequireDB --> API["JSON API Router<br/>postApi, commentsApi, cardApi, auth"]

  SSR --> C1[Controller Layer]
  API --> C1
  C1 --> M1["Model Validation (Joi classes)"]
  C1 --> DS[DatabaseService in mariaDB.js]
  DS --> DB

  API --> Security["Route Security<br/>csrfProtection, authenticateToken, requireAdmin"]
  SSR --> Security

  App --> EH["Error Handling<br/>celebrateErrors -> 404 -> error handler<br/>(API JSON / SSR render)"]
```

### Typischer Request-Flow (geschützter Write)

```mermaid
sequenceDiagram
  participant C as Client
  participant N as Nginx
  participant A as app.js
  participant G as Global Middleware
  participant D as requireDatabase
  participant R as Router (z.B. /api/blogpost)
  participant S as Security Chain
  participant CT as Controller
  participant M as Model Validation
  participant DB as DatabaseService/MariaDB

  C->>N: POST /api/blogpost/create
  N->>A: proxied request
  A->>G: helmet, nonce, parser, sanitize, limiter, logger
  G-->>A: ok
  A->>D: DB readiness check (dbRouter)
  alt DB not ready
    D-->>C: 503 Service Unavailable
  else DB ready
    D->>R: route match
    R->>S: csrfProtection -> authenticateToken -> requireAdmin
    alt security fails
      S-->>C: 401/403
    else security ok
      S->>CT: createPost/updatePost/deletePost
      CT->>M: Joi validate payload/domain
      M-->>CT: validated entity
      CT->>DB: SQL via DatabaseService
      DB-->>CT: result rows/status
      CT-->>R: domain result
      R-->>C: JSON 2xx (+ cache invalidation)
    end
  end

  Note over A,C: Fehlerpfad: celebrateErrors / 404 / zentraler error handler
```

## Schnellstart

### Option A: Docker (empfohlen)

Voraussetzungen: Docker + Docker Compose

```bash
git clone https://github.com/OneMillionthUsername/ExpressBlog.git
cd ExpressBlog
docker compose up -d
docker compose exec app npm run migrate
```

Erreichbarkeit lokal:

- über Nginx-Dev-Container: `http://localhost:8080`
- direkt auf App-Port (localhost-only gebunden): `http://127.0.0.1:3000`

### Option B: Ohne Docker

Voraussetzungen: Node.js 22 (oder >=20), laufende MariaDB

```bash
npm install
cp .env.example .env.development
# .env.development anpassen (DB_*, JWT_SECRET, API-Keys)
npm run migrate
npm run dev
```

## Environment-Variablen

Wichtige Variablen (siehe `.env.example`):

- `NODE_ENV`, `PORT`, `HOST`, `DOMAIN`
- `LOG_LEVEL`, optional `LOG_DIR` (z. B. `/app/logs` im Container)
- `LOG_MODES` (CSV: `error,application,debug,auth,access`), optional `LOG_ACCESS_ENABLED`, `LOG_AUTH_ENABLED`
- Access-Logs in der App sind standardmäßig deaktiviert (Nginx übernimmt); nur bei Bedarf mit `LOG_ACCESS_ENABLED=true` aktivieren
- IP-Adressen stehen nur in den Dateien unter `LOG_DIR`. In der Konsole (und damit im Docker-Log) erscheint stattdessen `[IP]`
- optional für Syslog-kompatible Auth-Audits: `SYSLOG_APP_NAME`, `SYSLOG_HOSTNAME`
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `JWT_SECRET`
- `GEMINI_API_KEY`, `TINY_MCE_API_KEY`
- Kontaktformular SMTP:
  - `SMTP_HOST` (Docker-Default: `host.docker.internal`)
  - `SMTP_PORT` (z. B. `25` oder `587`)
  - `SMTP_SECURE` (`true` für SMTPS, sonst `false`)
  - optional `SMTP_USER`, `SMTP_PASS`
  - optional `SMTP_TLS_REJECT_UNAUTHORIZED` (Standard: `true`, außer für `host.docker.internal`, `localhost` und Loopback-Adressen; bei einem MTA auf dem eigenen Server über dessen öffentliche IP explizit `false` setzen)
  - optional `SMTP_CLIENT_NAME` (EHLO/HELO-Name, Standard `mail.<DOMAIN>`; sollte der MX-/PTR-Name des Servers sein, sonst wertet der Spamfilter den HELO als fehlerhaft)
  - `CONTACT_FORM_TO` (Empfängeradresse, genau eine Adresse; die Kontaktmail wird von dieser Adresse gesendet, die Adresse des Besuchers steht im Reply-To, weil Spamfilter Web-Kontaktformulare nur bei From = To ausnehmen)
  - optional `CONTACT_FORM_FROM` (Absender der Kommentar-Benachrichtigungen), `CONTACT_FORM_SUBJECT_PREFIX`
  - Kommentar-Benachrichtigungen:
    - `COMMENT_NOTIFY_ENABLED` (`true|false`, Default `true`)
    - `COMMENT_NOTIFY_TO` (optional; fallback auf `CONTACT_FORM_TO`)
    - optional `COMMENT_NOTIFY_SUBJECT_PREFIX`
- optional: `JSON_BODY_LIMIT`, `URLENCODED_BODY_LIMIT`

## NPM-Skripte

### Entwicklung

- `npm run dev` – Start mit Nodemon
- `npm start` – Start mit Node (Production-like)

### Tests

- `npm test`
- `npm run test:watch`
- `npm run test:coverage`
- `npm run test:ci`
- `npm run test:quick`

### Qualität

- `npm run lint`
- `npm run lint:fix`
- `npm run lint:ci`

### Datenbank

- `npm run migrate`
- `npm run migrate:target`
- `npm run migrate:rollback`

### Utilities

- `npm run copy:dompurify`
- `npm run sanitize-db`
- `npm run sanitize-db:dry`
- `npm run sanitize-db:prod`
- `npm run sanitize-db:prod:dry`
- `npm run unescape-db` — einmalige Migration: entfernt HTML-Entities, die unter dem alten Input-Escaping-Modell in DB-Textspalten landeten
- `npm run unescape-db:dry`
- `npm run unescape-db:prod`
- `npm run unescape-db:prod:dry`

## Route-Überblick

Wichtige Mountpoints (siehe `app.js` + `routes/dbRouter.js`):

- **Öffentlich / Core**
  - `GET /health`
  - `GET /` u. weitere SSR-Seiten über `routes/staticRoutes.js`
  - `GET /sitemap.xml`, `GET /robots.txt`
  - `GET /impressum`, `GET /datenschutz`

- **Auth**
  - `POST /auth/login`
  - `POST /auth/verify`
  - `POST /auth/logout`

- **Posts**
  - SSR: `/blogpost/...`
  - API: `/api/blogpost/...`

- **Kommentare**
  - SSR: `/comments/...`
  - API: `/api/comments/...`

- **Cards**
  - SSR: `/cards/...`
  - API: `/api/cards/...`

- **Uploads**
  - `POST /upload/image`

- **AI**
  - `POST /api/ai/generate` (CSRF + Auth + Admin erforderlich)

- **Utility API**
  - u. a. `GET /api/csrf-token`, `GET /api/health`

## Datenbank & Migrationen

- Knex-Konfiguration: `knexfile.js`
- Migrationen im Ordner `migrations/`
- DB-abhängige Routen werden erst nach erfolgreicher Initialisierung registriert

## Tests

Das Projekt enthält Unit- und Integrationstests in:

- `tests/`
- `integrationTests/`

Ausführen:

```bash
npm test
```

## CI/CD

Vorhandene Workflows:

- `.github/workflows/test.yml` – zentraler CI-Workflow (Lint + Tests + Coverage mit MariaDB-Service)
- `.github/workflows/deploy-production.yml` – Deployment-Workflow (läuft nach erfolgreichem CI auf `main` oder manuell per `workflow_dispatch`)

Die Pipeline ist damit konsolidiert: keine doppelten Testläufe in separaten Workflows mehr.

## Deployment

- Deployment-Skript: `scripts/deploy-production.sh`
- Docker-basierter Production-Flow ist in `deploy-production.yml` hinterlegt
- Production-Betrieb: Node.js + MariaDB in rootless Docker, nginx nativ auf dem Host

Weitere Details:

- `DEVELOPMENT.md`
- `DEPLOYMENT.md`
- `GIT-WORKFLOW.md`

## Bekannte Hinweise

- `app.js` prüft beim Start auf Pflichtvariablen (`DB_*`, `JWT_SECRET`) und beendet den Prozess bei Fehlen.
- In Docker-Development ist Nginx als separater Dev-Service konfiguriert (`docker-compose.override.yml`).
- `npm run build` ist aktuell ein Platzhalter.

## Lizenz

ISC
