import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// DB-Datei liegt in backend/data/cards.db (per .gitignore ausgeschlossen).
const DATA_DIR = process.env.DATA_DIR ?? join(__dirname, "..", "data");
mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = join(DATA_DIR, "cards.db");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

/**
 * Schema:
 *  - decks: Kartensätze
 *  - cards: einzelne Karten (front = italienisch, back = deutsch)
 *  - card_progress: Lernfortschritt pro Karte UND Richtung (it_de / de_it)
 *
 * status: 0 = unbekannt, 1 = einigermassen, 2 = gewusst
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS decks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cards (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    deck_id    INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
    front      TEXT NOT NULL,   -- italienisch
    back       TEXT NOT NULL,   -- deutsch
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS card_progress (
    card_id       INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    direction     TEXT NOT NULL,               -- 'it_de' | 'de_it'
    status        INTEGER NOT NULL DEFAULT 0,  -- 0 unbekannt, 1 einigermassen, 2 gewusst
    correct_count INTEGER NOT NULL DEFAULT 0,
    wrong_count   INTEGER NOT NULL DEFAULT 0,
    last_reviewed TEXT,
    PRIMARY KEY (card_id, direction)
  );

  CREATE INDEX IF NOT EXISTS idx_cards_deck ON cards(deck_id);
  CREATE INDEX IF NOT EXISTS idx_progress_card ON card_progress(card_id);
`);

export type Direction = "it_de" | "de_it";
export const DIRECTIONS: Direction[] = ["it_de", "de_it"];

export interface DeckRow {
  id: number;
  name: string;
  created_at: string;
}

export interface CardRow {
  id: number;
  deck_id: number;
  front: string;
  back: string;
  created_at: string;
}
