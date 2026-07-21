export type Direction = "it_de" | "de_it";
export type Rating = "unknown" | "medium" | "known";

export interface Stats {
  unknown: number;
  medium: number;
  known: number;
  total: number;
}

export interface Deck {
  id: number;
  name: string;
  created_at: string;
  cardCount: number;
  stats: { it_de: Stats; de_it: Stats };
}

export interface StudyCard {
  id: number;
  front: string; // italienisch
  back: string; // deutsch
  status: number;
  correct_count: number;
  wrong_count: number;
  last_reviewed: string | null;
}
