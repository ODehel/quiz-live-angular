import { GameState, IntermediateRankingEntry } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { timeOf } from '../../shared/format/seconds';
import { Seat, SeatKind } from './table-seats';

// Une ligne du classement permanent (US-ANG-008 CA-83) : rang (`null` sans classement du hub), avatar à l'initiale dans la couleur du
// buzzer (`buzzer`, CA-70, `null` pour un nom qu'aucun participant ne porte), nom, score cumulé, et l'infobulle de la ligne.
export interface RankingRow {
  name: string;
  initial: string;
  buzzer: number | null;
  rank: number | null;
  score: number;
  move: Move;
  // Les points gagnés à la question qui vient d'être corrigée par un gagnant (CA-84) ; `null` pour les autres et hors `QUESTION_CLOSED`.
  gain: number | null;
  // L'icône d'état en direct, lue de l'état de la tuile du participant (CA-84, CA-80) ; `null` sans icône.
  live: Live | null;
  // Le participant tient la question SPEED : la ligne est surlignée (CA-84).
  holds: boolean;
  tooltip: string;
}

// Une icône d'état et son ton (`.rank-live .ok`, `.wait`, `.off`, `.buzz` de la maquette).
interface Live {
  icon: string;
  tone: 'ok' | 'wait' | 'off' | 'buzz';
}

// L'icône de chaque état de tuile pendant une question (CA-84) et pour un buzzer déconnecté (CA-80) : la règle des états ne vit
// que dans `seatsOf` ; un invalidé est « bloqué » (lecture annoncée à Olivier). Les autres états (neutre, corrigé, gagnant) n'en ont pas :
// chaque état est écrit, un état de tuile ajouté ne compile pas tant que sa ligne n'a pas dit son icône.
const LIVE: Record<SeatKind, Live | null> = {
  neutral: null,
  offline: { icon: 'wifi-off', tone: 'off' },
  waiting: { icon: 'hourglass', tone: 'wait' },
  voted: { icon: 'check-circle-2', tone: 'ok' },
  ready: { icon: 'circle-dot', tone: 'ok' },
  buzzed: { icon: 'zap', tone: 'buzz' },
  locked: { icon: 'lock', tone: 'wait' },
  invalidated: { icon: 'lock', tone: 'wait' },
  correct: null,
  wrong: null,
  novote: null,
  won: null,
};

// Ce que la tuile du participant dit de la ligne : son icône d'état et le surlignage du buzzeur.
function liveOf(seats: readonly Seat[], order: number | undefined): Pick<RankingRow, 'live' | 'holds'> {
  const kind = seats.find(seat => seat.order === order)?.kind;
  return { live: kind === undefined ? null : LIVE[kind], holds: kind === 'buzzed' };
}

// L'évolution d'une ligne : « ▲k », « ▼k » ou « = » (CA-83), et son sens pour la couleur.
interface Move {
  text: string;
  way: 'up' | 'down' | 'same';
}

// Les places gagnées depuis la correction précédente (`move` du participant, rangs du hub) ; 0 sans participant de ce nom (CA-84).
function moveOf(places = 0): Move {
  if (places > 0) return { text: `▲${places}`, way: 'up' };
  if (places < 0) return { text: `▼${-places}`, way: 'down' };
  return { text: '=', way: 'same' };
}

// Les points d'un gagnant de la question corrigée (CA-84) : une bonne réponse de MCQ (`results`), le gagnant d'une SPEED (`winner`).
// Un gagnant le reste même si son buzzer tombe : la ligne reste verte.
function gainOf(state: GameState, order: number | undefined): number | null {
  if (state.status !== 'QUESTION_CLOSED' || order === undefined) return null;
  return mcqGainOf(state, order) ?? speedGainOf(state, order);
}

function mcqGainOf(state: GameState, order: number): number | null {
  const result = state.lastSummaryMcq?.results.find(({ participant_order }) => participant_order === order);
  return result?.correct ? result.points_earned : null;
}

function speedGainOf(state: GameState, order: number): number | null {
  const winner = state.lastSummarySpeed?.winner;
  return winner?.participant_order === order ? winner.points_earned : null;
}

// Une ligne du classement du hub, rapprochée du participant par son nom pour la couleur, sauf si le hub donne son ordre (CA-84).
function hubRowOf(state: GameState, seats: readonly Seat[], entry: IntermediateRankingEntry): RankingRow {
  const name = entry.participant_name;
  const participant = state.participants.find(candidate => candidate.name === name);
  return {
    name,
    initial: initialOf(name),
    buzzer: entry.participant_order ?? participant?.order ?? null,
    rank: entry.rank,
    score: entry.cumulative_score,
    move: moveOf(participant?.move),
    gain: gainOf(state, participant?.order),
    ...liveOf(seats, participant?.order),
    tooltip: `${name} · temps cumulé ${timeOf(entry.total_time_ms)}`,
  };
}

// Les lignes du classement : le dernier classement du hub ; avant la première correction, les participants dans leur ordre, sans rang (CA-84).
// `seats` : les tuiles de la table (`seatsOf`), qui disent l'état en direct de chaque participant.
export function rankingRowsOf(state: GameState, seats: readonly Seat[]): RankingRow[] {
  if (state.standing !== null) return state.standing.entries.map(entry => hubRowOf(state, seats, entry));
  // Sans classement du hub, les scores des participants du plus haut au plus bas, à égalité par ordre : tous à 0 avant la première question,
  // ceux du sync pour une partie reprise (décision #312 A).
  const participants = [...state.participants].sort((a, b) => b.cumulative_score - a.cumulative_score || a.order - b.order);
  return participants.map(participant => ({
    name: participant.name,
    initial: initialOf(participant.name),
    buzzer: participant.order,
    rank: null,
    score: participant.cumulative_score,
    move: moveOf(participant.move),
    gain: null,
    ...liveOf(seats, participant.order),
    tooltip: participant.name,
  }));
}

// La méta de la tête du panneau (CA-83) ; une partie reprise après au moins une question jouée, tant qu'aucun classement n'est venu du hub,
// le dit (décision #312 A). Reprise avant la première question : rien n'a été joué, comme une partie neuve.
export function rankingMetaOf(state: GameState): string {
  if (state.standing !== null) return `après la question ${state.standing.afterQuestion}`;
  return state.resumedAt !== null && state.resumedAt > 0 ? 'à la reprise de la partie' : 'avant la première question';
}
