/**
 * `game_state_sync` complet (US-ANG-001 CA-20), tel que le décrit le CDC : un seul buzzer connecté par défaut.
 * Renvoie l'objet ; la spec du service le passe en JSON, celle du câblage le sérialise elle-même sur la socket.
 */
export const fullSync = (changes: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: 'game_state_sync',
  game_id: 'game-1',
  status: 'OPEN',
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
