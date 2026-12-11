import { signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, switchMap } from 'rxjs';

// Ce que l'utilitaire lit d'une page chargée, quelle que soit sa forme (`data` / `total_pages`, `games` / `totalPages`...).
export interface PageCount {
    itemCount: number;
    total: number;
    totalPages: number;
}

interface PagedLoadingSource<T> {
    load: (page: number) => Observable<T>;
    countOf: (loaded: T) => PageCount;
    onLoaded: (loaded: T) => void;
}

interface PagedLoading {
    goTo(page: number): void;
    reload(): void;
}

// À appeler dans un contexte d'injection (constructeur d'un écran) : le chargement s'arrête avec l'écran.
export function pagedLoading<T>({ load, onLoaded }: PagedLoadingSource<T>): PagedLoading {
    // Un objet par demande : redemander la même page relance le chargement.
    const pageRequest = signal({ page: 1 });
    toObservable(pageRequest)
        .pipe(switchMap(({ page }) => load(page)), takeUntilDestroyed())
        .subscribe(onLoaded);
    return {
        goTo: page => pageRequest.set({ page }),
        reload: () => pageRequest.set({ page: pageRequest().page })
    };
}
