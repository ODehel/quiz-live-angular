import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { ThemeList as ThemeListData, ThemeService } from '../themes/theme.service';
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

  const render = (themeList: Observable<ThemeListData> = of(themes)) => {
    listThemes = vi.fn(() => themeList);
    TestBed.configureTestingModule({
      providers: [{ provide: ThemeService, useValue: { list: listThemes } }],
    });
    return TestBed.createComponent(QuestionForm);
  };

  const element = (fixture: ComponentFixture<QuestionForm>) => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(fixture: ComponentFixture<QuestionForm>, testId: string) =>
    element(fixture).querySelector<T>(`[data-testid="${testId}"]`);
  const textOf = (fixture: ComponentFixture<QuestionForm>, testId: string) => find(fixture, testId)?.textContent?.trim();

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
});
