# index-card 🗂️

Karteikarten-Lern-App für Vokabeln **Italienisch ↔ Deutsch**, komplett in TypeScript.
Frontend (React + Vite) und Backend (Fastify + SQLite) laufen im Betrieb als **ein einziger Prozess** — ideal für einen Raspberry Pi.

## Features

- **CSV-Import** im Format `italienisch;deutsch` (Semikolon, Komma oder Tab; Kopfzeile optional).
- **Beide Lernrichtungen** IT→DE und DE→IT, mit **getrenntem Fortschritt** je Richtung.
- **Selbst-Einschätzung** mit drei Stati (Leitner-Prinzip):
  - 🔴 **unbekannt** · 🟡 **einigermassen** · 🟢 **gewusst**
- Lernmodus zeigt **unbekannte Karten zuerst**; Filter „Nur offene“ überspringt gewusste.
- Fortschritts-Balken pro Deck & Richtung, Fortschritt zurücksetzen, Karten einzeln hinzufügen.
- Tastatur: **Leertaste/Enter** dreht die Karte um, **1/2/3** bewerten.
- Daten in einer einzigen SQLite-Datei (`backend/data/cards.db`).

## Projektstruktur

```
index-card/
├── backend/          Fastify-API + SQLite, liefert im Prod das gebaute Frontend
│   └── src/{server,routes,db}.ts
├── frontend/         React + Vite
│   └── src/{App,DeckList,StudyView,api,types}.tsx
└── beispiel-vokabeln.csv
```

## Entwicklung (lokal)

```bash
npm install
npm run dev
```

- Frontend: http://localhost:5173 (Vite proxyt `/api` ans Backend)
- Backend:  http://localhost:3000

## Deployment auf dem Raspberry Pi mit Podman

Das `Containerfile` baut das Frontend und Backend in einem Multi-Stage-Build und
liefert ein schlankes Runtime-Image. Da `better-sqlite3` eine native Binary ist,
**direkt auf dem Pi bauen** – dann passt die Architektur (ARM) automatisch.

```bash
git clone <repo> index-card && cd index-card

# Image bauen (funktioniert identisch mit docker build)
podman build -f Containerfile -t localhost/index-card:latest .

# Starten – die SQLite-Datei liegt im benannten Volume 'index-card-data'
podman run -d --name index-card \
  -p 3000:3000 \
  -v index-card-data:/data \
  --restart=on-failure \
  localhost/index-card:latest
```

Danach im Browser eines beliebigen Geräts im Netz öffnen: `http://<raspi-ip>:3000`

### Autostart als systemd-Dienst (Quadlet, empfohlen)

Podman erzeugt aus einer Quadlet-Datei automatisch einen systemd-Dienst.
Die fertige Datei liegt unter [`deploy/index-card.container`](deploy/index-card.container):

```bash
podman build -f Containerfile -t localhost/index-card:latest .
mkdir -p ~/.config/containers/systemd
cp deploy/index-card.container ~/.config/containers/systemd/
systemctl --user daemon-reload
systemctl --user start index-card

# Container auch ohne aktive Login-Session (nach Reboot) laufen lassen:
loginctl enable-linger $USER
```

### Alternative: Compose

```bash
podman compose up -d      # nutzt compose.yaml
```

### Umgebungsvariablen

| Variable   | Default     | Zweck                                |
|------------|-------------|--------------------------------------|
| `PORT`     | `3000`      | HTTP-Port                            |
| `HOST`     | `0.0.0.0`   | Bind-Adresse (0.0.0.0 = ganzes LAN)  |
| `DATA_DIR` | `/data`     | Ablage der SQLite-Datei (im Volume)  |

### Update auf eine neue Version

```bash
git pull
podman build -f Containerfile -t localhost/index-card:latest .
systemctl --user restart index-card   # bzw. podman compose up -d --build
```

Das Volume `index-card-data` bleibt erhalten – deine Karten und der Fortschritt gehen nicht verloren.

### Backup

Die gesamte Datenbank ist eine Datei im Volume. Sichern z.B. mit:

```bash
podman run --rm -v index-card-data:/data -v "$PWD":/backup docker.io/library/busybox \
  cp /data/cards.db /backup/cards-backup.db
```

## Ohne Container (direkt mit Node)

```bash
npm install && npm run build && npm start   # Port 3000, DATA_DIR=backend/data
```

## Datenmodell

- `decks` — Kartensätze
- `cards` — `front` (italienisch), `back` (deutsch)
- `card_progress` — pro `(card_id, direction)`: `status` (0/1/2), `correct_count`, `wrong_count`, `last_reviewed`
