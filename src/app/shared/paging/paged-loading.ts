import { Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { finalize, Observable, of, switchMap } from 'rxjs';

// Ce que l'utilitaire lit d'une page chargée, quelle que soit sa forme (`data` / `total_pages`, `games` / `totalPages`...).
export interface PageCount {
    itemCount: number;
    total: number;
    totalPages: number;
}

interface PagedLoadingSource<T> {
    load: (page: number) => Observable<T>;
    // `null` : ce qui est chargé n'est pas une page (un échec rendu tel quel par l'écran), rien à replier.
    countOf: (loaded: T) => PageCount | null;
    onLoaded: (loaded: T) => void;
}

interface PagedLoading {
    // Une demande est en vol.
    readonly loading: Signal<boolean>;
    goTo(page: number): void;
    reload(): void;
    reloadAfterDeletion(page: number): void;
}

// Une page vide alors que la liste ne l'est pas : la page demandée est au-delà de la dernière.
function isPastTheEnd({ itemCount, total }: PageCount): boolean {
    return itemCount === 0 && total > 0;
}

// À appeler dans un contexte d'injection (constructeur d'un écran) : le chargement s'arrête avec l'écran.
export function pagedLoading<T>({ load, countOf, onLoaded }: PagedLoadingSource<T>): PagedLoading {
    // Un objet par demande : redemander la même page relance le chargement.
    const pageRequest = signal({ page: 1, fallBackOnLastPage: false });
    const loading = signal(false);
    toObservable(pageRequest)
        .pipe(
            switchMap(({ page, fallBackOnLastPage }) => {
                loading.set(true);
                return load(page).pipe(
                    // Après une suppression, la page demandée peut ne plus exister : le hub répond `200` avec une page vide.
                    switchMap(loaded => {
                        if (!fallBackOnLastPage) return of(loaded);
                        const count = countOf(loaded);
                        return count !== null && isPastTheEnd(count) ? load(count.totalPages) : of(loaded);
                    }),
                    finalize(() => loading.set(false))
                );
            }),
            takeUntilDestroyed()
        )
        .subscribe(onLoaded);
    return {
        loading: loading.asReadonly(),
        goTo: page => pageRequest.set({ page, fallBackOnLastPage: false }),
        // La dernière demande, telle quelle : après une suppression, le repli reste nécessaire.
        reload: () => pageRequest.update(request => ({ ...request })),
        reloadAfterDeletion: page => pageRequest.set({ page, fallBackOnLastPage: true })
    };
}
