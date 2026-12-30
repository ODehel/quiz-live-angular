import { GameResultsData } from '../../core/games/game.service';
import { historyOf } from './results-history';

// Le hub range la lettre choisie (A à D) ; la question dit sa bonne réponse par son texte, parmi ses quatre propositions.
const CITIES: [string, string, string, string] = ['Paris', 'Lyon', 'Nice', 'Lille'];

const results = (overrides: Partial<GameResultsData> = {}): GameResultsData => ({
  status: 'COMPLETED',
  ranking: [
    { rank: 1, order: 2, name: 'Tom', score: 30, totalTimeMs: 6000 },
    { rank: 2, order: 1, name: 'Léa', score: 10, totalTimeMs: 11000 },
  ],
  questions: [],
  ...overrides,
});

describe('historyOf', () => {
  describe('the ranking', () => {
    it('is read like the final ranking of a live game: rank, name, score and total time of each participant, in the order of the hub', () => {
      const history = historyOf(results(), []);

      expect(history.ranking).toEqual([
        { rank: 1, participant_name: 'Tom', cumulative_score: 30, total_time_ms: 6000 },
        { rank: 2, participant_name: 'Léa', cumulative_score: 10, total_time_ms: 11000 },
      ]);
    });
  });

  describe('the detail of an MCQ question', () => {
    const played = results({
      questions: [
        {
          questionId: 'question-1',
          answers: [
            { participantOrder: 2, answer: 'A', pointsEarned: 10 },
            { participantOrder: 1, answer: 'B', pointsEarned: 0 },
          ],
        },
      ],
    });

    it('gives each answer the name of the participant of its order and tells whether it is the expected one', () => {
      const history = historyOf(played, [{ title: 'Capitale de la France ?', type: 'MCQ', choices: CITIES, correctAnswer: 'Paris' }]);

      expect(history.details).toEqual([
        {
          questionIndex: 0,
          title: 'Capitale de la France ?',
          type: 'MCQ',
          results: [
            { participant_name: 'Tom', answer: 'A', correct: true, points_earned: 10 },
            { participant_name: 'Léa', answer: 'B', correct: false, points_earned: 0 },
          ],
        },
      ]);
    });

    it('reads no answer as the expected one when the right answer is not among the choices, and a missing answer as wrong', () => {
      const withoutAnswer = results({
        questions: [{ questionId: 'question-1', answers: [{ participantOrder: 2, answer: 'A', pointsEarned: 0 }, { participantOrder: 1, answer: null as unknown as string, pointsEarned: 0 }] }],
      });

      const history = historyOf(withoutAnswer, [{ title: 'Capitale de la France ?', type: 'MCQ', choices: CITIES, correctAnswer: 'Marseille' }]);

      expect(history.details[0]).toMatchObject({ results: [{ correct: false }, { correct: false }] });
    });

    it('numbers the questions from 0 in the order of the quiz, each with its own title', () => {
      const twoQuestions = results({ questions: [played.questions[0], { questionId: 'question-2', answers: [] }] });

      const history = historyOf(twoQuestions, [
        { title: 'Première', type: 'MCQ', choices: CITIES, correctAnswer: 'Paris' },
        { title: 'Seconde', type: 'MCQ', choices: CITIES, correctAnswer: 'Nice' },
      ]);

      expect(history.details.map(({ questionIndex, title }) => [questionIndex, title])).toEqual([[0, 'Première'], [1, 'Seconde']]);
    });
  });

  describe('the detail of a SPEED question', () => {
    const speed = { title: 'Qui a écrit Hamlet ?', type: 'SPEED', correctAnswer: 'Shakespeare' } as const;

    it('names the participant whose answer is SPEED_WIN the winner, with the points earned', () => {
      const played = results({
        questions: [{ questionId: 'question-1', answers: [{ participantOrder: 2, answer: 'SPEED_WIN', pointsEarned: 10 }] }],
      });

      const history = historyOf(played, [speed]);

      expect(history.details).toEqual([
        { questionIndex: 0, title: 'Qui a écrit Hamlet ?', type: 'SPEED', winner: { participant_name: 'Tom', points_earned: 10 } },
      ]);
    });

    it('has no winner when nobody answered correctly, the hub listing no answer', () => {
      const played = results({ questions: [{ questionId: 'question-1', answers: [] }] });

      const history = historyOf(played, [speed]);

      expect(history.details).toEqual([{ questionIndex: 0, title: 'Qui a écrit Hamlet ?', type: 'SPEED', winner: null }]);
    });
  });
});
