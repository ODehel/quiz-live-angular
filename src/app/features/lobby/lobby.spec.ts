import { HttpErrorResponse } from '@angular/common/http';
import { Dialog } from '@angular/cdk/dialog';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { GameStateService } from '../../core/game-state/game-state.service';
import { fullSync } from '../../core/game-state/game-state.test-helpers';
import { TIMER } from '../../core/timer/timer';
import { ToastService } from '../../core/toast/toast.service';
import { WebSocketService } from '../../core/websocket/websocket.service';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { GameService } from '../../core/games/game.service';
import { QuizService } from '../../core/quizzes/quiz.service';
import { Lobby } from './lobby';
import { LobbySlot } from './lobby-slot';
import { ParticipantNameDialog } from './participant-name-dialog';

@Component({ template: '' })
class AnotherPage {}

describe('Lobby', () => {
  let incoming: Subject<string>;
  let connected: ReturnType<typeof signal<boolean>>;
  let start: ReturnType<typeof vi.fn<GameService['start']>>;
  let remove: ReturnType<typeof vi.fn<GameService['delete']>>;
  let rename: ReturnType<typeof vi.fn<GameService['renameParticipant']>>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;
  let getQuiz: ReturnType<typeof vi.fn<QuizService['getById']>>;

  // Une partie en attente de trois participants, comme celle que la création vient de poser.
  // Par défaut la liste des buzzers est connue (un sync partiel l'a posée, vide) et la socket vivante ; `buzzersKnown = false` rend le lobby avant le premier sync (CA-26).
  const render = (
    names = ['Léa', 'Tom', 'Zoé'],
    quiz: ReturnType<QuizService['getById']> = of({ name: 'Géographie', question_ids: ['question-1'] }),
    buzzersKnown = true,
  ) => {
    incoming = new Subject<string>();
    connected = signal(true);
    start = vi.fn<GameService['start']>(() => new Promise<never>(() => {}));
    remove = vi.fn<GameService['delete']>(() => new Promise<never>(() => {}));
    rename = vi.fn<GameService['renameParticipant']>(() => Promise.resolve());
    ask = vi.fn<ConfirmationService['ask']>(() => Promise.resolve(true));
    getQuiz = vi.fn<QuizService['getById']>(() => quiz);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'pilot/play', component: AnotherPage }, { path: 'dashboard', component: AnotherPage }]),
        { provide: TIMER, useValue: { schedule: vi.fn() } },
        { provide: GameService, useValue: { start, delete: remove, renameParticipant: rename } },
        { provide: ConfirmationService, useValue: { ask } },
        { provide: QuizService, useValue: { getById: getQuiz } },
        // Coupure réelle d'un hub qui s'arrête : `isConnected` faux, mais `isDisconnected` (cause permanente seulement) reste faux.
        { provide: WebSocketService, useValue: { isConnected: connected.asReadonly(), isDisconnected: signal(false).asReadonly() } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) },
      ],
    });
    stubIconIn(Lobby);
    stubIconIn(LobbySlot);
    stubIconIn(ParticipantNameDialog);
    TestBed.inject(GameStateService).initFromGame({
      id: 'game-1',
      quizId: 'quiz-1',
      participants: names.map((name, index) => ({ order: index + 1, name })),
    });
    if (buzzersKnown) incoming.next('{"type":"game_state_sync","connected_buzzers":[]}');
    return TestBed.createComponent(Lobby);
  };

  const element = (fixture: ComponentFixture<Lobby>) => fixture.nativeElement as HTMLElement;
  const textsOf = (fixture: ComponentFixture<Lobby>, testId: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  const connect = (...usernames: string[]) =>
    usernames.forEach(username => incoming.next(JSON.stringify({ type: 'buzzer_connected', username })));

  const readinessOf = (fixture: ComponentFixture<Lobby>) =>
    element(fixture).querySelector('[data-testid="readiness"]')?.getAttribute('data-ready');

  const click = async (fixture: ComponentFixture<Lobby>, testId: string) => {
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
    await fixture.whenStable();
  };
  const buttonOf = (fixture: ComponentFixture<Lobby>, testId: string) =>
    element(fixture).querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  const connectAll = () => connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');

  const attributesOf = (fixture: ComponentFixture<Lobby>, testId: string, attribute: string) =>
    Array.from(element(fixture).querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.getAttribute(attribute));

  describe('the participants (CA-9, CA-27)', () => {
    it('shows a slot for each, in the order of the game, with their name and the badge of their buzzer', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(element(fixture).querySelectorAll('.slots-grid [data-testid="participant-slot"]')).toHaveLength(3);
      expect(textsOf(fixture, 'participant-order')).toEqual(['Buzzer 1', 'Buzzer 2', 'Buzzer 3']);
      expect(textsOf(fixture, 'participant-name')).toEqual(['Léa', 'Tom', 'Zoé']);
    });

    it('gives the slot of the participant of order N the color of the buzzer N (US-ANG-008 CA-70)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(attributesOf(fixture, 'participant-slot', 'data-buzzer')).toEqual(['1', '2', '3']);
    });

    it('shows next to each the buzzer of the same rank in the order of connection, not in the order of the usernames', async () => {
      const fixture = render();
      connect('quiz_buzzer_03', 'quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_03', 'quiz_buzzer_01', 'quiz_buzzer_02']);
    });

    it('shows in each connected slot the initial of its participant, on an avatar of the color of its buzzer', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      const avatars = Array.from(element(fixture).querySelectorAll('[data-testid="participant-slot"] app-player-avatar'));
      expect(avatars.map(avatar => [avatar.textContent?.trim(), avatar.getAttribute('data-buzzer')])).toEqual([['L', '1'], ['T', '2']]);
    });

    it('says "En attente" in the slots of the participants that have no buzzer yet (CA-10)', async () => {
      const fixture = render();
      connect('quiz_buzzer_01');

      await fixture.whenStable();

      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_01', 'En attente', 'En attente']);
    });

    it('shows connected the slots of the participants that have a buzzer, waiting the others (CA-10)', async () => {
      const fixture = render();
      connect('quiz_buzzer_01');

      await fixture.whenStable();

      expect(attributesOf(fixture, 'participant-slot', 'data-state')).toEqual(['connected', 'waiting', 'waiting']);
    });

    it('says nothing of a badge to scan in a waiting slot, the buzzers having no NFC here (decision #277)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(element(fixture).querySelector('.slots-grid')?.textContent).not.toMatch(/badge|NFC/i);
    });
  });

  describe('the pencil of the slots (CA-34)', () => {
    const pencilsOf = (fixture: ComponentFixture<Lobby>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="rename-participant"]'));
    const named = ['Renommer Léa', 'Renommer Tom', 'Renommer Zoé'];

    it.each([
      ['connected and waiting', true, ['quiz_buzzer_01']],
      ['of an unknown list of buzzers', false, []],
    ])('has a button "Renommer" with a pencil, named after the participant, in the slots %s, and none in the free ones', async (_case, known, usernames) => {
      const fixture = render(undefined, undefined, known);
      connect(...usernames);

      await fixture.whenStable();

      expect(pencilsOf(fixture).map(button => [button.type, button.title, button.getAttribute('aria-label')])).toEqual(named.map(label => ['button', 'Renommer', label]));
      expect(pencilsOf(fixture).map(button => button.closest('[data-testid="participant-slot"]') !== null)).toEqual([true, true, true]);
      const icons = fixture.debugElement.queryAll(By.css('[data-testid="rename-participant"] app-icon'));
      expect(icons.map(icon => (icon.componentInstance as IconStub).name())).toEqual(['pencil', 'pencil', 'pencil']);
    });

    // Le survol ne se joue pas en jsdom : il est vu au navigateur (PR).
    it('hides the pencil at rest and shows it under the keyboard focus', async () => {
      const fixture = render(['Léa']);
      document.body.appendChild(element(fixture));
      await fixture.whenStable();
      const [pencil] = pencilsOf(fixture);
      const actions = pencil.parentElement as HTMLElement;
      expect(getComputedStyle(actions).opacity).toBe('0');

      pencil.focus();

      expect(getComputedStyle(actions).opacity).toBe('1');
      element(fixture).remove();
    });
  });

  describe('the pencils while the game is starting or being deleted (CA-40)', () => {
    const disabledPencils = (fixture: ComponentFixture<Lobby>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="rename-participant"]')).map(pencil => pencil.disabled);

    const everyBuzzer = ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'];

    it.each([
      ['while the hub has not answered the start', 'start-game', everyBuzzer],
      ['while the start is being confirmed', 'start-game', []],
      ['while the deletion is being confirmed', 'cancel-game', everyBuzzer],
    ])('are disabled %s', async (_case, button, usernames) => {
      const fixture = render();
      connect(...usernames);
      ask.mockReturnValue(new Promise<never>(() => {}));
      await fixture.whenStable();
      expect(disabledPencils(fixture)).toEqual([false, false, false]);

      await click(fixture, button);

      expect(disabledPencils(fixture)).toEqual([true, true, true]);
    });

    // Le survol ne se joue pas en jsdom : seul le grisé est prouvé ici.
    it('are greyed out while disabled', async () => {
      const fixture = render(['Léa']);
      document.body.appendChild(element(fixture));
      connect('quiz_buzzer_01');
      await fixture.whenStable();

      await click(fixture, 'start-game');

      const pencil = element(fixture).querySelector('[data-testid="rename-participant"]') as HTMLElement;
      expect([getComputedStyle(pencil).opacity, getComputedStyle(pencil).cursor]).toEqual(['0.4', 'not-allowed']);
      element(fixture).remove();
    });

    it.each(['start-game', 'cancel-game'])('are enabled again when the confirmation of "%s" is abandoned', async button => {
      const fixture = render();
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await click(fixture, button);

      expect(disabledPencils(fixture)).toEqual([false, false, false]);
    });

    it('are enabled again when the start fails', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');
      start.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(disabledPencils(fixture)).toEqual([false, false, false]);
    });
  });

  describe('renaming a participant (CA-35, CA-38)', () => {
    const dialog = () => document.querySelector<HTMLElement>('.cdk-dialog-container');
    const field = () => dialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;

    afterEach(() => TestBed.inject(Dialog).closeAll());

    const openFor = async (fixture: ComponentFixture<Lobby>, name: string) => {
      document.body.appendChild(element(fixture));
      await fixture.whenStable();
      element(fixture).querySelector<HTMLButtonElement>(`[aria-label="Renommer ${name}"]`)?.click();
      await fixture.whenStable();
    };

    it('opens from the pencil a dialog named by its title, on the focused name of that participant', async () => {
      // jsdom sans mise en page : sans géométrie, CDK tient tout élément pour masqué et n'en focalise aucun.
      const geometry = vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
      const fixture = render();

      await openFor(fixture, 'Tom');

      const title = dialog()?.querySelector('[data-testid="title"]');
      expect(title?.textContent?.trim()).toBe('Renommer le participant');
      expect(dialog()?.getAttribute('aria-labelledby')).toBe(title?.id);
      expect(field().value).toBe('Tom');
      expect(document.activeElement).toBe(field());
      geometry.mockRestore();
      element(fixture).remove();
    });

    it('closes the dialog on Escape without a call', async () => {
      const fixture = render();
      await openFor(fixture, 'Tom');

      field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      await fixture.whenStable();

      expect(dialog()).toBeNull();
      expect(rename).not.toHaveBeenCalled();
      element(fixture).remove();
    });

    it('shows the new name in the slot and in the order to turn the buzzers on, without reload, the buzzers staying in their slots', async () => {
      const fixture = render();
      connect('quiz_buzzer_01');
      await openFor(fixture, 'Tom');

      field().value = 'Tomas';
      field().dispatchEvent(new Event('input'));
      dialog()?.querySelector<HTMLButtonElement>('[data-testid="submit"]')?.click();
      await fixture.whenStable();

      expect(rename).toHaveBeenCalledExactlyOnceWith('game-1', 2, 'Tomas');
      expect(dialog()).toBeNull();
      expect(textsOf(fixture, 'participant-name')).toEqual(['Léa', 'Tomas', 'Zoé']);
      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_01', 'En attente', 'En attente']);
      expect(textsOf(fixture, 'buzzer-order-hint')[0]).toContain('1 Léa, 2 Tomas, 3 Zoé.');
      element(fixture).remove();
    });
  });

  describe('the counter of the header (CA-5, CA-6, CA-30)', () => {
    const counterOf = (fixture: ComponentFixture<Lobby>) =>
      ['readiness-status', 'connected-count', 'participant-count'].map(testId =>
        element(fixture).querySelector(`.lobby-header [data-testid="readiness"] [data-testid="${testId}"]`)?.textContent?.trim());

    it.each([
      ['no buzzer', [], ['En attente', '0', '3']],
      ['one buzzer missing', ['quiz_buzzer_01', 'quiz_buzzer_02'], ['En attente', '2', '3']],
      ['as many buzzers as participants', ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03'], ['Prêt', '3', '3']],
      ['more buzzers than participants', ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03', 'quiz_buzzer_04'], ['Prêt', '3', '3']],
    ])('says, with %s, whether the lobby is ready and how many participants have a connected buzzer, never more than the participants', async (_case, usernames, expected) => {
      const fixture = render();
      connect(...usernames);

      await fixture.whenStable();

      expect(counterOf(fixture)).toEqual(expected);
    });

    it('names its count "Joueurs connectés", like the mockup', async () => {
      const fixture = render();

      await fixture.whenStable();

      const counter = element(fixture).querySelector('.lobby-header [data-testid="readiness"]');
      expect([counter?.getAttribute('aria-label'), counter?.querySelector('[data-testid="counter-label"]')?.textContent?.trim()])
        .toEqual(['Joueurs connectés', 'Joueurs connectés']);
    });

    // Une cellule par participant, dans l'ordre : remplie à la couleur de son buzzer quand son buzzer est connecté (CA-30).
    const cellsOf = (fixture: ComponentFixture<Lobby>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="readiness"] [data-testid="progress-cell"]'))
        .map(cell => [cell.getAttribute('data-buzzer'), cell.classList.contains('filled')]);

    it('shows a progress cell per participant, filled in the color of its buzzer once its buzzer is connected', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['1', true], ['2', true], ['3', false]]);
    });

    it('fills no more cells than participants when buzzers have no seat', async () => {
      const fixture = render(['Léa']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['1', true]]);
    });

    it('fills no cell while the list of the buzzers is unknown (CA-26)', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      connected.set(false);

      await fixture.whenStable();

      expect(cellsOf(fixture)).toEqual([['1', false], ['2', false]]);
    });

    it('says "Inconnu" and "—" connected out of the participants while the list of the buzzers is unknown (CA-26)', async () => {
      const fixture = render(undefined, undefined, false);

      await fixture.whenStable();

      expect(counterOf(fixture)).toEqual(['Inconnu', '—', '3']);
    });
  });

  describe('the title (CA-4, CA-29)', () => {
    it('shows the name of the quiz of the game as the title of the page', async () => {
      const fixture = render();

      await fixture.whenStable();

      const title = element(fixture).querySelector('[data-testid="lobby-title"]');
      expect(title?.tagName).toBe('H1');
      expect(title?.textContent?.trim()).toBe('Géographie');
    });

    it('reads the quiz whose id the game state gives, once', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(getQuiz).toHaveBeenCalledExactlyOnceWith('quiz-1');
    });

    it('shows "Lobby" as the title, and no toast, when the quiz cannot be read', async () => {
      const fixture = render(undefined, throwError(() => new Error('down')));

      await fixture.whenStable();

      expect(textsOf(fixture, 'lobby-title')).toEqual(['Lobby']);
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });

    it('shows "Lobby" as the title as long as the quiz has not been read, then its name', async () => {
      const reading = new Subject<{ name: string; question_ids: string[] }>();
      const fixture = render(undefined, reading as Observable<{ name: string; question_ids: string[] }>);
      await fixture.whenStable();
      expect(textsOf(fixture, 'lobby-title')).toEqual(['Lobby']);

      reading.next({ name: 'Géographie', question_ids: [] });
      await fixture.whenStable();

      expect(textsOf(fixture, 'lobby-title')).toEqual(['Géographie']);
    });
  });

  describe('the free slots (CA-12)', () => {
    const tenNames = ['Léa', 'Tom', 'Zoé', 'Max', 'Inès', 'Hugo', 'Lina', 'Noé', 'Emma', 'Adam'];

    it.each([
      [1, 9],
      [3, 7],
      [9, 1],
      [10, 0],
    ])('completes the grid of %i participants with %i free slots, up to ten slots', async (participants, free) => {
      const fixture = render(tenNames.slice(0, participants));

      await fixture.whenStable();

      expect(element(fixture).querySelectorAll('.slots-grid [data-testid="free-slot"]')).toHaveLength(free);
      expect(element(fixture).querySelector('.slots-grid')?.children).toHaveLength(10);
    });

    it('puts the free slots after the participants, a free slot carrying no buzzer color', async () => {
      const fixture = render(['Léa']);

      await fixture.whenStable();

      const slots = Array.from(element(fixture).querySelector('.slots-grid')?.children ?? []);
      expect(slots.map(slot => slot.getAttribute('data-testid'))).toEqual(['participant-slot', ...Array(9).fill('free-slot')]);
      expect(attributesOf(fixture, 'free-slot', 'data-buzzer')).toEqual(Array(9).fill(null));
    });
  });

  describe('the header (CA-29)', () => {
    it('shows the steps of a game, the setup done, the lobby current and the piloting to come', async () => {
      const fixture = render();

      await fixture.whenStable();

      const steps = Array.from(element(fixture).querySelectorAll('[data-testid="step"]'));
      expect(steps.map(step => [step.querySelector('[data-testid="step-label"]')?.textContent?.trim(), step.getAttribute('data-state')])).toEqual([
        ['Setup', 'done'],
        ['Lobby & joueurs', 'current'],
        ['Pilotage', 'future'],
      ]);
    });

    it('says above the title that the lobby is open', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textsOf(fixture, 'lobby-eyebrow')).toEqual(['Lobby ouvert']);
    });
  });

  describe('the number of questions (CA-29)', () => {
    const quizOf = (count: number) => of({ name: 'Géographie', question_ids: Array.from({ length: count }, (_, index) => `question-${index + 1}`) });

    it.each([
      [12, '12 questions'],
      [2, '2 questions'],
      [1, '1 question'],
      [0, '0 question'],
    ])('says how many questions the quiz read has, 0 and 1 in the singular (%i)', async (count, expected) => {
      const fixture = render(undefined, quizOf(count));

      await fixture.whenStable();

      expect(textsOf(fixture, 'question-count')).toEqual([expected]);
    });

    it('says nothing of the questions as long as the quiz has not been read, then their number', async () => {
      const reading = new Subject<{ name: string; question_ids: string[] }>();
      const fixture = render(undefined, reading as Observable<{ name: string; question_ids: string[] }>);
      await fixture.whenStable();
      expect(textsOf(fixture, 'question-count')).toEqual([]);

      reading.next({ name: 'Géographie', question_ids: ['question-1', 'question-2'] });
      await fixture.whenStable();

      expect(textsOf(fixture, 'question-count')).toEqual(['2 questions']);
    });

    it('says nothing of the questions when the quiz cannot be read', async () => {
      const fixture = render(undefined, throwError(() => new Error('down')));

      await fixture.whenStable();

      expect(textsOf(fixture, 'question-count')).toEqual([]);
    });
  });

  describe('the buzzers without a seat (CA-11, CA-25, CA-28)', () => {
    // Une ligne de buzzer porte la mention « Sans place » ; seuls les buzzers dont le rang dépasse le nombre de participants sont listés (CA-25).
    const seatlessMarks = (fixture: ComponentFixture<Lobby>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="buzzer-row"]')).map(
        row => row.querySelector('[data-testid="buzzer-no-seat"]')?.textContent?.trim() ?? null,
      );

    it('lists under the grid the username of the buzzers whose rank is beyond the number of participants, in the order of their connection', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_04', 'quiz_buzzer_01', 'quiz_buzzer_03', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(element(fixture).querySelectorAll('.slots-grid ~ [data-testid="seatless-buzzers"] [data-testid="buzzer-row"]')).toHaveLength(2);
      expect(textsOf(fixture, 'buzzer-name')).toEqual(['quiz_buzzer_03', 'quiz_buzzer_02']);
    });

    it('flags "Sans place" each buzzer it lists (CA-25)', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03', 'quiz_buzzer_04');

      await fixture.whenStable();

      expect(seatlessMarks(fixture)).toEqual(['Sans place', 'Sans place']);
    });

    it('no longer shows a panel of the connected buzzers, their usernames being in the slots (CA-11)', async () => {
      const fixture = render();
      connect('quiz_buzzer_01');

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="buzzers"]')).toBeNull();
      expect(textsOf(fixture, 'buzzer-name')).toEqual([]);
    });

    it('lists nothing while there are no more buzzers than participants, whatever the readiness (CA-25)', async () => {
      const fixture = render(['Léa', 'Tom', 'Zoé']);
      await fixture.whenStable();
      expect(seatlessMarks(fixture)).toEqual([]);

      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      await fixture.whenStable();
      expect(seatlessMarks(fixture)).toEqual([]);

      connect('quiz_buzzer_03');
      await fixture.whenStable();
      expect(seatlessMarks(fixture)).toEqual([]);
    });

    // Un game_state_sync porte la liste « telle quelle » (US-ANG-001 CA-30) : deux buzzers sans place de même username ne doivent pas donner deux fois la même clé de suivi (NG0955).
    it('lists once a seatless buzzer that a sync repeats, without a duplicated tracking key', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const fixture = render(['Léa', 'Tom']);
      const sync = (...usernames: string[]) =>
        incoming.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: usernames }));
      sync('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03', 'quiz_buzzer_04');
      await fixture.whenStable();
      // Angular ne contrôle les clés dupliquées que lorsqu'une liste déjà affichée change, et seulement si un élément change de place : on remplace la liste.
      sync('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03', 'quiz_buzzer_03', 'quiz_buzzer_04');
      await fixture.whenStable();

      expect(textsOf(fixture, 'buzzer-name')).toEqual(['quiz_buzzer_03', 'quiz_buzzer_04']);
      expect([...warn.mock.calls, ...error.mock.calls].flat().join(' ')).not.toContain('NG0955');
      warn.mockRestore();
      error.mockRestore();
    });

    // Les usernames sont uniques (CA-28, CA-30) : chaque ligne est suivie par son username, donc le départ d'un buzzer sans place ne réutilise pas la ligne d'un autre.
    it('keeps the row of a seatless buzzer that stays when the seatless buzzer before it disconnects', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03', 'quiz_buzzer_04');
      await fixture.whenStable();
      const lastRow = element(fixture).querySelectorAll('[data-testid="buzzer-row"]')[1];

      incoming.next(JSON.stringify({ type: 'buzzer_disconnected', username: 'quiz_buzzer_03' }));
      await fixture.whenStable();

      const rows = element(fixture).querySelectorAll('[data-testid="buzzer-row"]');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toBe(lastRow);
      expect(textsOf(fixture, 'buzzer-name')).toEqual(['quiz_buzzer_04']);
    });

    it('stops listing a buzzer as soon as the surplus disappears, without reload (CA-25, CA-13)', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');
      await fixture.whenStable();
      expect(seatlessMarks(fixture)).toEqual(['Sans place']);

      incoming.next(JSON.stringify({ type: 'buzzer_disconnected', username: 'quiz_buzzer_03' }));
      await fixture.whenStable();

      expect(seatlessMarks(fixture)).toEqual([]);
    });
  });

  describe('the order to turn the buzzers on (CA-31, CA-32)', () => {
    const hintOf = (fixture: ComponentFixture<Lobby>) => textsOf(fixture, 'buzzer-order-hint');

    it('tells, while a buzzer is missing, to turn the buzzers on one by one in the order of the participants (CA-31)', async () => {
      const fixture = render(['Charlie', 'Théo', 'Léa']);

      await fixture.whenStable();

      expect(hintOf(fixture)).toEqual([
        'Allumez les buzzers un par un, dans cet ordre : 1 Charlie, 2 Théo, 3 Léa. Attendez « Connecté » avant d\'allumer le suivant.',
      ]);
    });

    it.each([
      [['Max'], '1 Max'],
      [['Inès', 'Hugo', 'Lina', 'Noé', 'Emma', 'Adam', 'Zoé', 'Tom', 'Max', 'Léa'], '1 Inès, 2 Hugo, 3 Lina, 4 Noé, 5 Emma, 6 Adam, 7 Zoé, 8 Tom, 9 Max, 10 Léa'],
    ])('lists every participant of the game, numbered by its order (%#)', async (names, listed) => {
      const fixture = render(names);

      await fixture.whenStable();

      expect(hintOf(fixture)).toEqual([`Allumez les buzzers un par un, dans cet ordre : ${listed}. Attendez « Connecté » avant d'allumer le suivant.`]);
    });

    const catchUp = 'Mal placé ? Éteignez-le et les suivants, attendez leurs places « En attente » (jusqu\'à 2 min), puis rallumez dans l\'ordre.';

    it('says, once the lobby is ready, how to put right a buzzer in the wrong slot (CA-32)', async () => {
      const fixture = render(['Charlie', 'Théo', 'Léa']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');

      await fixture.whenStable();

      expect(hintOf(fixture)).toEqual([catchUp]);
    });

    const orderOfLeaTom = 'Allumez les buzzers un par un, dans cet ordre : 1 Léa, 2 Tom. Attendez « Connecté » avant d\'allumer le suivant.';

    it('gives the order again, without reload, as soon as the lobby is no longer ready (CA-32)', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      await fixture.whenStable();
      expect(hintOf(fixture)).toEqual([catchUp]);

      incoming.next(JSON.stringify({ type: 'buzzer_disconnected', username: 'quiz_buzzer_02' }));
      await fixture.whenStable();

      expect(hintOf(fixture)).toEqual([orderOfLeaTom]);
    });

    it.each([
      ['before the first sync', false, true],
      ['while the socket is cut', true, false],
    ])('gives the order while the list of the buzzers is unknown, even with every buzzer connected, %s (CA-31)', async (_cause, known, authenticated) => {
      const fixture = render(['Léa', 'Tom'], undefined, known);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      connected.set(authenticated);

      await fixture.whenStable();

      expect(hintOf(fixture)).toEqual([orderOfLeaTom]);
    });

    it('shows the hint between the header and the grid of the slots (CA-31)', async () => {
      const fixture = render();

      await fixture.whenStable();

      const hint = element(fixture).querySelector('[data-testid="buzzer-order-hint"]');
      expect([hint?.previousElementSibling?.matches('.lobby-header'), hint?.nextElementSibling?.matches('.slots-grid')]).toEqual([true, true]);
    });
  });

  describe('the readiness bar', () => {
    it('is ready when as many buzzers are connected as participants are expected', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');

      await fixture.whenStable();

      expect(readinessOf(fixture)).toBe('true');
    });

    it('stays ready when more buzzers are connected than participants are expected, the extra ones being only listed', async () => {
      const fixture = render(['Léa']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(readinessOf(fixture)).toBe('true');
      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_01']);
      expect(textsOf(fixture, 'buzzer-name')).toEqual(['quiz_buzzer_02']);
    });

    it('is not ready when one buzzer is missing', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(readinessOf(fixture)).toBe('false');
    });

    it('says how many buzzers are connected out of the participants expected', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02');

      await fixture.whenStable();

      expect(textsOf(fixture, 'readiness-subtitle')).toEqual(['2 buzzers connectés sur 3 attendus']);
    });

    it.each([
      [['Léa', 'Tom', 'Zoé'], ['quiz_buzzer_01'], '1 buzzer connecté sur 3 attendus'],
      [['Léa'], [], '0 buzzer connecté sur 1 attendu'],
    ])('uses the singular for 0 and 1 (%#)', async (names, usernames, expected) => {
      const fixture = render(names);
      connect(...usernames);

      await fixture.whenStable();

      expect(textsOf(fixture, 'readiness-subtitle')).toEqual([expected]);
    });
  });

  describe('while the list of the buzzers is unknown (CA-26)', () => {
    const unknownSubtitle = (count: number) => `Liste des buzzers inconnue, ${count} participant${count > 1 ? 's' : ''} attendu${count > 1 ? 's' : ''}`;

    const sync = (...usernames: string[]) =>
      incoming.next(JSON.stringify({ type: 'game_state_sync', connected_buzzers: usernames }));

    // Les deux causes de « inconnue » : aucun sync encore reçu, ou socket coupée (socket non authentifiée, reconnexion comprise).
    const unknownCauses: [string, (fixture: ComponentFixture<Lobby>) => void, boolean][] = [
      ['before the first sync', () => {}, false],
      ['while the socket is cut', () => connected.set(false), true],
    ];

    it.each(unknownCauses)('says the list is unknown and how many participants are expected, %s', async (_cause, cut, known) => {
      const fixture = render(['Léa', 'Tom', 'Zoé'], undefined, known);
      connect('quiz_buzzer_01');
      cut(fixture);

      await fixture.whenStable();

      expect(textsOf(fixture, 'readiness-subtitle')).toEqual([unknownSubtitle(3)]);
    });

    it.each([
      [['Léa'], 1],
      [[], 0],
      [['Léa', 'Tom'], 2],
    ])('agrees the expected participants like the other counts, 0 and 1 in the singular (%#)', async (names, count) => {
      const fixture = render(names, undefined, false);

      await fixture.whenStable();

      expect(textsOf(fixture, 'readiness-subtitle')).toEqual([unknownSubtitle(count)]);
    });

    it.each(unknownCauses)('shows a neutral readiness bar, neither ready nor missing, %s', async (_cause, cut, known) => {
      const fixture = render(['Léa'], undefined, known);
      connect('quiz_buzzer_01');
      cut(fixture);

      await fixture.whenStable();

      expect(readinessOf(fixture)).toBe('unknown');
    });

    it.each(unknownCauses)('lists no connected buzzer and flags no "Sans place", %s', async (_cause, cut, known) => {
      const fixture = render(['Léa'], undefined, known);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      cut(fixture);

      await fixture.whenStable();

      expect(textsOf(fixture, 'buzzer-name')).toEqual([]);
      expect(textsOf(fixture, 'buzzer-no-seat')).toEqual([]);
    });

    it.each(unknownCauses)('says "—" in each slot instead of "En attente", and shows no stale buzzer, %s', async (_cause, cut, known) => {
      const fixture = render(['Léa', 'Tom'], undefined, known);
      connect('quiz_buzzer_01');
      cut(fixture);

      await fixture.whenStable();

      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['—', '—']);
    });

    it.each(unknownCauses)('shows no slot connected, every buzzer being unknown, %s', async (_cause, cut, known) => {
      const fixture = render(['Léa', 'Tom'], undefined, known);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      cut(fixture);

      await fixture.whenStable();

      expect(attributesOf(fixture, 'participant-slot', 'data-state')).toEqual(['unknown', 'unknown']);
    });

    it('comes back to the normal display, without reload, once a sync is accepted (CA-26)', async () => {
      const fixture = render(['Léa', 'Tom'], undefined, false);
      await fixture.whenStable();

      sync('quiz_buzzer_01');
      await fixture.whenStable();

      expect(textsOf(fixture, 'readiness-subtitle')).toEqual(['1 buzzer connecté sur 2 attendus']);
      expect(readinessOf(fixture)).toBe('false');
      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_01', 'En attente']);
    });

    it('comes back to the normal display, without reload, once the socket is back (CA-26)', async () => {
      const fixture = render(['Léa', 'Tom']);
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      connected.set(false);
      await fixture.whenStable();
      expect(readinessOf(fixture)).toBe('unknown');

      connected.set(true);
      await fixture.whenStable();

      expect(textsOf(fixture, 'readiness-subtitle')).toEqual(['2 buzzers connectés sur 2 attendus']);
      expect(readinessOf(fixture)).toBe('true');
      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_01', 'quiz_buzzer_02']);
    });

    describe('the start button (CA-26b)', () => {
      it.each(unknownCauses)('asks for the existing confirmation, whose buzzers row says "— / N", even with every buzzer connected, %s', async (_cause, cut, known) => {
        const fixture = render(['Léa', 'Tom'], undefined, known);
        connect('quiz_buzzer_01', 'quiz_buzzer_02');
        cut(fixture);
        await fixture.whenStable();

        await click(fixture, 'start-game');

        expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          title: 'Lancer la partie maintenant ?',
          contextRows: [{ key: 'Buzzers connectés', value: '— / 2', tone: 'warning' }],
        }));
      });

      it('asks for the confirmation even when the game expects no participant, an unknown list never being ready', async () => {
        const fixture = render([], undefined, false);
        await fixture.whenStable();

        await click(fixture, 'start-game');

        expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          contextRows: [{ key: 'Buzzers connectés', value: '— / 0', tone: 'warning' }],
        }));
      });

      it('is never disabled because the list is unknown', async () => {
        const fixture = render(['Léa'], undefined, false);

        await fixture.whenStable();

        expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
      });

      it('starts the game when the maître de jeu confirms', async () => {
        const fixture = render(['Léa'], undefined, false);
        await fixture.whenStable();

        await click(fixture, 'start-game');

        expect(start).toHaveBeenCalledExactlyOnceWith('game-1');
      });

      it('keeps the game pending when the maître de jeu cancels, the button being enabled again', async () => {
        const fixture = render(['Léa'], undefined, false);
        ask.mockResolvedValue(false);
        await fixture.whenStable();

        await click(fixture, 'start-game');

        expect(start).not.toHaveBeenCalled();
        expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
      });
    });
  });

  describe('when the hub reports buzzers while the lobby is open', () => {
    it('follows a buzzer that connects, then one that disconnects, without reload', async () => {
      const fixture = render();
      await fixture.whenStable();

      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');
      await fixture.whenStable();
      expect(readinessOf(fixture)).toBe('true');
      incoming.next(JSON.stringify({ type: 'buzzer_disconnected', username: 'quiz_buzzer_02' }));
      await fixture.whenStable();

      expect(readinessOf(fixture)).toBe('false');
      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_01', 'quiz_buzzer_03', 'En attente']);
      expect(textsOf(fixture, 'readiness-subtitle')).toEqual(['2 buzzers connectés sur 3 attendus']);
    });

    it('takes the buzzers of the partial sync that answers a reconnection, and keeps the participants (CA-23)', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03');
      await fixture.whenStable();

      incoming.next('{"type":"game_state_sync","connected_buzzers":["quiz_buzzer_02"]}');
      await fixture.whenStable();

      expect(textsOf(fixture, 'participant-buzzer')).toEqual(['quiz_buzzer_02', 'En attente', 'En attente']);
      expect(textsOf(fixture, 'participant-name')).toEqual(['Léa', 'Tom', 'Zoé']);
      expect(readinessOf(fixture)).toBe('false');
    });
  });

  describe('the footer (CA-7, CA-14, CA-19)', () => {
    const iconsOf = (fixture: ComponentFixture<Lobby>, selector: string) =>
      fixture.debugElement.queryAll(By.css(`${selector} app-icon`)).map(icon => (icon.componentInstance as IconStub).name());

    it('holds the subtitle of the readiness and both buttons in the fixed footer of the actions', async () => {
      const fixture = render();

      await fixture.whenStable();

      const inFooter = (testId: string) => element(fixture).querySelector(`app-pilot-footer [data-testid="${testId}"]`);
      expect(inFooter('readiness-subtitle')).toBeInstanceOf(HTMLElement);
      expect(inFooter('cancel-game')).toBeInstanceOf(HTMLElement);
      expect(inFooter('start-game')).toBeInstanceOf(HTMLElement);
    });

    it('draws the info icon before the subtitle, the cross on "Annuler la partie" and the play icon on "Démarrer la partie"', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(iconsOf(fixture, '.footer-summary')).toEqual(['info']);
      expect(iconsOf(fixture, '[data-testid="cancel-game"]')).toEqual(['circle-x']);
      expect(iconsOf(fixture, '[data-testid="start-game"]')).toEqual(['play']);
    });

    it('shows "Annuler la partie" as a danger ghost button and "Démarrer la partie" as the primary one', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(buttonOf(fixture, 'cancel-game')?.className).toBe('btn-danger-ghost');
      expect(buttonOf(fixture, 'start-game')?.className).toBe('btn-primary');
    });
  });

  describe('the start button', () => {
    it('asks the hub to start the game, whose id the game state gives, when all the buzzers are connected', async () => {
      const fixture = render();
      connectAll();
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(start).toHaveBeenCalledExactlyOnceWith('game-1');
    });

    it('asks for a confirmation first when fewer buzzers are connected than participants are expected (decision #143)', async () => {
      const fixture = render();
      connect('quiz_buzzer_01', 'quiz_buzzer_02');
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        title: 'Lancer la partie maintenant ?',
        confirmLabel: 'Lancer maintenant',
        cancelLabel: 'Attendre encore',
        variant: 'info',
        contextRows: [{ key: 'Buzzers connectés', value: '2 / 3', tone: 'warning' }],
      }));
      expect(start).toHaveBeenCalledExactlyOnceWith('game-1');
    });

    it('does not call the hub when the maître de jeu waits for the buzzers, and is enabled again', async () => {
      const fixture = render();
      connect('quiz_buzzer_01');
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(start).not.toHaveBeenCalled();
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('opens one confirmation only, however many times it is clicked while the dialog is open', async () => {
      const fixture = render();
      connect('quiz_buzzer_01');
      ask.mockReturnValue(new Promise<never>(() => {}));
      await fixture.whenStable();

      await click(fixture, 'start-game');
      await click(fixture, 'start-game');

      expect(ask).toHaveBeenCalledTimes(1);
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(true);
    });

    it.each([
      ['as many buzzers as participants', ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']],
      ['more buzzers than participants', ['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03', 'quiz_buzzer_04']],
    ])('starts at once, without confirmation, with %s (decision #143)', async (_label, usernames) => {
      const fixture = render();
      connect(...usernames);
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(ask).not.toHaveBeenCalled();
      expect(start).toHaveBeenCalledTimes(1);
    });

    it('starts without any buzzer when the maître de jeu confirms, the hub leaving every participant without buzzer', async () => {
      const fixture = render();
      start.mockResolvedValue({ participants: [{ order: 1, buzzer_username: null }, { order: 2, buzzer_username: null }, { order: 3, buzzer_username: null }] });
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(ask).toHaveBeenCalledTimes(1);
      expect(TestBed.inject(GameStateService).state().status).toBe('OPEN');
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it('does not go to the play page, nor open the game, as long as the hub has said nothing', async () => {
      const fixture = render();
      connectAll();
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(TestBed.inject(GameStateService).status()).toBe('PENDING');
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it.each([
      ['a network failure', new HttpErrorResponse({ status: 0 })],
      ['a 5xx', new HttpErrorResponse({ status: 500 })],
      ['a 422 INVALID_TRANSITION, which no criterion covers (decision #152)', new HttpErrorResponse({ status: 422, error: { status: 422, error: 'INVALID_TRANSITION' } })],
      ['a 404 NOT_FOUND, which no criterion covers (decision #152)', new HttpErrorResponse({ status: 404, error: { status: 404, error: 'NOT_FOUND' } })],
    ])('leaves the game pending and stays in the lobby after %s', async (_label, failure) => {
      const fixture = render();
      connectAll();
      start.mockRejectedValue(failure);
      await fixture.whenStable();

      await click(fixture, 'start-game');

      const { state } = TestBed.inject(GameStateService);
      expect(state().status).toBe('PENDING');
      expect(state().participants.map(participant => participant.buzzer_username)).toEqual([undefined, undefined, undefined]);
      expect(TestBed.inject(Router).url).toBe('/');
      expect(TestBed.inject(ToastService).notifications().map(toast => toast.message)).toEqual(['Impossible de démarrer la partie']);
    });

    it('stays disabled once the game is open, the hub refusing a second start', async () => {
      const fixture = render();
      connectAll();
      start.mockResolvedValue({ participants: [] });
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(true);
    });

    it('does nothing when the game state knows no game id', async () => {
      const fixture = render();
      connectAll();
      TestBed.inject(GameStateService).state.update(state => ({ ...state, gameId: null }));
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(start).not.toHaveBeenCalled();
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
    });

    it('opens the game locally and keeps the buzzer that the hub gave to each participant, when the hub answers 200 (decision #130)', async () => {
      const fixture = render();
      connectAll();
      start.mockResolvedValue({ participants: [
        { order: 1, buzzer_username: 'quiz_buzzer_01' },
        { order: 2, buzzer_username: 'quiz_buzzer_02' },
        { order: 3, buzzer_username: 'quiz_buzzer_03' },
      ] });
      await fixture.whenStable();

      await click(fixture, 'start-game');

      const { state } = TestBed.inject(GameStateService);
      expect(state().status).toBe('OPEN');
      expect(state().participants.map(participant => participant.buzzer_username))
        .toEqual(['quiz_buzzer_01', 'quiz_buzzer_02', 'quiz_buzzer_03']);
    });

    it('is disabled while the hub has not answered, so that a double click does not start twice', async () => {
      const fixture = render();
      connectAll();
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(true);
    });

    it('tells the maître de jeu that the game could not start, when the hub does not answer (CA-18)', async () => {
      const fixture = render();
      connectAll();
      start.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(TestBed.inject(ToastService).notifications())
        .toEqual([{ message: 'Impossible de démarrer la partie', type: 'error', duration: 4000 }]);
    });

    it('is enabled again after a failure, so that the maître de jeu can try again (CA-18)', async () => {
      const fixture = render();
      connectAll();
      start.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
    });

    it('goes to the play page once the hub has answered the start, without waiting for a sync (decision #130)', async () => {
      const fixture = render();
      connectAll();
      start.mockResolvedValue({ participants: [] });
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });
  });

  describe('when a game_state_sync says that the game has started (CA-24, decision #351)', () => {
    const PLAYERS = [{ order: 1, name: 'Léa', cumulative_score: 0, buzzer_username: 'quiz_buzzer_01' }];
    const sync = (changes: Record<string, unknown>) => incoming.next(JSON.stringify(fullSync({ participants: PLAYERS, ...changes })));

    it.each(['OPEN', 'QUESTION_TITLE', 'QUESTION_OPEN', 'QUESTION_BUZZED', 'QUESTION_CLOSED'])('goes to the play page by itself when the hub says %s', async status => {
      const fixture = render();
      await fixture.whenStable();

      sync({ status });
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it('does not say that the game could not start, when the answer to the start is lost after the sync', async () => {
      const fixture = render();
      connectAll();
      let lose: (failure: HttpErrorResponse) => void = () => {};
      start.mockReturnValue(new Promise((_, reject) => { lose = reject; }));
      await fixture.whenStable();
      await click(fixture, 'start-game');

      sync({ status: 'OPEN' });
      lose(new HttpErrorResponse({ status: 0 }));
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it('closes the dialog left open on the lobby', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'rename-participant');
      expect(TestBed.inject(Dialog).openDialogs).toHaveLength(1);

      sync({ status: 'OPEN' });
      await fixture.whenStable();

      expect(TestBed.inject(Dialog).openDialogs).toHaveLength(0);
    });

    it('goes to the play page when the lobby opens on a game already started, as after a reload whose sync came late', async () => {
      const fixture = render();
      sync({ status: 'OPEN' });

      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/pilot/play');
    });

    it('leaves the game master where they went when the start answers after they left the lobby', async () => {
      const fixture = render();
      connectAll();
      let answer: (game: Awaited<ReturnType<GameService['start']>>) => void = () => {};
      start.mockReturnValue(new Promise(resolve => { answer = resolve; }));
      await fixture.whenStable();
      await click(fixture, 'start-game');

      await TestBed.inject(Router).navigate(['/dashboard']);
      fixture.destroy();
      answer({ participants: [] });
      await new Promise(resolve => setTimeout(resolve));

      expect(TestBed.inject(GameStateService).status()).toBe('OPEN');
      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('stays in the lobby when the started game is another one', async () => {
      const fixture = render();
      await fixture.whenStable();

      sync({ status: 'OPEN', game_id: 'game-2' });
      await fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/');
    });
  });

  describe('the cancel button', () => {
    it('asks for a confirmation before deleting the pending game (CA-20)', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(ask).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        title: 'Supprimer la partie en attente ?',
        confirmLabel: 'Supprimer',
        cancelLabel: 'Garder la partie',
        variant: 'destructive',
      }));
    });

    it('asks the hub to delete the game, whose id the game state gives, once confirmed (CA-21)', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(remove).toHaveBeenCalledExactlyOnceWith('game-1');
    });

    it('forgets the game once the hub has deleted it (CA-21)', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(TestBed.inject(GameStateService).state()).toMatchObject({ gameId: null, status: null, participants: [] });
    });

    it('tells the maître de jeu that the game is cancelled (CA-21)', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(TestBed.inject(ToastService).notifications())
        .toEqual([{ message: 'Partie annulée', type: 'success', duration: 4000 }]);
    });

    it('goes back to the dashboard, not to the list of the games, which does not exist (decision #146)', async () => {
      const fixture = render();
      remove.mockResolvedValue(undefined);
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(TestBed.inject(Router).url).toBe('/dashboard');
    });

    it('tells the maître de jeu that the game could not be cancelled, when the hub does not answer (CA-22)', async () => {
      const fixture = render();
      remove.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(TestBed.inject(ToastService).notifications())
        .toEqual([{ message: 'La partie n\'a pas pu être annulée', type: 'error', duration: 4000 }]);
    });

    it('disables both buttons while the hub has not answered the delete, so that nothing starts a game being deleted', async () => {
      const fixture = render();
      connectAll();
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(buttonOf(fixture, 'cancel-game')?.disabled).toBe(true);
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(true);
    });

    it('enables the buttons again when the maître de jeu does not confirm', async () => {
      const fixture = render();
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(buttonOf(fixture, 'cancel-game')?.disabled).toBe(false);
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
    });

    it('enables the buttons again when the delete fails, the game staying in the lobby (CA-22)', async () => {
      const fixture = render();
      remove.mockRejectedValue(new HttpErrorResponse({ status: 503 }));
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(buttonOf(fixture, 'cancel-game')?.disabled).toBe(false);
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(false);
    });

    it.each([
      ['a network failure', new HttpErrorResponse({ status: 0 })],
      ['a 5xx', new HttpErrorResponse({ status: 500 })],
      ['a 404 NOT_FOUND, which no criterion covers (decision #152)', new HttpErrorResponse({ status: 404, error: { status: 404, error: 'NOT_FOUND' } })],
    ])('keeps the game and stays in the lobby after %s (CA-22)', async (_label, failure) => {
      const fixture = render();
      connectAll();
      remove.mockRejectedValue(failure);
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(TestBed.inject(GameStateService).status()).toBe('PENDING');
      expect(TestBed.inject(GameStateService).state().gameId).toBe('game-1');
      expect(TestBed.inject(Router).url).toBe('/');
      expect(TestBed.inject(ToastService).notifications().map(toast => toast.message)).toEqual(['La partie n\'a pas pu être annulée']);
    });

    it('forgets nothing, says nothing and goes nowhere as long as the hub has not answered the delete', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(TestBed.inject(GameStateService).status()).toBe('PENDING');
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      expect(TestBed.inject(Router).url).toBe('/');
    });

    it('opens one confirmation only, however many times it is clicked while the dialog is open', async () => {
      const fixture = render();
      ask.mockReturnValue(new Promise<never>(() => {}));
      await fixture.whenStable();

      await click(fixture, 'cancel-game');
      await click(fixture, 'cancel-game');

      expect(ask).toHaveBeenCalledTimes(1);
      expect(buttonOf(fixture, 'start-game')?.disabled).toBe(true);
    });

    it('is disabled while the hub has not answered the start, so that the game is not deleted under it', async () => {
      const fixture = render();
      connectAll();
      await fixture.whenStable();

      await click(fixture, 'start-game');

      expect(buttonOf(fixture, 'cancel-game')?.disabled).toBe(true);
    });

    it('does nothing when the game state knows no game id', async () => {
      const fixture = render();
      TestBed.inject(GameStateService).state.update(state => ({ ...state, gameId: null }));
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(ask).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
    });

    it('keeps the game when the maître de jeu does not confirm (CA-20)', async () => {
      const fixture = render();
      ask.mockResolvedValue(false);
      await fixture.whenStable();

      await click(fixture, 'cancel-game');

      expect(remove).not.toHaveBeenCalled();
      expect(TestBed.inject(GameStateService).status()).toBe('PENDING');
    });
  });
});
