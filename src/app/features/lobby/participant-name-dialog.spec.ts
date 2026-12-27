import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Mock } from 'vitest';
import { GameService } from '../../core/games/game.service';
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

  async function mount(answer: () => Promise<void> = () => Promise.resolve()) {
    const rename: Mock<GameService['renameParticipant']> = vi.fn<GameService['renameParticipant']>(answer);
    const close: Mock = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: DialogRef, useValue: { close } },
        { provide: DIALOG_DATA, useValue: { order: 2, name: 'Tom' } },
        { provide: GameService, useValue: { renameParticipant: rename } },
      ],
    });
    stubIconIn(ParticipantNameDialog);
    const fixture: ComponentFixture<ParticipantNameDialog> = TestBed.createComponent(ParticipantNameDialog);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement, close, rename };
  }

  const textOf = (element: HTMLElement, testId: string) => element.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  function type(element: HTMLElement, value: string): void {
    const input = element.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
});
