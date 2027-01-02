import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { BrowserStorage, LOCAL_STORAGE } from '../../core/storage/local-storage';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { buzzLocked, buzzUnlocked, playerAnswered, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { KeptLayout } from './kept-layout';
import { PilotTable } from './pilot-table';
import { TableSeat } from './table-seat';

describe('PilotTable', () => {
  let incoming: Subject<string>;
  let socketConnected: WritableSignal<boolean>;
  // Le stockage du navigateur (`localStorage`), vide au début de chaque test.
  let stored: Map<string, string>;
  let storage: BrowserStorage;
  // La clé de la disposition gardée (celle de la maquette).
  const LAYOUT_KEY = 'quizbuzzer.pilot.seats.v2';

  beforeEach(() => {
    stored = new Map();
    storage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => void stored.set(key, value) };
  });

  // Une partie démarrée de trois participants, comme le lobby la laisse : Léa (buzzer 01), Tom (02) et Max (03) ; seuls 01 et 02 sont connectés.
  // `connected` à `null` : aucun `game_state_sync` reçu, la liste des buzzers est inconnue (CA-13b).
  const render = (connected: string[] | null = ['quiz_buzzer_01', 'quiz_buzzer_02']) => {
    incoming = new Subject<string>();
    socketConnected = signal(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
        // Socket authentifiée par défaut ; `socketConnected.set(false)` rend une coupure (reconnexion en cours).
        { provide: WebSocketService, useValue: { isConnected: socketConnected.asReadonly() } },
        { provide: LOCAL_STORAGE, useValue: storage },
      ],
    });
    stubIconIn(PilotTable);
    stubIconIn(TableSeat);
    // La liste des buzzers connectés, connue par un sync (CA-13b) : le hub ne décrit aucune partie avant qu'elle existe.
    const gameState = TestBed.inject(GameStateService);
    if (connected !== null) receive({ type: 'game_state_sync', connected_buzzers: connected });
    gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Max' }] });
    gameState.applyStart({
      participants: [
        { order: 1, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, buzzer_username: 'quiz_buzzer_02' },
        { order: 3, buzzer_username: 'quiz_buzzer_03' },
      ],
    });
    return TestBed.createComponent(PilotTable);
  };
  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = (fixture: ComponentFixture<PilotTable>) => fixture.nativeElement as HTMLElement;
  const textsOf = (fixture: ComponentFixture<PilotTable>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());
  const seats = (fixture: ComponentFixture<PilotTable>) => Array.from(element(fixture).querySelectorAll<HTMLElement>('[data-testid="seat"]'));
  const kinds = (fixture: ComponentFixture<PilotTable>) => seats(fixture).map(seat => seat.getAttribute('data-kind'));
  // La place de chaque tuile : proportion et décalage en pixels de chaque axe, que la feuille rapporte à la largeur et à la hauteur du plan.
  const places = (fixture: ComponentFixture<PilotTable>) =>
    seats(fixture).map(seat => ['--seat-x', '--seat-dx', '--seat-y', '--seat-dy'].map(name => seat.style.getPropertyValue(name)));
  // La ligne d'état de chaque tuile, `null` pour une tuile qui n'en a pas.
  const statuses = (fixture: ComponentFixture<PilotTable>) =>
    seats(fixture).map(seat => seat.querySelector('[data-testid="seat-status"]')?.textContent?.trim() ?? null);

  describe('the panel (CA-77)', () => {
    it('is titled « Table · vue de dessus »', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'table-title')).toEqual(['Table · vue de dessus']);
    });

    it('shows one tile per participant, in their order: the initial in the avatar, the name, and the buzzer that gives its color (CA-70)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'seat-name')).toEqual(['Léa', 'Tom', 'Max']);
      expect(textsOf(fixture, 'seat-initial')).toEqual(['L', 'T', 'M']);
      expect(seats(fixture).map(seat => seat.getAttribute('data-buzzer'))).toEqual(['1', '2', '3']);
    });
  });

  describe('between two questions (decision #310, point 3, CA-77)', () => {
    it('shows neutral tiles without a status line, and no counter', async () => {
      const fixture = render(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'neutral']);
      expect(statuses(fixture)).toEqual([null, null, null]);
      expect(textsOf(fixture, 'table-meta')).toEqual([]);
    });
  });

  describe('a participant whose buzzer is not connected (CA-80, #167)', () => {
    it('keeps its place with « Déconnecté »', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'offline']);
      expect(statuses(fixture)).toEqual([null, null, 'Déconnecté']);
    });

    it('takes its normal state back when its buzzer reconnects', async () => {
      const fixture = render();
      await fixture.whenStable();

      receive({ type: 'buzzer_connected', username: 'quiz_buzzer_03' });
      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'neutral']);
    });

    it('shows « Déconnecté » for a participant to whom no buzzer was assigned (#167)', async () => {
      const fixture = render();
      const gameState = TestBed.inject(GameStateService);
      gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: [{ order: 1, name: 'Léa' }, { order: 2, name: 'Tom' }, { order: 3, name: 'Max' }] });
      gameState.applyStart({
        participants: [{ order: 1, buzzer_username: 'quiz_buzzer_01' }, { order: 2, buzzer_username: null }, { order: 3, buzzer_username: 'quiz_buzzer_03' }],
      });
      receive({ type: 'buzzer_connected', username: 'quiz_buzzer_03' });

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['neutral', 'offline', 'neutral']);
    });

    // Règle du CA-13b (`!buzzersKnown() || !isConnected()`) : tant que la liste est inconnue, aucune tuile n'est « Déconnecté » ;
    // chacune prend son état comme si son buzzer était connecté (CA-80, précisé le 2026-12-18).
    describe('while the list of the buzzers is unknown (CA-13b)', () => {
      it('marks no tile « Déconnecté » before the first sync', async () => {
        const fixture = render(null);

        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'neutral']);
      });

      it.each([
        { state: 'between two questions', messages: [], expected: ['neutral', 'neutral', 'neutral'] },
        { state: 'during the vote of an MCQ', messages: [questionTitle(), questionChoices()], expected: ['waiting', 'waiting', 'waiting'] },
        { state: 'while a SPEED is open', messages: [questionOpen()], expected: ['ready', 'ready', 'ready'] },
      ])('marks no tile « Déconnecté » $state while the socket reconnects', async ({ messages, expected }) => {
        const fixture = render();
        messages.forEach(receive);

        socketConnected.set(false);
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(expected);
      });

      it('locks every other tile at the buzz and counts them', async () => {
        const fixture = render();
        receive(questionOpen());
        receive(buzzLocked({ buzzer_username: 'quiz_buzzer_02', participant_order: 2, participant_name: 'Tom' }));

        socketConnected.set(false);
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['locked', 'buzzed', 'locked']);
        expect(textsOf(fixture, 'table-meta')).toEqual(['Tom a la main · 2 bloqués']);
      });

      it('marks the tile « Déconnecté » again once the list is known', async () => {
        const fixture = render();
        socketConnected.set(false);
        await fixture.whenStable();

        socketConnected.set(true);
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'offline']);
      });
    });
  });
  describe('the tiles of an MCQ question (CA-78)', () => {
    const ALL = ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'];
    const badges = (fixture: ComponentFixture<PilotTable>) =>
      seats(fixture).map(seat => seat.querySelector('[data-testid="seat-badge"]')?.textContent?.trim() ?? null);

    it('shows every tile « En attente » at the title, without a counter (decision #310, point 3)', async () => {
      const fixture = render(ALL);
      receive(questionTitle());

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['waiting', 'waiting', 'waiting']);
      expect(statuses(fixture)).toEqual(['En attente', 'En attente', 'En attente']);
      expect(textsOf(fixture, 'table-meta')).toEqual([]);
    });

    it('lights the tile of a player who answered, with the time of the answer and the letter chosen, the others still waiting', async () => {
      const fixture = render(ALL);
      receive(questionTitle());
      receive(questionChoices());

      receive(playerAnswered({ participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200 }));
      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['voted', 'waiting', 'waiting']);
      expect(statuses(fixture)).toEqual(['4,2 s', 'En attente', 'En attente']);
      expect(badges(fixture)).toEqual(['B', null, null]);
    });

    it('keeps the tile of a disconnected participant dashed during the vote (CA-80)', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['waiting', 'waiting', 'offline']);
    });

    it('counts « N / M ont voté » during the vote, M the players whose buzzer is connected (CA-13)', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      receive(playerAnswered({ participant_order: 2, participant_name: 'Tom' }));
      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual(['1 / 2 ont voté']);
    });

    it('counts « N / — ont voté » while the list of the buzzers is unknown (CA-13b)', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      socketConnected.set(false);
      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual(['0 / — ont voté']);
    });

    describe('once corrected (the results of the hub)', () => {
      const corrected = async () => {
        const fixture = render(ALL);
        receive(questionTitle());
        receive(questionChoices());
        receive(questionResultSummary({
          correct_answer: 'C',
          results: [
            { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 10 },
            { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 30, cumulative_score: 120 },
            { participant_order: 3, participant_name: 'Max', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
          ],
        }));
        await fixture.whenStable();
        return fixture;
      };

      it('shows right, wrong and no vote: « +P pts · temps », « 0 pt · temps », « Pas voté »', async () => {
        const fixture = await corrected();

        expect(kinds(fixture)).toEqual(['wrong', 'correct', 'novote']);
        expect(statuses(fixture)).toEqual(['0 pt · 4,2 s', '+30 pts · 5,0 s', 'Pas voté']);
        expect(badges(fixture)).toEqual(['B', 'C', null]);
      });

      it('counts « Y juste(s) · F faux · K sans vote », singular below 2 like « vote(s) » (CA-74)', async () => {
        const fixture = await corrected();

        expect(textsOf(fixture, 'table-meta')).toEqual(['1 juste · 1 faux · 1 sans vote']);
      });
    });

    // Accord de « juste » des deux côtés de la borne (singulier quand Y < 2) ; « faux » et « sans vote » sont invariables.
    it.each([
      { right: 0, expected: '0 juste · 2 faux · 1 sans vote' },
      { right: 2, expected: '2 justes · 0 faux · 1 sans vote' },
    ])('counts « $expected » once corrected with $right right answers', async ({ right, expected }) => {
      const fixture = render(ALL);
      receive(questionTitle());
      receive(questionChoices());
      receive(questionResultSummary({
        correct_answer: 'C',
        results: [
          { participant_order: 1, participant_name: 'Léa', answer: right === 2 ? 'C' : 'B', time_ms: 4200, correct: right === 2, points_earned: right === 2 ? 30 : 0, cumulative_score: 10 },
          { participant_order: 2, participant_name: 'Tom', answer: right === 2 ? 'C' : 'A', time_ms: 5000, correct: right === 2, points_earned: right === 2 ? 30 : 0, cumulative_score: 120 },
          { participant_order: 3, participant_name: 'Max', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
        ],
      }));

      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual([expected]);
    });
  });
  describe('the tiles of a SPEED question (CA-79)', () => {
    const textOf = (fixture: ComponentFixture<PilotTable>, testId: string) => element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? null;
    const buzz = (order: number, name: string) => receive(buzzLocked({ buzzer_username: `quiz_buzzer_0${order}`, participant_order: order, participant_name: name }));

    it('shows « Prêt » on each tile whose buzzer is connected while nobody has buzzed (CA-27)', async () => {
      const fixture = render();
      receive(questionOpen());

      await fixture.whenStable();

      expect(kinds(fixture)).toEqual(['ready', 'ready', 'offline']);
      expect(statuses(fixture)).toEqual(['Prêt', 'Prêt', 'Déconnecté']);
    });

    it('counts « N / M prêts », M the players whose buzzer is connected', async () => {
      const fixture = render();
      receive(questionOpen());

      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual(['2 / 2 prêts']);
    });

    it('counts « N / — prêts » while the list of the buzzers is unknown (CA-13b)', async () => {
      const fixture = render();
      receive(questionOpen());

      socketConnected.set(false);
      await fixture.whenStable();

      expect(textsOf(fixture, 'table-meta')).toEqual(['2 / — prêts']);
    });

    describe('once a buzzer holds the question', () => {
      it('puts the buzzer forward at its place, « A buzzé », and locks the others', async () => {
        const fixture = render();
        receive(questionOpen());

        buzz(2, 'Tom');
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['locked', 'buzzed', 'offline']);
        expect(statuses(fixture)[0]).toBe('Bloqué');
        expect(textOf(fixture, 'seat-flag')).toBe('A buzzé');
      });

      // Accord de « bloqué » des deux côtés de la borne (singulier quand B < 2), comme « vote(s) » (CA-74) ; « 0 bloqué » est plus bas (invalidé).
      it.each([
        { connected: ['quiz_buzzer_01', 'quiz_buzzer_02'], expected: 'Tom a la main · 1 bloqué' },
        { connected: ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'], expected: 'Tom a la main · 2 bloqués' },
      ])('counts « $expected »', async ({ connected, expected }) => {
        const fixture = render(connected);
        receive(questionOpen());

        buzz(2, 'Tom');
        await fixture.whenStable();

        expect(textsOf(fixture, 'table-meta')).toEqual([expected]);
      });

      it('shows the score of the buzzer and no rank before the first correction', async () => {
        const fixture = render();
        receive(questionOpen());

        buzz(2, 'Tom');
        await fixture.whenStable();

        expect(textOf(fixture, 'seat-score')).toBe('Score 0 pts');
      });

      it('shows the rank of the last ranking and the cumulative score of the buzzer', async () => {
        const fixture = render();
        receive(questionOpen());
        receive(speedResultSummary());
        receive(questionOpen({ question_index: 1 }));

        buzz(2, 'Tom');
        await fixture.whenStable();

        expect(textOf(fixture, 'seat-score')).toBe('#1 · Score 220 pts');
      });

      it('shows the potential gain, the points of the question', async () => {
        const fixture = render();
        fixture.componentRef.setInput('points', 40);
        receive(questionOpen());

        buzz(2, 'Tom');
        await fixture.whenStable();

        expect(textOf(fixture, 'seat-gain')).toBe('Gain potentiel +40 pts');
      });

      it('shows no potential gain while the points of the question are unknown', async () => {
        const fixture = render();
        receive(questionOpen());

        buzz(2, 'Tom');
        await fixture.whenStable();

        // Contrôle positif : le buzzeur est bien mis en avant avec son score, seul le gain manque.
        expect(textOf(fixture, 'seat-flag')).toBe('A buzzé');
        expect(textOf(fixture, 'seat-score')).toBe('Score 0 pts');
        expect(textOf(fixture, 'seat-gain')).toBeNull();
      });
    });

    describe('a participant invalidated on the question (decision #310, point 4)', () => {
      it('shows « Invalidé » once the question is open again, and does not count among the ready players', async () => {
        const fixture = render();
        receive(questionOpen());
        buzz(1, 'Léa');

        receive(buzzUnlocked());
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['invalidated', 'ready', 'offline']);
        expect(statuses(fixture)).toEqual(['Invalidé', 'Prêt', 'Déconnecté']);
        expect(textsOf(fixture, 'table-meta')).toEqual(['1 / 2 prêts']);
      });

      it('stays « Invalidé » when another buzzer holds the question, and is not counted as locked', async () => {
        const fixture = render();
        receive(questionOpen());
        buzz(1, 'Léa');
        receive(buzzUnlocked());

        buzz(2, 'Tom');
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['invalidated', 'buzzed', 'offline']);
        expect(textsOf(fixture, 'table-meta')).toEqual(['Tom a la main · 0 bloqué']);
      });
    });

    describe('once the question is closed', () => {
      it('gives the winner the green halo and « +P pts », the others neutral', async () => {
        const fixture = render();
        receive(questionOpen());
        buzz(2, 'Tom');

        receive(speedResultSummary());
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['neutral', 'won', 'offline']);
        expect(statuses(fixture)).toEqual([null, '+100 pts', 'Déconnecté']);
      });

      it('counts « Gagnant : Nom » (decision #310, point 3)', async () => {
        const fixture = render();
        receive(questionOpen());
        buzz(2, 'Tom');

        receive(speedResultSummary());
        await fixture.whenStable();

        expect(textsOf(fixture, 'table-meta')).toEqual(['Gagnant : Tom']);
      });

      it('counts « Aucun gagnant » and keeps every tile neutral without a winner', async () => {
        const fixture = render();
        receive(questionOpen());

        receive(speedResultSummary({ winner: null, buzzers: [] }));
        await fixture.whenStable();

        expect(kinds(fixture)).toEqual(['neutral', 'neutral', 'offline']);
        expect(textsOf(fixture, 'table-meta')).toEqual(['Aucun gagnant']);
      });
    });
  });
  describe('the default layout (CA-82)', () => {
    it('lays the tiles on an oval in the order of the participants, the first at the top', async () => {
      const fixture = render();

      await fixture.whenStable();

      // Angles −90°, 30° et 150° : x = 50 % + (50 % − 110 px) × cos − 75 px, y = 50 % + 4 px + (50 % − 60 px) × sin − 29 px.
      expect(places(fixture)).toEqual([
        ['0.5', '-75', '0', '35'],
        ['0.933', '-170.26', '0.75', '-55'],
        ['0.067', '20.26', '0.75', '-55'],
      ]);
    });

    // La taille d'une tuile et la marge du haut ne sont écrites qu'en TypeScript (`seat-layout.ts`) : la feuille les lit sur le plan.
    it('gives the sheets the size of a tile, 150 × 58 px, and the 14 px kept at the top of the plan', async () => {
      const fixture = render();

      await fixture.whenStable();

      const plan = element(fixture).querySelector<HTMLElement>('.plan')!;
      expect(['--seat-width', '--seat-height', '--plan-top'].map(name => plan.style.getPropertyValue(name))).toEqual(['150', '58', '14']);
    });
  });

  describe('moving the tiles (CA-81)', () => {
    const lock = (fixture: ComponentFixture<PilotTable>) => element(fixture).querySelector<HTMLButtonElement>('[data-testid="table-lock"]')!;
    const iconsOf = (fixture: ComponentFixture<PilotTable>, selector: string) =>
      fixture.debugElement.query(By.css(selector)).queryAll(By.directive(IconStub)).map(icon => (icon.componentInstance as IconStub).name());

    it('is locked by default: the button « Déplacer » with its lock offers to unlock the plan', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(lock(fixture).textContent?.trim()).toBe('Déplacer');
      expect(lock(fixture).title).toBe('Déverrouiller pour glisser les buzzers');
      expect(iconsOf(fixture, '[data-testid="table-lock"]')).toEqual(['lock']);
      expect(lock(fixture).classList).not.toContain('on');
    });

    it('unlocks the plan: « Terminer » with its check, the banner that says how, and the plan accented', async () => {
      const fixture = render();
      await fixture.whenStable();

      lock(fixture).click();
      await fixture.whenStable();

      expect(lock(fixture).textContent?.trim()).toBe('Terminer');
      expect(iconsOf(fixture, '[data-testid="table-lock"]')).toEqual(['check']);
      expect(lock(fixture).classList).toContain('on');
      expect(textsOf(fixture, 'edit-banner')).toEqual(['Glissez chaque buzzer à la place de son joueur · gardé dans ce navigateur']);
      expect(iconsOf(fixture, '[data-testid="edit-banner"]')).toEqual(['move']);
      expect(element(fixture).querySelector('.plan')?.classList).toContain('editing');
    });

    it('locks the plan again with « Terminer »', async () => {
      const fixture = render();
      await fixture.whenStable();
      lock(fixture).click();
      await fixture.whenStable();

      lock(fixture).click();
      await fixture.whenStable();

      expect(lock(fixture).textContent?.trim()).toBe('Déplacer');
      expect(textsOf(fixture, 'edit-banner')).toEqual([]);
      expect(element(fixture).querySelector('.plan')?.classList).not.toContain('editing');
    });

    it('hides the legend and the letters of the votes, and gives each tile its grip, while unlocked', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());
      receive(playerAnswered({ participant_order: 1, participant_name: 'Léa' }));
      await fixture.whenStable();
      expect(textsOf(fixture, 'seat-badge')).toHaveLength(1);
      expect(textsOf(fixture, 'seat-grip')).toEqual([]);

      lock(fixture).click();
      await fixture.whenStable();

      expect(textsOf(fixture, 'legend-item')).toEqual([]);
      expect(textsOf(fixture, 'seat-badge')).toEqual([]);
      expect(seats(fixture).map(seat => seat.querySelectorAll('[data-testid="seat-grip"]').length)).toEqual([1, 1, 1]);
      expect(iconsOf(fixture, '[data-testid="seat-grip"]')).toEqual(['grip-vertical']);
    });

    describe('dragging a tile (CA-81)', () => {
      // Le plan à (100, 50), de 800 × 500 px ; la tuile de Tom à (400, 300) dans la fenêtre, 150 × 58 px. jsdom ne mesure rien, et refuse de
      // capturer un pointeur qu'il ne connaît pas : la capture de chaque tuile est espionnée.
      const measure = (fixture: ComponentFixture<PilotTable>) => {
        rectOf(element(fixture).querySelector('.plan')!, { left: 100, top: 50, width: 800, height: 500 });
        rectOf(seats(fixture)[1], { left: 400, top: 300, width: 150, height: 58 });
        seats(fixture).forEach(seat => vi.spyOn(seat, 'setPointerCapture').mockImplementation(() => {}));
      };
      const rectOf = (node: Element, { left, top, width, height }: { left: number; top: number; width: number; height: number }) =>
        vi.spyOn(node, 'getBoundingClientRect').mockReturnValue({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) });
      // Le pointeur 7, souris ou doigt.
      const pointer = (target: EventTarget, type: string, clientX: number, clientY: number, pointerId = 7) =>
        target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, clientY, pointerId }));
      // Tom saisi à 10 px de son coin haut gauche, puis le pointeur va en (x, y).
      const drag = async (fixture: ComponentFixture<PilotTable>, x: number, y: number) => {
        measure(fixture);
        pointer(seats(fixture)[1], 'pointerdown', 410, 310);
        pointer(document, 'pointermove', x, y);
        await fixture.whenStable();
      };
      const unlocked = async () => {
        const fixture = render();
        await fixture.whenStable();
        lock(fixture).click();
        await fixture.whenStable();
        return fixture;
      };

      it('follows the pointer, snapped on 10 px, raised while it is dragged', async () => {
        const fixture = await unlocked();

        // 537 − 100 − 10 = 427 → 430 ; 384 − 50 − 10 = 324 → 320.
        await drag(fixture, 537, 384);

        expect(places(fixture)[1]).toEqual(['0', '430', '0', '320']);
        expect(seats(fixture)[1].classList).toContain('dragging');
      });

      // Dans le plan de 800 × 500 px, le coin haut gauche d'une tuile de 150 × 58 px va de (0, 14) à (650, 442) : 14 px en haut pour
      // l'étiquette du buzzeur, pendant le glisser comme au rendu (`px` de la maquette, CA-82).
      it.each([
        { where: 'inside, near the top left corner', x: 10, y: 20, expected: ['10', '20'] },
        { where: 'inside, within the 14 px kept at the top', x: 10, y: 10, expected: ['10', '14'] },
        { where: 'past the top left corner', x: -30, y: -40, expected: ['0', '14'] },
        { where: 'inside, near the bottom right corner', x: 640, y: 440, expected: ['640', '440'] },
        { where: 'past the bottom right corner', x: 700, y: 600, expected: ['650', '442'] },
      ])('stays within the plan: pointer $where', async ({ x, y, expected }) => {
        const fixture = await unlocked();

        // La tuile est saisie à 10 px de son coin, le plan est à (100, 50).
        await drag(fixture, x + 110, y + 60);

        expect(places(fixture)[1]).toEqual(['0', expected[0], '0', expected[1]]);
      });

      it('keeps the place of every tile in the browser once dropped, by buzzer, in proportions of the plan', async () => {
        const fixture = await unlocked();
        await drag(fixture, 537, 384);

        pointer(document, 'pointerup', 537, 384);
        await fixture.whenStable();

        // Tom à (430, 320) ; Léa et Max gardent leur place de l'ovale (−90° et 150°) : 50 % − 75 px, 0 % + 35 px ; 6,7 % + 20,26 px, 75 % − 55 px.
        expect(JSON.parse(stored.get(LAYOUT_KEY)!)).toEqual({
          1: { x: expect.closeTo(0.5 - 75 / 800, 9), y: expect.closeTo(35 / 500, 9) },
          2: { x: expect.closeTo(430 / 800, 9), y: expect.closeTo(320 / 500, 9) },
          3: { x: expect.closeTo(0.067 + 20.26 / 800, 9), y: expect.closeTo(0.75 - 55 / 500, 9) },
        });
        expect(places(fixture)[1]).toEqual(['0.5375', '0', '0.64', '0']);
        expect(seats(fixture)[1].classList).not.toContain('dragging');
      });

      it('keeps the place of the buzzers that are not in this game', async () => {
        stored.set(LAYOUT_KEY, JSON.stringify({ 7: { x: 0.3, y: 0.4 } }));
        const fixture = await unlocked();
        await drag(fixture, 537, 384);

        pointer(document, 'pointerup', 537, 384);

        const kept = JSON.parse(stored.get(LAYOUT_KEY)!);
        expect(Object.keys(kept)).toEqual(['1', '2', '3', '7']);
        expect(kept[7]).toEqual({ x: 0.3, y: 0.4 });
      });

      // `setPointerCapture` de la maquette : la tuile garde le pointeur qui l'a saisie, même hors de la fenêtre, jusqu'au lâcher.
      it('captures the pointer that grabs it, so that it keeps it outside the window until the drop', async () => {
        const fixture = await unlocked();

        await drag(fixture, 537, 384);

        expect(seats(fixture)[1].setPointerCapture).toHaveBeenCalledExactlyOnceWith(7);
      });

      it('does not move while the plan is locked', async () => {
        const fixture = render();
        await fixture.whenStable();

        await drag(fixture, 537, 384);

        expect(places(fixture)[1]).toEqual(['0.933', '-170.26', '0.75', '-55']);
        expect(seats(fixture)[1].classList).not.toContain('dragging');
        expect(seats(fixture)[1].setPointerCapture).not.toHaveBeenCalled();
      });

      it('keeps nothing in the browser while the plan is locked', async () => {
        const fixture = render();
        await fixture.whenStable();
        await drag(fixture, 537, 384);

        pointer(document, 'pointerup', 537, 384);
        await fixture.whenStable();

        expect(stored.has(LAYOUT_KEY)).toBe(false);
      });

      describe('when the gesture does not go as planned (decision #313)', () => {
        it('ends the drag at a pointercancel like a drop: the place seen is kept', async () => {
          const fixture = await unlocked();
          await drag(fixture, 537, 384);

          pointer(document, 'pointercancel', 537, 384);
          await fixture.whenStable();

          expect(seats(fixture)[1].classList).not.toContain('dragging');
          expect(JSON.parse(stored.get(LAYOUT_KEY)!)[2].x).toBeCloseTo(430 / 800, 9);
        });

        it('does not follow the tile any more once the drag is cancelled', async () => {
          const fixture = await unlocked();
          await drag(fixture, 537, 384);
          pointer(document, 'pointercancel', 537, 384);

          pointer(document, 'pointermove', 700, 500);
          await fixture.whenStable();

          expect(places(fixture)[1]).toEqual(['0.5375', '0', '0.64', '0']);
        });

        it('ignores a second pointer that grabs another tile while a drag is on', async () => {
          const fixture = await unlocked();
          await drag(fixture, 537, 384);

          pointer(seats(fixture)[0], 'pointerdown', 300, 100, 8);
          pointer(document, 'pointermove', 600, 400, 8);
          await fixture.whenStable();

          expect(places(fixture)[1]).toEqual(['0', '430', '0', '320']);
          expect(seats(fixture)[0].classList).not.toContain('dragging');
          expect(seats(fixture)[0].setPointerCapture).not.toHaveBeenCalled();
        });

        it('ignores the move, the drop and the cancel of another pointer than the one that holds the tile', async () => {
          const fixture = await unlocked();
          await drag(fixture, 537, 384);

          pointer(document, 'pointermove', 700, 500, 8);
          pointer(document, 'pointerup', 700, 500, 8);
          pointer(document, 'pointercancel', 700, 500, 8);
          await fixture.whenStable();

          expect(places(fixture)[1]).toEqual(['0', '430', '0', '320']);
          expect(seats(fixture)[1].classList).toContain('dragging');
          expect(stored.has(LAYOUT_KEY)).toBe(false);
        });

        it('keeps nothing when the tile is dropped without having moved: a simple click leaves the oval alone', async () => {
          const fixture = await unlocked();
          measure(fixture);

          pointer(seats(fixture)[1], 'pointerdown', 410, 310);
          pointer(document, 'pointerup', 410, 310);
          await fixture.whenStable();

          expect(stored.has(LAYOUT_KEY)).toBe(false);
          expect(seats(fixture)[1].classList).not.toContain('dragging');
          expect(places(fixture)[1]).toEqual(['0.933', '-170.26', '0.75', '-55']);
        });

        it('keeps nothing either when the pointer only trembles within the same 10 px square', async () => {
          const fixture = await unlocked();
          measure(fixture);

          pointer(seats(fixture)[1], 'pointerdown', 410, 310);
          pointer(document, 'pointermove', 411, 311);
          pointer(document, 'pointerup', 411, 311);
          await fixture.whenStable();

          expect(stored.has(LAYOUT_KEY)).toBe(false);
        });

        it('keeps the layout for the session, without a word, when the browser refuses to write it', async () => {
          storage.setItem = () => {
            throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
          };
          const fixture = await unlocked();
          const layout = TestBed.inject(KeptLayout);

          expect(() => layout.keep({ 2: { x: 0.5, y: 0.5 } })).not.toThrow();

          expect(layout.positions()[2]).toEqual({ x: 0.5, y: 0.5 });
          await fixture.whenStable();
          expect(places(fixture)[1]).toEqual(['0.5', '0', '0.5', '0']);
        });
      });
    });
  });

  describe('the layout kept in the browser (CA-82)', () => {
    it('puts each tile at the place kept for its buzzer when the table opens, as after a reload or in the next game', async () => {
      stored.set(LAYOUT_KEY, JSON.stringify({ 1: { x: 0.1, y: 0.2 }, 2: { x: 0.45, y: 0.6 }, 3: { x: 0.8, y: 0.25 } }));
      const fixture = render();

      await fixture.whenStable();

      expect(places(fixture)).toEqual([['0.1', '0', '0.2', '0'], ['0.45', '0', '0.6', '0'], ['0.8', '0', '0.25', '0']]);
    });

    it('puts a buzzer never placed at its place on the default oval, the others at their kept place (choice 2 of the session)', async () => {
      stored.set(LAYOUT_KEY, JSON.stringify({ 1: { x: 0.1, y: 0.2 }, 3: { x: 0.8, y: 0.25 } }));
      const fixture = render();

      await fixture.whenStable();

      expect(places(fixture)).toEqual([['0.1', '0', '0.2', '0'], ['0.933', '-170.26', '0.75', '-55'], ['0.8', '0', '0.25', '0']]);
    });

    // Constat reporté d'office (décision #311) : une valeur illisible ou mal formée est ignorée en entier, sans erreur : l'ovale par défaut.
    it.each([
      { what: 'unreadable JSON', value: '{"1": {"x": 0.1,' },
      { what: 'null', value: 'null' },
      { what: 'a string', value: '"0.5"' },
      { what: 'an array', value: '[{"x": 0.1, "y": 0.2}, {"x": 0.3, "y": 0.4}]' },
      { what: 'a position that is not an object', value: '{"1": null}' },
      { what: 'a coordinate that is not a number', value: '{"1": {"x": "0.1", "y": 0.2}}' },
      { what: 'a missing coordinate', value: '{"1": {"x": 0.1}}' },
      { what: 'one malformed position among good ones', value: '{"1": {"x": 0.1, "y": 0.2}, "2": {"x": 0.3, "y": false}}' },
    ])('ignores a kept layout that is $what: the default oval', async ({ value }) => {
      stored.set(LAYOUT_KEY, value);
      const fixture = render();

      await fixture.whenStable();

      expect(places(fixture)).toEqual([['0.5', '-75', '0', '35'], ['0.933', '-170.26', '0.75', '-55'], ['0.067', '20.26', '0.75', '-55']]);
    });

    it('ignores a storage that cannot be read: the default oval', async () => {
      storage.getItem = () => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      };
      const fixture = render();

      await fixture.whenStable();

      expect(places(fixture)[0]).toEqual(['0.5', '-75', '0', '35']);
    });
  });

  describe('the legend (CA-77)', () => {
    const legend = (fixture: ComponentFixture<PilotTable>) => textsOf(fixture, 'legend-item');

    it('names only the states visible on the table, in the order of the mockup', async () => {
      const fixture = render();
      receive(questionTitle());
      receive(questionChoices());

      receive(playerAnswered({ participant_order: 1, participant_name: 'Léa' }));
      await fixture.whenStable();

      expect(legend(fixture)).toEqual(['a voté (lettre + temps)', 'en attente', 'déconnecté']);
    });

    it('names nothing for neutral tiles', async () => {
      const fixture = render(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);

      await fixture.whenStable();

      expect(legend(fixture)).toEqual([]);
    });

    it('names right, wrong and no vote once an MCQ is corrected', async () => {
      const fixture = render(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);
      receive(questionTitle());
      receive(questionChoices());

      receive(questionResultSummary({
        results: [
          { participant_order: 1, participant_name: 'Léa', answer: 'B', time_ms: 4200, correct: false, points_earned: 0, cumulative_score: 10 },
          { participant_order: 2, participant_name: 'Tom', answer: 'C', time_ms: 5000, correct: true, points_earned: 30, cumulative_score: 120 },
          { participant_order: 3, participant_name: 'Max', answer: null, time_ms: 30000, correct: false, points_earned: 0, cumulative_score: 0 },
        ],
      }));
      await fixture.whenStable();

      expect(legend(fixture)).toEqual(['juste', 'faux', 'pas voté']);
    });

    it('names the buzzer in its color, then the invalidated player, during a SPEED buzz', async () => {
      const fixture = render();
      receive(questionOpen());
      receive(buzzLocked({ buzzer_username: 'quiz_buzzer_01', participant_order: 1, participant_name: 'Léa' }));
      receive(buzzUnlocked());

      receive(buzzLocked());
      await fixture.whenStable();

      expect(legend(fixture)).toEqual(['a buzzé', 'invalidé', 'déconnecté']);
      const buzzed = element(fixture).querySelector('[data-testid="legend-item"][data-kind="buzzed"]');
      expect(buzzed?.getAttribute('data-buzzer')).toBe('2');
    });

    it('names the ready players, then the winner once the SPEED is closed', async () => {
      const fixture = render();
      receive(questionOpen());
      await fixture.whenStable();
      expect(legend(fixture)).toEqual(['prêt', 'déconnecté']);

      receive(speedResultSummary());
      await fixture.whenStable();

      expect(legend(fixture)).toEqual(['gagnant', 'déconnecté']);
    });
  });
});
