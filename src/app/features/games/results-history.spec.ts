import { GameResultsData } from '../../core/games/game.service';
import { historyOf } from './results-history';

const results = (overrides: Partial<GameResultsData> = {}): GameResultsData => ({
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
});
