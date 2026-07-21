import { useEffect, useState } from "react";
import { api } from "./api";
import type { Deck, Direction } from "./types";
import { DeckList } from "./DeckList";
import { StudyView } from "./StudyView";

type View =
  | { name: "decks" }
  | { name: "study"; deck: Deck; direction: Direction; filter: string };

export function App() {
  const [decks, setDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: "decks" });

  async function refresh() {
    try {
      setError(null);
      setDecks(await api.listDecks());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <h1 onClick={() => setView({ name: "decks" })}>🗂️ index-card</h1>
        <span className="subtitle">Karteikarten Italienisch ↔ Deutsch</span>
      </header>

      <main>
        {error && <div className="error">Fehler: {error}</div>}
        {loading ? (
          <p className="muted">Lädt…</p>
        ) : view.name === "decks" ? (
          <DeckList
            decks={decks}
            onChanged={refresh}
            onStudy={(deck, direction, filter) =>
              setView({ name: "study", deck, direction, filter })
            }
          />
        ) : (
          <StudyView
            deck={view.deck}
            direction={view.direction}
            filter={view.filter}
            onExit={async () => {
              await refresh();
              setView({ name: "decks" });
            }}
          />
        )}
      </main>
    </div>
  );
}
