import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { MockInstance } from 'vitest';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { ToastService } from '../../core/toast/toast.service';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { TIMER } from '../../core/timer/timer';
import { ThemeList as ThemeListData, ThemeService } from '../../core/themes/theme.service';
import { QuestionContent, QuestionService } from '../../core/questions/question.service';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { Chrono } from '../../core/question-in-play/chrono';
import { PilotHeader } from '../../core/question-in-play/pilot-header';
import { McqChoice } from '../../shared/ui/mcq-choice/mcq-choice';
import { QuestionLine } from '../../shared/ui/question-line/question-line';
import { SpeedAnswer } from '../../shared/ui/speed-answer/speed-answer';
import { QuestionForm } from './question-form';
import { QuestionMedia } from './question-media';
import { QuestionPreview } from './question-preview';
import { SectionHeader } from './section-header';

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
  let read: ReturnType<typeof vi.fn<QuestionService['read']>>;
  let update: ReturnType<typeof vi.fn<QuestionService['update']>>;
  let navigate: ReturnType<typeof vi.fn<Router['navigate']>>;
  let addToast: MockInstance<ToastService['add']>;

  // `id` : la question ouverte en édition (`/content/questions/:id`) ; sans lui, la création (`/content/questions/new`).
  const render = (themeList: Observable<ThemeListData> = of(themes), { id, content = NEVER }: { id?: string; content?: Observable<QuestionContent> } = {}) => {
    listThemes = vi.fn(() => themeList);
    read = vi.fn<QuestionService['read']>(() => content);
    update = vi.fn<QuestionService['update']>(() => new Promise<never>(() => {}));
    create = vi.fn<QuestionService['create']>(() => new Promise<never>(() => {}));
    navigate = vi.fn<Router['navigate']>(() => Promise.resolve(true));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ThemeService, useValue: { list: listThemes } },
        { provide: QuestionService, useValue: { create, read, update, deleteMedia: vi.fn(() => Promise.resolve()), uploadMedia: vi.fn(() => Promise.resolve('/uploads/questions/question-1-audio.wav')), readMedia: vi.fn(() => new Promise<never>(() => {})) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id === undefined ? {} : { id }) } } },
        { provide: TIMER, useValue: { schedule: vi.fn() } },
      ],
    });
    stubIconIn(QuestionMedia);
    stubIconIn(QuestionForm);
    stubIconIn(SectionHeader);
    [QuestionPreview, PilotHeader, Chrono, QuestionLine, McqChoice, SpeedAnswer].forEach(stubIconIn);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(navigate);
    addToast = vi.spyOn(TestBed.inject(ToastService), 'add');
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

  const pickAndFill = async (fixture: ComponentFixture<QuestionForm>) => {
    const select = find<HTMLSelectElement>(fixture, 'theme-select') as HTMLSelectElement;
    select.value = 'theme-1';
    select.dispatchEvent(new Event('change'));
    await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, 'Quel est le plus grand océan ?');
    await click(fixture, 'type-speed');
    await type(fixture, find<HTMLInputElement>(fixture, 'answer-input') as HTMLInputElement, 'Le Pacifique');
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

  const promptOf = (fixture: ComponentFixture<QuestionForm>) =>
    Array.from(find<HTMLSelectElement>(fixture, 'theme-select')?.options ?? []).map(option => option.textContent?.trim());

  describe('while the themes are loading (CA-58)', () => {
    it('disables the theme selector, which says "Chargement des thèmes…", and leaves the rest of the form usable', async () => {
      const fixture = render(NEVER);

      await fixture.whenStable();

      expect(find<HTMLSelectElement>(fixture, 'theme-select')?.disabled).toBe(true);
      expect(promptOf(fixture)).toEqual(['Chargement des thèmes…']);
      expect(find<HTMLTextAreaElement>(fixture, 'title-input')?.disabled).toBe(false);
      expect(find<HTMLButtonElement>(fixture, 'submit-question')?.disabled).toBe(false);
    });

    it('enables the selector with its usual prompt once the themes have arrived', async () => {
      const answer = new Subject<ThemeListData>();
      const fixture = render(answer);
      await fixture.whenStable();

      answer.next(themes);
      await fixture.whenStable();

      expect(find<HTMLSelectElement>(fixture, 'theme-select')?.disabled).toBe(false);
      expect(promptOf(fixture)).toEqual(['— Sélectionner un thème —', 'Géographie', 'Musique']);
    });
  });

  describe('when the themes cannot be loaded (CA-59)', () => {
    const failed = () => throwError(() => new HttpErrorResponse({ status: 500 }));

    it('says so under the selector, in an alert that describes it, and keeps the rest of the form', async () => {
      const fixture = render(failed());

      await fixture.whenStable();

      const select = find<HTMLSelectElement>(fixture, 'theme-select');
      const message = find(fixture, 'themes-load-error');
      expect(textOf(fixture, 'themes-load-error')).toBe('Impossible de charger les thèmes. Rechargez la page pour réessayer.');
      expect(message?.getAttribute('role')).toBe('alert');
      expect(message?.closest('.field')).toBe(select?.closest('.field'));
      expect(select?.getAttribute('aria-describedby')).toBe(message?.id);
      expect(select?.disabled).toBe(false);
      expect(promptOf(fixture)).toEqual(['— Sélectionner un thème —']);
      expect(find(fixture, 'title-input')).not.toBeNull();
    });

    it('keeps the selector described by both messages when "Le thème est obligatoire" joins the failure', async () => {
      const fixture = render(failed());
      await fixture.whenStable();

      await click(fixture, 'submit-question');

      expect(textOf(fixture, 'theme-error')).toBe('Le thème est obligatoire');
      expect(find(fixture, 'theme-select')?.getAttribute('aria-describedby'))
        .toBe(`${find(fixture, 'themes-load-error')?.id} ${find(fixture, 'theme-error')?.id}`);
    });

    it('handles the failure itself, leaving nothing to the global error handler', () => {
      vi.useFakeTimers();
      try {
        render(failed());

        // RxJS relance une erreur sans abonné `error` dans un minuteur : c'est lui qui atteint le gestionnaire global.
        expect(() => vi.runAllTimers()).not.toThrow();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('when the hub has no theme (CA-60)', () => {
    it('says so under the selector, with a link to /content/themes', async () => {
      const fixture = render(of({ themes: [], total: 0 }));

      await fixture.whenStable();

      const select = find<HTMLSelectElement>(fixture, 'theme-select');
      const message = find(fixture, 'no-theme');
      const link = message?.querySelector('a');
      expect(textOf(fixture, 'no-theme')).toBe('Aucun thème pour le moment. Créez un thème');
      expect(link?.textContent?.trim()).toBe('Créez un thème');
      expect(link?.getAttribute('href')).toBe('/content/themes');
      expect(message?.closest('.field')).toBe(select?.closest('.field'));
      expect(select?.disabled).toBe(false);
      expect(promptOf(fixture)).toEqual(['— Sélectionner un thème —']);
      expect(find(fixture, 'themes-load-error')).toBeNull();
    });
  });

  describe('when the themes are there (CA-59, CA-60)', () => {
    it('says neither that there is no theme nor that they could not be loaded', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(find(fixture, 'no-theme')).toBeNull();
      expect(find(fixture, 'themes-load-error')).toBeNull();
      expect(find(fixture, 'theme-select')?.getAttribute('aria-describedby')).toBeNull();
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

      await click(fixture, 'submit-question');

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

      await click(fixture, 'submit-question');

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

      await click(fixture, 'submit-question');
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
      await click(fixture, 'submit-question');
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

    it('has one radio per choice, and checks none on a new question', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(checked(fixture)).toEqual([false, false, false, false]);
    });

    it('says "Choisissez la bonne réponse" under the choices on "Créer la question" when none is checked', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'submit-question');

      expect(textOf(fixture, 'correct-error')).toBe('Choisissez la bonne réponse');
      const message = find(fixture, 'correct-error') as HTMLElement;
      expect(message.classList).toContain('field-error');
      expect(message.parentElement?.tagName).toBe('FIELDSET');
      expect(message.previousElementSibling?.querySelector('[aria-label="Choix 4"]')).not.toBeNull();
    });

    it('says nothing of the missing answer before the click, even once the choices are typed', async () => {
      const fixture = render();
      await fixture.whenStable();

      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[0], 'Sydney');

      expect(find(fixture, 'correct-error')).toBeNull();
    });

    it('takes "Choisissez la bonne réponse" back as soon as a radio is checked', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'submit-question');
      expect(find(fixture, 'correct-error')).not.toBeNull();

      await pick(fixture, 3);

      expect(find(fixture, 'correct-error')).toBeNull();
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

  describe('creating the question (CA-27)', () => {
    const pickTheme = async (fixture: ComponentFixture<QuestionForm>, id: string) => {
      const select = find<HTMLSelectElement>(fixture, 'theme-select') as HTMLSelectElement;
      select.value = id;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const typeTitle = (fixture: ComponentFixture<QuestionForm>, title: string) =>
      type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, title);
    const fillMcqButTheAnswer = async (fixture: ComponentFixture<QuestionForm>) => {
      await pickTheme(fixture, 'theme-1');
      await typeTitle(fixture, '  Quelle   est la capitale\n de l\'Australie ?  ');
      const inputs = all<HTMLInputElement>(fixture, 'choice-input');
      for (const [index, text] of ['Sydney', ' Canberra ', 'Melbourne', 'Perth'].entries()) {
        await type(fixture, inputs[index], text);
      }
    };
    const fillMcq = async (fixture: ComponentFixture<QuestionForm>) => {
      await fillMcqButTheAnswer(fixture);
      const radio = all<HTMLInputElement>(fixture, 'choice-correct')[1];
      radio.checked = true;
      radio.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    it('does not post an MCQ whose correct answer is not chosen, the rest being fine', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillMcqButTheAnswer(fixture);

      await click(fixture, 'submit-question');

      expect(create).not.toHaveBeenCalled();
    });

    it('posts the whole MCQ, with the title and the choices cleaned and the correct answer taken from the checked line', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillMcq(fixture);

      await click(fixture, 'submit-question');

      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith({
        type: 'MCQ',
        theme_id: 'theme-1',
        title: 'Quelle est la capitale de l\'Australie ?',
        choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'],
        correct_answer: 'Canberra',
        level: 3,
        time_limit: 30,
        points: 10,
      });
    });

    it('sends as correct answer the new text of the checked choice when it is edited after the check', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillMcq(fixture);
      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[1], 'Canberra, ACT');

      await click(fixture, 'submit-question');

      expect(create.mock.calls[0][0].correct_answer).toBe('Canberra, ACT');
    });

    it('posts a SPEED with its expected answer and without any `choices`, even though the four choices were typed before', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillMcq(fixture);
      await click(fixture, 'type-speed');
      await type(fixture, find<HTMLInputElement>(fixture, 'answer-input') as HTMLInputElement, ' Le Pacifique ');

      await click(fixture, 'submit-question');

      expect(create).toHaveBeenCalledTimes(1);
      expect(create.mock.calls[0][0]).toStrictEqual({
        type: 'SPEED',
        theme_id: 'theme-1',
        title: 'Quelle est la capitale de l\'Australie ?',
        correct_answer: 'Le Pacifique',
        level: 3,
        time_limit: 30,
        points: 10,
      });
    });

    it('posts a SPEED though no radio of the MCQ was ever checked', async () => {
      const fixture = render();
      await fixture.whenStable();
      await pickAndFill(fixture);

      await click(fixture, 'submit-question');

      expect(create).toHaveBeenCalledTimes(1);
    });

    it('does not post an MCQ whose choices repeat each other', async () => {
      const fixture = render();
      await fixture.whenStable();
      await fillMcq(fixture);
      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[0], 'perth');

      await click(fixture, 'submit-question');

      expect(create).not.toHaveBeenCalled();
    });

    it('does not post a SPEED whose expected answer is empty, the rest being fine', async () => {
      const fixture = render();
      await fixture.whenStable();
      await pickAndFill(fixture);
      await type(fixture, find<HTMLInputElement>(fixture, 'answer-input') as HTMLInputElement, '   ');

      await click(fixture, 'submit-question');

      expect(create).not.toHaveBeenCalled();
    });

    it('goes back to the list with the toast "Question créée" once the hub has created the question', async () => {
      const fixture = render();
      create.mockResolvedValue(undefined);
      await fixture.whenStable();
      await fillMcq(fixture);

      await click(fixture, 'submit-question');

      expect(addToast).toHaveBeenCalledWith({ message: 'Question créée', type: 'success', duration: 4000 });
      expect(navigate).toHaveBeenCalledWith(['/content/questions']);
    });

    describe('when the hub refuses or fails', () => {
      const refusal = (status: number, code: string) =>
        new HttpErrorResponse({ status, error: { status, error: code, message: 'x' } });

      it('says "Ce titre existe déjà" under the title on a 409 QUESTION_ALREADY_EXISTS, and neither toasts nor leaves (CA-28)', async () => {
        const fixture = render();
        create.mockRejectedValue(refusal(409, 'QUESTION_ALREADY_EXISTS'));
        await fixture.whenStable();
        await fillMcq(fixture);

        await click(fixture, 'submit-question');

        expect(textOf(fixture, 'title-error')).toBe('Ce titre existe déjà');
        expect(find(fixture, 'title-input')?.getAttribute('aria-invalid')).toBe('true');
        expect(addToast).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
      });

      it('takes "Ce titre existe déjà" back as soon as the title is edited', async () => {
        const fixture = render();
        create.mockRejectedValue(refusal(409, 'QUESTION_ALREADY_EXISTS'));
        await fixture.whenStable();
        await fillMcq(fixture);
        await click(fixture, 'submit-question');

        await typeTitle(fixture, 'Quelle est la capitale de la Nouvelle-Zélande ?');

        expect(find(fixture, 'title-error')).toBeNull();
      });

      it.each([
        ['a 409 with another code', refusal(409, 'QUESTION_IN_GAME')],
        ['a 400 VALIDATION_ERROR', refusal(400, 'VALIDATION_ERROR')],
        ['a 400 INVALID_THEME', refusal(400, 'INVALID_THEME')],
        ['a 500', new HttpErrorResponse({ status: 500, error: 'boom' })],
        ['a network failure', new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') })],
      ])('toasts "Erreur serveur, réessayez" on %s, and neither marks the title nor leaves (CA-29)', async (_, failure) => {
        const fixture = render();
        create.mockRejectedValue(failure);
        await fixture.whenStable();
        await fillMcq(fixture);

        await click(fixture, 'submit-question');

        expect(addToast).toHaveBeenCalledWith({ message: 'Erreur serveur, réessayez', type: 'error', duration: 4000 });
        expect(find(fixture, 'title-error')).toBeNull();
        expect(navigate).not.toHaveBeenCalled();
      });

      it('does not post twice while the hub is still answering, and posts again once it has refused', async () => {
        const fixture = render();
        let refuse: (failure: unknown) => void = () => {};
        create.mockReturnValue(new Promise<never>((_, reject) => { refuse = reject; }));
        await fixture.whenStable();
        await fillMcq(fixture);

        await click(fixture, 'submit-question');
        await click(fixture, 'submit-question');
        expect(create).toHaveBeenCalledTimes(1);

        refuse(refusal(500, 'INTERNAL'));
        await fixture.whenStable();
        await click(fixture, 'submit-question');
        expect(create).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('editing a question (CA-14)', () => {
    const mcqContent: QuestionContent = {
      type: 'MCQ', themeId: 'theme-2', title: 'Quelle est la capitale de l\'Australie ?',
      choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correctAnswer: 'Canberra', level: 4, timeLimit: 25, points: 12, imagePath: null, audioPath: null,
    };

    it('reads the whole question and the themes, both at once, and fills the form with what it holds', async () => {
      const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });

      await fixture.whenStable();

      expect(read).toHaveBeenCalledExactlyOnceWith('question-1');
      expect(listThemes).toHaveBeenCalledTimes(1);
      expect(create).not.toHaveBeenCalled();
      expect(find<HTMLSelectElement>(fixture, 'theme-select')?.value).toBe('theme-2');
      expect(find<HTMLTextAreaElement>(fixture, 'title-input')?.value).toBe('Quelle est la capitale de l\'Australie ?');
      expect(all<HTMLInputElement>(fixture, 'choice-input').map(input => input.value)).toEqual(['Sydney', 'Canberra', 'Melbourne', 'Perth']);
      expect(all<HTMLInputElement>(fixture, 'choice-correct').map(radio => radio.checked)).toEqual([false, true, false, false]);
      expect([textOf(fixture, 'level-value'), textOf(fixture, 'duration-value'), textOf(fixture, 'points-value')]).toEqual(['Niveau 4', '25 s', '12 pts']);
    });

    it('fills a SPEED with its expected answer, and shows no choice', async () => {
      const fixture = render(of(themes), {
        id: 'question-2',
        content: of({ type: 'SPEED', themeId: 'theme-1', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30, imagePath: null, audioPath: null }),
      });

      await fixture.whenStable();

      expect(find<HTMLInputElement>(fixture, 'answer-input')?.value).toBe('Le Pacifique');
      expect(all(fixture, 'choice-input').length).toBe(0);
      expect(find<HTMLSelectElement>(fixture, 'theme-select')?.value).toBe('theme-1');
    });

    it.each([['MCQ', mcqContent], ['SPEED', { type: 'SPEED', themeId: 'theme-1', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30, imagePath: null, audioPath: null } as QuestionContent]])(
      'shows the type %s as a plain label, with no toggle to change it (CA-17)', async (expected, content) => {
        const fixture = render(of(themes), { id: 'question-1', content: of(content) });

        await fixture.whenStable();

        expect(textOf(fixture, 'type-readonly')).toBe(expected);
        expect(find(fixture, 'type-readonly')?.tagName).not.toBe('BUTTON');
        expect(find(fixture, 'type-mcq')).toBeNull();
        expect(find(fixture, 'type-speed')).toBeNull();
      });

    it('is titled with the question and offers "Enregistrer les modifications" (CA-30, CA-45)', async () => {
      const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });

      await fixture.whenStable();

      expect(textOf(fixture, 'question-form-title')).toBe('Quelle est la capitale de l\'Australie ?');
      expect(textOf(fixture, 'submit-question')).toBe('Enregistrer les modifications');
    });

    it('keeps the toggle and "Créer la question" when it is a new question', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(find(fixture, 'type-readonly')).toBeNull();
      expect(textOf(fixture, 'question-form-title')).toBe('Nouvelle question');
      expect(textOf(fixture, 'submit-question')).toBe('Créer la question');
    });

    it('shows no form, blank or not, until the question has been read', async () => {
      const fixture = render(of(themes), { id: 'question-1' });

      await fixture.whenStable();

      expect(find(fixture, 'title-input')).toBeNull();
      expect(find(fixture, 'submit-question')).toBeNull();
    });

    it('shows none of the theme messages of a new question, even with an empty theme list (CA-58 to CA-60)', async () => {
      const fixture = render(of({ themes: [], total: 0 }), { id: 'question-1', content: of(mcqContent) });

      await fixture.whenStable();

      expect(find<HTMLSelectElement>(fixture, 'theme-select')?.disabled).toBe(false);
      expect(promptOf(fixture)).toEqual(['— Sélectionner un thème —']);
      expect(find(fixture, 'themes-load-error')).toBeNull();
      expect(find(fixture, 'no-theme')).toBeNull();
    });

    describe('when the question cannot be read (CA-15)', () => {
      const refusal = (status: number, code: string) =>
        new HttpErrorResponse({ status, error: { status, error: code, message: 'x' } });

      it.each([
        ['a 404 NOT_FOUND', refusal(404, 'NOT_FOUND')],
        ['a 400 INVALID_UUID', refusal(400, 'INVALID_UUID')],
        ['any other failure', refusal(500, 'INTERNAL')],
      ])('goes back to the list with an error toast, and shows no form, on %s', async (_, failure) => {
        const fixture = render(of(themes), { id: 'question-1', content: throwError(() => failure) });

        await fixture.whenStable();

        expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'La question n\'a pas pu être ouverte', type: 'error', duration: 4000 });
        expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/questions']);
        expect(find(fixture, 'title-input')).toBeNull();
      });

      it('goes back to the list when the themes cannot be read either', async () => {
        const fixture = render(throwError(() => refusal(500, 'INTERNAL')), { id: 'question-1', content: of(mcqContent) });

        await fixture.whenStable();

        expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/questions']);
        expect(addToast).toHaveBeenCalledTimes(1);
      });
    });

    describe('saving (CA-30, CA-31)', () => {
      const speedContent: QuestionContent = {
        type: 'SPEED', themeId: 'theme-1', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30, imagePath: null, audioPath: null,
      };

      it('puts the whole MCQ as it was read, `type` included and no `id`, even though nothing was modified', async () => {
        const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
        await fixture.whenStable();

        await click(fixture, 'submit-question');

        expect(update).toHaveBeenCalledExactlyOnceWith('question-1', {
          type: 'MCQ', theme_id: 'theme-2', title: 'Quelle est la capitale de l\'Australie ?',
          choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correct_answer: 'Canberra', level: 4, time_limit: 25, points: 12,
        });
        expect(create).not.toHaveBeenCalled();
      });

      it('puts a SPEED with its answer and without any `choices`', async () => {
        const fixture = render(of(themes), { id: 'question-2', content: of(speedContent) });
        await fixture.whenStable();

        await click(fixture, 'submit-question');

        expect(update).toHaveBeenCalledExactlyOnceWith('question-2', {
          type: 'SPEED', theme_id: 'theme-1', title: 'Quel est le plus grand océan ?', correct_answer: 'Le Pacifique', level: 2, time_limit: 15, points: 30,
        });
      });

      it('puts what was changed: the cleaned title, the new text of the checked choice, the sliders', async () => {
        const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
        await fixture.whenStable();
        await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, '  Quelle   est la capitale\n de la Suisse ?  ');
        await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[1], 'Berne');
        const points = find<HTMLInputElement>(fixture, 'points-input') as HTMLInputElement;
        points.value = '40';
        points.dispatchEvent(new Event('input'));
        await fixture.whenStable();

        await click(fixture, 'submit-question');

        expect(update.mock.calls[0][1]).toMatchObject({
          title: 'Quelle est la capitale de la Suisse ?', choices: ['Sydney', 'Berne', 'Melbourne', 'Perth'], correct_answer: 'Berne', points: 40,
        });
      });

      it('does not put a question that has become invalid, and shows what is wrong', async () => {
        const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
        await fixture.whenStable();
        await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, 'court');

        await click(fixture, 'submit-question');

        expect(update).not.toHaveBeenCalled();
        expect(textOf(fixture, 'title-error')).toBe('Le titre doit faire au moins 10 caractères');
      });

      it('toasts "Question mise à jour" and goes back to the list once the hub has answered 200, with no "Aucune modification détectée"', async () => {
        const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
        update.mockResolvedValue(undefined);
        await fixture.whenStable();

        await click(fixture, 'submit-question');

        expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Question mise à jour', type: 'success', duration: 4000 });
        expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/questions']);
      });
    });

    it('does not put twice while the hub is still answering, and puts again once it has refused', async () => {
      const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
      let refuse: (failure: unknown) => void = () => {};
      update.mockReturnValue(new Promise<never>((_, reject) => { refuse = reject; }));
      await fixture.whenStable();

      await click(fixture, 'submit-question');
      await click(fixture, 'submit-question');
      expect(update).toHaveBeenCalledTimes(1);

      refuse(new HttpErrorResponse({ status: 500, error: { status: 500, error: 'INTERNAL', message: 'x' } }));
      await fixture.whenStable();
      await click(fixture, 'submit-question');
      expect(update).toHaveBeenCalledTimes(2);
    });

    describe('when the hub refuses the PUT (CA-15, CA-32)', () => {
      const refusal = (status: number, code: string) =>
        new HttpErrorResponse({ status, error: { status, error: code, message: 'x' } });
      const saveRefused = async (failure: HttpErrorResponse) => {
        const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
        update.mockRejectedValue(failure);
        await fixture.whenStable();
        await click(fixture, 'submit-question');
        return fixture;
      };

      it('says "Ce titre existe déjà" under the title on a 409 QUESTION_ALREADY_EXISTS, and neither toasts nor leaves', async () => {
        const fixture = await saveRefused(refusal(409, 'QUESTION_ALREADY_EXISTS'));

        expect(textOf(fixture, 'title-error')).toBe('Ce titre existe déjà');
        expect(addToast).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
      });

      it.each([
        ['a 404 (question deleted meanwhile)', refusal(404, 'NOT_FOUND')],
        ['a 400', refusal(400, 'VALIDATION_ERROR')],
        ['another 409', refusal(409, 'OTHER')],
        ['a 500', refusal(500, 'INTERNAL')],
      ])('toasts "Erreur serveur, réessayez", keeps the form and does not leave, on %s', async (_, failure) => {
        const fixture = await saveRefused(failure);

        expect(addToast).toHaveBeenCalledExactlyOnceWith({ message: 'Erreur serveur, réessayez', type: 'error', duration: 4000 });
        expect(navigate).not.toHaveBeenCalled();
        expect(find(fixture, 'title-input')).not.toBeNull();
        expect(find(fixture, 'title-error')).toBeNull();
      });
    });

    describe('a duration the slider has no step for (the API can create a 7 s question)', () => {
      const oddContent: QuestionContent = { ...mcqContent, timeLimit: 7 };

      it('shows and puts the 7 s that were read as long as the slider is not touched', async () => {
        const fixture = render(of(themes), { id: 'question-1', content: of(oddContent) });
        await fixture.whenStable();

        await click(fixture, 'submit-question');

        expect(textOf(fixture, 'duration-value')).toBe('7 s');
        expect(update.mock.calls[0][1]).toMatchObject({ time_limit: 7 });
      });

      it('puts the new value once the slider is moved', async () => {
        const fixture = render(of(themes), { id: 'question-1', content: of(oddContent) });
        await fixture.whenStable();
        const slider = find<HTMLInputElement>(fixture, 'duration-input') as HTMLInputElement;
        slider.value = '10';
        slider.dispatchEvent(new Event('input'));
        await fixture.whenStable();

        await click(fixture, 'submit-question');

        expect(textOf(fixture, 'duration-value')).toBe('10 s');
        expect(update.mock.calls[0][1]).toMatchObject({ time_limit: 10 });
      });
    });
  });

  describe('sliders (CA-23 to CA-25)', () => {
    const slide = async (fixture: ComponentFixture<QuestionForm>, testId: string, value: number) => {
      const slider = find<HTMLInputElement>(fixture, testId) as HTMLInputElement;
      slider.value = String(value);
      slider.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const filledDots = (fixture: ComponentFixture<QuestionForm>) =>
      all(fixture, 'level-dot').map(dot => dot.classList.contains('filled'));

    it('shows the defaults beside the sliders: level 3 with three coloured dots out of five, 30 s, 10 pts', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textOf(fixture, 'level-value')).toBe('Niveau 3');
      expect(filledDots(fixture)).toEqual([true, true, true, false, false]);
      expect(textOf(fixture, 'duration-value')).toBe('30 s');
      expect(textOf(fixture, 'points-value')).toBe('10 pts');
    });

    it('follows the level slider as it moves, the dots included', async () => {
      const fixture = render();
      await fixture.whenStable();

      await slide(fixture, 'level-input', 5);
      expect([textOf(fixture, 'level-value'), filledDots(fixture)]).toEqual(['Niveau 5', [true, true, true, true, true]]);

      await slide(fixture, 'level-input', 1);
      expect([textOf(fixture, 'level-value'), filledDots(fixture)]).toEqual(['Niveau 1', [true, false, false, false, false]]);
    });

    it('follows the duration and points sliders as they move', async () => {
      const fixture = render();
      await fixture.whenStable();

      await slide(fixture, 'duration-input', 45);
      await slide(fixture, 'points-input', 25);

      expect(textOf(fixture, 'duration-value')).toBe('45 s');
      expect(textOf(fixture, 'points-value')).toBe('25 pts');
    });

    const fillOf = (fixture: ComponentFixture<QuestionForm>, testId: string) =>
      parseFloat(find(fixture, testId)?.style.getPropertyValue('--range-fill') ?? '');

    it('fills each track with the gradient up to the default value: level 3, 30 s, 10 pts (CA-42)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(fillOf(fixture, 'level-input')).toBeCloseTo(0.5);
      expect(fillOf(fixture, 'duration-input')).toBeCloseTo(25 / 55);
      expect(fillOf(fixture, 'points-input')).toBeCloseTo(9 / 49);
    });

    it('moves the fill of each track with its slider, empty at the minimum and full at the maximum (CA-42)', async () => {
      const fixture = render();
      await fixture.whenStable();

      await slide(fixture, 'level-input', 1);
      await slide(fixture, 'duration-input', 60);
      await slide(fixture, 'points-input', 25);

      expect(fillOf(fixture, 'level-input')).toBe(0);
      expect(fillOf(fixture, 'duration-input')).toBe(1);
      expect(fillOf(fixture, 'points-input')).toBeCloseTo(24 / 49);
    });

    it('marks the bounds of the hub under each slider, in the units of its value (CA-42)', async () => {
      const fixture = render();

      await fixture.whenStable();

      const marksOf = (testId: string) => Array.from(find(fixture, testId)?.children ?? []).map(mark => mark.textContent?.trim());
      expect(marksOf('level-marks')).toEqual(['1', '5']);
      expect(marksOf('duration-marks')).toEqual(['5 s', '60 s']);
      expect(marksOf('points-marks')).toEqual(['1 pts', '50 pts']);
    });

    it('lays out each slider as the design system: its label and value on one line, the track, then the marks (CA-42)', async () => {
      const fixture = render();

      await fixture.whenStable();

      const layoutOf = (name: string) => {
        const head = find(fixture, `${name}-value`)?.closest('.slider-head');
        return [
          head?.contains(element(fixture).querySelector(`label[for="question-${name}"]`)),
          head?.nextElementSibling === find(fixture, `${name}-input`),
          find(fixture, `${name}-input`)?.nextElementSibling === find(fixture, `${name}-marks`),
        ];
      };
      expect([layoutOf('level'), layoutOf('duration'), layoutOf('points')]).toEqual(Array.from({ length: 3 }, () => [true, true, true]));
      expect(find(fixture, 'level-value')?.closest('.slider-head')?.querySelectorAll('[data-testid="level-dot"]')).toHaveLength(5);
    });

    it('posts the values the sliders were left on', async () => {
      const fixture = render();
      await fixture.whenStable();
      await pickAndFill(fixture);
      await slide(fixture, 'level-input', 5);
      await slide(fixture, 'duration-input', 45);
      await slide(fixture, 'points-input', 25);

      await click(fixture, 'submit-question');

      expect(create.mock.calls[0][0]).toMatchObject({ level: 5, time_limit: 45, points: 25 });
    });
  });

  describe('linking each field to its error (US-ANG-003 CA-40)', () => {
    // L'id de l'attribut doit se résoudre, dans le document, vers le message affiché sous ce champ.
    const messageOf = (fixture: ComponentFixture<QuestionForm>, field: HTMLElement | null) => {
      const id = field?.getAttribute('aria-describedby');
      return id ? element(fixture).querySelector(`[id="${id}"]`) : null;
    };
    const describedByOf = (fixture: ComponentFixture<QuestionForm>) => ({
      theme: find(fixture, 'theme-select')?.getAttribute('aria-describedby') ?? null,
      title: find(fixture, 'title-input')?.getAttribute('aria-describedby') ?? null,
      choices: all(fixture, 'choice-input').map(input => input.getAttribute('aria-describedby')),
    });

    it('points the theme, the title and each choice at their own message, with six distinct ids', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'submit-question');

      expect(messageOf(fixture, find(fixture, 'theme-select'))).toBe(find(fixture, 'theme-error'));
      expect(messageOf(fixture, find(fixture, 'title-input'))).toBe(find(fixture, 'title-error'));
      const errors = all(fixture, 'choice-error');
      expect(errors).toHaveLength(4);
      all(fixture, 'choice-input').forEach((input, index) => expect(messageOf(fixture, input)).toBe(errors[index]));
      const { theme, title, choices } = describedByOf(fixture);
      expect(new Set([theme, title, ...choices]).size).toBe(6);
    });

    it('links only the fields in error: the others carry no aria-describedby', async () => {
      const fixture = render();
      await fixture.whenStable();
      await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, 'Quelle est la capitale ?');
      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[1], 'a'.repeat(41));

      expect(describedByOf(fixture).title).toBeNull();
      expect(describedByOf(fixture).choices.map(id => id !== null)).toEqual([false, true, false, false]);
    });

    it('points the expected answer of a SPEED at its message, and drops the link once it is fixed', async () => {
      const fixture = render();
      await fixture.whenStable();
      await click(fixture, 'type-speed');
      await click(fixture, 'submit-question');
      const answer = find<HTMLInputElement>(fixture, 'answer-input') as HTMLInputElement;
      expect(messageOf(fixture, answer)).toBe(find(fixture, 'answer-error'));

      await type(fixture, answer, 'Canberra');

      expect(answer.hasAttribute('aria-describedby')).toBe(false);
    });

    it('marks each correct-answer radio invalid and points it at the message while it shows, and not otherwise', async () => {
      const fixture = render();
      await fixture.whenStable();
      const linksOfRadios = () => all(fixture, 'choice-correct').map(radio => [radio.getAttribute('aria-invalid'), messageOf(fixture, radio)]);
      expect(linksOfRadios()).toEqual(Array(4).fill([null, null]));

      await click(fixture, 'submit-question');

      const message = find(fixture, 'correct-error');
      expect(message).not.toBeNull();
      expect(linksOfRadios()).toEqual(Array(4).fill(['true', message]));

      await click(fixture, 'choice-correct');

      expect(linksOfRadios()).toEqual(Array(4).fill([null, null]));
    });

    it('carries no aria-describedby on a form nobody has touched', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(describedByOf(fixture)).toEqual({ theme: null, title: null, choices: [null, null, null, null] });
    });
  });

  describe('the look of the mockup (CA-41 to CA-43)', () => {
    it('dresses the theme select and the title area as the select and text fields of the mockup (CA-41)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(find(fixture, 'theme-select')?.classList).toContain('field-input');
      expect(find(fixture, 'title-input')?.classList).toContain('field-input');
    });

    it('draws each correct-answer radio as the square of the mockup, a native radio still (CA-43)', async () => {
      const fixture = render();

      await fixture.whenStable();

      const radios = all<HTMLInputElement>(fixture, 'choice-correct');
      expect(radios.map(radio => [radio.type, radio.name, radio.classList.contains('choice-checkbox'), radio.classList.contains('is-primary')]))
        .toEqual(Array.from({ length: 4 }, () => ['radio', 'correct-choice', true, false]));
    });

    it('puts each choice on a row of the mockup, headed by its letter A to D (CA-43)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(all(fixture, 'choice-line').map(row => row.querySelector('[data-testid="choice-letter"]')).map(letter => letter?.textContent?.trim())).toEqual(['A', 'B', 'C', 'D']);
      expect(all(fixture, 'choice-line').map(row => row.classList.contains('choice-item'))).toEqual([true, true, true, true]);
    });

    it('marks only the row of the checked answer as correct, and moves the mark with the answer (CA-43)', async () => {
      const fixture = render();
      await fixture.whenStable();
      const marked = () => all(fixture, 'choice-line').map(row => row.classList.contains('is-correct'));

      expect(marked()).toEqual([false, false, false, false]);

      all<HTMLInputElement>(fixture, 'choice-correct')[2].click();
      await fixture.whenStable();
      expect(marked()).toEqual([false, false, true, false]);

      all<HTMLInputElement>(fixture, 'choice-correct')[0].click();
      await fixture.whenStable();
      expect(marked()).toEqual([true, false, false, false]);
    });
  });
  describe('the layout of the mockup (CA-45 to CA-49)', () => {
    const mcqContent: QuestionContent = {
      type: 'MCQ', themeId: 'theme-2', title: 'Quelle est la capitale de l\'Australie ?',
      choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correctAnswer: 'Canberra', level: 4, timeLimit: 25, points: 12, imagePath: null, audioPath: null,
    };
    const sections = (fixture: ComponentFixture<QuestionForm>) =>
      all(fixture, 'section-title').map((title, index) => [title.textContent?.trim(), all(fixture, 'section-hint')[index].textContent?.trim()]);

    it('heads a new question with its eyebrow, its title and an introduction (CA-45)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textOf(fixture, 'question-form-eyebrow')).toBe('Création d\'une question');
      expect(textOf(fixture, 'question-form-title')).toBe('Nouvelle question');
      expect(textOf(fixture, 'question-form-intro')).toBe('Choisissez le type, écrivez l\'énoncé et les réponses de la question.');
    });

    it('heads an edited question with its eyebrow and its saved title, which typing does not change (CA-45)', async () => {
      const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });
      await fixture.whenStable();

      await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, 'Un autre énoncé encore');

      expect(textOf(fixture, 'question-form-eyebrow')).toBe('Édition d\'une question');
      expect(textOf(fixture, 'question-form-title')).toBe('Quelle est la capitale de l\'Australie ?');
      expect(textOf(fixture, 'question-form-intro')).toBe('Modifiez les informations de cette question.');
    });

    it('numbers the four sections of an MCQ, each with its title and its step (CA-46)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(sections(fixture)).toEqual([
        ['Type de question', 'Étape 1'],
        ['Informations principales', 'Étape 2'],
        ['Propositions de réponse', 'Étape 3 · MCQ'],
        ['Médias optionnels', 'Étape 4 · Optionnel'],
      ]);
    });

    it('names the third section after the expected answer for a SPEED (CA-46)', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'type-speed');

      expect(sections(fixture)[2]).toEqual(['Réponse attendue', 'Étape 3 · SPEED']);
    });

    it('gathers the theme, the title and the three sliders in the second section (CA-46)', async () => {
      const fixture = render();

      await fixture.whenStable();

      const main = find(fixture, 'main-section') as HTMLElement;
      for (const testId of ['theme-select', 'title-input', 'level-input', 'duration-input', 'points-input']) {
        expect(main.querySelector(`[data-testid="${testId}"]`), testId).not.toBeNull();
      }
    });

    it('offers MCQ and SPEED as two cards that say what each type is, with 4 proposals for the MCQ (CA-47)', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(textOf(fixture, 'type-mcq')).toContain('4 propositions, le maître de jeu valide la bonne réponse après le vote des joueurs.');
      expect(textOf(fixture, 'type-speed')).toContain('Le premier joueur qui buzze a la main pour répondre oralement.');
      expect(find(fixture, 'type-mcq')?.tagName).toBe('BUTTON');
      expect(find(fixture, 'type-mcq')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('shows an edited question\'s type as one selected card that cannot be clicked (CA-47)', async () => {
      const fixture = render(of(themes), { id: 'question-1', content: of(mcqContent) });

      await fixture.whenStable();

      const card = find(fixture, 'type-card-readonly') as HTMLElement;
      expect(card.tagName).not.toBe('BUTTON');
      expect(card.textContent).toContain('4 propositions, le maître de jeu');
      expect(all(fixture, 'type-card-readonly').length).toBe(1);
    });

    it('names the group of proposals by the title of its section, and leaves no native tooltip on the headers (CA-46)', async () => {
      const fixture = render();

      await fixture.whenStable();

      const group = element(fixture).querySelector('fieldset.proposals') as HTMLElement;
      const title = element(fixture).querySelector(`#${group.getAttribute('aria-labelledby')}`);
      expect(title?.textContent?.trim()).toBe('Propositions de réponse');
      expect(Array.from(element(fixture).querySelectorAll('app-section-header')).some(header => header.hasAttribute('title'))).toBe(false);
    });

    it('shows a SPEED question as one selected card with its own description and icon (CA-47)', async () => {
      const fixture = render(of(themes), {
        id: 'question-2',
        content: of({ type: 'SPEED', themeId: 'theme-1', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30, imagePath: null, audioPath: null }),
      });

      await fixture.whenStable();

      const card = find(fixture, 'type-card-readonly') as HTMLElement;
      expect(card.classList).toContain('selected');
      expect(textOf(fixture, 'type-readonly')).toBe('SPEED');
      expect(card.textContent).toContain('Le premier joueur qui buzze');
      expect(card.textContent).not.toContain('4 propositions');
      expect(fixture.debugElement.query(By.css('[data-testid="type-card-readonly"] app-icon')).componentInstance.name()).toBe('zap');
    });

    it('presses the card of the chosen type only, and moves the press with the choice (CA-47)', async () => {
      const fixture = render();
      await fixture.whenStable();
      const pressed = () => [find(fixture, 'type-mcq'), find(fixture, 'type-speed')].map(card => card?.getAttribute('aria-pressed'));
      expect(pressed()).toEqual(['true', 'false']);

      await click(fixture, 'type-speed');

      expect(pressed()).toEqual(['false', 'true']);
    });

    it('counts the characters of the title against the hub\'s 250 (CA-48)', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(textOf(fixture, 'title-counter')).toBe('0 / 250 caractères');

      await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input') as HTMLTextAreaElement, 'Quel est le plus grand océan ?');

      expect(textOf(fixture, 'title-counter')).toBe('30 / 250 caractères');
    });

    it('tells how many proposals there are and which one is the answer (CA-49)', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(textOf(fixture, 'choices-info')).toBe('4 propositions · aucune réponse correcte choisie');

      all<HTMLInputElement>(fixture, 'choice-correct')[2].click();
      await fixture.whenStable();

      expect(textOf(fixture, 'choices-info')).toBe('4 propositions · 1 réponse correcte (C)');
    });
  });

  describe('the heading while the question is read (CA-45)', () => {
    it('is not empty before the hub has answered', async () => {
      const fixture = render(of(themes), { id: 'question-1' });

      await fixture.whenStable();

      expect(textOf(fixture, 'question-form-title')).toBe('Modifier la question');
    });
  });

  describe('cancelling (CA-50)', () => {
    it('goes back to the list without any call to the hub, on a new question as on an edited one', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'cancel-question');

      expect(navigate).toHaveBeenCalledExactlyOnceWith(['/content/questions']);
      expect(create).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });
  });

  describe('unsaved changes (CA-61)', () => {
    const mcq: QuestionContent = {
      type: 'MCQ', themeId: 'theme-2', title: 'Quelle est la capitale de l\'Australie ?',
      choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'], correctAnswer: 'Canberra', level: 4, timeLimit: 25, points: 12, imagePath: '/uploads/questions/question-1-image.jpg', audioPath: null,
    };
    const speed: QuestionContent = { ...mcq, type: 'SPEED', choices: undefined, correctAnswer: 'Le Pacifique' };
    const hasChanges = (fixture: ComponentFixture<QuestionForm>) => fixture.componentInstance.unsavedChanges.exist();
    const typeIn = (testId: string, text: string) => (fixture: ComponentFixture<QuestionForm>) =>
      type(fixture, find<HTMLInputElement>(fixture, testId) as HTMLInputElement, text);

    it.each([
      { mode: 'a new question', edit: undefined },
      { mode: 'an MCQ just read', edit: { id: 'question-1', content: of(mcq) } },
      { mode: 'a SPEED just read', edit: { id: 'question-1', content: of(speed) } },
    ])('has none on $mode', async ({ edit }) => {
      const fixture = render(of(themes), edit);
      await fixture.whenStable();

      expect(hasChanges(fixture)).toBe(false);
    });

    it.each<{ change: string; content: QuestionContent; make: (fixture: ComponentFixture<QuestionForm>) => Promise<void> }>([
      { change: 'the title', content: mcq, make: typeIn('title-input', 'Quelle est la capitale du Canada ?') },
      { change: 'a choice', content: mcq, make: typeIn('choice-input', 'Darwin') },
      { change: 'the expected answer', content: speed, make: typeIn('answer-input', 'L\'Atlantique') },
      { change: 'the level', content: mcq, make: typeIn('level-input', '5') },
      { change: 'the duration', content: mcq, make: typeIn('duration-input', '30') },
      { change: 'the points', content: mcq, make: typeIn('points-input', '13') },
      { change: 'the theme', content: mcq, make: async fixture => {
        const select = find<HTMLSelectElement>(fixture, 'theme-select') as HTMLSelectElement;
        select.value = 'theme-1';
        select.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      } },
      { change: 'the correct choice', content: mcq, make: async fixture => {
        all<HTMLInputElement>(fixture, 'choice-correct')[0].dispatchEvent(new Event('change'));
        await fixture.whenStable();
      } },
    ])('has some once $change changed', async ({ content, make }) => {
      const fixture = render(of(themes), { id: 'question-1', content: of(content) });
      await fixture.whenStable();

      await make(fixture);

      expect(hasChanges(fixture)).toBe(true);
    });

    it('has some once the type of a new question changed', async () => {
      const fixture = render();
      await fixture.whenStable();

      await click(fixture, 'type-speed');

      expect(hasChanges(fixture)).toBe(true);
    });

    // Un média part au hub dès qu'il est choisi ou retiré : il n'y a rien à enregistrer.
    it('has none when only a medium was removed', async () => {
      const fixture = render(of(themes), { id: 'question-1', content: of(mcq) });
      await fixture.whenStable();

      fixture.debugElement.queryAll(By.directive(QuestionMedia))[0].componentInstance.path.set(null);
      await fixture.whenStable();

      expect(hasChanges(fixture)).toBe(false);
    });

    it('is saved before the form asks for the list, so that the exit guard lets it go', async () => {
      const fixture = render();
      await fixture.whenStable();
      await pickAndFill(fixture);
      create.mockResolvedValue(undefined);
      const atNavigation: boolean[] = [];
      navigate.mockImplementation(async () => { atNavigation.push(hasChanges(fixture)); return true; });

      await click(fixture, 'submit-question');

      expect(atNavigation).toEqual([false]);
    });

    it('has some still when the hub refuses the question', async () => {
      const fixture = render();
      await fixture.whenStable();
      await pickAndFill(fixture);
      create.mockRejectedValue(new HttpErrorResponse({ status: 500 }));

      await click(fixture, 'submit-question');

      expect(hasChanges(fixture)).toBe(true);
    });
  });

  describe('the media of the question (CA-33, CA-34)', () => {
    const content: QuestionContent = {
      type: 'SPEED', themeId: 'theme-1', title: 'Quel est le plus grand océan ?', correctAnswer: 'Le Pacifique', level: 2, timeLimit: 15, points: 30,
      imagePath: '/uploads/questions/question-2-image.jpg', audioPath: null,
    };

    it('shows an image zone and a sound zone, both disabled, when the question is being created', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(all<HTMLButtonElement>(fixture, 'media-dropzone-image').map(zone => zone.disabled)).toEqual([true]);
      expect(all<HTMLButtonElement>(fixture, 'media-dropzone-audio').map(zone => zone.disabled)).toEqual([true]);
    });

    it('shows the media the question holds, and an enabled zone for the one it lacks, when it is edited', async () => {
      const fixture = render(of(themes), { id: 'question-2', content: of(content) });

      await fixture.whenStable();

      expect(find(fixture, 'media-name-image')?.textContent?.trim()).toBe('question-2-image.jpg');
      expect(find<HTMLButtonElement>(fixture, 'media-dropzone-audio')?.disabled).toBe(false);
    });

    it('names the section of the two zones, which is their group', async () => {
      const fixture = render();

      await fixture.whenStable();

      const title = find(fixture, 'media-group')?.querySelector('[data-testid="section-title"]');
      expect(title?.textContent?.trim()).toBe('Médias optionnels');
      expect(find(fixture, 'media-group')?.getAttribute('aria-labelledby')).toBe(title?.id);
    });

    it('shows no zone before the question has been read', () => {
      const fixture = render(of(themes), { id: 'question-2' });

      fixture.detectChanges();

      expect(find(fixture, 'media-dropzone-image')).toBeNull();
    });
  });

  describe('the preview beside the form (CA-52, CA-57)', () => {
    const preview = (fixture: ComponentFixture<QuestionForm>) => fixture.debugElement.query(By.directive(QuestionPreview))?.componentInstance as QuestionPreview;

    it('follows a new question as it is typed, valid or not', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(preview(fixture).question()).toEqual({
        type: 'MCQ', theme: null, title: '', choices: ['', '', '', ''], correctIndex: null, answer: '', timeLimit: 30, points: 10, hasImage: false, hasAudio: false,
      });

      await type(fixture, find<HTMLTextAreaElement>(fixture, 'title-input')!, 'Quel');
      await type(fixture, all<HTMLInputElement>(fixture, 'choice-input')[1], 'Rome');
      all(fixture, 'choice-correct')[1].dispatchEvent(new Event('change'));
      await type(fixture, find<HTMLInputElement>(fixture, 'duration-input')!, '45');
      await type(fixture, find<HTMLInputElement>(fixture, 'points-input')!, '25');

      expect(preview(fixture).question()).toMatchObject({ title: 'Quel', choices: ['', 'Rome', '', ''], correctIndex: 1, timeLimit: 45, points: 25 });
    });

    it('follows the type, the theme by its name, and the expected answer', async () => {
      const fixture = render();
      await fixture.whenStable();

      await pickAndFill(fixture);

      expect(preview(fixture).question()).toMatchObject({ type: 'SPEED', theme: 'Géographie', title: 'Quel est le plus grand océan ?', answer: 'Le Pacifique' });
    });

    const edited = async (paths: Pick<QuestionContent, 'imagePath' | 'audioPath'>) => {
      const content = { id: 'question-1', type: 'SPEED', themeId: 'theme-2', title: 'Qui a composé le Boléro ?', correctAnswer: 'Ravel', level: 2, timeLimit: 20, points: 15, ...paths } as QuestionContent;
      const fixture = render(of(themes), { id: 'question-1', content: of(content) });
      await fixture.whenStable();
      return fixture;
    };
    const IMAGE = '/uploads/questions/question-1-image.jpg';
    const AUDIO = '/uploads/questions/question-1-audio.wav';

    it('shows the edited question', async () => {
      const fixture = await edited({ imagePath: IMAGE, audioPath: null });

      expect(preview(fixture).question()).toMatchObject({ type: 'SPEED', theme: 'Musique', answer: 'Ravel', timeLimit: 20, points: 15, hasImage: true, hasAudio: false });
    });

    it.each([
      ['image' as const, { hasImage: false, hasAudio: true }],
      ['audio' as const, { hasImage: true, hasAudio: false }],
    ])('follows the %s once it is removed', async (kind, expected) => {
      const fixture = await edited({ imagePath: IMAGE, audioPath: AUDIO });
      vi.spyOn(TestBed.inject(ConfirmationService), 'ask').mockResolvedValue(true);

      await click(fixture, `media-remove-${kind}`);
      await fixture.whenStable();

      expect(preview(fixture).question()).toMatchObject(expected);
    });

    it('follows a sound once it is sent', async () => {
      const fixture = await edited({ imagePath: null, audioPath: null });
      const input = find<HTMLInputElement>(fixture, 'media-input-audio')!;
      Object.defineProperty(input, 'files', { value: [new File(['x'], 'son.wav', { type: 'audio/wav' })] });

      input.dispatchEvent(new Event('change'));

      await vi.waitFor(() => expect(preview(fixture).question()).toMatchObject({ hasImage: false, hasAudio: true }));
    });
  });
});
