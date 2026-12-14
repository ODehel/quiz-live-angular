import { importProvidersFrom } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ArrowLeft, BarChart3, LucideAngularModule, Trophy, X } from 'lucide-angular';
import { Subject } from 'rxjs';
import { GameStateService } from '../../core/game-state/game-state.service';
import { buzzLocked, gameAt, intermediateRanking, questionChoices, questionOpen, questionResultSummary, questionTitle, speedResultSummary } from '../../core/game-state/game-state.test-helpers';
import { Ranking } from './ranking';

describe('Ranking', () => {
  let incoming: Subject<string>;
  let gameState: GameStateService;
  let fixture: ComponentFixture<Ranking>;

  const receive = (message: Record<string, unknown>) => incoming.next(JSON.stringify(message));
  const element = () => fixture.nativeElement as HTMLElement;
  // La deuxième question du quiz, jouée jusqu'à sa correction : Tom y gagne 100 points.
  const playSecondQuestion = () => [questionTitle({ question_index: 1 }), questionChoices({ question_index: 1 }), questionResultSummary()].forEach(receive);
  const textsOf = (testId: string) => Array.from(element().querySelectorAll(`[data-testid="${testId}"]`)).map(node => node.textContent?.trim());

  beforeEach(async () => {
    incoming = new Subject<string>();
    TestBed.configureTestingModule({
      providers: [importProvidersFrom(LucideAngularModule.pick({ ArrowLeft, BarChart3, Trophy, X })), { provide: GameStateService, useFactory: () => new GameStateService({ messages$: incoming, send: () => {} }) }],
    });
    gameState = TestBed.inject(GameStateService);
    gameAt(gameState, receive, 'QUESTION_CLOSED');
    receive(intermediateRanking());
    fixture = TestBed.createComponent(Ranking);
    await fixture.whenStable();
  });

  it('covers the piloting screen: a named modal dialog (CA-3, #278)', () => {
    const dialog = element().querySelector('[role="dialog"]');

    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBe('ranking-title');
  });

  it('names the quiz under its title, as Play has read it (#278)', async () => {
    fixture.componentRef.setInput('quizName', 'Soirée découverte du monde');
    await fixture.whenStable();

    expect(textsOf('ranking-quiz')).toEqual(['Soirée découverte du monde']);
  });

  it('shows no quiz name while the quiz is unknown (#278, as the quiz summary of #221)', () => {
    expect(element().querySelector('[data-testid="ranking-quiz"]')).toBeNull();
  });

  it('tells the master that the buzzers show the same ranking (US-014 of the hub, #278)', () => {
    expect(textsOf('ranking-broadcast')).toEqual(['Diffusé aux buzzers']);
  });

  it('announces the ranking at mid-course (mockup eyebrow, #278)', () => {
    expect(textsOf('ranking-eyebrow')).toEqual(['Classement à mi-parcours']);
  });

  it('says how many players the ranking holds, the number in emphasis (#278)', () => {
    expect(textsOf('ranking-headline')).toEqual(['Voici où en sont les 3 joueurs']);
    expect(element().querySelector('[data-testid="ranking-headline"] em')?.textContent).toBe('les 3 joueurs');
  });

  it('speaks of the only player in the singular (#278, as #221)', async () => {
    receive(intermediateRanking({ ranking: [{ rank: 1, participant_name: 'Tom', participant_order: 1, cumulative_score: 220, total_time_ms: 18200 }] }));
    await fixture.whenStable();

    expect(textsOf('ranking-headline')).toEqual(['Voici où en est le joueur']);
  });

  describe('the progress of the quiz (#278)', () => {
    // Les questions jouées : `questionIndex` est l'index de la dernière question posée, gardé en `QUESTION_CLOSED` comme en `OPEN` après « Question suivante ».
    it('says after how many questions of the quiz the ranking comes', async () => {
      fixture.componentRef.setInput('total', 3);
      await fixture.whenStable();

      expect(textsOf('ranking-played')).toEqual(['Après 1 question sur 3']);
    });

    it('counts the questions in the plural from two on, between two questions', async () => {
      playSecondQuestion();
      gameState.beginNextQuestion();
      fixture.componentRef.setInput('total', 3);
      await fixture.whenStable();

      expect(textsOf('ranking-played')).toEqual(['Après 2 questions sur 3']);
    });

    it('says how many questions remain', async () => {
      fixture.componentRef.setInput('total', 3);
      await fixture.whenStable();

      expect(textsOf('ranking-remaining')).toEqual(['2 questions restantes']);
    });

    // Total inconnu (lecture du quiz échouée ou pas encore arrivée) : rien de ce qui en dépend n'est inventé (écart découvert, non tranché).
    it('says only how many questions were played while the total of the quiz is unknown', () => {
      expect(textsOf('ranking-played')).toEqual(['Après 1 question']);
      expect(element().querySelector('[data-testid="ranking-remaining"]')).toBeNull();
    });

    // Le singulier jusqu'à 1 (#273, point 5) : « 0 question restante » une fois la dernière question corrigée.
    it.each([
      [2, '1 question restante'],
      [1, '0 question restante'],
    ])('speaks of the remaining questions in the singular up to one: quiz of %i questions', async (total, text) => {
      fixture.componentRef.setInput('total', total);
      await fixture.whenStable();

      expect(textsOf('ranking-remaining')).toEqual([text]);
    });
  });

  describe('the points of the last question played (#278)', () => {
    it('heads the column with the number of the last question played', () => {
      expect(textsOf('ranking-question-head')).toEqual(['Q.1']);
    });

    // MCQ : Tom a juste (+100), Léa a faux (0), Max n'est pas dans les résultats.
    it('shows the points each player won at an MCQ question, a dash for none', () => {
      expect(textsOf('ranking-delta')).toEqual(['+100', '—', '—']);
    });

    // `.ranking-delta.positive` (vert) et `.zero` (atténué) de la maquette.
    it('marks the points won apart from the dashes', () => {
      expect(Array.from(element().querySelectorAll('[data-testid="ranking-delta"]')).map(cell => cell.getAttribute('data-gain'))).toEqual(['positive', 'zero', 'zero']);
    });

    // SPEED : Tom gagne la deuxième question (+100), Léa a été invalidée.
    it('shows the points of the winner of a SPEED question, a dash for the others', async () => {
      [questionOpen({ question_index: 1 }), buzzLocked(), speedResultSummary()].forEach(receive);
      await fixture.whenStable();

      expect(textsOf('ranking-question-head')).toEqual(['Q.2']);
      expect(textsOf('ranking-delta')).toEqual(['+100', '—', '—']);
    });

    it('reads the last question played only, not an earlier one', async () => {
      const lea = { participant_order: 1, participant_name: 'Léa', time_ms: 2000, points_earned: 50, cumulative_score: 60 };
      [questionOpen({ question_index: 1 }), buzzLocked(), speedResultSummary({ winner: lea })].forEach(receive);
      await fixture.whenStable();

      expect(textsOf('ranking-delta')).toEqual(['—', '+50', '—']);
    });
  });

  describe('the avatar of each player (CA-70, #278)', () => {
    const avatars = () => Array.from(element().querySelectorAll('[data-testid="ranking-avatar"]'));

    it('shows the initial of each player', () => {
      expect(avatars().map(avatar => avatar.textContent?.trim())).toEqual(['T', 'L', 'M']);
    });

    // Tom a le buzzer 2, Léa le 1, Max le 3 (`participant_order` de chaque ligne, hub US-014 CA-3) : la règle `[data-buzzer='N']` de styles.scss les colore.
    it('takes the color of the buzzer of each player, from the order of the row', () => {
      expect(avatars().map(avatar => avatar.getAttribute('data-buzzer'))).toEqual(['2', '1', '3']);
    });

    it('stays neutral for a row without participant order', async () => {
      receive(intermediateRanking({ ranking: [{ rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 }] }));
      await fixture.whenStable();

      expect(avatars().map(avatar => avatar.hasAttribute('data-buzzer'))).toEqual([false]);
    });
  });

  it('lists the participants in the order of the hub, one row each (CA-38)', () => {
    expect(textsOf('ranking-name')).toEqual(['Tom', 'Léa', 'Max']);
  });

  // Le hub ne garantit pas des noms uniques : deux homonymes ne doivent pas donner deux fois la même clé de suivi (NG0955).
  it('lists two players of the same name without a duplicated tracking key', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    receive(intermediateRanking({ ranking: [
      { rank: 1, participant_name: 'Tom', participant_order: 1, cumulative_score: 220, total_time_ms: 18200 },
      { rank: 2, participant_name: 'Tom', participant_order: 2, cumulative_score: 90, total_time_ms: 25000 },
    ] }));
    await fixture.whenStable();

    expect(textsOf('ranking-name')).toEqual(['Tom', 'Tom']);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('NG0955');
    warn.mockRestore();
  });

  it('shows the rank of each participant, a tie included (CA-38)', async () => {
    receive(intermediateRanking({ ranking: [
      { rank: 1, participant_name: 'Tom', cumulative_score: 220, total_time_ms: 18200 },
      { rank: 1, participant_name: 'Léa', cumulative_score: 220, total_time_ms: 18200 },
      { rank: 3, participant_name: 'Max', cumulative_score: 90, total_time_ms: 25000 },
    ] }));
    await fixture.whenStable();

    expect(textsOf('ranking-rank')).toEqual(['1', '1', '3']);
  });

  it('shows the cumulative score of each participant, in points (CA-38)', () => {
    expect(textsOf('ranking-score')).toEqual(['220', '90', '0']);
    expect(textsOf('ranking-score-suffix')).toEqual(['pts', 'pts', 'pts']);
  });

  // `1 450` de la maquette : le séparateur des milliers du français (espace fine insécable de `Intl`).
  it('groups the thousands of a score, like the mockup', async () => {
    receive(intermediateRanking({ ranking: [{ rank: 1, participant_name: 'Nina', participant_order: 3, cumulative_score: 1450, total_time_ms: 18200 }] }));
    await fixture.whenStable();

    expect(textsOf('ranking-score')).toEqual(['1\u202f450']);
  });

  it('shows the cumulative time of each participant, in seconds (CA-38)', () => {
    expect(textsOf('ranking-time')).toEqual(['18,2 s', '25,0 s', '0,0 s']);
  });

  it('closes on the close button: the ranking goes from the game state (CA-39)', async () => {
    element().querySelector<HTMLButtonElement>('[data-testid="close"]')?.click();
    await fixture.whenStable();

    expect(gameState.state().ranking).toBeNull();
  });

  it('names the Escape key in the tooltip of the close button (mockup)', () => {
    expect(element().querySelector('[data-testid="close"]')?.getAttribute('title')).toBe('Fermer (Échap)');
  });

  it('closes on "Retour au pilotage", as the close button does (#278)', async () => {
    const back = element().querySelector<HTMLButtonElement>('[data-testid="back-to-piloting"]');

    back?.click();
    await fixture.whenStable();

    expect(back?.textContent?.trim()).toBe('Retour au pilotage');
    expect(gameState.state().ranking).toBeNull();
  });

  it('closes on Escape, as the close button says (mockup)', async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(gameState.state().ranking).toBeNull();
  });

  it('does not close on another key', async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();

    expect(gameState.state().ranking).not.toBeNull();
  });
});
