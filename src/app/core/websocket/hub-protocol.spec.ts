import { Subject } from 'rxjs';
import { GameState, GameStateService } from '../game-state/game-state.service';
import { FakeSocket } from './websocket.test-helpers';
import { WebSocketService } from './websocket.service';

// Les messages de référence du hub (`docs/protocol/messages.json`, copie de `main` de quiz-live-server : le job `protocol` de la CI les compare).
// Chaque message que le hub envoie à l'admin est rejoué tel quel dans l'application ; l'effet attendu est celui que lit l'écran.
const raw = Object.values(import.meta.glob('/docs/protocol/messages.json', { query: '?raw', import: 'default', eager: true })).map(String)[0] ?? '{"messages":[]}';

interface ReferenceMessage {
  readonly type: string;
  readonly from: string;
  readonly to: string;
  readonly example: Record<string, unknown>;
}

const toAdmin = (JSON.parse(raw) as { messages: ReferenceMessage[] }).messages.filter(({ to }) => to === 'admin');

interface Session {
  readonly service: GameStateService;
  readonly sent: unknown[];
  readonly errors: string[];
}

type Expectation = (session: Session, example: Record<string, unknown>) => void;

const state = ({ service }: Session): GameState => service.state();

// Un `game_state_sync` : accepté (les buzzers connectés sont repris), puis le classement final d'une partie terminée, ou l'avancement de la question
// d'une partie en cours, reprise comme après un rechargement (décisions #346 et #350).
const expectSync: Expectation = (session, example) => {
  expect(session.service.buzzersKnown()).toBe(true);
  expect(session.service.connectedBuzzers()).toEqual(example['connected_buzzers']);
  if (example['status'] === 'COMPLETED') expect(state(session).finalRanking).toEqual(example['ranking']);
  for (const [field, expectField] of Object.entries(PROGRESS)) {
    if (Object.hasOwn(example, field)) expectField(session, example[field]);
  }
};

const PROGRESS: Record<string, (session: Session, value: unknown) => void> = {
  remaining_seconds: (session, value) => expect(state(session).remainingSeconds).toBe(value),
  player_answers: (session, value) => expect(state(session).playerAnswers).toEqual(value),
  all_answered: (session, value) => expect(state(session).allAnswered).toBe(value),
  buzz_holder: (session, value) => expect(state(session).currentBuzzer?.order ?? null).toBe((value as Record<string, unknown> | null)?.['participant_order'] ?? null),
  invalidated_orders: (session, value) => expect(state(session).invalidatedOrders).toEqual(value),
  question_result_summary: (session, value) => expectResultSummary(session, value as Record<string, unknown>),
};

const expectResultSummary: Expectation = (session, example) => {
  expect(state(session).status).toBe('QUESTION_CLOSED');
  if (Object.hasOwn(example, 'results')) {
    expect(state(session).lastSummaryMcq).toEqual({ correct_answer: example['correct_answer'], results: example['results'] });
  } else {
    expect(state(session).lastSummarySpeed).toEqual({ winner: pick(example['winner'] as Record<string, unknown> | null) });
  }
};

function pick(winner: Record<string, unknown> | null): unknown {
  return winner && { participant_order: winner['participant_order'], participant_name: winner['participant_name'], points_earned: winner['points_earned'] };
}

const EXPECTATIONS: Record<string, Expectation> = {
  auth_success: ({ sent }) => expect(sent).toEqual([{ type: 'request_game_state' }]),
  game_state_sync: expectSync,
  buzzer_connected: (session, example) => expect(session.service.connectedBuzzers()).toEqual([example['username']]),
  question_title: (session, example) =>
    expect(state(session)).toMatchObject({ status: 'QUESTION_TITLE', questionType: example['question_type'], questionIndex: example['question_index'], questionTitle: example['title'], timeLimit: example['time_limit'] }),
  question_media: (session, example) => expect(state(session).announcedMedia).toEqual([example['media']]),
  question_open: (session, example) =>
    expect(state(session)).toMatchObject({ status: 'QUESTION_OPEN', questionType: 'SPEED', questionIndex: example['question_index'], questionTitle: example['title'], timeLimit: example['time_limit'] }),
  question_choices: (session, example) => expect(state(session)).toMatchObject({ status: 'QUESTION_OPEN', choices: example['choices'] }),
  player_answered: (session, example) => expect(state(session).playerAnswers).toEqual([example]),
  all_answered: session => expect(state(session).allAnswered).toBe(true),
  timer_end: session => expect(state(session).timerEnded).toBe(true),
  question_result_summary: expectResultSummary,
  buzz_locked: (session, example) =>
    expect(state(session)).toMatchObject({ status: 'QUESTION_BUZZED', currentBuzzer: { order: example['participant_order'], name: example['participant_name'] } }),
  buzz_unlocked: (session, example) => expect(state(session)).toMatchObject({ status: 'QUESTION_OPEN', remainingSeconds: example['remaining_seconds'] }),
  game_completed: (session, example) => expect(state(session)).toMatchObject({ status: 'COMPLETED', finalRanking: example['ranking'] }),
  intermediate_ranking: (session, example) => expect(state(session).standing?.entries).toEqual(example['ranking']),
  error: (session, example) => expect(session.errors).toEqual([example['code']]),
};

// Ce que l'application ne lit pas du tout, avec la raison : un type du hub absent des deux listes fait échouer la spec.
const NOT_READ: Record<string, string> = {
  token_expired: 'le hub ferme ensuite la socket en 4002, l’application se reconnecte sur ce code',
};

// Lus, mais pas par un service neuf qui reçoit le message seul : rejoués à part, plus bas.
const REPLAYED_APART: Record<string, string> = {
  buzzer_disconnected: 'il retire un buzzer, il faut d’abord l’avoir connecté',
  token_expiring_soon: 'lu par WebSocketService, pas par GameStateService',
  game_abandoned: 'il ne concerne que la partie pilotée, il faut d’abord en démarrer une',
  timer_tick: 'il ne recale que le chrono d’une question ouverte, il faut d’abord en ouvrir une',
};

const ofType = (type: string) => toAdmin.filter(message => message.type === type).map(message => [label(message), message] as const);

function openSession(): Session & { receive(example: Record<string, unknown>): void } {
  const incoming = new Subject<string>();
  const sent: unknown[] = [];
  const errors: string[] = [];
  const service = new GameStateService({ messages$: incoming, send: message => sent.push(message) });
  service.hubErrors$.subscribe(code => errors.push(code));
  return { service, sent, errors, receive: example => incoming.next(JSON.stringify(example)) };
}

const label = ({ type, example }: ReferenceMessage): string => `${type} ${JSON.stringify(example).slice(0, 70)}`;

describe('the reference messages of the hub (hub docs/protocol/messages.json), received by the admin application', () => {
  it('holds the messages of the hub', () => {
    expect(toAdmin.length).toBeGreaterThan(0);
  });

  it('knows every type the hub sends to the admin, either read, replayed apart or declared not read', () => {
    const known = new Set([...Object.keys(EXPECTATIONS), ...Object.keys(NOT_READ), ...Object.keys(REPLAYED_APART)]);

    expect([...new Set(toAdmin.map(({ type }) => type))].filter(type => !known.has(type))).toEqual([]);
  });

  it.each(toAdmin.filter(({ type }) => type in EXPECTATIONS).map(message => [label(message), message] as const))('reads %s', (_, { type, example }) => {
    const session = openSession();

    session.receive(example);

    EXPECTATIONS[type](session, example);
  });

  it.each(toAdmin.filter(({ type }) => type in NOT_READ).map(message => [label(message), message] as const))(
    'leaves the game as it is on %s',
    (_, { example }) => {
      const session = openSession();
      const before = state(session);

      session.receive(example);

      expect(state(session)).toBe(before);
      expect(session.errors).toEqual([]);
    },
  );

  it.each(ofType('buzzer_disconnected'))('removes the buzzer on %s', (_, { example }) => {
    const session = openSession();
    session.receive({ type: 'buzzer_connected', username: example['username'] });

    session.receive(example);

    expect(session.service.connectedBuzzers()).toEqual([]);
  });

  it.each(ofType('game_abandoned'))('forgets the piloted game on %s', (_, { example }) => {
    const session = openSession();
    session.service.initFromGame({ id: String(example['game_id']), quizId: 'quiz-1', participants: [{ order: 1, name: 'Alice' }] });
    session.service.applyStart({ participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }] });

    session.receive(example);

    expect(state(session)).toMatchObject({ gameId: null, status: null });
  });

  it.each(ofType('timer_tick'))('resynchronizes the timer of the open question on %s', (_, { example }) => {
    const session = openSession();
    session.receive(toAdmin.find(({ type }) => type === 'question_open')?.example ?? {});

    session.receive(example);

    expect(state(session).remainingSeconds).toBe(example['remaining_seconds']);
  });

  it.each(ofType('token_expiring_soon'))('refreshes the token on %s', (_, { example }) => {
    FakeSocket.instances = [];
    let refreshes = 0;
    const service = new WebSocketService(
      FakeSocket,
      'ws://hub',
      {
        getToken: () => 'jwt',
        refresh: () => {
          refreshes++;
          return Promise.resolve();
        },
      },
      { goToError: () => {} },
    );
    service.connect();

    FakeSocket.instances[0].simulateMessage(JSON.stringify(example));

    expect(refreshes).toBe(1);
  });
});
