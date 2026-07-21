import type { FastifyInstance } from "fastify";
import Papa from "papaparse";
import {
  db,
  DIRECTIONS,
  type CardRow,
  type DeckRow,
  type Direction,
} from "./db.js";

function isDirection(v: unknown): v is Direction {
  return v === "it_de" || v === "de_it";
}

/** Stellt sicher, dass für jede Karte in beiden Richtungen ein progress-Eintrag existiert. */
const ensureProgress = db.prepare(
  `INSERT OR IGNORE INTO card_progress (card_id, direction) VALUES (?, ?)`,
);
function seedProgress(cardId: number) {
  for (const dir of DIRECTIONS) ensureProgress.run(cardId, dir);
}

/** Status-Verteilung (0/1/2) eines Decks in einer Richtung. */
function deckStats(deckId: number, direction: Direction) {
  const rows = db
    .prepare(
      `SELECT p.status AS status, COUNT(*) AS n
         FROM cards c
         JOIN card_progress p ON p.card_id = c.id AND p.direction = ?
        WHERE c.deck_id = ?
        GROUP BY p.status`,
    )
    .all(direction, deckId) as { status: number; n: number }[];
  const stats = { unknown: 0, medium: 0, known: 0, total: 0 };
  for (const r of rows) {
    if (r.status === 0) stats.unknown = r.n;
    else if (r.status === 1) stats.medium = r.n;
    else if (r.status === 2) stats.known = r.n;
    stats.total += r.n;
  }
  return stats;
}

export async function registerApi(app: FastifyInstance) {
  // ---- Decks ----

  app.get("/api/decks", async () => {
    const decks = db
      .prepare(`SELECT * FROM decks ORDER BY created_at DESC, id DESC`)
      .all() as DeckRow[];
    return decks.map((d) => ({
      ...d,
      cardCount: (
        db.prepare(`SELECT COUNT(*) AS n FROM cards WHERE deck_id = ?`).get(d.id) as {
          n: number;
        }
      ).n,
      stats: {
        it_de: deckStats(d.id, "it_de"),
        de_it: deckStats(d.id, "de_it"),
      },
    }));
  });

  app.post("/api/decks", async (req, reply) => {
    const body = (req.body ?? {}) as { name?: string };
    const name = (body.name ?? "").trim();
    if (!name) return reply.code(400).send({ error: "name fehlt" });
    const info = db.prepare(`INSERT INTO decks (name) VALUES (?)`).run(name);
    return db.prepare(`SELECT * FROM decks WHERE id = ?`).get(info.lastInsertRowid);
  });

  app.delete("/api/decks/:id", async (req) => {
    const { id } = req.params as { id: string };
    db.prepare(`DELETE FROM decks WHERE id = ?`).run(Number(id));
    return { ok: true };
  });

  // ---- Karten ----

  app.get("/api/decks/:id/cards", async (req) => {
    const { id } = req.params as { id: string };
    return db
      .prepare(`SELECT * FROM cards WHERE deck_id = ? ORDER BY id`)
      .all(Number(id)) as CardRow[];
  });

  app.post("/api/decks/:id/cards", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { front?: string; back?: string };
    const front = (body.front ?? "").trim();
    const back = (body.back ?? "").trim();
    if (!front || !back)
      return reply.code(400).send({ error: "front und back sind Pflicht" });
    const info = db
      .prepare(`INSERT INTO cards (deck_id, front, back) VALUES (?, ?, ?)`)
      .run(Number(id), front, back);
    seedProgress(Number(info.lastInsertRowid));
    return db.prepare(`SELECT * FROM cards WHERE id = ?`).get(info.lastInsertRowid);
  });

  app.delete("/api/cards/:id", async (req) => {
    const { id } = req.params as { id: string };
    db.prepare(`DELETE FROM cards WHERE id = ?`).run(Number(id));
    return { ok: true };
  });

  // ---- CSV-Import: erste Spalte italienisch, zweite deutsch ----

  app.post("/api/decks/:id/import", async (req, reply) => {
    const { id } = req.params as { id: string };
    const deckId = Number(id);
    const deck = db.prepare(`SELECT * FROM decks WHERE id = ?`).get(deckId);
    if (!deck) return reply.code(404).send({ error: "Deck nicht gefunden" });

    const body = (req.body ?? {}) as { csv?: string };
    const csv = body.csv ?? "";
    if (!csv.trim()) return reply.code(400).send({ error: "csv ist leer" });

    // Delimiter automatisch erkennen (; , oder Tab).
    const parsed = Papa.parse<string[]>(csv.trim(), {
      skipEmptyLines: true,
      delimiter: "",
    });

    const rows = parsed.data.filter((r) => Array.isArray(r) && r.length >= 2);
    if (rows.length === 0)
      return reply.code(400).send({ error: "Keine gültigen Zeilen (erwartet: italienisch,deutsch)" });

    // Optionale Kopfzeile überspringen.
    const first = rows[0].map((c) => (c ?? "").trim().toLowerCase());
    const looksLikeHeader =
      first[0].includes("ital") ||
      first[1]?.includes("deut") ||
      first[0] === "it" ||
      first[1] === "de";
    const dataRows = looksLikeHeader ? rows.slice(1) : rows;

    const insertCard = db.prepare(
      `INSERT INTO cards (deck_id, front, back) VALUES (?, ?, ?)`,
    );
    let imported = 0;
    const tx = db.transaction((list: string[][]) => {
      for (const r of list) {
        const front = (r[0] ?? "").trim(); // italienisch
        const back = (r[1] ?? "").trim(); // deutsch
        if (!front || !back) continue;
        const info = insertCard.run(deckId, front, back);
        seedProgress(Number(info.lastInsertRowid));
        imported++;
      }
    });
    tx(dataRows);

    return { imported, skippedHeader: looksLikeHeader };
  });

  // ---- Lernen ----

  // Karten zum Lernen holen. filter: all | unknown | medium | due
  // Reihenfolge: unbekannt zuerst, dann einigermassen, dann gewusst.
  app.get("/api/decks/:id/study", async (req) => {
    const { id } = req.params as { id: string };
    const q = req.query as { direction?: string; filter?: string; limit?: string };
    const direction = isDirection(q.direction) ? q.direction : "it_de";
    const filter = q.filter ?? "all";
    const limit = Math.min(Number(q.limit) || 50, 500);

    let where = "c.deck_id = ? AND p.direction = ?";
    if (filter === "unknown") where += " AND p.status = 0";
    else if (filter === "medium") where += " AND p.status <= 1";
    else if (filter === "due") where += " AND p.status < 2";

    const cards = db
      .prepare(
        `SELECT c.id, c.front, c.back, p.status, p.correct_count, p.wrong_count, p.last_reviewed
           FROM cards c
           JOIN card_progress p ON p.card_id = c.id AND p.direction = ?
          WHERE ${where}
          ORDER BY p.status ASC, p.last_reviewed ASC NULLS FIRST, c.id
          LIMIT ?`,
      )
      .all(direction, Number(id), direction, limit);

    return { direction, filter, cards };
  });

  // Antwort bewerten. rating: 'unknown' | 'medium' | 'known' -> Status wird direkt gesetzt.
  app.post("/api/answer", async (req, reply) => {
    const body = (req.body ?? {}) as {
      cardId?: number;
      direction?: string;
      rating?: string;
    };
    const cardId = Number(body.cardId);
    if (!cardId) return reply.code(400).send({ error: "cardId fehlt" });
    if (!isDirection(body.direction))
      return reply.code(400).send({ error: "direction ungültig" });

    const statusMap: Record<string, number> = { unknown: 0, medium: 1, known: 2 };
    const status = statusMap[body.rating ?? ""];
    if (status === undefined)
      return reply.code(400).send({ error: "rating ungültig" });

    ensureProgress.run(cardId, body.direction);
    const correctInc = status >= 1 ? 1 : 0;
    const wrongInc = status === 0 ? 1 : 0;
    db.prepare(
      `UPDATE card_progress
          SET status = ?,
              correct_count = correct_count + ?,
              wrong_count   = wrong_count + ?,
              last_reviewed = datetime('now')
        WHERE card_id = ? AND direction = ?`,
    ).run(status, correctInc, wrongInc, cardId, body.direction);

    return { ok: true, status };
  });

  // Fortschritt eines Decks zurücksetzen (optional pro Richtung).
  app.post("/api/decks/:id/reset", async (req) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { direction?: string };
    if (isDirection(body.direction)) {
      db.prepare(
        `UPDATE card_progress SET status = 0, correct_count = 0, wrong_count = 0, last_reviewed = NULL
           WHERE direction = ? AND card_id IN (SELECT id FROM cards WHERE deck_id = ?)`,
      ).run(body.direction, Number(id));
    } else {
      db.prepare(
        `UPDATE card_progress SET status = 0, correct_count = 0, wrong_count = 0, last_reviewed = NULL
           WHERE card_id IN (SELECT id FROM cards WHERE deck_id = ?)`,
      ).run(Number(id));
    }
    return { ok: true };
  });
}
