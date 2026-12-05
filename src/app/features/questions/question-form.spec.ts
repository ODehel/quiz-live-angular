import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { ThemeList as ThemeListData, ThemeService } from '../themes/theme.service';
import { QuestionService } from './question.service';
import { QuestionForm } from './question-form';

describe('QuestionForm', () => {
  const themes: ThemeListData = {
    themes: [
      { id: 'theme-1', name: 'Géographie', createdAt: '2026-10-14T12:00:00.000Z', lastUpdatedAt: null },
      { id: 'theme-2', name: 'Musique', createdAt: '2026-10-15T12:00:00.000Z', lastUpdatedAt: null },
    ],
    total: 2,
  };

  let listThemes: ReturnType<typeof vi.fn>;
  let create: ReturnType<typeof vi.fn<QuestionService['create']>>;

  const render = (themeList: Observable<ThemeListData> = of(themes)) => {
    listThemes = vi.fn(() => themeList);
    create = vi.fn<QuestionService['create']>(() => new Promise<never>(() => {}));
    TestBed.configureTestingModule({
      providers: [
        { provide: ThemeService, useValue: { list: listThemes } },
        { provide: QuestionService, useValue: { create } },
      ],
    });
    return TestBed.createComponent(QuestionForm);
  };

  const element = (fixture: ComponentFixture<QuestionForm>) => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(fixture: ComponentFixture<QuestionForm>, testId: string) =>
    element(fixture).querySelector<T>(`[data-testid="${testId}"]`);
  const textOf = (fixture: ComponentFixture<QuestionForm>, testId: string) => find(fixture, testId)?.textContent?.trim();

  const all = <T extends HTMLElement>(fixture: ComponentFixture<QuestionForm>, testId: string) =>
    Array.from(element(fixture).querySelectorAll<T>(`[data-testid="${testId}"]`));
  const type = async (fixture: ComponentFixture<QuestionForm>, field: HTMLInputElement | HTMLTextAreaElement, text: string) => {
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const click = async (fixture: ComponentFixture<QuestionForm>, testId: string) => {
    find(fixture, testId)?.click();
    await fixture.whenStable();
  };

  describe('opening', () => {
    it('asks the hub for the themes once, and offers them after an unselectable prompt', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(listThemes).toHaveBeenCalledTimes(1);
      const options = Array.from(find<HTMLSelectElement>(fixture, 'theme-select')?.options ?? []);
      expect(options.map(option => option.textContent?.trim())).toEqual(['— Sélectionner un thème —', 'Géographie', 'Musique']);
      expect(options.map(option => option.value)).toEqual(['', 'theme-1', 'theme-2']);
      expect(options[0].disabled).toBe(true);
      expect(options[0].selected).toBe(true);
    });

    it('leaves the selector with its prompt alone when the hub has no theme, and says nothing more', async () => {
      const fixture = render(of({ themes: [], total: 0 }));

      await fixture.whenStable();

      expect(find<HTMLSelectElement>(fixture, 'theme-select')?.options.length).toBe(1);
      expect(find(fixture, 'theme-error')).toBeNull();
    });

    it('starts as an MCQ of level 3, 30 seconds and 10 points, with the bounds of the hub on the sliders (CA-13, CA-23 to CA-25)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(find(fixture, 'type-mcq')?.getAttribute('aria-pressed')).toBe('true');
      expect(find(fixture, 'type-speed')?.getAttribute('aria-pressed')).toBe('false');
      const slider = (testId: string) => {
        const { value, min, max, step } = find<HTMLInputElement>(fixture, testId) as HTMLInputElement;
        return { value, min, max, step };
      };
      expect(slider('level-input')).toEqual({ value: '3', min: '1', max: '5', step: '1' });
      expect(slider('duration-input')).toEqual({ value: '30', min: '5', max: '60', step: '5' });
      expect(slider('points-input')).toEqual({ value: '10', min: '1', max: '50', step: '1' });
    });
  });

  describe('type toggle (CA-16)', () => {
    it('shows four choices to fill in for an MCQ, and no expected answer', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(all(fixture, 'choice-input').length).toBe(4);
      expect(find(fixture, 'answer-input')).toBeNull();
    });

    it('swaps the four choices for a single "Réponse attendue" field when SPEED is chosen', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'type-speed');

      expect(find(fixture, 'type-speed')?.getAttribute('aria-pressed')).toBe('true');
      expect(find(fixture, 'type-mcq')?.getAttribute('aria-pressed')).toBe('false');
      expect(all(fixture, 'choice-input').length).toBe(0);
      expect(find(fixture, 'answer-input')).not.toBeNull();
      expect(element(fixture).querySelector('label[for="question-answer"]')?.textContent?.trim()).toBe('Réponse attendue');
    });

    it('brings the four choices back, as they were typed, when MCQ is chosen again', async () => {
      const fixture = render();
      await fixture.whenStable();
      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[2], 'Melbourne');

      await click(fixture, 'type-speed');
      await click(fixture, 'type-mcq');

      expect(all<HTMLInputElement>(fixture, 'choice-input').map(input => input.value)).toEqual(['', '', 'Melbourne', '']);
    });
  });

  describe('validation', () => {
    const errorsOf = (fixture: ComponentFixture<QuestionForm>, testId: string) =>
      all(fixture, testId).map(error => error.textContent?.trim());

    it('shows no error on a form nobody has touched', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(find(fixture, 'theme-error')).toBeNull();
      expect(find(fixture, 'title-error')).toBeNull();
      expect(all(fixture, 'choice-error')).toEqual([]);
    });

    it('on "Créer la question", highlights every field in error at once and calls nothing (CA-26)', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'create-question');

      expect(textOf(fixture, 'theme-error')).toBe('Le thème est obligatoire');
      expect(textOf(fixture, 'title-error')).toBe('Le titre doit faire au moins 10 caractères');
      expect(errorsOf(fixture, 'choice-error')).toEqual(Array(4).fill('Ce champ est obligatoire'));
      expect(find(fixture, 'theme-select')?.getAttribute('aria-invalid')).toBe('true');
      expect(find(fixture, 'title-input')?.getAttribute('aria-invalid')).toBe('true');
      expect(all(fixture, 'choice-input').map(input => input.getAttribute('aria-invalid'))).toEqual(Array(4).fill('true'));
      expect(create).not.toHaveBeenCalled();
    });

    it('does not mark the fields that are fine', async () => {
      const fixture = render();
      await fixture.whenStable();
      await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, 'Quelle est la capitale ?');

      await click(fixture, 'create-question');

      expect(find(fixture, 'title-error')).toBeNull();
      expect(find(fixture, 'title-input')?.getAttribute('aria-invalid')).toBe('false');
    });

    it.each([
      ['too short', 'Court', 'Le titre doit faire au moins 10 caractères'],
      ['too long', `A${'a'.repeat(250)}`, 'Le titre doit faire 250 caractères au plus'],
      ['without a capital', 'quelle est la capitale ?', 'Le titre doit commencer par une majuscule'],
    ])('explains under the title, as soon as it is typed, that it is %s', async (_, title, message) => {
      const fixture = render();
      await fixture.whenStable();

      await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, title);

      expect(textOf(fixture, 'title-error')).toBe(message);
    });

    it('explains under a choice that it is too long, as soon as it is typed, and says nothing of the three others', async () => {
      const fixture = render();
      await fixture.whenStable();

      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[1], 'a'.repeat(41));

      expect(errorsOf(fixture, 'choice-error')).toEqual(['40 caractères maximum']);
    });

    it('says "Les choix doivent être uniques" under both choices as soon as the second one repeats the first, whatever the case (CA-19)', async () => {
      const fixture = render();
      await fixture.whenStable();
      const [first, , third] = all<HTMLInputElement>(fixture, 'choice-input');

      await type(fixture, first, 'Sydney');
      await type(fixture, third, 'sYDNEY');

      expect(errorsOf(fixture, 'choice-error')).toEqual(['Les choix doivent être uniques', 'Les choix doivent être uniques']);
    });

    it('asks for the expected answer of a SPEED, from 1 to 40 characters, and no longer judges the choices (CA-22)', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'type-speed');

      await click(fixture, 'create-question');
      expect(textOf(fixture, 'answer-error')).toBe('Ce champ est obligatoire');
      expect(find(fixture, 'answer-input')?.getAttribute('aria-invalid')).toBe('true');

      await type(fixture, find<HTMLInputElement>(fixture, 'answer-input') as HTMLInputElement, 'a'.repeat(41));
      expect(textOf(fixture, 'answer-error')).toBe('40 caractères maximum');

      await click(fixture, 'type-mcq');
      expect(errorsOf(fixture, 'choice-error')).toEqual(Array(4).fill('Ce champ est obligatoire'));
    });

    it('takes the theme as chosen once one is picked', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'create-question');
      expect(find(fixture, 'theme-error')).not.toBeNull();

      const select = find<HTMLSelectElement>(fixture, 'theme-select') as HTMLSelectElement;
      select.value = 'theme-2';
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();

      expect(find(fixture, 'theme-error')).toBeNull();
    });
  });

  describe('correct answer of an MCQ (CA-20, CA-21)', () => {
    const checked = (fixture: ComponentFixture<QuestionForm>) =>
      all<HTMLInputElement>(fixture, 'choice-correct').map(radio => radio.checked);
    const pick = async (fixture: ComponentFixture<QuestionForm>, index: number) => {
      const radio = all<HTMLInputElement>(fixture, 'choice-correct')[index];
      radio.checked = true;
      radio.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    it('has one radio per choice, and exactly one is checked from the start: the first', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(checked(fixture)).toEqual([true, false, false, false]);
    });

    it('moves the check to the radio of the line that is picked, and keeps it on one line', async () => {
      const fixture = render();
      await fixture.whenStable();

      await pick(fixture, 2);

      expect(checked(fixture)).toEqual([false, false, true, false]);
    });

    it('keeps the check on its line when the text of that choice is edited, so the radio follows the value', async () => {
      const fixture = render();
      await fixture.whenStable();
      await pick(fixture, 2);

      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[2], 'Melbourne');
      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[2], 'Melbourne !');

      expect(checked(fixture)).toEqual([false, false, true, false]);
    });
  });
});
