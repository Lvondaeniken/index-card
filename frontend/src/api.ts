import type { Deck, Direction, Rating, StudyCard } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listDecks: () => fetch("/api/decks").then(json<Deck[]>),

  createDeck: (name: string) =>
    fetch("/api/decks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).then(json<Deck>),

  deleteDeck: (id: number) =>
    fetch(`/api/decks/${id}`, { method: "DELETE" }).then(json),

  importCsv: (deckId: number, csv: string) =>
    fetch(`/api/decks/${deckId}/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv }),
    }).then(json<{ imported: number; skippedHeader: boolean }>),

  addCard: (deckId: number, front: string, back: string) =>
    fetch(`/api/decks/${deckId}/cards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ front, back }),
    }).then(json),

  study: (
    deckId: number,
    direction: Direction,
    filter: string,
    limit = 100,
  ) =>
    fetch(
      `/api/decks/${deckId}/study?direction=${direction}&filter=${filter}&limit=${limit}`,
    ).then(json<{ direction: Direction; filter: string; cards: StudyCard[] }>),

  answer: (cardId: number, direction: Direction, rating: Rating) =>
    fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId, direction, rating }),
    }).then(json<{ ok: boolean; status: number }>),

  reset: (deckId: number, direction?: Direction) =>
    fetch(`/api/decks/${deckId}/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(direction ? { direction } : {}),
    }).then(json),
};
