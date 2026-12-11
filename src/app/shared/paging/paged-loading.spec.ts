import { createEnvironmentInjector, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject } from 'rxjs';
import { PageCount, pagedLoading } from './paged-loading';

type PagedLoading = ReturnType<typeof pagedLoading>;

describe('pagedLoading', () => {
  // Une page chargée réduite à ce que l'utilitaire lit, plus son numéro pour savoir laquelle est arrivée.
  interface FakePage extends PageCount {
    page: number;
  }

  const pageOf = (page: number, itemCount = 1, { total = 1, totalPages = 1 } = {}): FakePage =>
    ({ page, itemCount, total, totalPages });

  let load: ReturnType<typeof vi.fn<(page: number) => Observable<FakePage>>>;
  let loaded: FakePage[];

  const start = (answer: (page: number) => Observable<FakePage> = page => of(pageOf(page))) => {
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
    const answers: (FakePage | null)[] = [];
    const injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const pages = runInInjectionContext(injector, () => pagedLoading<FakePage | null>({
      load: () => of(null),
      countOf: page => page,
      onLoaded: page => answers.push(page)
    }));
    TestBed.tick();

    pages.reloadAfterDeletion(3);
    TestBed.tick();

    expect(answers).toEqual([null, null]);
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
