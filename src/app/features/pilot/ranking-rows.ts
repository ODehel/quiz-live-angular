import { GameState, IntermediateRankingEntry } from '../../core/game-state/game-state.service';
import { initialOf } from '../../shared/domain/player-avatar/initial';
import { timeOf } from '../../shared/format/seconds';

// Une ligne du classement permanent (US-ANG-008 CA-83) : rang (`null` sans classement du hub), avatar à l'initiale dans la couleur du
// buzzer (`buzzer`, CA-70, `null` pour un nom qu'aucun participant ne porte), nom, score cumulé, et l'infobulle de la ligne.
export interface RankingRow {
  name: string;
  initial: string;
  buzzer: number | null;
  rank: number | null;
  score: number;
  move: Move;
  tooltip: string;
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

// Une ligne du classement du hub, rapprochée du participant par son nom pour la couleur, sauf si le hub donne son ordre (CA-84).
function hubRowOf(state: GameState, entry: IntermediateRankingEntry): RankingRow {
  const name = entry.participant_name;
  const participant = state.participants.find(candidate => candidate.name === name);
  return {
    name,
    initial: initialOf(name),
    buzzer: entry.participant_order ?? participant?.order ?? null,
    rank: entry.rank,
    score: entry.cumulative_score,
    move: moveOf(participant?.move),
    tooltip: `${name} · temps cumulé ${timeOf(entry.total_time_ms)}`,
  };
}

// Les lignes du classement : le dernier classement du hub ; avant la première correction, les participants dans leur ordre, sans rang (CA-84).
export function rankingRowsOf(state: GameState): RankingRow[] {
  if (state.standing !== null) return state.standing.entries.map(entry => hubRowOf(state, entry));
  return state.participants.map(participant => ({
    name: participant.name,
    initial: initialOf(participant.name),
    buzzer: participant.order,
    rank: null,
    score: participant.cumulative_score,
    move: moveOf(participant.move),
    tooltip: participant.name,
  }));
}

// La méta de la tête du panneau (CA-83).
export function rankingMetaOf(state: GameState): string {
  return state.standing === null ? 'avant la première question' : `après la question ${state.standing.afterQuestion}`;
}
