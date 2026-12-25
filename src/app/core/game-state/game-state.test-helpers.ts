import { GameStateService, GameStatus } from './game-state.service';

/**
 * `game_state_sync` complet (US-ANG-001 CA-20), tel que le décrit le CDC : un seul buzzer connecté par défaut.
 * `PENDING` par défaut : seul statut que `GameStateService` applique d'un sync complet de partie en cours (décision #191).
 * Renvoie l'objet ; la spec du service le passe en JSON, celle du câblage le sérialise elle-même sur la socket.
 */
export const fullSync = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'game_state_sync',
  game_id: 'game-1',
  status: 'PENDING',
  question_index: 2,
  quiz_id: 'quiz-1',
  participants: [{ order: 1, name: 'Alice', cumulative_score: 30 }],
  connected_buzzers: ['quiz_buzzer_01'],
  ...changes,
});

/** `question_title` du hub pour une question MCQ (`announceTitle`, `ws-route.ts`) : la première question, 30 s. */
export const questionTitle = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'question_title',
  question_index: 0,
  question_type: 'MCQ',
  title: 'Quelle est la capitale de la France ?',
  time_limit: 30,
  ...changes,
});

/** `question_media` du hub, renvoyé à l'admin émetteur (hub US-016 CA-41) : l'image de la première question. */
export const questionMedia = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'question_media',
  question_index: 0,
  media: 'image',
  url: 'http://192.168.1.10:3000/uploads/questions/question-1-image.jpg',
  ...changes,
});

/** `question_choices` du hub (`revealChoices`, `ws-route.ts`) : les quatre propositions A à D, dans l'ordre de la question. */
export const questionChoices = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'question_choices',
  question_index: 0,
  choices: ['Berlin', 'Paris', 'Rome', 'Madrid'],
  started_at: '2026-11-30T10:00:00.000Z',
  time_limit: 30,
  ...changes,
});

/** `player_answered` du hub (`recordAnswer`, `ws-route.ts`), envoyé à l'admin seul : la lettre choisie et le temps de réponse. */
export const playerAnswered = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'player_answered',
  participant_order: 1,
  participant_name: 'Léa',
  answer: 'B',
  time_ms: 4200,
  ...changes,
});

/**
 * `question_result_summary` d'un MCQ (`sendResults`, `ws-route.ts`) : Tom (2) a juste en 5 s, Léa (1) a répondu faux en 4 s.
 * `ranking` suit le classement du hub (rang, nom, score, temps cumulé), sans `participant_order`.
 */
export const questionResultSummary = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'question_result_summary',
  correct_answer: 'C',
  results: [
    { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 10 },
    { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 100, cumulative_score: 120 },
  ],
  ranking: [
    { rank: 1, participant_name: 'Tom', cumulative_score: 120, total_time_ms: 15000 },
    { rank: 2, participant_name: 'Léa', cumulative_score: 10, total_time_ms: 9000 },
  ],
  ...changes,
});

/** `question_open` du hub pour une question SPEED (`announceTitle`, `ws-route.ts`) : la première question, 20 s ; `started_at` est l'horloge du hub. */
export const questionOpen = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'question_open',
  question_index: 0,
  question_type: 'SPEED',
  title: 'Quel est le plus grand océan ?',
  started_at: '2026-11-30T10:00:00.000Z',
  time_limit: 20,
  ...changes,
});

/** `buzz_locked` du hub (`recordBuzz`, `ws-route.ts`) : le buzzer de Tom (participant 2) tient la question. */
export const buzzLocked = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'buzz_locked',
  buzzer_username: 'quiz_buzzer_02',
  participant_order: 2,
  participant_name: 'Tom',
  ...changes,
});

/** `buzz_unlocked` du hub (`invalidateAnswer`, `ws-route.ts`) : la question se rouvre, `remaining_seconds` arrondi au supérieur. */
export const buzzUnlocked = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'buzz_unlocked',
  remaining_seconds: 14,
  ...changes,
});

/** `timer_tick` du hub (`startTicks`, `ws-route.ts`) : le temps restant toutes les 5 s, arrondi au supérieur (décision hub #285). */
export const timerTick = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'timer_tick',
  remaining_seconds: 25,
  ...changes,
});

/**
 * `question_result_summary` d'une SPEED (`sendSpeedResults`, `ws-route.ts`) : Tom (2) gagne en 3,2 s, Léa (1) a été invalidée.
 * Ni `results` ni `correct_answer` ; `ranking` sans `participant_order`.
 */
export const speedResultSummary = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'question_result_summary',
  winner: { participant_order: 2, participant_name: 'Tom', time_ms: 3200, points_earned: 100, cumulative_score: 220 },
  buzzers: [
    { participant_order: 1, participant_name: 'Léa', status: 'invalidated', time_ms: 20000, points_earned: 0, cumulative_score: 10 },
    { participant_order: 2, participant_name: 'Tom', status: 'winner', time_ms: 3200, points_earned: 100, cumulative_score: 220 },
  ],
  ranking: [
    { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
    { rank: 2, participant_name: 'Léa', cumulative_score: 10, total_time_ms: 9000 },
  ],
  ...changes,
});

/**
 * `game_completed` du hub (`moveToNextQuestion`, `ws-route.ts`) : tous les participants, rangs ex æquo possibles (1, 1, 3), sans `participant_order`.
 * Par défaut : Tom et Léa à égalité en tête, Max troisième.
 */
export const gameCompleted = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'game_completed',
  ranking: [
    { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
    { rank: 1, participant_name: 'Léa', cumulative_score: 220, total_time_ms: 18200 },
    { rank: 3, participant_name: 'Max', cumulative_score: 90, total_time_ms: 25000 },
  ],
  ...changes,
});

/**
 * `intermediate_ranking` du hub (`sendIntermediateRanking`, `ws-route.ts`, US-014 CA-3) : tous les participants, avec `participant_order` et `buzzer_username`
 * que l'écran ne lit pas. Par défaut : Tom devant Léa, Max sans buzzer.
 */
export const intermediateRanking = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'intermediate_ranking',
  ranking: [
    { rank: 1, participant_name: 'Tom', participant_order: 2, buzzer_username: 'quiz_buzzer_02', cumulative_score: 220, total_time_ms: 18200 },
    { rank: 2, participant_name: 'Léa', participant_order: 1, buzzer_username: 'quiz_buzzer_01', cumulative_score: 90, total_time_ms: 25000 },
    { rank: 3, participant_name: 'Max', participant_order: 3, buzzer_username: null, cumulative_score: 0, total_time_ms: 0 },
  ],
  ...changes,
});

/**
 * Amène le service à `status` comme le fait une vraie partie : création, démarrage, puis les messages du hub.
 * Un sync complet n'amorce plus un statut actif (décision #191). `IN_ERROR` seul vient d'un sync, le hub ne l'émet pas encore.
 */
export function gameAt(service: GameStateService, receive: (message: Record<string, unknown>) => void, status: GameStatus): void {
  if (status === 'IN_ERROR') return receive(fullSync({ status }));
  service.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Alice' }] });
  if (status === 'PENDING') return;
  if (status === 'COMPLETED') return receive(gameCompleted());
  service.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }] });
  const messages: Record<GameStatus, Record<string, unknown>[]> = {
    PENDING: [],
    OPEN: [],
    QUESTION_TITLE: [questionTitle()],
    QUESTION_OPEN: [questionTitle(), questionChoices()],
    QUESTION_BUZZED: [questionOpen(), buzzLocked()],
    QUESTION_CLOSED: [questionTitle(), questionChoices(), questionResultSummary()],
    COMPLETED: [],
    IN_ERROR: [],
  };
  messages[status].forEach(receive);
}

/** `game_state_sync` d'une partie terminée (US-019 CA-15, hub #161) : le sync complet, plus `ranking` de la forme de `game_completed`. */
export const completedSync = (changes: Record<string, unknown> = {}): Record<string, unknown> =>
  fullSync({ status: 'COMPLETED', ranking: gameCompleted()['ranking'], ...changes });
