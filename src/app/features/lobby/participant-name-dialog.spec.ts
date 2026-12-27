import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { Mock } from 'vitest';
import { GameStateService } from '../../core/game-state/game-state.service';
import { GameService } from '../../core/games/game.service';
import { TIMER } from '../../core/timer/timer';
import { ToastService } from '../../core/toast/toast.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { ParticipantNameDialog } from './participant-name-dialog';

describe('ParticipantNameDialog', () => {
  describe('the fields and the buttons (CA-35)', () => {
    it('is titled "Renommer le participant"', async () => {
      const { element } = await mount();

      expect(textOf(element, 'title')).toBe('Renommer le participant');
    });

    it('has one text field, labelled "Nom du participant" and filled with the current name, without a hint', async () => {
      const { element } = await mount();

      const fields = Array.from(element.querySelectorAll<HTMLInputElement>('input, textarea, select'));
      expect(fields.map(field => [field.type, field.value, field.labels?.[0]?.textContent?.trim()])).toEqual([['text', 'Tom', 'Nom du participant']]);
      expect(element.querySelector('[data-testid="name-hint"]')).toBeNull();
      expect(fields[0].hasAttribute('aria-describedby')).toBe(false);
    });

    it('offers the close cross named "Fermer", then "Annuler" and "Enregistrer"', async () => {
      const { element } = await mount();

      const buttons = Array.from(element.querySelectorAll('button'));
      expect(buttons.map(button => button.getAttribute('aria-label') ?? button.textContent?.trim())).toEqual(['Fermer', 'Annuler', 'Enregistrer']);
    });

    it.each(['cancel', 'close'])('closes without a call from the "%s" button', async testId => {
      const { element, close, rename } = await mount();
      type(element, 'Tomas');

      element.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();

      expect(close).toHaveBeenCalledExactlyOnceWith();
      expect(rename).not.toHaveBeenCalled();
    });
  });

  describe('the rules of the game creation, applied on submit (CA-36)', () => {
    it.each([
      ['is emptied', '', 'Le nom est obligatoire'],
      ['is only blanks', ' \u00a0 ', 'Le nom est obligatoire'],
      ['has 51 characters', 'a'.repeat(51), '50 caractères maximum'],
      ['is the name of another participant', 'Léa', 'Ce nom est déjà utilisé'],
      ['is the name of another participant in other cases, with blanks around', '  zOÉ ', 'Ce nom est déjà utilisé'],
    ])('says so inline, keeps the button active and sends nothing when the name %s', async (_label, typed, message) => {
      const { fixture, element, close, rename } = await mount();
      type(element, typed);

      await submit(fixture);

      expect(textOf(element, 'name-error')).toBe(message);
      expect(element.querySelector<HTMLButtonElement>('[data-testid="submit"]')?.disabled).toBe(false);
      expect(rename).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it('says nothing before the name is submitted', async () => {
      const { fixture, element } = await mount();
      type(element, '');
      await fixture.whenStable();

      expect(textOf(element, 'name-error')).toBeUndefined();
    });
  });

  describe('a name left as it is (CA-37)', () => {
    it.each([
      ['the current name', 'Tom'],
      ['the current name with blanks around', '  Tom '],
    ])('closes without a call nor a toast when the name is %s', async (_label, typed) => {
      const { fixture, element, close, rename } = await mount();
      type(element, typed);

      await submit(fixture);

      expect(close).toHaveBeenCalledExactlyOnceWith();
      expect(rename).not.toHaveBeenCalled();
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });

    // Un autre client peut avoir créé la partie avec « Tom » et « tom », que le hub distingue : ne rien changer ne se refuse pas.
    it('closes even when the current name is one that a new name could not be', async () => {
      const { fixture, element, close } = await mount(undefined, ['tom', 'Tom']);

      await submit(fixture);

      expect(textOf(element, 'name-error')).toBeUndefined();
      expect(close).toHaveBeenCalledExactlyOnceWith();
    });
  });

  describe('the renaming (CA-38)', () => {
    const namesOf = (gameState: GameStateService) => gameState.state().participants.map(({ name }) => name);
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type }) => [message, type]);

    it.each([
      ['a new name, cleaned of the blanks around', '  Tomas ', 'Tomas'],
      ['the current name in another case', 'TOM', 'TOM'],
      ['a name of 50 characters', 'a'.repeat(50), 'a'.repeat(50)],
    ])('sends %s for the order of that participant, then renames them, says so and closes', async (_label, typed, sent) => {
      const { fixture, element, close, rename, gameState } = await mount();
      type(element, typed);

      await submit(fixture);

      expect(rename).toHaveBeenCalledExactlyOnceWith('game-1', 2, sent);
      expect(namesOf(gameState)).toEqual(['Léa', sent, 'Zoé']);
      expect(toasts()).toEqual([['Participant renommé', 'success']]);
      expect(close).toHaveBeenCalledOnce();
    });

    it('renames nobody and keeps the dialog open as long as the hub has not answered', async () => {
      const { fixture, element, close, gameState } = await mount(() => new Promise<never>(() => undefined));
      type(element, 'Tomas');

      await submit(fixture);

      expect(namesOf(gameState)).toEqual(['Léa', 'Tom', 'Zoé']);
      expect(toasts()).toEqual([]);
      expect(close).not.toHaveBeenCalled();
    });

    it('sends once while the hub has not answered, however often the name is submitted', async () => {
      const { fixture, element, rename } = await mount(() => new Promise<never>(() => undefined));
      type(element, 'Tomas');

      await submit(fixture);
      await submit(fixture);

      expect(rename).toHaveBeenCalledOnce();
    });

    it('can be sent again once the hub has refused it', async () => {
      const { fixture, element, rename } = await mount(() => Promise.reject(new HttpErrorResponse({ status: 500 })));
      type(element, 'Tomas');

      await submit(fixture);
      await submit(fixture);

      expect(rename).toHaveBeenCalledTimes(2);
    });

    // Le maître ferme la modale avant la réponse : le hub a renommé, le lobby doit le montrer quand même.
    it('renames the participant and says so even when the dialog was closed before the hub answered', async () => {
      let answer: () => void = () => undefined;
      const { fixture, element, gameState } = await mount(() => new Promise<void>(resolve => (answer = resolve)));
      type(element, 'Tomas');
      await submit(fixture);
      element.querySelector<HTMLButtonElement>('[data-testid="cancel"]')?.click();
      fixture.destroy();

      answer();
      await Promise.resolve();

      expect(namesOf(gameState)).toEqual(['Léa', 'Tomas', 'Zoé']);
      expect(toasts()).toEqual([['Participant renommé', 'success']]);
    });
  });

  describe('a refusal of the hub (CA-39)', () => {
    it.each([
      ['a 400 VALIDATION_ERROR', refusal(400, 'VALIDATION_ERROR'), 'Nom invalide'],
      ['a 409 GAME_ALREADY_STARTED', refusal(409, 'GAME_ALREADY_STARTED'), 'La partie a déjà démarré'],
      ['a 404', refusal(404, 'NOT_FOUND'), 'Erreur lors du renommage'],
      ['a 500', refusal(500, 'INTERNAL_ERROR'), 'Erreur lors du renommage'],
      ['a network failure', refusal(0), 'Erreur lors du renommage'],
    ])('says so inline, keeps the dialog open and renames nobody on %s', async (_label, failure, message) => {
      const { fixture, element, close, gameState } = await mount(() => Promise.reject(failure));
      type(element, 'Tomas');

      await submit(fixture);

      expect(textOf(element, 'name-error')).toBe(message);
      expect(close).not.toHaveBeenCalled();
      expect(gameState.state().participants.map(({ name }) => name)).toEqual(['Léa', 'Tom', 'Zoé']);
      expect(TestBed.inject(ToastService).notifications()).toEqual([]);
    });
  });

  async function mount(answer: () => Promise<void> = () => Promise.resolve(), names = ['Léa', 'Tom', 'Zoé']) {
    const rename: Mock<GameService['renameParticipant']> = vi.fn<GameService['renameParticipant']>(answer);
    const close: Mock = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: TIMER, useValue: { schedule: vi.fn() } },
        { provide: DialogRef, useValue: { close } },
        { provide: DIALOG_DATA, useValue: { order: 2, name: 'Tom' } },
        { provide: GameService, useValue: { renameParticipant: rename } },
        { provide: GameStateService, useFactory: () => new GameStateService({ messages$: new Subject<string>(), send: () => {} }) },
      ],
    });
    stubIconIn(ParticipantNameDialog);
    const gameState = TestBed.inject(GameStateService);
    gameState.initFromGame({ id: 'game-1', quizId: 'quiz-1', participants: names.map((name, index) => ({ order: index + 1, name })) });
    const fixture: ComponentFixture<ParticipantNameDialog> = TestBed.createComponent(ParticipantNameDialog);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement, close, rename, gameState };
  }

  async function submit(fixture: ComponentFixture<ParticipantNameDialog>): Promise<void> {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="submit"]')?.click();
    await fixture.whenStable();
  }

  function refusal(status: number, code?: string): HttpErrorResponse {
    return new HttpErrorResponse({ status, error: code === undefined ? null : { status, error: code, message: '…' } });
  }

  const textOf = (element: HTMLElement, testId: string) => element.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  function type(element: HTMLElement, value: string): void {
    const input = element.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
});
