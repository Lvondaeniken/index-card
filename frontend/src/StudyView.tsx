import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { Deck, Direction, Rating, StudyCard } from "./types";

const RATINGS: { key: Rating; label: string; cls: string; hint: string }[] = [
  { key: "unknown", label: "Unbekannt", cls: "unknown", hint: "1" },
  { key: "medium", label: "Einigermassen", cls: "medium", hint: "2" },
  { key: "known", label: "Gewusst", cls: "known", hint: "3" },
];

export function StudyView({
  deck,
  direction,
  filter,
  onExit,
}: {
  deck: Deck;
  direction: Direction;
  filter: string;
  onExit: () => void;
}) {
  const [cards, setCards] = useState<StudyCard[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState({ unknown: 0, medium: 0, known: 0 });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.study(deck.id, direction, filter, 200).then((res) => {
      if (!active) return;
      setCards(res.cards);
      setIdx(0);
      setFlipped(false);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [deck.id, direction, filter]);

  const current = cards[idx];
  // Vorderseite = Frage in gewählter Richtung.
  const question = current ? (direction === "it_de" ? current.front : current.back) : "";
  const answer = current ? (direction === "it_de" ? current.back : current.front) : "";

  const rate = useCallback(
    async (rating: Rating) => {
      if (!current) return;
      await api.answer(current.id, direction, rating);
      setDone((d) => ({ ...d, [rating]: d[rating] + 1 }));
      setFlipped(false);
      setIdx((i) => i + 1);
    },
    [current, direction],
  );

  // Tastatur: Space/Enter dreht um, 1/2/3 bewerten.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!current) return;
      if (!flipped && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped) {
        if (e.key === "1") rate("unknown");
        else if (e.key === "2") rate("medium");
        else if (e.key === "3") rate("known");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, flipped, rate]);

  if (loading) return <p className="muted">Lädt…</p>;

  const finished = idx >= cards.length;

  return (
    <div className="study">
      <div className="studybar">
        <button className="ghost" onClick={onExit}>
          ← Zurück
        </button>
        <span className="studytitle">
          {deck.name} · {direction === "it_de" ? "🇮🇹 → 🇩🇪" : "🇩🇪 → 🇮🇹"}
        </span>
        <span className="muted">
          {Math.min(idx + (finished ? 0 : 1), cards.length)} / {cards.length}
        </span>
      </div>

      {cards.length === 0 ? (
        <div className="card centered">
          <p>Keine Karten zum Lernen in dieser Auswahl. 🎉</p>
          <button onClick={onExit}>Zurück</button>
        </div>
      ) : finished ? (
        <div className="card centered summary">
          <h2>Fertig! 🎉</h2>
          <p>
            <span className="dot unknown" /> {done.unknown} unbekannt&nbsp;&nbsp;
            <span className="dot medium" /> {done.medium} einigermassen&nbsp;&nbsp;
            <span className="dot known" /> {done.known} gewusst
          </p>
          <button onClick={onExit}>Zurück zur Übersicht</button>
        </div>
      ) : (
        <>
          <div
            className={`flashcard ${flipped ? "flipped" : ""}`}
            onClick={() => !flipped && setFlipped(true)}
          >
            <div className="side">
              <span className="lang">{direction === "it_de" ? "Italienisch" : "Deutsch"}</span>
              <span className="word">{question}</span>
              {!flipped && <span className="tap">Tippen / Leertaste zum Umdrehen</span>}
            </div>
            {flipped && (
              <div className="side answer">
                <span className="lang">{direction === "it_de" ? "Deutsch" : "Italienisch"}</span>
                <span className="word">{answer}</span>
              </div>
            )}
          </div>

          {flipped && (
            <div className="ratings">
              {RATINGS.map((r) => (
                <button key={r.key} className={`rate ${r.cls}`} onClick={() => rate(r.key)}>
                  {r.label}
                  <span className="kbd">{r.hint}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
