import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Component, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { NEVER, Observable, Subject, map, of, throwError } from 'rxjs';
import { GameStateService, GameStatus } from '../game-state/game-state.service';
import { WebSocketService } from '../websocket/websocket.service';
import { ThemeService } from '../themes/theme.service';
import { QuestionService } from '../questions/question.service';
import { QuizService } from '../quizzes/quiz.service';
import { SoundService } from '../sounds/sound.service';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { Sidebar } from './sidebar';

type CountedList = 'themes' | 'questions' | 'quizzes' | 'sounds';

@Component({ template: '' })
class BlankPage {}

describe('Sidebar', () => {
  let piloting: ReturnType<typeof signal<boolean>>;
  let disconnected: ReturnType<typeof signal<boolean>>;
  let status: ReturnType<typeof signal<GameStatus | null>>;
  // Ce que le hub répond à la prochaine lecture de chaque total ; `NEVER` : pas de réponse.
  let totals: Record<CountedList, () => Observable<number>>;
  let reads: Record<CountedList, number>;
  const read = (list: CountedList) => {
    reads[list] += 1;
    return totals[list]();
  };

  const render = () => {
    piloting = signal(false);
    disconnected = signal(false);
    status = signal<GameStatus | null>(null);
    totals = { themes: () => NEVER, questions: () => NEVER, quizzes: () => NEVER, sounds: () => NEVER };
    reads = { themes: 0, questions: 0, quizzes: 0, sounds: 0 };
    stubIconIn(Sidebar);
    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useValue: { isPiloting: piloting.asReadonly(), status: status.asReadonly() } },
        { provide: WebSocketService, useValue: { isDisconnected: disconnected.asReadonly() } },
        { provide: ThemeService, useValue: { count: () => read('themes') } },
        { provide: QuestionService, useValue: { count: () => read('questions') } },
        { provide: QuizService, useValue: { getAll: () => read('quizzes').pipe(map(total => ({ total }))) } },
        { provide: SoundService, useValue: { getAll: () => read('sounds').pipe(map(total => ({ total }))) } },
        provideRouter([
          { path: 'dashboard', component: BlankPage },
          { path: 'content/themes', component: BlankPage },
          { path: 'content/questions', component: BlankPage },
          { path: 'content/quizzes', component: BlankPage },
          { path: 'content/sounds', component: BlankPage },
          { path: 'games', component: BlankPage },
          { path: 'games/new', component: BlankPage },
          { path: 'pilot/lobby', component: BlankPage },
          { path: 'pilot/play', component: BlankPage },
          { path: 'buzzers/add', component: BlankPage },
        ]),
      ],
    });
    return TestBed.createComponent(Sidebar);
  };

  const element = (fixture: ComponentFixture<Sidebar>) => fixture.nativeElement as HTMLElement;
  const link = (fixture: ComponentFixture<Sidebar>, testId: string) =>
    element(fixture).querySelector<HTMLAnchorElement>(`[data-testid="${testId}"]`);

  // Le libellé d'un lien, sans son compteur.
  const labelOf = (fixture: ComponentFixture<Sidebar>, testId: string) =>
    link(fixture, testId)?.querySelector('.nav-item-label')?.textContent?.trim();
  const countOf = (fixture: ComponentFixture<Sidebar>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}-count"]`)?.textContent?.trim();

  // Les icônes dessinées dans un élément, dans l'ordre, par leur nom Lucide.
  const iconsIn = (fixture: ComponentFixture<Sidebar>, selector: string) =>
    fixture.debugElement.query(By.css(selector))?.queryAll(By.directive(IconStub))
      .map(icon => ({ name: (icon.componentInstance as IconStub).name(), size: (icon.componentInstance as IconStub).size() }));

  // Le tooltip est porté par l'élément englobant : pointer-events: none supprime celui du lien.
  const tooltipOf = (fixture: ComponentFixture<Sidebar>, testId: string) =>
    link(fixture, testId)?.parentElement?.getAttribute('title') ?? undefined;

  describe('the counters of the content links', () => {
    const counters: [string, CountedList][] = [
      ['nav-themes', 'themes'],
      ['nav-questions', 'questions'],
      ['nav-quizzes', 'quizzes'],
      ['nav-sounds', 'sounds'],
    ];

    it.each(counters)('shows on %s the total counted by the hub, once a navigation ends', async (testId, list) => {
      const fixture = render();
      totals[list] = () => of(147);
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(countOf(fixture, testId)).toBe('147');
      expect(link(fixture, testId)?.querySelector(`[data-testid="${testId}-count"]`)).not.toBeNull();
    });

    it.each(counters)('shows "—" on %s until the hub answers', async (testId) => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(countOf(fixture, testId)).toBe('—');
    });

    it.each(counters)('reads %s again at the next navigation end, showing "—" until the hub answers again', async (testId, list) => {
      const fixture = render();
      const router = TestBed.inject(Router);
      totals[list] = () => of(12);
      await router.navigateByUrl('/dashboard');
      await fixture.whenStable();
      const answer = new Subject<number>();
      totals[list] = () => answer;

      await router.navigateByUrl('/games');
      await fixture.whenStable();

      expect(reads[list]).toBe(2);
      expect(countOf(fixture, testId)).toBe('—');
      answer.next(13);
      await fixture.whenStable();
      expect(countOf(fixture, testId)).toBe('13');
    });

    it.each(counters)('shows on %s the new total of the hub after a second navigation', async (testId, list) => {
      const fixture = render();
      const router = TestBed.inject(Router);
      totals[list] = () => of(12);
      await router.navigateByUrl('/dashboard');
      await fixture.whenStable();
      totals[list] = () => of(13);

      await router.navigateByUrl('/games');
      await fixture.whenStable();

      expect(countOf(fixture, testId)).toBe('13');
    });

    it.each(counters)('shows "—" on %s when the hub fails, and the other counters still show their totals', async (testId, list) => {
      const fixture = render();
      totals = { themes: () => of(12), questions: () => of(147), quizzes: () => of(8), sounds: () => of(23) };
      totals[list] = () => throwError(() => new Error('hub down'));
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      const shown = counters.map(([id]) => countOf(fixture, id));
      const expected = ['12', '147', '8', '23'];
      expected[counters.findIndex(([id]) => id === testId)] = '—';
      expect(shown).toEqual(expected);
    });

    it('reads a failed total again at the next navigation end', async () => {
      const fixture = render();
      const router = TestBed.inject(Router);
      totals.themes = () => throwError(() => new Error('hub down'));
      await router.navigateByUrl('/dashboard');
      await fixture.whenStable();
      totals.themes = () => of(12);

      await router.navigateByUrl('/games');
      await fixture.whenStable();

      expect(countOf(fixture, 'nav-themes')).toBe('12');
    });
  });

  // jsdom ne fait aucune mise en page et ne résout pas `var()` : seules les valeurs écrites en clair se lisent ici, le reste se juge à la capture.
  describe('the style of the mockup (docs/quiz-buzzer-shell.html)', () => {
    const styleOf = (fixture: ComponentFixture<Sidebar>, selector: string) =>
      getComputedStyle(element(fixture).querySelector(selector) as HTMLElement);

    it('draws a 36 px square logo and the name in 18 px bold', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect([styleOf(fixture, '.sidebar-logo').width, styleOf(fixture, '.sidebar-logo').height]).toEqual(['36px', '36px']);
      expect([styleOf(fixture, '.sidebar-brand-name').fontSize, styleOf(fixture, '.sidebar-brand-name').fontWeight]).toEqual(['18px', '700']);
      expect([styleOf(fixture, '.sidebar-brand-tag').fontSize, styleOf(fixture, '.sidebar-brand-tag').textTransform]).toEqual(['10px', 'uppercase']);
    });

    it('writes the headings in 10 px capitals and the links in 14 px, icon and label side by side', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect([styleOf(fixture, '.nav-group-label').fontSize, styleOf(fixture, '.nav-group-label').textTransform]).toEqual(['10px', 'uppercase']);
      const item = styleOf(fixture, '[data-testid="nav-themes"]');
      expect([item.fontSize, item.display, item.alignItems, item.gap]).toEqual(['14px', 'flex', 'center', '12px']);
      expect(styleOf(fixture, '[data-testid="nav-themes-count"]').fontSize).toBe('10px');
    });

    it.each(['nav-dashboard', 'nav-themes', 'nav-games', 'nav-new-game'])('never shrinks the icon of %s, like .nav-item-icon', async (testId) => {
      const fixture = render();

      await fixture.whenStable();

      expect(styleOf(fixture, `[data-testid="${testId}"] > app-icon`).flexShrink).toBe('0');
    });
  });

  describe('the header', () => {
    it('shows the logo with its lightning icon, the name "Quiz Buzzer" and the tagline "Hub de pilotage", above the links', async () => {
      const fixture = render();

      await fixture.whenStable();

      const textOf = (selector: string) => element(fixture).querySelector(`.sidebar-header ${selector}`)?.textContent?.trim();
      expect(iconsIn(fixture, '.sidebar-header .sidebar-logo')).toEqual([{ name: 'zap', size: 20 }]);
      expect(textOf('.sidebar-brand-name')).toBe('Quiz Buzzer');
      expect(textOf('.sidebar-brand-tag')).toBe('Hub de pilotage');
      expect(element(fixture).querySelector('.sidebar-header + [data-testid="sidebar"]')).not.toBeNull();
    });
  });

  describe('the groups of links', () => {
    const groupsOf = (fixture: ComponentFixture<Sidebar>) =>
      Array.from(element(fixture).querySelectorAll('[data-testid="sidebar"] > .nav-section')).map(section => ({
        label: section.querySelector(':scope > .nav-group-label')?.textContent?.trim(),
        links: Array.from(section.querySelectorAll(':scope > .nav-group a')).map(anchor => anchor.getAttribute('data-testid')),
      }));

    it('shows the links under the headings "Général", "Contenu", "Parties" and "Buzzers", in this order', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(groupsOf(fixture)).toEqual([
        { label: 'Général', links: ['nav-dashboard'] },
        { label: 'Contenu', links: ['nav-themes', 'nav-questions', 'nav-quizzes', 'nav-sounds'] },
        { label: 'Parties', links: ['nav-games', 'nav-new-game'] },
        { label: 'Buzzers', links: ['nav-buzzer-add'] },
      ]);
    });
  });

  describe('the icons of the links', () => {
    it.each([
      ['nav-dashboard', 'layout-dashboard'],
      ['nav-themes', 'folder-tree'],
      ['nav-questions', 'circle-help'],
      ['nav-quizzes', 'book-open'],
      ['nav-sounds', 'music-2'],
      ['nav-games', 'trophy'],
      ['nav-new-game', 'plus-circle'],
      ['nav-buzzer-add', 'bluetooth'],
    ])('draws on %s the icon %s, before its label', async (testId, icon) => {
      const fixture = render();

      await fixture.whenStable();

      expect(iconsIn(fixture, `[data-testid="${testId}"]`)).toEqual([{ name: icon, size: 18 }]);
      expect(link(fixture, testId)?.firstElementChild?.tagName).toBe('APP-ICON');
    });
  });

  describe('the lock of the content links while a game is in progress', () => {
    it.each(['nav-themes', 'nav-questions', 'nav-quizzes', 'nav-sounds'])('draws a 12 px lock on %s in place of its counter', async (testId) => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(element(fixture).querySelector(`[data-testid="${testId}-count"]`)).toBeNull();
      expect(iconsIn(fixture, `[data-testid="${testId}"]`)?.at(-1)).toEqual({ name: 'lock', size: 12 });
      expect(link(fixture, testId)?.lastElementChild?.getAttribute('data-testid')).toBe(`${testId}-lock`);
    });

    it('shows the counters again, without lock, in the "Déconnecté" state (CA-29)', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);

      await fixture.whenStable();

      expect(countOf(fixture, 'nav-themes')).toBe('—');
      expect(element(fixture).querySelector('[data-testid="nav-themes-lock"]')).toBeNull();
    });

    it('shows the counters again, without lock, as soon as no game is in progress', async () => {
      const fixture = render();
      piloting.set(true);
      await fixture.whenStable();

      piloting.set(false);
      await fixture.whenStable();

      expect(countOf(fixture, 'nav-themes')).toBe('—');
      expect(element(fixture).querySelector('[data-testid="nav-themes-lock"]')).toBeNull();
    });
  });

  describe('links to the available pages', () => {
    it('shows "Tableau de bord", which leads to /dashboard', async () => {
      const fixture = render();

      await fixture.whenStable();

      const dashboard = link(fixture, 'nav-dashboard');
      expect(labelOf(fixture, 'nav-dashboard')).toBe('Tableau de bord');
      expect(dashboard?.getAttribute('href')).toBe('/dashboard');
    });

    it('shows "Thèmes", which leads to /content/themes', async () => {
      const fixture = render();

      await fixture.whenStable();

      const themes = link(fixture, 'nav-themes');
      expect(labelOf(fixture, 'nav-themes')).toBe('Thèmes');
      expect(themes?.getAttribute('href')).toBe('/content/themes');
    });
  });

  describe('the "Questions" link', () => {
    it('shows "Questions" after "Thèmes", which leads to /content/questions', async () => {
      const fixture = render();

      await fixture.whenStable();

      const questions = link(fixture, 'nav-questions');
      expect(labelOf(fixture, 'nav-questions')).toBe('Questions');
      expect(questions?.getAttribute('href')).toBe('/content/questions');
      expect(link(fixture, 'nav-themes')?.parentElement?.nextElementSibling).toBe(questions?.parentElement);
    });

    it('is highlighted on /content/questions, and neither "Thèmes" nor "Tableau de bord" is', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/content/questions');

      await fixture.whenStable();

      expect(link(fixture, 'nav-questions')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-questions')?.getAttribute('aria-current')).toBe('page');
      for (const other of ['nav-themes', 'nav-dashboard']) {
        expect(link(fixture, other)?.classList.contains('active')).toBe(false);
        expect(link(fixture, other)?.hasAttribute('aria-current')).toBe(false);
      }
    });

    it('is not highlighted on /content/themes', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/content/themes');

      await fixture.whenStable();

      expect(link(fixture, 'nav-questions')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-questions')?.hasAttribute('aria-current')).toBe(false);
    });

    it('is disabled like "Thèmes" while a game is in progress, with the same tooltip', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      const questions = link(fixture, 'nav-questions') as HTMLElement;
      const style = getComputedStyle(questions);
      expect(style.opacity).toBe('0.4');
      expect(style.pointerEvents).toBe('none');
      expect(questions.hasAttribute('href')).toBe(false);
      expect(questions.getAttribute('aria-disabled')).toBe('true');
      expect(tooltipOf(fixture, 'nav-questions')).toBe('Indisponible pendant une partie');
    });

    it('stays highlighted while disabled on /content/questions, and "Thèmes" does not take over', async () => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/content/questions');

      await fixture.whenStable();

      const questions = link(fixture, 'nav-questions');
      expect(questions?.classList.contains('active')).toBe(true);
      expect(questions?.getAttribute('aria-current')).toBe('page');
      expect(questions?.classList.contains('locked')).toBe(true);
      expect(link(fixture, 'nav-themes')?.classList.contains('active')).toBe(false);
    });

    it('is enabled again as soon as no game is in progress', async () => {
      const fixture = render();
      piloting.set(true);
      await fixture.whenStable();

      piloting.set(false);
      await fixture.whenStable();

      const questions = link(fixture, 'nav-questions');
      expect(questions?.classList.contains('locked')).toBe(false);
      expect(questions?.getAttribute('href')).toBe('/content/questions');
      expect(questions?.hasAttribute('aria-disabled')).toBe(false);
      expect(tooltipOf(fixture, 'nav-questions')).toBeUndefined();
    });

    it('stays enabled while disconnected, even if a game is in progress', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);

      await fixture.whenStable();

      const questions = link(fixture, 'nav-questions');
      expect(questions?.classList.contains('locked')).toBe(false);
      expect(questions?.getAttribute('href')).toBe('/content/questions');
      expect(questions?.hasAttribute('aria-disabled')).toBe(false);
      expect(tooltipOf(fixture, 'nav-questions')).toBeUndefined();
    });
  });

  describe('the "Quiz" link', () => {
    it('shows "Quiz" after "Questions", which leads to /content/quizzes', async () => {
      const fixture = render();

      await fixture.whenStable();

      const quizzes = link(fixture, 'nav-quizzes');
      expect(labelOf(fixture, 'nav-quizzes')).toBe('Quiz');
      expect(quizzes?.getAttribute('href')).toBe('/content/quizzes');
      expect(link(fixture, 'nav-questions')?.parentElement?.nextElementSibling).toBe(quizzes?.parentElement);
    });

    it('is highlighted on /content/quizzes, and none of the others is', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/content/quizzes');

      await fixture.whenStable();

      expect(link(fixture, 'nav-quizzes')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-quizzes')?.getAttribute('aria-current')).toBe('page');
      for (const other of ['nav-dashboard', 'nav-themes', 'nav-questions', 'nav-games']) {
        expect(link(fixture, other)?.classList.contains('active')).toBe(false);
      }
    });

    it('is disabled like the other content links while a game is in progress, with the same tooltip, and stays highlighted', async () => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/content/quizzes');

      await fixture.whenStable();

      const quizzes = link(fixture, 'nav-quizzes') as HTMLElement;
      expect(quizzes.hasAttribute('href')).toBe(false);
      expect(quizzes.getAttribute('aria-disabled')).toBe('true');
      expect(quizzes.classList.contains('locked')).toBe(true);
      expect(quizzes.classList.contains('active')).toBe(true);
      expect(tooltipOf(fixture, 'nav-quizzes')).toBe('Indisponible pendant une partie');
    });

    it('stays enabled in the "Déconnecté" state, whatever the game', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);

      await fixture.whenStable();

      expect(link(fixture, 'nav-quizzes')?.getAttribute('href')).toBe('/content/quizzes');
      expect(tooltipOf(fixture, 'nav-quizzes')).toBeUndefined();
    });
  });

  describe('the "Jingles" link (CA-20, decisions #101 to #103)', () => {
    it('shows "Jingles" after "Quiz", which leads to /content/sounds', async () => {
      const fixture = render();

      await fixture.whenStable();

      const sounds = link(fixture, 'nav-sounds');
      expect(labelOf(fixture, 'nav-sounds')).toBe('Jingles');
      expect(sounds?.getAttribute('href')).toBe('/content/sounds');
      expect(link(fixture, 'nav-quizzes')?.parentElement?.nextElementSibling).toBe(sounds?.parentElement);
    });

    it('completes the sidebar: its eight links out of a game, and nothing else', async () => {
      const fixture = render();

      await fixture.whenStable();

      const nav = element(fixture).querySelector('[data-testid="sidebar"]');
      expect(Array.from(nav?.querySelectorAll('a') ?? []).map((anchor) => anchor.querySelector('.nav-item-label')?.textContent?.trim())).toEqual([
        'Tableau de bord',
        'Thèmes',
        'Questions',
        'Quiz',
        'Jingles',
        'Toutes les parties',
        'Nouvelle partie',
        'Ajouter un buzzer',
      ]);
    });

    it('is highlighted on /content/sounds, and none of the others is', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/content/sounds');

      await fixture.whenStable();

      expect(link(fixture, 'nav-sounds')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-sounds')?.getAttribute('aria-current')).toBe('page');
      for (const other of ['nav-dashboard', 'nav-themes', 'nav-questions', 'nav-quizzes', 'nav-games']) {
        expect(link(fixture, other)?.classList.contains('active')).toBe(false);
      }
    });

    it('is disabled like the other content links while a game is in progress, with the same tooltip, and stays highlighted (CA-21)', async () => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/content/sounds');

      await fixture.whenStable();

      const sounds = link(fixture, 'nav-sounds') as HTMLElement;
      expect(sounds.hasAttribute('href')).toBe(false);
      expect(sounds.getAttribute('aria-disabled')).toBe('true');
      expect(sounds.classList.contains('locked')).toBe(true);
      expect(sounds.classList.contains('active')).toBe(true);
      expect(tooltipOf(fixture, 'nav-sounds')).toBe('Indisponible pendant une partie');
    });

    it('stays enabled in the "Déconnecté" state, whatever the game (CA-29)', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);

      await fixture.whenStable();

      expect(link(fixture, 'nav-sounds')?.getAttribute('href')).toBe('/content/sounds');
      expect(tooltipOf(fixture, 'nav-sounds')).toBeUndefined();
    });
  });

  describe('the "Toutes les parties" link', () => {
    it('shows "Toutes les parties" after "Jingles", which leads to /games', async () => {
      const fixture = render();

      await fixture.whenStable();

      const games = link(fixture, 'nav-games');
      expect(labelOf(fixture, 'nav-games')).toBe('Toutes les parties');
      expect(games?.getAttribute('href')).toBe('/games');
      const order = Array.from(element(fixture).querySelectorAll('a')).map(anchor => anchor.getAttribute('data-testid'));
      expect(order.indexOf('nav-games')).toBe(order.indexOf('nav-sounds') + 1);
    });

    it('is highlighted on /games, and none of the others is', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/games');

      await fixture.whenStable();

      expect(link(fixture, 'nav-games')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-games')?.getAttribute('aria-current')).toBe('page');
      for (const other of ['nav-dashboard', 'nav-themes', 'nav-questions', 'nav-quizzes']) {
        expect(link(fixture, other)?.classList.contains('active')).toBe(false);
      }
    });

    it('is not highlighted on /games/new, a page of its own', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/games/new');

      await fixture.whenStable();

      expect(link(fixture, 'nav-games')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-games')?.hasAttribute('aria-current')).toBe(false);
    });

    it('is not highlighted on another page', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(link(fixture, 'nav-games')?.classList.contains('active')).toBe(false);
    });

    it('is never disabled: it stays a link, with no tooltip, while a game is in progress', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      const games = link(fixture, 'nav-games') as HTMLElement;
      expect(games.getAttribute('href')).toBe('/games');
      expect(games.classList.contains('locked')).toBe(false);
      expect(games.hasAttribute('aria-disabled')).toBe(false);
      expect(games.parentElement?.hasAttribute('title')).toBe(false);
      expect(getComputedStyle(games).pointerEvents).not.toBe('none');
    });
  });

  describe('the "Nouvelle partie" link', () => {
    it('shows "Nouvelle partie" after "Toutes les parties", which leads to /games/new', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(labelOf(fixture, 'nav-new-game')).toBe('Nouvelle partie');
      expect(link(fixture, 'nav-new-game')?.getAttribute('href')).toBe('/games/new');
      expect(link(fixture, 'nav-games')?.nextElementSibling).toBe(link(fixture, 'nav-new-game'));
    });

    it('is highlighted on /games/new, and "Toutes les parties" is not', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/games/new');

      await fixture.whenStable();

      expect(link(fixture, 'nav-new-game')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-new-game')?.getAttribute('aria-current')).toBe('page');
      expect(link(fixture, 'nav-games')?.classList.contains('active')).toBe(false);
    });

    it('is not highlighted on /games', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/games');

      await fixture.whenStable();

      expect(link(fixture, 'nav-new-game')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-new-game')?.hasAttribute('aria-current')).toBe(false);
    });
  });

  // US-ANG-012 CA-1, CA-2.
  describe('the "Ajouter un buzzer" link', () => {
    it('shows "Ajouter un buzzer", which leads to /buzzers/add', async () => {
      const fixture = render();

      await fixture.whenStable();

      expect(labelOf(fixture, 'nav-buzzer-add')).toBe('Ajouter un buzzer');
      expect(link(fixture, 'nav-buzzer-add')?.getAttribute('href')).toBe('/buzzers/add');
    });

    it('is highlighted on /buzzers/add only', async () => {
      const fixture = render();
      await fixture.whenStable();
      expect(link(fixture, 'nav-buzzer-add')?.classList.contains('active')).toBe(false);

      await TestBed.inject(Router).navigateByUrl('/buzzers/add');
      await fixture.whenStable();

      expect(link(fixture, 'nav-buzzer-add')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-buzzer-add')?.getAttribute('aria-current')).toBe('page');
    });

    it('stays open while a game is in progress: no lock, no tooltip', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      expect(link(fixture, 'nav-buzzer-add')?.getAttribute('href')).toBe('/buzzers/add');
      expect(link(fixture, 'nav-buzzer-add')?.classList.contains('locked')).toBe(false);
      expect(iconsIn(fixture, '[data-testid="nav-buzzer-add"]')).toEqual([{ name: 'bluetooth', size: 18 }]);
      expect(link(fixture, 'nav-buzzer-add')?.closest('[title]')).toBeNull();
    });
  });

  describe('the "Pilotage" link while a game is in progress', () => {
    const partiesOf = (fixture: ComponentFixture<Sidebar>) =>
      Array.from(element(fixture).querySelectorAll('.nav-section:nth-child(3) .nav-group a')).map(anchor => anchor.getAttribute('data-testid'));
    const gameAt = (gameStatus: GameStatus) => {
      status.set(gameStatus);
      piloting.set(true);
    };

    it('takes the place of "Nouvelle partie", after "Toutes les parties"', async () => {
      const fixture = render();
      gameAt('OPEN');

      await fixture.whenStable();

      expect(partiesOf(fixture)).toEqual(['nav-games', 'nav-pilot']);
      expect(link(fixture, 'nav-new-game')).toBeNull();
    });

    it('reads "Pilotage", with the gamepad icon and a "LIVE" badge', async () => {
      const fixture = render();
      gameAt('OPEN');

      await fixture.whenStable();

      expect(labelOf(fixture, 'nav-pilot')).toBe('Pilotage');
      expect(iconsIn(fixture, '[data-testid="nav-pilot"]')).toEqual([{ name: 'gamepad-2', size: 18 }]);
      const live = link(fixture, 'nav-pilot')?.querySelector('[data-testid="nav-pilot-live"]') as HTMLElement;
      expect(live.textContent?.trim()).toBe('LIVE');
      // jsdom ne résout pas `var()` : le fond `--accent-vivid` ne se lit qu'au navigateur.
      expect(getComputedStyle(live).color).toBe('rgb(255, 255, 255)');
    });

    it.each<[GameStatus, string]>([
      ['PENDING', '/pilot/lobby'],
      ['OPEN', '/pilot/play'],
      ['QUESTION_OPEN', '/pilot/play'],
    ])('leads to the game in progress: %s leads to %s', async (gameStatus, route) => {
      const fixture = render();
      gameAt(gameStatus);

      await fixture.whenStable();

      expect(link(fixture, 'nav-pilot')?.getAttribute('href')).toBe(route);
    });

    it.each(['/pilot/lobby', '/pilot/play'])('is highlighted on %s, and "Toutes les parties" is not', async (url) => {
      const fixture = render();
      gameAt('OPEN');
      await TestBed.inject(Router).navigateByUrl(url);

      await fixture.whenStable();

      expect(link(fixture, 'nav-pilot')?.classList.contains('active')).toBe(true);
      expect(link(fixture, 'nav-pilot')?.getAttribute('aria-current')).toBe('page');
      expect(link(fixture, 'nav-games')?.classList.contains('active')).toBe(false);
    });

    it('is not highlighted on another page', async () => {
      const fixture = render();
      gameAt('OPEN');
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(link(fixture, 'nav-pilot')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-pilot')?.hasAttribute('aria-current')).toBe(false);
    });

    it('gives its place back to "Nouvelle partie" in the "Déconnecté" state (CA-29)', async () => {
      const fixture = render();
      gameAt('OPEN');
      disconnected.set(true);

      await fixture.whenStable();

      expect(partiesOf(fixture)).toEqual(['nav-games', 'nav-new-game']);
    });

    it('gives its place back to "Nouvelle partie" as soon as no game is in progress', async () => {
      const fixture = render();
      gameAt('OPEN');
      await fixture.whenStable();

      piloting.set(false);
      await fixture.whenStable();

      expect(partiesOf(fixture)).toEqual(['nav-games', 'nav-new-game']);
    });
  });

  describe('highlights the link of the current route', () => {
    const isActive = (fixture: ComponentFixture<Sidebar>, testId: string) =>
      link(fixture, testId)?.classList.contains('active') &&
      link(fixture, testId)?.getAttribute('aria-current') === 'page';

    it('highlights "Tableau de bord" on /dashboard, and not "Thèmes"', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(isActive(fixture, 'nav-dashboard')).toBe(true);
      expect(link(fixture, 'nav-themes')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-themes')?.hasAttribute('aria-current')).toBe(false);
    });

    it('highlights "Thèmes" on /content/themes, and not "Tableau de bord"', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/content/themes');

      await fixture.whenStable();

      expect(isActive(fixture, 'nav-themes')).toBe(true);
      expect(link(fixture, 'nav-dashboard')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-dashboard')?.hasAttribute('aria-current')).toBe(false);
    });

    it('moves the highlight when the route changes', async () => {
      const fixture = render();
      const router = TestBed.inject(Router);
      await router.navigateByUrl('/dashboard');
      await fixture.whenStable();

      await router.navigateByUrl('/content/themes');
      await fixture.whenStable();

      expect(isActive(fixture, 'nav-themes')).toBe(true);
      expect(link(fixture, 'nav-dashboard')?.classList.contains('active')).toBe(false);
    });
  });

  describe('while a game is in progress', () => {
    const isDisabled = (fixture: ComponentFixture<Sidebar>, testId: string) => {
      const style = getComputedStyle(link(fixture, testId) as HTMLElement);
      return style.opacity === '0.4' && style.pointerEvents === 'none';
    };

    it('disables the "Thèmes" link visually and makes it unclickable', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      expect(isDisabled(fixture, 'nav-themes')).toBe(true);
    });

    it('explains why with the tooltip "Indisponible pendant une partie"', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      expect(tooltipOf(fixture, 'nav-themes')).toBe('Indisponible pendant une partie');
    });

    it('takes "Thèmes" out of reach of the keyboard too', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      const themes = link(fixture, 'nav-themes');
      expect(themes?.hasAttribute('href')).toBe(false);
      expect(themes?.getAttribute('aria-disabled')).toBe('true');
    });

    it('leaves "Tableau de bord" enabled, without tooltip', async () => {
      const fixture = render();
      piloting.set(true);

      await fixture.whenStable();

      expect(isDisabled(fixture, 'nav-dashboard')).toBe(false);
      expect(link(fixture, 'nav-dashboard')?.getAttribute('href')).toBe('/dashboard');
      expect(tooltipOf(fixture, 'nav-dashboard')).toBeUndefined();
    });

    it('enables "Thèmes" again as soon as no game is in progress', async () => {
      const fixture = render();
      piloting.set(true);
      await fixture.whenStable();

      piloting.set(false);
      await fixture.whenStable();

      expect(isDisabled(fixture, 'nav-themes')).toBe(false);
      expect(link(fixture, 'nav-themes')?.getAttribute('href')).toBe('/content/themes');
      expect(link(fixture, 'nav-themes')?.hasAttribute('aria-disabled')).toBe(false);
      expect(tooltipOf(fixture, 'nav-themes')).toBeUndefined();
    });
  });

  describe('highlights the link of the current route while a game is in progress', () => {
    const isHighlighted = (fixture: ComponentFixture<Sidebar>, testId: string) =>
      link(fixture, testId)?.classList.contains('active') === true &&
      link(fixture, testId)?.getAttribute('aria-current') === 'page';

    it('keeps the disabled "Thèmes" highlighted on /content/themes', async () => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/content/themes');

      await fixture.whenStable();

      const themes = link(fixture, 'nav-themes');
      expect(isHighlighted(fixture, 'nav-themes')).toBe(true);
      expect(themes?.classList.contains('locked')).toBe(true);
      expect(themes?.getAttribute('aria-disabled')).toBe('true');
      expect(themes?.hasAttribute('href')).toBe(false);
      expect(tooltipOf(fixture, 'nav-themes')).toBe('Indisponible pendant une partie');
    });

    it('does not highlight the disabled "Thèmes" on another route, and still highlights "Tableau de bord"', async () => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/dashboard');

      await fixture.whenStable();

      expect(link(fixture, 'nav-themes')?.classList.contains('active')).toBe(false);
      expect(link(fixture, 'nav-themes')?.hasAttribute('aria-current')).toBe(false);
      expect(isHighlighted(fixture, 'nav-dashboard')).toBe(true);
    });

    it('highlights "Thèmes" as soon as a game starts while /content/themes is open', async () => {
      const fixture = render();
      await TestBed.inject(Router).navigateByUrl('/content/themes');
      await fixture.whenStable();

      piloting.set(true);
      await fixture.whenStable();

      expect(isHighlighted(fixture, 'nav-themes')).toBe(true);
      expect(link(fixture, 'nav-themes')?.classList.contains('locked')).toBe(true);
    });

    it('keeps "Thèmes" highlighted when the game ends while /content/themes is open', async () => {
      const fixture = render();
      piloting.set(true);
      await TestBed.inject(Router).navigateByUrl('/content/themes');
      await fixture.whenStable();

      piloting.set(false);
      await fixture.whenStable();

      expect(isHighlighted(fixture, 'nav-themes')).toBe(true);
      expect(link(fixture, 'nav-themes')?.classList.contains('locked')).toBe(false);
    });

    it('highlights an enabled "Thèmes" on /content/themes while disconnected, even if a game is in progress', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);
      await TestBed.inject(Router).navigateByUrl('/content/themes');

      await fixture.whenStable();

      expect(isHighlighted(fixture, 'nav-themes')).toBe(true);
      expect(link(fixture, 'nav-themes')?.classList.contains('locked')).toBe(false);
      expect(link(fixture, 'nav-themes')?.getAttribute('href')).toBe('/content/themes');
    });
  });

  describe('while no game is in progress', () => {
    it('keeps "Thèmes" enabled, clickable by href, without tooltip', async () => {
      const fixture = render();

      await fixture.whenStable();

      const style = getComputedStyle(link(fixture, 'nav-themes') as HTMLElement);
      expect(style.opacity).not.toBe('0.4');
      expect(style.pointerEvents).not.toBe('none');
      expect(link(fixture, 'nav-themes')?.getAttribute('href')).toBe('/content/themes');
      expect(tooltipOf(fixture, 'nav-themes')).toBeUndefined();
    });
  });

  describe('while disconnected', () => {
    it('keeps "Thèmes" enabled even if a game is in progress', async () => {
      const fixture = render();
      piloting.set(true);
      disconnected.set(true);

      await fixture.whenStable();

      const style = getComputedStyle(link(fixture, 'nav-themes') as HTMLElement);
      expect(style.opacity).not.toBe('0.4');
      expect(style.pointerEvents).not.toBe('none');
      expect(link(fixture, 'nav-themes')?.getAttribute('href')).toBe('/content/themes');
      expect(link(fixture, 'nav-themes')?.hasAttribute('aria-disabled')).toBe(false);
      expect(tooltipOf(fixture, 'nav-themes')).toBeUndefined();
    });
  });
});
