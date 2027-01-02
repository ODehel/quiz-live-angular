import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { PagedResponse } from '../../core/quizzes/quiz.service';
import { Sound, SoundService } from '../../core/sounds/sound.service';
import { SoundList } from './sound-list';
import { SoundUploadDialog } from './sound-upload-dialog';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';

describe('SoundList', () => {
  const generique: Sound = {
    id: 'sound-1', name: 'Générique', filename: 'generique.wav', url: '/uploads/sounds/sound-1.wav', created_at: '2026-12-01T10:00:00.000Z',
  };

  const pageOf = (
    sounds: Sound[],
    total = sounds.length,
    { page = 1, totalPages = 1 } = {},
  ): PagedResponse<Sound> => ({ data: sounds, page, limit: 20, total, total_pages: totalPages });

  const suspense: Sound = {
    id: 'sound-2', name: 'Tic-tac final', filename: 'tic-tac.wav', url: '/uploads/sounds/sound-2.wav', created_at: '2026-12-02T10:00:00.000Z',
  };

  let getAll: ReturnType<typeof vi.fn>;
  let upload: ReturnType<typeof vi.fn>;
  let deleteSound: ReturnType<typeof vi.fn>;
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;

  const render = (answer: Observable<PagedResponse<Sound>> | ((page: number) => Observable<PagedResponse<Sound>>)) => {
    getAll = vi.fn(typeof answer === 'function' ? ({ page }: { page: number }) => answer(page) : () => answer);
    upload = vi.fn();
    deleteSound = vi.fn();
    ask = vi.fn<ConfirmationService['ask']>(() => new Promise<boolean>(() => undefined));
    TestBed.configureTestingModule({
      providers: [
        { provide: SoundService, useValue: { getAll, upload, delete: deleteSound } },
        { provide: ConfirmationService, useValue: { ask } },
      ],
    });
    stubIconIn(SoundUploadDialog);
    stubIconIn(SoundList);
    stubIconIn(LoadError);
    return TestBed.createComponent(SoundList);
  };

  const element = (fixture: ComponentFixture<SoundList>) => fixture.nativeElement as HTMLElement;
  const rows = (fixture: ComponentFixture<SoundList>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="sound-row"]'));
  const textIn = (row: Element, testId: string) =>
    row.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  describe('loading (US-ANG-005 CA-1)', () => {
    it('asks the hub for the first page of 20 jingles, once', async () => {
      const fixture = render(of(pageOf([generique])));

      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledExactlyOnceWith({ page: 1, limit: 20 });
    });
  });

  describe('rows (US-ANG-005 CA-2)', () => {
    it('shows one row per jingle, with its name, in the order of the hub (newest first)', async () => {
      const fixture = render(of(pageOf([suspense, generique])));

      await fixture.whenStable();

      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Tic-tac final', 'Générique']);
    });

    // Le jour est celui du navigateur : la date du hub est donnée en heure locale.
    it('shows the upload date of each jingle as "Ajouté le dd/mm/yyyy"', async () => {
      const at = (month: number, day: number) => new Date(2026, month, day, 10).toISOString();
      const fixture = render(of(pageOf([{ ...suspense, created_at: at(11, 2) }, { ...generique, created_at: at(10, 30) }])));

      await fixture.whenStable();

      expect(rows(fixture).map(row => textIn(row, 'sound-created'))).toEqual(['Ajouté le 02/12/2026', 'Ajouté le 30/11/2026']);
    });
  });

  describe('empty state (US-ANG-005 CA-3)', () => {
    it('invites to upload a first jingle, without any row nor grid, when the hub has none', async () => {
      const fixture = render(of(pageOf([], 0, { totalPages: 0 })));

      await fixture.whenStable();

      expect(textIn(element(fixture), 'sounds-empty')).toBe('Aucun jingle — uploadez votre premier jingle');
      expect(rows(fixture)).toHaveLength(0);
      expect(element(fixture).querySelector('[data-testid="sounds-grid"]')).toBeNull();
    });

    it('is not said before the hub has answered', async () => {
      const fixture = render(new Subject<PagedResponse<Sound>>());

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="sounds-empty"]')).toBeNull();
    });

    it('is not said when the hub has jingles', async () => {
      const fixture = render(of(pageOf([generique])));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="sounds-empty"]')).toBeNull();
    });

    it('is not said for an empty page past the last one: the hub still counts jingles (choice of the agent, like the quiz list)', async () => {
      const fixture = render(of(pageOf([], 3, { page: 5, totalPages: 1 })));

      await fixture.whenStable();

      expect(element(fixture).querySelector('[data-testid="sounds-empty"]')).toBeNull();
    });
  });

  describe('paging (choice of the agent: the shared paginator, like the quiz list)', () => {
    const twoPages = (page: number) => of(page === 1
      ? pageOf([suspense], 21, { page: 1, totalPages: 2 })
      : pageOf([generique], 21, { page: 2, totalPages: 2 }));
    const part = (fixture: ComponentFixture<SoundList>, testId: string) =>
      element(fixture).querySelector(`[data-testid="${testId}"]`) as HTMLElement;

    it('shows the paginator, on the page and the number of pages of the hub', async () => {
      const fixture = render(twoPages);

      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it.each([
      ['everything fits on one page', pageOf([generique], 1, { totalPages: 1 })],
      ['the hub has no jingle', pageOf([], 0, { totalPages: 0 })],
    ])('leaves the paginator out when %s', async (_case, answer) => {
      const fixture = render(of(answer));

      await fixture.whenStable();

      expect(element(fixture).querySelector('app-paginator')).toBeNull();
    });

    it('loads and shows the next page on "Suivant", then the previous one on "Précédent"', async () => {
      const fixture = render(twoPages);
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Générique']);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 2 sur 2');

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Tic-tac final']);
    });

    it('keeps the page in view while the next one is loading', async () => {
      const second = new Subject<PagedResponse<Sound>>();
      const fixture = render(page => (page === 1 ? twoPages(1) : second));
      await fixture.whenStable();

      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Tic-tac final']);
      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 2');
    });

    it('drops a page that was asked for, then replaced by another one, when it answers late', async () => {
      const third = new Subject<PagedResponse<Sound>>();
      const fixture = render(page => (page === 3
        ? third
        : of(pageOf([page === 1 ? suspense : generique], 41, { page, totalPages: 3 }))));
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();
      part(fixture, 'paginator-next').click();
      await fixture.whenStable();

      part(fixture, 'paginator-previous').click();
      await fixture.whenStable();
      third.next(pageOf([generique], 41, { page: 3, totalPages: 3 }));
      third.complete();
      await fixture.whenStable();

      expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 1 sur 3');
      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Tic-tac final']);
    });
  });

  // Constat reporté d'office (CDC muet) : un échec se traite comme sur la liste des quiz (US-ANG-004 CA-18).
  describe('load failure (choice reported by the orchestrator, like the quiz list)', () => {
    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));
    const failure = () => throwError(() => new Error('offline'));

    it('warns with "Erreur lors du chargement" in an error toast of 4 seconds', async () => {
      const fixture = render(failure());

      await fixture.whenStable();

      expect(toasts()).toEqual([{ message: 'Erreur lors du chargement', type: 'error', duration: 4000 }]);
    });

    it('shows neither rows, nor the invitation, nor the paginator after a first failure', async () => {
      const fixture = render(failure());

      await fixture.whenStable();

      expect(rows(fixture)).toHaveLength(0);
      expect(element(fixture).querySelector('[data-testid="sounds-empty"]')).toBeNull();
      expect(element(fixture).querySelector('app-paginator')).toBeNull();
    });

    it('says so in the page, as an alert, with a "Réessayer" button (CA-24)', async () => {
      const fixture = render(failure());

      await fixture.whenStable();

      const error = element(fixture).querySelector('[data-testid="sounds-error"]');
      expect(error?.querySelector('[role="alert"]')?.textContent?.trim()).toBe('Impossible de charger les jingles.');
      expect(error?.querySelector('[data-testid="load-retry"]')?.textContent?.trim()).toBe('Réessayer');
    });

    it('asks again on "Réessayer", says it is trying, then shows the list (CA-24)', async () => {
      const secondAnswer = new Subject<PagedResponse<Sound>>();
      let tries = 0;
      const fixture = render(() => (++tries === 1 ? failure() : secondAnswer));
      const retry = () => element(fixture).querySelector<HTMLButtonElement>('[data-testid="load-retry"]');
      await fixture.whenStable();

      retry()?.click();
      await fixture.whenStable();

      expect(getAll).toHaveBeenCalledTimes(2);
      expect(retry()?.textContent?.trim()).toBe('Nouvel essai…');

      secondAnswer.next(pageOf([generique]));
      secondAnswer.complete();
      await fixture.whenStable();

      expect(rows(fixture).map(card => textIn(card, 'sound-name'))).toEqual(['Générique']);
      expect(element(fixture).querySelector('[data-testid="sounds-error"]')).toBeNull();
    });

    it('keeps the page in view when the next one fails, and asks for it again on a new click', async () => {
      let secondTries = 0;
      const fixture = render(page => {
        if (page === 1) return of(pageOf([suspense], 21, { page: 1, totalPages: 2 }));
        secondTries += 1;
        return secondTries === 1 ? failure() : of(pageOf([generique], 21, { page: 2, totalPages: 2 }));
      });
      const next = () => (element(fixture).querySelector('[data-testid="paginator-next"]') as HTMLElement).click();
      await fixture.whenStable();

      next();
      await fixture.whenStable();

      expect(toasts()).toEqual([{ message: 'Erreur lors du chargement', type: 'error', duration: 4000 }]);
      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Tic-tac final']);
      expect(element(fixture).querySelector('[data-testid="sounds-error"]')).toBeNull();

      next();
      await fixture.whenStable();

      expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Générique']);
    });
  });
  describe('upload (US-ANG-005 CA-4)', () => {
    const openDialog = () => document.querySelector('.cdk-dialog-container');
    const clickUpload = async (fixture: ComponentFixture<SoundList>) => {
      (element(fixture).querySelector('[data-testid="upload-sound"]') as HTMLElement).click();
      await fixture.whenStable();
    };

    afterEach(() => TestBed.inject(Dialog).closeAll());

    const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));
    const created: Sound = { ...suspense, id: 'sound-3', name: 'Générique intro' };
    // Dans le dialogue ouvert : un wav choisi au sélecteur, puis « Uploader ».
    const sendFromDialog = async (fixture: ComponentFixture<SoundList>) => {
      const dialog = openDialog() as HTMLElement;
      const picker = dialog.querySelector('[data-testid="file-picker"]') as HTMLInputElement;
      Object.defineProperty(picker, 'files', { value: [new File(['RIFF'], 'generique.wav', { type: 'audio/wav' })] });
      picker.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      (dialog.querySelector('[data-testid="submit"]') as HTMLElement).click();
      await fixture.whenStable();
    };

    it.each([
      ['the hub has jingles', pageOf([generique])],
      ['the hub has none', pageOf([], 0, { totalPages: 0 })],
    ])('offers an "Uploader un jingle" button when %s', async (_case, answer) => {
      const fixture = render(of(answer));

      await fixture.whenStable();

      expect(textIn(element(fixture), 'upload-sound')).toBe('Uploader un jingle');
    });

    it('opens the upload dialog when the button is clicked, not before', async () => {
      const fixture = render(of(pageOf([generique])));
      await fixture.whenStable();
      expect(openDialog()).toBeNull();

      await clickUpload(fixture);

      expect(openDialog()?.querySelector('[data-testid="title"]')?.textContent?.trim()).toBe('Uploader un jingle');
    });
    it('names the dialog by its title (CA-20)', async () => {
      const fixture = render(of(pageOf([generique])));
      await fixture.whenStable();

      await clickUpload(fixture);

      const dialog = document.querySelector('[role="dialog"]');
      const titleId = dialog?.getAttribute('aria-labelledby');
      const title = titleId ? document.getElementById(titleId) : null;
      expect(title?.textContent?.trim()).toBe('Uploader un jingle');
      expect(title).toBe(dialog?.querySelector('[data-testid="title"]'));
    });

    describe('once the hub has created the jingle (US-ANG-005 CA-6)', () => {
      it('says "Jingle ajouté" in a toast of 4 seconds, reloads the list and closes the dialog', async () => {
        const fixture = render(of(pageOf([generique])));
        await fixture.whenStable();
        upload.mockResolvedValue(created);
        await clickUpload(fixture);

        getAll.mockReturnValue(of(pageOf([created, generique])));
        await sendFromDialog(fixture);

        expect(toasts()).toEqual([{ message: 'Jingle ajouté', type: 'success', duration: 4000 }]);
        expect(getAll).toHaveBeenCalledTimes(2);
        expect(rows(fixture).map(row => textIn(row, 'sound-name'))).toEqual(['Générique intro', 'Générique']);
        expect(openDialog()).toBeNull();
      });

      // « La liste est rechargée » : la page affichée, lue de nouveau au hub.
      it('reloads the page in view', async () => {
        const fixture = render(page => of(pageOf([page === 1 ? suspense : generique], 21, { page, totalPages: 2 })));
        await fixture.whenStable();
        (element(fixture).querySelector('[data-testid="paginator-next"]') as HTMLElement).click();
        await fixture.whenStable();
        upload.mockResolvedValue(created);
        await clickUpload(fixture);

        await sendFromDialog(fixture);

        expect(getAll).toHaveBeenCalledTimes(3);
        expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
      });
    });

    it('neither says nor reloads anything when the dialog is closed without sending', async () => {
      const fixture = render(of(pageOf([generique])));
      await fixture.whenStable();
      await clickUpload(fixture);

      (openDialog()?.querySelector('[data-testid="cancel"]') as HTMLElement).click();
      await fixture.whenStable();

      expect(openDialog()).toBeNull();
      expect(toasts()).toEqual([]);
      expect(getAll).toHaveBeenCalledOnce();
    });
  });

  describe('delete (US-ANG-005 CA-9)', () => {
    const trashes = (fixture: ComponentFixture<SoundList>) =>
      Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid="sound-delete"]'));

    it('offers on every row a button named "Supprimer le jingle", with a trash icon', async () => {
      const fixture = render(of(pageOf([suspense, generique])));

      await fixture.whenStable();

      expect(trashes(fixture).map(button => button.getAttribute('aria-label'))).toEqual(['Supprimer le jingle', 'Supprimer le jingle']);
      expect(trashes(fixture)[0].querySelector('app-icon')?.getAttribute('name')).toBe('trash-2');
    });

    describe('a click on it', () => {
      const clickTrash = async (fixture: ComponentFixture<SoundList>, index = 0) => {
        trashes(fixture)[index].click();
        await fixture.whenStable();
      };

      // Libellés : choix de l'agent, sur le modèle de la suppression d'un quiz (#216).
      it('asks for a destructive confirmation that names the clicked jingle, before any deletion', async () => {
        const fixture = render(of(pageOf([suspense, generique])));
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(ask).toHaveBeenCalledExactlyOnceWith({
          title: 'Supprimer le jingle ?',
          message: 'Le jingle « Générique » sera supprimé.',
          confirmLabel: 'Supprimer',
          cancelLabel: 'Annuler',
          variant: 'destructive',
        });
        expect(deleteSound).not.toHaveBeenCalled();
      });

      it('deletes the clicked jingle once the confirmation is accepted (CA-10)', async () => {
        const fixture = render(of(pageOf([suspense, generique])));
        ask.mockResolvedValue(true);
        deleteSound.mockResolvedValue(undefined);
        await fixture.whenStable();

        await clickTrash(fixture, 1);

        expect(deleteSound).toHaveBeenCalledExactlyOnceWith('sound-1');
      });

      it('does nothing when the deletion is cancelled: no request, no reload, no toast (CA-9)', async () => {
        const fixture = render(of(pageOf([generique])));
        ask.mockResolvedValue(false);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(deleteSound).not.toHaveBeenCalled();
        expect(getAll).toHaveBeenCalledOnce();
        expect(TestBed.inject(ToastService).notifications()).toEqual([]);
      });

      // Constat reporté d'office : tout échec du DELETE se dit de la même façon, sans relire la liste.
      it.each([
        { cause: 'the jingle is gone (404 NOT_FOUND)', failure: () => Promise.reject(new HttpErrorResponse({ status: 404, error: { status: 404, error: 'NOT_FOUND', message: 'The requested sound was not found.' } })) },
        { cause: 'the hub fails (500)', failure: () => Promise.reject(new HttpErrorResponse({ status: 500 })) },
        { cause: 'the hub answers an unknown code', failure: () => Promise.reject(new HttpErrorResponse({ status: 418, error: { status: 418, error: 'OTHER', message: 'x' } })) },
        { cause: 'the network is down', failure: () => Promise.reject(new Error('offline')) },
      ])('warns with "Le jingle n\'a pas pu être supprimé" in an error toast of 4 seconds and reloads nothing when $cause', async ({ failure }) => {
        const fixture = render(of(pageOf([generique])));
        ask.mockResolvedValue(true);
        deleteSound.mockImplementation(failure);
        await fixture.whenStable();

        await clickTrash(fixture);

        expect(TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration })))
          .toEqual([{ message: 'Le jingle n\'a pas pu être supprimé', type: 'error', duration: 4000 }]);
        expect(getAll).toHaveBeenCalledOnce();
        expect(rows(fixture)).toHaveLength(1);
      });

      describe('once the hub has deleted the jingle (CA-10)', () => {
        const toasts = () => TestBed.inject(ToastService).notifications().map(({ message, type, duration }) => ({ message, type, duration }));
        // Un hub doublé : `delete` retire le jingle, `getAll` rend les restants, vingt par page.
        const renderWithHub = (initial: Sound[]) => {
          let remaining = initial;
          const fixture = render((page: number) => of(pageOf(
            remaining.slice((page - 1) * 20, page * 20), remaining.length, { page, totalPages: Math.ceil(remaining.length / 20) },
          )));
          deleteSound.mockImplementation(async (id: string) => { remaining = remaining.filter(candidate => candidate.id !== id); });
          ask.mockResolvedValue(true);
          return fixture;
        };
        const soundsOf = (count: number) => Array.from({ length: count }, (_, index) => ({ ...generique, id: `sound-${index}`, name: `Jingle ${index}` }));
        const goToNextPage = async (fixture: ComponentFixture<SoundList>) => {
          element(fixture).querySelector<HTMLButtonElement>('[data-testid="paginator-next"]')?.click();
          await fixture.whenStable();
        };

        it('says "Jingle supprimé" in a toast of 4 seconds and reloads the page in view, not the first one', async () => {
          const fixture = renderWithHub(soundsOf(25));
          await fixture.whenStable();
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(toasts()).toEqual([{ message: 'Jingle supprimé', type: 'success', duration: 4000 }]);
          expect(getAll).toHaveBeenCalledTimes(3);
          expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
          expect(rows(fixture)).toHaveLength(4);
        });

        // Constat reporté d'office : la page affichée est gardée, même si la demande d'une autre page vient d'échouer.
        it('reloads the page in view, not the one whose loading has just failed', async () => {
          let remaining = soundsOf(25);
          const fixture = render((page: number) => page === 2
            ? throwError(() => new Error('offline'))
            : of(pageOf(remaining.slice(0, 20), remaining.length, { page, totalPages: 2 })));
          deleteSound.mockImplementation(async (id: string) => { remaining = remaining.filter(candidate => candidate.id !== id); });
          ask.mockResolvedValue(true);
          await fixture.whenStable();
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
          expect(rows(fixture).map(row => textIn(row, 'sound-name'))).not.toContain('Jingle 0');
        });

        // Constat reporté d'office : une page vidée par la suppression se replie sur la dernière, comme la liste des quiz.
        it('falls back on the last page that exists when the deleted jingle was alone on the last one', async () => {
          const fixture = renderWithHub(soundsOf(21));
          await fixture.whenStable();
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
          expect(rows(fixture)).toHaveLength(20);
        });

        it('falls back on the last page that exists, which is not the first one, when the last page empties', async () => {
          const fixture = renderWithHub(soundsOf(41));
          await fixture.whenStable();
          await goToNextPage(fixture);
          await goToNextPage(fixture);

          await clickTrash(fixture);

          expect(getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
          expect(rows(fixture)).toHaveLength(20);
        });

        it('reloads the page only once, without a fall-back load, when it still has jingles', async () => {
          const fixture = renderWithHub(soundsOf(25));
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(getAll).toHaveBeenCalledTimes(2);
          expect(getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
        });

        it('looks for no other page when a plain page load lands past the end: the fall-back belongs to a deletion only', async () => {
          const fixture = render(of(pageOf([], 25, { page: 3, totalPages: 2 })));

          await fixture.whenStable();

          expect(getAll).toHaveBeenCalledOnce();
        });

        it('does not load page 0 when the deletion empties the whole list, and invites to upload a first jingle (CA-3)', async () => {
          const fixture = renderWithHub(soundsOf(1));
          await fixture.whenStable();

          await clickTrash(fixture);

          expect(getAll).not.toHaveBeenCalledWith({ page: 0, limit: 20 });
          expect(getAll).toHaveBeenCalledTimes(2);
          expect(element(fixture).querySelector('[data-testid="sounds-empty"]')).not.toBeNull();
        });
      });
    });
  });
});
