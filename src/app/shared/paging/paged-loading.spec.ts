import { createEnvironmentInjector, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable, of, Subject } from 'rxjs';
import { PageCount, pagedLoading } from './paged-loading';

type PagedLoading = ReturnType<typeof pagedLoading>;

describe('pagedLoading', () => {
  // Une page chargée réduite à ce que l'utilitaire lit, plus son numéro pour savoir laquelle est arrivée.
  interface FakePage extends PageCount {
    page: number;
  }

  const pageOf = (page: number, itemCount = 1, { total = 1, totalPages = 1 } = {}): FakePage =>
    ({ page, itemCount, total, totalPages });

  let load: ReturnType<typeof vi.fn<(page: number) => Observable<FakePage | null>>>;
  let loaded: (FakePage | null)[];

  const start = (answer: (page: number) => Observable<FakePage | null> = page => of(pageOf(page))) => {
    load = vi.fn(answer);
    loaded = [];
    const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const pages = runInInjectionContext(injector, () => pagedLoading({
      load,
      countOf: page => page,
      onLoaded: page => loaded.push(page)
    }));
    TestBed.tick();
    return { pages, injector };
  };

  it('loads the first page on start and hands it over', () => {
    start();

    expect(load.mock.calls).toEqual([[1]]);
    expect(loaded).toEqual([pageOf(1)]);
  });

  it('loads the page asked for and hands it over', () => {
    const { pages } = start();

    pages.goTo(3);
    TestBed.tick();

    expect(load.mock.calls).toEqual([[1], [3]]);
    expect(loaded).toEqual([pageOf(1), pageOf(3)]);
  });

  it('loads the same page again when it is asked for twice', () => {
    const { pages } = start();

    pages.goTo(1);
    TestBed.tick();

    expect(load.mock.calls).toEqual([[1], [1]]);
  });

  it('reloads the page last asked for', () => {
    const { pages } = start();
    pages.goTo(2);
    TestBed.tick();

    pages.reload();
    TestBed.tick();

    expect(load.mock.calls).toEqual([[1], [2], [2]]);
  });

  // Un écran peut charger autre chose qu'une page (un échec rendu `null`) : rien n'est alors à replier.
  it('hands over a load that is not a page without falling back', () => {
    const { pages } = start(() => of(null));

    pages.reloadAfterDeletion(3);
    TestBed.tick();

    expect(load.mock.calls).toEqual([[1], [3]]);
    expect(loaded).toEqual([null, null]);
  });

  describe('after a deletion', () => {
    // La page 3 a disparu : le hub répond une page vide alors que la liste compte encore 5 éléments sur 2 pages.
    const pageAfterDeletion = (itemCount: number, total: number) => (page: number) =>
      of(page === 3 ? pageOf(3, itemCount, { total, totalPages: 2 }) : pageOf(page));

    it('loads the last page instead of an empty page while the list is not empty', () => {
      const { pages } = start(pageAfterDeletion(0, 5));

      pages.reloadAfterDeletion(3);
      TestBed.tick();

      expect(load.mock.calls).toEqual([[1], [3], [2]]);
      expect(loaded).toEqual([pageOf(1), pageOf(2)]);
    });

    it('loads the last page instead of an empty page when a single item is left', () => {
      const { pages } = start(pageAfterDeletion(0, 1));

      pages.reloadAfterDeletion(3);
      TestBed.tick();

      expect(load.mock.calls).toEqual([[1], [3], [2]]);
    });

    it.each([
      ['an empty page of an empty list', 0, 0],
      ['a page that still has an item', 1, 5],
    ])('hands over %s as it is', (_name, itemCount, total) => {
      const { pages } = start(pageAfterDeletion(itemCount, total));

      pages.reloadAfterDeletion(3);
      TestBed.tick();

      expect(load.mock.calls).toEqual([[1], [3]]);
      expect(loaded).toEqual([pageOf(1), pageOf(3, itemCount, { total, totalPages: 2 })]);
    });
  });

  // Un nouvel essai après l'échec d'une relecture : la page demandée peut ne plus exister, le repli doit tenir.
  it('still falls back on the last page when the reload after a deletion has failed and is tried again', () => {
    let down = true;
    const { pages } = start(page => {
      if (page !== 3) return of(pageOf(page));
      return of(down ? null : pageOf(3, 0, { total: 5, totalPages: 2 }));
    });
    pages.reloadAfterDeletion(3);
    TestBed.tick();
    down = false;

    pages.reload();
    TestBed.tick();

    expect(load.mock.calls).toEqual([[1], [3], [3], [2]]);
    expect(loaded).toEqual([pageOf(1), null, pageOf(2)]);
  });

  describe('loading', () => {
    it('is true from the request to the end of its answer', () => {
      const answer = new Subject<FakePage>();
      const { pages } = start(() => answer);
      const before = pages.loading();

      answer.next(pageOf(1));
      answer.complete();

      expect([before, pages.loading()]).toEqual([true, false]);
    });

    it('is false again when the load ends without handing anything over', () => {
      const { pages } = start(() => EMPTY);

      expect(pages.loading()).toBe(false);
    });

    it('stays true when a request replaces one still loading', () => {
      const { pages } = start(() => new Subject<FakePage>());

      pages.goTo(2);
      TestBed.tick();

      expect(pages.loading()).toBe(true);
    });
  });

  it('cancels the page still loading when another page is asked for', () => {
    const pending = new Subject<FakePage>();
    const { pages } = start(page => page === 2 ? pending : of(pageOf(page)));
    pages.goTo(2);
    TestBed.tick();

    pages.goTo(3);
    TestBed.tick();
    pending.next(pageOf(2));

    expect(loaded).toEqual([pageOf(1), pageOf(3)]);
  });

  it('stops handing pages over once its injector is destroyed', () => {
    const pending = new Subject<FakePage>();
    const { pages, injector } = start(page => page === 2 ? pending : of(pageOf(page)));
    pages.goTo(2);
    TestBed.tick();

    injector.destroy();
    pending.next(pageOf(2));

    expect(loaded).toEqual([pageOf(1)]);
  });

  // Hors suppression, une page vide est montrée telle quelle : le paginateur ne propose que des pages existantes.
  it.each([
    ['asked for', (pages: PagedLoading) => pages.goTo(3)],
    ['reloaded', (pages: PagedLoading) => { pages.goTo(3); TestBed.tick(); pages.reload(); }],
  ])('hands over an empty page %s without falling back on the last page', (_name, ask) => {
    const { pages } = start(page => of(page === 3 ? pageOf(3, 0, { total: 5, totalPages: 2 }) : pageOf(page)));

    ask(pages);
    TestBed.tick();

    expect(load.mock.calls.flat()).not.toContain(2);
    expect(loaded.at(-1)).toEqual(pageOf(3, 0, { total: 5, totalPages: 2 }));
  });
});
