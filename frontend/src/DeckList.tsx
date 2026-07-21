import { useRef, useState } from "react";
import { api } from "./api";
import type { Deck, Direction, Stats } from "./types";

function StatBar({ stats }: { stats: Stats }) {
  const t = stats.total || 1;
  const pct = (n: number) => `${(n / t) * 100}%`;
  return (
    <div className="statbar" title={`unbekannt ${stats.unknown} · einigermassen ${stats.medium} · gewusst ${stats.known}`}>
      <div className="seg unknown" style={{ width: pct(stats.unknown) }} />
      <div className="seg medium" style={{ width: pct(stats.medium) }} />
      <div className="seg known" style={{ width: pct(stats.known) }} />
    </div>
  );
}

function DirectionBlock({
  deck,
  direction,
  label,
  onStudy,
}: {
  deck: Deck;
  direction: Direction;
  label: string;
  onStudy: (deck: Deck, direction: Direction, filter: string) => void;
}) {
  const stats = deck.stats[direction];
  return (
    <div className="dirblock">
      <div className="dirhead">
        <strong>{label}</strong>
        <span className="counts">
          <span className="dot unknown" /> {stats.unknown}
          <span className="dot medium" /> {stats.medium}
          <span className="dot known" /> {stats.known}
        </span>
      </div>
      <StatBar stats={stats} />
      <div className="studybtns">
        <button disabled={!deck.cardCount} onClick={() => onStudy(deck, direction, "all")}>
          Alle lernen
        </button>
        <button
          className="ghost"
          disabled={!stats.unknown && !stats.medium}
          onClick={() => onStudy(deck, direction, "due")}
        >
          Nur offene ({stats.unknown + stats.medium})
        </button>
      </div>
    </div>
  );
}

export function DeckList({
  decks,
  onChanged,
  onStudy,
}: {
  decks: Deck[];
  onChanged: () => void;
  onStudy: (deck: Deck, direction: Direction, filter: string) => void;
}) {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInputs = useRef<Record<number, HTMLInputElement | null>>({});
  const [msg, setMsg] = useState<string | null>(null);

  async function createDeck() {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      await api.createDeck(newName.trim());
      setNewName("");
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function onFile(deckId: number, file: File) {
    const csv = await file.text();
    const res = await api.importCsv(deckId, csv);
    setMsg(`${res.imported} Karten importiert${res.skippedHeader ? " (Kopfzeile übersprungen)" : ""}.`);
    onChanged();
  }

  async function addCardPrompt(deckId: number) {
    const front = window.prompt("Italienisch:");
    if (!front) return;
    const back = window.prompt("Deutsch:");
    if (!back) return;
    await api.addCard(deckId, front, back);
    onChanged();
  }

  async function removeDeck(deck: Deck) {
    if (!window.confirm(`Deck "${deck.name}" mit ${deck.cardCount} Karten löschen?`)) return;
    await api.deleteDeck(deck.id);
    onChanged();
  }

  async function resetDeck(deck: Deck) {
    if (!window.confirm(`Fortschritt von "${deck.name}" zurücksetzen?`)) return;
    await api.reset(deck.id);
    onChanged();
  }

  return (
    <div className="decklist">
      <div className="newdeck card">
        <h2>Neues Deck</h2>
        <div className="row">
          <input
            placeholder="z.B. Vokabeln Kapitel 1"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createDeck()}
          />
          <button onClick={createDeck} disabled={busy || !newName.trim()}>
            Anlegen
          </button>
        </div>
        <p className="hint">
          CSV-Format: <code>italienisch;deutsch</code> (Semikolon, Komma oder Tab; Kopfzeile optional).
        </p>
      </div>

      {msg && <div className="toast">{msg}</div>}

      {decks.length === 0 && <p className="muted">Noch keine Decks. Leg oben eines an.</p>}

      {decks.map((deck) => (
        <div key={deck.id} className="card deck">
          <div className="deckhead">
            <h2>{deck.name}</h2>
            <span className="muted">{deck.cardCount} Karten</span>
          </div>

          <div className="directions">
            <DirectionBlock deck={deck} direction="it_de" label="🇮🇹 → 🇩🇪" onStudy={onStudy} />
            <DirectionBlock deck={deck} direction="de_it" label="🇩🇪 → 🇮🇹" onStudy={onStudy} />
          </div>

          <div className="deckactions">
            <input
              ref={(el) => {
                fileInputs.current[deck.id] = el;
              }}
              type="file"
              accept=".csv,text/csv,text/plain"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFile(deck.id, f);
                e.target.value = "";
              }}
            />
            <button className="ghost" onClick={() => fileInputs.current[deck.id]?.click()}>
              CSV importieren
            </button>
            <button className="ghost" onClick={() => addCardPrompt(deck.id)}>
              Karte hinzufügen
            </button>
            <button className="ghost" onClick={() => resetDeck(deck)}>
              Fortschritt zurücksetzen
            </button>
            <button className="danger" onClick={() => removeDeck(deck)}>
              Löschen
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
