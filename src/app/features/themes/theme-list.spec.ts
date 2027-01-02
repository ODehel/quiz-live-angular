import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { defer, Observable, of, Subject, throwError } from 'rxjs';
import { ThemeNameDialog } from './theme-name-dialog';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { ThemeList as ThemeListData, ThemeService } from '../../core/themes/theme.service';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { ThemeList } from './theme-list';

describe('ThemeList', () => {
  const themes = [
    { id: 'theme-1', name: 'Géographie', createdAt: '2026-10-14T12:00:00.000Z', lastUpdatedAt: null },
    { id: 'theme-2', name: 'Histoire', createdAt: '2026-10-15T12:00:00.000Z', lastUpdatedAt: '2026-11-05T12:00:00.000Z' },
    { id: 'theme-3', name: 'Cinéma', createdAt: '2026-09-02T12:00:00.000Z', lastUpdatedAt: null },
  ];

  const render = (answer: Observable<ThemeListData>) => {
    TestBed.configureTestingModule({
      providers: [{ provide: ThemeService, useValue: { list: () => answer } }],
    });
    stubIconIn(ThemeList);
    stubIconIn(LoadError);
    stubIconIn(ThemeNameDialog);
    return TestBed.createComponent(ThemeList);
  };

  const element = (fixture: ComponentFixture<ThemeList>) => fixture.nativeElement as HTMLElement;
  const textOf = (fixture: ComponentFixture<ThemeList>, testId: string) =>
    element(fixture).querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();
  const cards = (fixture: ComponentFixture<ThemeList>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="theme-card"]'));

  it('is titled "Thèmes"', async () => {
    const fixture = render(of({ themes, total: 3 }));

    await fixture.whenStable();

    expect(textOf(fixture, 'themes-title')).toBe('Thèmes');
  });

  it('shows one card per theme', async () => {
    const fixture = render(of({ themes, total: 3 }));

    await fixture.whenStable();

    expect(cards(fixture)).toHaveLength(3);
  });

  it('shows the name of each theme on its card', async () => {
    const fixture = render(of({ themes, total: 3 }));

    await fixture.whenStable();

    const names = cards(fixture)
      .map(card => card.querySelector('[data-testid="theme-name"]')?.textContent?.trim());
    expect(names).toEqual(['Géographie', 'Histoire', 'Cinéma']);
  });

  it('draws the same generic icon on every card', async () => {
    const fixture = render(of({ themes, total: 3 }));

    await fixture.whenStable();

    const icons = fixture.debugElement.queryAll(By.css('[data-testid="theme-card"] .theme-icon-wrap app-icon'));
    expect(icons.map(icon => icon.componentInstance.name())).toEqual(['folder-tree', 'folder-tree', 'folder-tree']);
  });

  it('shows when each theme was created, as day/month/year', async () => {
    const fixture = render(of({ themes, total: 3 }));

    await fixture.whenStable();

    const dates = cards(fixture)
      .map(card => card.querySelector('[data-testid="theme-created"]')?.textContent?.trim());
    expect(dates).toEqual(['Créé le 14/10/2026', 'Créé le 15/10/2026', 'Créé le 02/09/2026']);
  });

  it('shows when a theme was last renamed, only if it ever was', async () => {
    const fixture = render(of({ themes, total: 3 }));

    await fixture.whenStable();

    const dates = cards(fixture)
      .map(card => card.querySelector('[data-testid="theme-updated"]')?.textContent?.trim());
    expect(dates).toEqual([undefined, 'Modifié le 05/11/2026', undefined]);
  });

  it('shows the total counted by the hub in the header', async () => {
    const fixture = render(of({ themes, total: 12 }));

    await fixture.whenStable();

    expect(textOf(fixture, 'theme-total')).toBe('12 au total');
  });

  it('shows no total before the hub has answered', async () => {
    const fixture = render(new Subject<ThemeListData>());

    await fixture.whenStable();

    expect(textOf(fixture, 'theme-total')).toBeUndefined();
  });

  describe('when there is nothing to invite to', () => {
    const invitation = (fixture: ComponentFixture<ThemeList>) =>
      element(fixture).querySelector('[data-testid="empty-state-message"], [data-testid="empty-state-new-theme"]');

    it('does not invite to create a first theme when themes exist', async () => {
      const fixture = render(of({ themes, total: 3 }));

      await fixture.whenStable();

      expect(invitation(fixture)).toBeNull();
    });

    it('does not invite to create a first theme when there is a single theme', async () => {
      const fixture = render(of({ themes: themes.slice(0, 1), total: 1 }));

      await fixture.whenStable();

      expect(invitation(fixture)).toBeNull();
    });

    it('does not claim there is no theme before the hub has answered', async () => {
      const fixture = render(new Subject<ThemeListData>());

      await fixture.whenStable();

      expect(invitation(fixture)).toBeNull();
    });

    it('does not claim there is no theme when the list fails to load', async () => {
      const fixture = render(throwError(() => new Error('hub unreachable')));

      await fixture.whenStable();

      expect(invitation(fixture)).toBeNull();
    });
  });

  describe('when the list cannot be loaded', () => {
    const failing = () => render(throwError(() => new Error('hub unreachable')));

    it('says so, announced as an alert', async () => {
      const fixture = failing();

      await fixture.whenStable();

      const error = element(fixture).querySelector('[data-testid="themes-error"]');
      expect(error?.querySelector('[role="alert"]')?.textContent?.trim()).toBe('Impossible de charger les thèmes.');
    });

    it('shows no card, no total and no invitation, the title and the header button stay', async () => {
      const fixture = failing();

      await fixture.whenStable();

      expect(cards(fixture)).toHaveLength(0);
      expect(element(fixture).querySelector('[data-testid="empty-state"]')).toBeNull();
      expect(textOf(fixture, 'theme-total')).toBeUndefined();
      expect(textOf(fixture, 'themes-title')).toBe('Thèmes');
      expect(textOf(fixture, 'new-theme')).toBe('Nouveau thème');
    });

    it('asks again on "Réessayer", says it is trying, then shows the list (CA-21)', async () => {
      const secondAnswer = new Subject<ThemeListData>();
      let tries = 0;
      const fixture = render(defer(() => (++tries === 1 ? throwError(() => new Error('hub unreachable')) : secondAnswer)));
      const retry = () => element(fixture).querySelector<HTMLButtonElement>('[data-testid="load-retry"]');
      await fixture.whenStable();
      expect(retry()?.textContent?.trim()).toBe('Réessayer');

      retry()?.click();
      await fixture.whenStable();

      expect(tries).toBe(2);
      expect(retry()?.textContent?.trim()).toBe('Nouvel essai…');

      secondAnswer.next({ themes, total: 3 });
      await fixture.whenStable();

      expect(cards(fixture)).toHaveLength(3);
      expect(element(fixture).querySelector('[data-testid="themes-error"]')).toBeNull();
    });

    it('offers "Réessayer" again when the new try fails too', async () => {
      const fixture = failing();
      const retry = () => element(fixture).querySelector<HTMLButtonElement>('[data-testid="load-retry"]');
      await fixture.whenStable();

      retry()?.click();
      await fixture.whenStable();

      expect(retry()?.textContent?.trim()).toBe('Réessayer');
    });

    it.each([
      ['the list', of({ themes, total: 3 })],
      ['an empty list', of({ themes: [], total: 0 })],
      ['a list not yet answered', new Subject<ThemeListData>()],
    ])('shows no message for %s', async (_case, answer) => {
      const fixture = render(answer);

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="themes-error"]')).toBeNull();
    });
  });

  describe('when the hub has no theme', () => {
    afterEach(() => TestBed.inject(Dialog).closeAll());

    it('offers a "Nouveau thème" button next to the invitation that opens the dialog', async () => {
      const fixture = render(of({ themes: [], total: 0 }));
      await fixture.whenStable();
      const button = element(fixture).querySelector<HTMLButtonElement>('[data-testid="empty-state-new-theme"]');

      button?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(button?.textContent?.trim()).toBe('Nouveau thème');
      expect(document.querySelector('.cdk-dialog-container [data-testid="title"]')?.textContent?.trim()).toBe('Nouveau thème');
    });

    it('invites to create a first theme', async () => {
      const fixture = render(of({ themes: [], total: 0 }));

      await fixture.whenStable();

      expect(textOf(fixture, 'empty-state-message')).toBe('Aucun thème — créez votre premier thème');
    });

    it('draws the themes icon above the invitation', async () => {
      const fixture = render(of({ themes: [], total: 0 }));

      await fixture.whenStable();

      const icons = fixture.debugElement.queryAll(By.css('[data-testid="empty-state"] app-icon'));
      expect(icons.map(icon => icon.componentInstance.name())).toEqual(['folder-tree', 'plus']);
    });

    it('shows no empty grid of cards', async () => {
      const fixture = render(of({ themes: [], total: 0 }));

      await fixture.whenStable();

      expect(element(fixture).querySelector('.cards-grid')).toBeNull();
    });

    it('does not count them in the header, the invitation says it all', async () => {
      const fixture = render(of({ themes: [], total: 0 }));

      await fixture.whenStable();

      expect(textOf(fixture, 'theme-total')).toBeUndefined();
    });
  });

  describe('new theme dialog', () => {
    const openDialog = () => document.querySelector('.cdk-dialog-container');
    const clickNewTheme = async (fixture: ComponentFixture<ThemeList>) => {
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-theme"]')?.click();
      fixture.detectChanges();
      await fixture.whenStable();
    };

    afterEach(() => {
      TestBed.inject(Dialog).closeAll();
      vi.restoreAllMocks();
    });

    it('offers a "Nouveau thème" button in the header', async () => {
      const fixture = render(of({ themes, total: 3 }));

      await fixture.whenStable();

      expect(textOf(fixture, 'new-theme')).toBe('Nouveau thème');
    });

    it('sets the label of the header button in an element of its own, beside the icon', async () => {
      const fixture = render(of({ themes, total: 3 }));

      await fixture.whenStable();

      const label = element(fixture).querySelector('[data-testid="new-theme"] > .btn-label');
      expect(label?.textContent?.trim()).toBe('Nouveau thème');
      expect(label?.querySelector('app-icon')).toBeNull();
    });

    it('opens no dialog until the button is clicked', async () => {
      const fixture = render(of({ themes, total: 3 }));

      await fixture.whenStable();

      expect(openDialog()).toBeNull();
    });

    it('opens a dialog titled "Nouveau thème" when the button is clicked', async () => {
      const fixture = render(of({ themes, total: 3 }));
      await fixture.whenStable();

      await clickNewTheme(fixture);

      expect(openDialog()?.querySelector('[data-testid="title"]')?.textContent?.trim()).toBe('Nouveau thème');
    });

    it('names the dialog by its title', async () => {
      const fixture = render(of({ themes, total: 3 }));
      await fixture.whenStable();

      await clickNewTheme(fixture);

      const dialog = document.querySelector('[role="dialog"]');
      const titleId = dialog?.getAttribute('aria-labelledby');
      const title = titleId ? document.getElementById(titleId) : null;
      expect(title?.textContent?.trim()).toBe('Nouveau thème');
      expect(title).toBe(dialog?.querySelector('[data-testid="title"]'));
    });

    it('puts the focus on the name field when the dialog opens', async () => {
      // jsdom has no layout: without a geometry, CDK treats every element as hidden and cannot focus any.
      vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
      const fixture = render(of({ themes, total: 3 }));
      await fixture.whenStable();

      await clickNewTheme(fixture);

      expect(document.activeElement).toBe(openDialog()?.querySelector('[data-testid="name-field"]'));
    });

    it('closes the dialog when Escape is pressed', async () => {
      const fixture = render(of({ themes, total: 3 }));
      await fixture.whenStable();
      await clickNewTheme(fixture);

      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      await fixture.whenStable();

      expect(openDialog()).toBeNull();
    });

    it('closes the dialog from its cancel button', async () => {
      const fixture = render(of({ themes, total: 3 }));
      await fixture.whenStable();
      await clickNewTheme(fixture);

      openDialog()?.querySelector<HTMLButtonElement>('[data-testid="cancel"]')?.click();
      await fixture.whenStable();

      expect(openDialog()).toBeNull();
    });

    it('asks for the name of the theme and nothing else', async () => {
      const fixture = render(of({ themes, total: 3 }));
      await fixture.whenStable();

      await clickNewTheme(fixture);

      const fields = Array.from(openDialog()?.querySelectorAll<HTMLInputElement>('input, textarea, select') ?? []);
      expect(fields.map(field => field.labels?.[0]?.textContent?.trim())).toEqual(['Nom du thème']);
    });
  });

  describe('creating a theme (US-ANG-009 CA-7)', () => {
    const created = { id: 'theme-4', name: 'Gastronomie', createdAt: '2026-12-18T09:00:00.000Z', lastUpdatedAt: null };
    const reloaded = { themes: [created, ...themes], total: 4 };
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));
    const openDialog = () => document.querySelector('.cdk-dialog-container');

    const renderWith = (first: Observable<ThemeListData>, create: () => Promise<unknown>) => {
      const list = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(of(reloaded));
      TestBed.configureTestingModule({
        providers: [{ provide: ThemeService, useValue: { list, create: vi.fn(create) } }],
      });
      stubIconIn(ThemeList);
      stubIconIn(LoadError);
      stubIconIn(ThemeNameDialog);
      return { fixture: TestBed.createComponent(ThemeList), list };
    };

    // The user opens the dialog, types a name and submits the form.
    const createFrom = async (fixture: ComponentFixture<ThemeList>, name = 'Gastronomie') => {
      await fixture.whenStable();
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-theme"]')?.click();
      fixture.detectChanges();
      await fixture.whenStable();
      const input = openDialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
      input.value = name;
      input.dispatchEvent(new Event('input'));
      openDialog()?.querySelector<HTMLButtonElement>('[data-testid="submit"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    afterEach(() => TestBed.inject(Dialog).closeAll());

    it('closes the dialog, says "Thème créé" in a toast of 4 seconds and shows the list read again', async () => {
      const { fixture, list } = renderWith(of({ themes, total: 3 }), () => Promise.resolve(created));

      await createFrom(fixture);

      expect(openDialog()).toBeNull();
      expect(toasts()).toEqual([{ message: 'Thème créé', type: 'success', duration: 4000 }]);
      expect(list).toHaveBeenCalledTimes(2);
      expect(textOf(fixture, 'theme-total')).toBe('4 au total');
      expect(cards(fixture)).toHaveLength(4);
    });

    it('shows the list read again when the first reading had failed', async () => {
      const { fixture } = renderWith(throwError(() => new Error('hub unreachable')), () => Promise.resolve(created));

      await createFrom(fixture);

      expect(element(fixture).querySelector('[data-testid="themes-error"]')).toBeNull();
      expect(cards(fixture)).toHaveLength(4);
    });

    it('shows the last list asked for when two creations make the readings overlap, whatever the order of the answers', async () => {
      const afterFirst = new Subject<ThemeListData>();
      const afterSecond = new Subject<ThemeListData>();
      const list = vi.fn()
        .mockReturnValueOnce(of({ themes, total: 3 }))
        .mockReturnValueOnce(afterFirst)
        .mockReturnValueOnce(afterSecond);
      TestBed.configureTestingModule({
        providers: [{ provide: ThemeService, useValue: { list, create: vi.fn(() => Promise.resolve(created)) } }],
      });
      stubIconIn(ThemeList);
      stubIconIn(LoadError);
      stubIconIn(ThemeNameDialog);
      const fixture = TestBed.createComponent(ThemeList);

      await createFrom(fixture, 'Gastronomie');
      await createFrom(fixture, 'Sciences');
      afterSecond.next({ themes: [created, ...themes], total: 4 });
      afterFirst.next({ themes, total: 3 });
      fixture.detectChanges();

      expect(list).toHaveBeenCalledTimes(3);
      expect(textOf(fixture, 'theme-total')).toBe('4 au total');
      expect(cards(fixture)).toHaveLength(4);
    });

    it('reads nothing again and says nothing when the dialog is given up', async () => {
      const { fixture, list } = renderWith(of({ themes, total: 3 }), () => Promise.resolve(created));
      await fixture.whenStable();
      element(fixture).querySelector<HTMLButtonElement>('[data-testid="new-theme"]')?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      openDialog()?.querySelector<HTMLButtonElement>('[data-testid="cancel"]')?.click();
      await fixture.whenStable();

      expect(toasts()).toEqual([]);
      expect(list).toHaveBeenCalledOnce();
    });

    it('keeps the dialog open, reads nothing again and says nothing when the hub refuses', async () => {
      const { fixture, list } = renderWith(of({ themes, total: 3 }), () => Promise.reject(new Error('refused')));

      await createFrom(fixture);

      expect(openDialog()).not.toBeNull();
      expect(toasts()).toEqual([]);
      expect(list).toHaveBeenCalledOnce();
    });
  });

  describe('renaming a theme', () => {
    const renamed = { id: 'theme-2', name: 'Histoire de France', createdAt: '2026-10-15T12:00:00.000Z', lastUpdatedAt: '2026-12-18T10:00:00.000Z' };
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));
    const openDialog = () => document.querySelector('.cdk-dialog-container');
    const dialogText = (testId: string) => openDialog()?.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

    const renderWith = (rename: () => Promise<unknown>) => {
      const list = vi.fn().mockReturnValue(of({ themes, total: 3 }));
      const renameSpy = vi.fn(rename);
      TestBed.configureTestingModule({
        providers: [{ provide: ThemeService, useValue: { list, rename: renameSpy } }],
      });
      stubIconIn(ThemeList);
      stubIconIn(LoadError);
      stubIconIn(ThemeNameDialog);
      return { fixture: TestBed.createComponent(ThemeList), list, rename: renameSpy };
    };

    const pencils = (fixture: ComponentFixture<ThemeList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="rename-theme"]'));

    // The user clicks the pencil of a card (the second, « Histoire », by default).
    const openRename = async (fixture: ComponentFixture<ThemeList>, index = 1) => {
      await fixture.whenStable();
      pencils(fixture)[index].click();
      fixture.detectChanges();
      await fixture.whenStable();
    };

    const typeAndSubmit = async (fixture: ComponentFixture<ThemeList>, name: string) => {
      const input = openDialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
      input.value = name;
      input.dispatchEvent(new Event('input'));
      openDialog()?.querySelector<HTMLButtonElement>('[data-testid="submit"]')?.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    afterEach(() => {
      TestBed.inject(Dialog).closeAll();
      vi.restoreAllMocks();
    });

    describe('the pencil of a card (US-ANG-009 CA-11)', () => {
      it('offers one pencil button per card, named after its theme', async () => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));

        await fixture.whenStable();

        expect(pencils(fixture).map(button => button.getAttribute('aria-label')))
          .toEqual(['Renommer le thème Géographie', 'Renommer le thème Histoire', 'Renommer le thème Cinéma']);
        expect(pencils(fixture).map(button => [button.title, button.type])).toEqual(Array(3).fill(['Renommer', 'button']));
      });

      it('draws the pencil icon at 14px inside each button', async () => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));

        await fixture.whenStable();

        const icons = fixture.debugElement.queryAll(By.css('[data-testid="rename-theme"] app-icon'));
        expect(icons.map(icon => [icon.componentInstance.name(), icon.componentInstance.size()])).toEqual(Array(3).fill(['pencil', 14]));
      });

      it('opens the dialog "Renommer le thème" on the theme of the card, its name in the field', async () => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));

        await openRename(fixture);

        expect([dialogText('title'), dialogText('submit')]).toEqual(['Renommer le thème', 'Enregistrer']);
        expect(openDialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]')?.value).toBe('Histoire');
      });

      it('names the dialog by its title, whatever the text of the title (CA-20)', async () => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));

        await openRename(fixture);

        const dialog = document.querySelector('[role="dialog"]');
        const title = document.getElementById(dialog?.getAttribute('aria-labelledby') ?? '');
        expect(title?.textContent?.trim()).toBe('Renommer le thème');
        expect(title).toBe(dialog?.querySelector('[data-testid="title"]'));
      });

      it('puts the focus on the field filled with the original name', async () => {
        // jsdom has no layout: without a geometry, CDK treats every element as hidden and cannot focus any.
        vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
        const { fixture } = renderWith(() => Promise.resolve(renamed));

        await openRename(fixture);

        expect(document.activeElement).toBe(openDialog()?.querySelector('[data-testid="name-field"]'));
      });
    });

    describe('saving another name (US-ANG-009 CA-14)', () => {
      it('shows the renamed theme in place of its card, without reading the list again, and keeps the total', async () => {
        const { fixture, list } = renderWith(() => Promise.resolve(renamed));
        await openRename(fixture);

        await typeAndSubmit(fixture, 'Histoire de France');

        const names = cards(fixture).map(card => card.querySelector('[data-testid="theme-name"]')?.textContent?.trim());
        expect(names).toEqual(['Géographie', 'Histoire de France', 'Cinéma']);
        expect(list).toHaveBeenCalledOnce();
        expect(textOf(fixture, 'theme-total')).toBe('3 au total');
      });

      it('shows when the theme was modified on its card', async () => {
        const { fixture } = renderWith(() => Promise.resolve({ ...renamed, id: 'theme-1', name: 'Géographie du monde' }));
        await openRename(fixture, 0);

        await typeAndSubmit(fixture, 'Géographie du monde');

        const dates = cards(fixture).map(card => card.querySelector('[data-testid="theme-updated"]')?.textContent?.trim());
        expect(dates).toEqual(['Modifié le 18/12/2026', 'Modifié le 05/11/2026', undefined]);
      });

      it('sends the id of the theme of the card and the typed name', async () => {
        const { fixture, rename } = renderWith(() => Promise.resolve(renamed));
        await openRename(fixture);

        await typeAndSubmit(fixture, 'Histoire de France');

        expect(rename).toHaveBeenCalledExactlyOnceWith('theme-2', 'Histoire de France');
      });

      it('closes the dialog and says "Thème renommé" in a toast of 4 seconds', async () => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));
        await openRename(fixture);

        await typeAndSubmit(fixture, 'Histoire de France');

        expect(openDialog()).toBeNull();
        expect(toasts()).toEqual([{ message: 'Thème renommé', type: 'success', duration: 4000 }]);
      });

      it('renames the card of the theme the hub answered for, whichever card was clicked', async () => {
        const { fixture } = renderWith(() => Promise.resolve({ ...renamed, id: 'theme-3', name: 'Cinéma français' }));
        await openRename(fixture, 2);

        await typeAndSubmit(fixture, 'Cinéma français');

        const names = cards(fixture).map(card => card.querySelector('[data-testid="theme-name"]')?.textContent?.trim());
        expect(names).toEqual(['Géographie', 'Histoire', 'Cinéma français']);
      });
    });

    describe('saving the same name (US-ANG-009 CA-13)', () => {
      it.each([['as it is', 'Histoire'], ['in another case', 'HISTOIRE'], ['with blanks around', '  Histoire ']])(
        'sends nothing, says nothing and closes the dialog when the name is kept %s', async (_label, typed) => {
          const { fixture, rename, list } = renderWith(() => Promise.resolve(renamed));
          await openRename(fixture);

          await typeAndSubmit(fixture, typed);

          expect(rename).not.toHaveBeenCalled();
          expect(list).toHaveBeenCalledOnce();
          expect(toasts()).toEqual([]);
          expect(openDialog()).toBeNull();
          expect(cards(fixture).map(card => card.querySelector('[data-testid="theme-name"]')?.textContent?.trim()))
            .toEqual(['Géographie', 'Histoire', 'Cinéma']);
        });
    });

    describe('when the hub refuses (US-ANG-009 CA-15)', () => {
      it('keeps the dialog open on its message, the card as it was, and says nothing in a toast', async () => {
        const conflict = new HttpErrorResponse({ status: 409, error: { status: 409, error: 'THEME_ALREADY_EXISTS', message: '…' } });
        const { fixture } = renderWith(() => Promise.reject(conflict));
        await openRename(fixture);

        await typeAndSubmit(fixture, 'Cinéma');

        expect(openDialog()?.querySelector('[data-testid="name-error"]')?.textContent?.trim()).toBe('Un thème porte déjà ce nom');
        expect(toasts()).toEqual([]);
        expect(cards(fixture).map(card => card.querySelector('[data-testid="theme-name"]')?.textContent?.trim()))
          .toEqual(['Géographie', 'Histoire', 'Cinéma']);
      });
    });

    describe('giving up (US-ANG-009 CA-16)', () => {
      it('closes on Escape without any call, the original name stays on the card and nothing is said', async () => {
        const { fixture, rename, list } = renderWith(() => Promise.resolve(renamed));
        await openRename(fixture);
        const input = openDialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
        input.value = 'Histoire de France';
        input.dispatchEvent(new Event('input'));

        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
        await fixture.whenStable();
        fixture.detectChanges();

        expect(openDialog()).toBeNull();
        expect(rename).not.toHaveBeenCalled();
        expect(list).toHaveBeenCalledOnce();
        expect(toasts()).toEqual([]);
        expect(cards(fixture)[1].querySelector('[data-testid="theme-name"]')?.textContent?.trim()).toBe('Histoire');
      });

      it('opens on the original name again after a typed name was given up', async () => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));
        await openRename(fixture);
        const input = openDialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]') as HTMLInputElement;
        input.value = 'Histoire de France';
        input.dispatchEvent(new Event('input'));
        openDialog()?.querySelector<HTMLButtonElement>('[data-testid="cancel"]')?.click();
        await fixture.whenStable();

        pencils(fixture)[1].click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(openDialog()?.querySelector<HTMLInputElement>('[data-testid="name-field"]')?.value).toBe('Histoire');
      });
    });

    // jsdom ne dessine rien : les règles de la feuille sont lues, le rendu (position, survol, focus) est vu au navigateur (PR).
    describe('the style of the pencil (mockup .theme-card-action)', () => {
      const styleOf = async (testId: string) => {
        const { fixture } = renderWith(() => Promise.resolve(renamed));
        await fixture.whenStable();
        return getComputedStyle(element(fixture).querySelector(testId) as HTMLElement);
      };
      const rules = () => Array.from(document.styleSheets)
        .flatMap(sheet => Array.from(sheet.cssRules))
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule);

      it('sits at the right end of the card, centred by the card, hidden until the card is hovered or holds the focus', async () => {
        const style = await styleOf('.theme-card-actions');

        // jsdom ramène `opacity 0.15s ease` à `opacity 0.15s` (`ease` est la valeur par défaut).
        expect([style.marginLeft, style.opacity, style.transition]).toEqual(['auto', '0', 'opacity 0.15s']);
      });

      it('shows the pencil when the card is hovered and when the button has the focus', async () => {
        await styleOf('.theme-card-actions');

        const shown = rules().filter(rule => rule.style.opacity === '1').map(rule => rule.selectorText);
        // Le sélecteur est lu avec l'attribut d'encapsulation d'Angular (`.theme-card[_ngcontent-…]:hover`).
        expect(shown.some(selector => /\.theme-card\[[^\]]+\]:hover \.theme-card-actions/.test(selector))).toBe(true);
        expect(shown.some(selector => /\.theme-card\[[^\]]+\]:focus-within \.theme-card-actions/.test(selector))).toBe(true);
      });

      it('is a 28px square button of 6px radius, the icon centred, as the mockup draws it', async () => {
        const style = await styleOf('[data-testid="rename-theme"]');

        expect([style.width, style.height, style.borderRadius, style.display, style.alignItems, style.justifyContent, style.cursor])
          .toEqual(['28px', '28px', '6px', 'flex', 'center', 'center', 'pointer']);
      });

      it('has the hover of the mockup: soft background, primary text, default border', async () => {
        await styleOf('[data-testid="rename-theme"]');

        const hover = rules().find(rule => /\.theme-card-action\[[^\]]+\]:hover$/.test(rule.selectorText));
        expect(['background', 'color', 'border-color'].map(property => hover?.style.getPropertyValue(property)))
          .toEqual(['var(--bg-surface-2)', 'var(--text-primary)', 'var(--border-default)']);
      });
    });
  });
  describe('deleting a theme (US-ANG-009 CA-17 to CA-19)', () => {
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));

    const renderWith = (answer: boolean, remove: () => Promise<void> = () => Promise.resolve()) => {
      const list = vi.fn().mockReturnValue(of({ themes, total: 3 }));
      const deleteSpy = vi.fn(remove);
      const ask = vi.fn<ConfirmationService['ask']>(() => Promise.resolve(answer));
      TestBed.configureTestingModule({
        providers: [
          { provide: ThemeService, useValue: { list, delete: deleteSpy } },
          { provide: ConfirmationService, useValue: { ask } },
        ],
      });
      stubIconIn(ThemeList);
      stubIconIn(LoadError);
      return { fixture: TestBed.createComponent(ThemeList), list, deleteSpy, ask };
    };

    const trashes = (fixture: ComponentFixture<ThemeList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="delete-theme"]'));

    // The user clicks the trash of a card (the second, « Histoire », by default).
    const clickTrash = async (fixture: ComponentFixture<ThemeList>, index = 1) => {
      await fixture.whenStable();
      trashes(fixture)[index].click();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    const names = (fixture: ComponentFixture<ThemeList>) =>
      cards(fixture).map(card => card.querySelector('[data-testid="theme-name"]')?.textContent?.trim());

    it('offers one trash button per card, named after its theme, with a trash icon', async () => {
      const { fixture } = renderWith(true);

      await fixture.whenStable();

      expect(trashes(fixture).map(button => button.getAttribute('aria-label')))
        .toEqual(['Supprimer le thème Géographie', 'Supprimer le thème Histoire', 'Supprimer le thème Cinéma']);
      expect(trashes(fixture)[0].querySelector('app-icon')?.getAttribute('name')).toBe('trash-2');
    });

    it('asks a destructive confirmation that names the theme, before any call (CA-17)', async () => {
      const { fixture, ask, deleteSpy } = renderWith(false);

      await clickTrash(fixture);

      expect(ask).toHaveBeenCalledExactlyOnceWith({
        title: 'Supprimer le thème ?',
        message: 'Le thème « Histoire » sera supprimé.',
        confirmLabel: 'Supprimer',
        cancelLabel: 'Annuler',
        variant: 'destructive',
      });
      expect(deleteSpy).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
      expect(names(fixture)).toEqual(['Géographie', 'Histoire', 'Cinéma']);
    });

    describe('once the confirmation is accepted (CA-18)', () => {
      it('deletes the theme of the clicked card', async () => {
        const { fixture, deleteSpy } = renderWith(true);

        await clickTrash(fixture);

        expect(deleteSpy).toHaveBeenCalledExactlyOnceWith('theme-2');
      });

      it('removes its card and lowers the total, without reading the list again, with a toast of 4 seconds', async () => {
        const { fixture, list } = renderWith(true);

        await clickTrash(fixture);

        expect(names(fixture)).toEqual(['Géographie', 'Cinéma']);
        expect(textOf(fixture, 'theme-total')).toBe('2 au total');
        expect(list).toHaveBeenCalledTimes(1);
        expect(toasts()).toEqual([{ message: 'Thème supprimé', type: 'success', duration: 4000 }]);
      });

      it('invites to create a first theme when the last one is gone', async () => {
        const list = vi.fn().mockReturnValue(of({ themes: themes.slice(0, 1), total: 1 }));
        TestBed.configureTestingModule({
          providers: [
            { provide: ThemeService, useValue: { list, delete: () => Promise.resolve() } },
            { provide: ConfirmationService, useValue: { ask: () => Promise.resolve(true) } },
          ],
        });
        stubIconIn(ThemeList);
        stubIconIn(LoadError);
        const fixture = TestBed.createComponent(ThemeList);

        await clickTrash(fixture, 0);

        expect(textOf(fixture, 'empty-state-message')).toBe('Aucun thème — créez votre premier thème');
      });
    });

    describe('when the hub refuses (CA-19)', () => {
      const refuse = (status: number, error: string) => () =>
        Promise.reject(new HttpErrorResponse({ status, error: { status, error } }));

      it('says the theme still holds questions, and keeps the card', async () => {
        const { fixture } = renderWith(true, refuse(409, 'THEME_HAS_QUESTIONS'));

        await clickTrash(fixture);

        expect(toasts().map(({ message, type }) => ({ message, type })))
          .toEqual([{ message: 'Ce thème contient des questions — supprimez ou réaffectez-les d\'abord', type: 'error' }]);
        expect(names(fixture)).toEqual(['Géographie', 'Histoire', 'Cinéma']);
        expect(textOf(fixture, 'theme-total')).toBe('3 au total');
      });

      it('says the deletion failed for any other refusal, and keeps the card (choice reported by default)', async () => {
        const { fixture } = renderWith(true, refuse(500, 'INTERNAL'));

        await clickTrash(fixture);

        expect(toasts().map(({ message, type }) => ({ message, type })))
          .toEqual([{ message: 'Erreur lors de la suppression', type: 'error' }]);
        expect(names(fixture)).toEqual(['Géographie', 'Histoire', 'Cinéma']);
      });
    });
  });
});
