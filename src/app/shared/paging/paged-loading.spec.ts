import { createEnvironmentInjector, EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { PageCount, pagedLoading } from './paged-loading';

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
});
