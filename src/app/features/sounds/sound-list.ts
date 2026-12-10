import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, Observable, of, switchMap } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { ToastService } from '../../core/toast/toast.service';
import { Icon } from '../../shared/ui/icon/icon';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { PagedResponse } from '../quizzes/quiz.service';
import { Sound, SoundService } from './sound.service';
import { SoundUploadDialog } from './sound-upload-dialog';

const PAGE_SIZE = 20;
const TOAST_DURATION = 4000;

// Une page vide alors que des jingles existent : la page demandée est au-delà de la dernière (recopié de `QuizList`, voir DEBTS).
function isPastTheEnd(page: PagedResponse<Sound>): boolean {
    return page.data.length === 0 && page.total > 0;
}

@Component({
    selector: 'app-sound-list',
    templateUrl: './sound-list.html',
    styleUrl: './sound-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Icon, Paginator]
})
export class SoundList {
    private readonly sounds = inject(SoundService);
    private readonly toast = inject(ToastService);
    private readonly dialog = inject(Dialog);
    private readonly confirmation = inject(ConfirmationService);
    // Un objet par demande : redemander la même page (après un échec, un envoi ou une suppression) relance le chargement.
    private readonly pageRequest = signal({ page: 1, fallBackOnLastPage: false });
    protected readonly loaded = signal<PagedResponse<Sound> | null>(null);

    constructor() {
        toObservable(this.pageRequest)
            .pipe(
                switchMap(({ page, fallBackOnLastPage }) => this.load(page).pipe(
                    // Après une suppression, la page affichée peut ne plus exister : le hub répond `200` avec `data: []`.
                    switchMap(loaded => fallBackOnLastPage && isPastTheEnd(loaded) ? this.load(loaded.total_pages) : of(loaded))
                )),
                takeUntilDestroyed()
            )
            .subscribe(page => this.loaded.set(page));
    }

    // Échec traité comme sur la liste des quiz (constat reporté d'office) : un toast, la page affichée reste.
    private load(page: number): Observable<PagedResponse<Sound>> {
        return this.sounds.getAll({ page, limit: PAGE_SIZE }).pipe(
            catchError(() => {
                this.toast.add({ message: 'Erreur lors du chargement', type: 'error', duration: TOAST_DURATION });
                return EMPTY;
            })
        );
    }

    // Le dialogue se ferme avec le jingle créé (`201`) : la page affichée est relue, avec un toast (CA-6) ; sans résultat, rien.
    protected onUploadClick(): void {
        this.dialog.open<Sound>(SoundUploadDialog).closed.subscribe(sound => {
            if (sound === undefined) return;
            this.toast.add({ message: 'Jingle ajouté', type: 'success', duration: TOAST_DURATION });
            this.pageRequest.set({ page: this.pageRequest().page, fallBackOnLastPage: false });
        });
    }

    // Libellés calqués sur la suppression d'un quiz (#216) ; la confirmation précède tout appel réseau (CA-9).
    // Tout échec du `DELETE` se dit de la même façon ; après `204`, la page affichée est relue (constats reportés d'office, #231).
    protected async onDeleteClick({ id, name }: Sound): Promise<void> {
        const confirmed = await this.confirmation.ask({
            title: 'Supprimer le jingle ?',
            message: `Le jingle « ${name} » sera supprimé.`,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        if (!confirmed) return;
        try {
            await this.sounds.delete(id);
        } catch {
            this.toast.add({ message: 'Le jingle n\'a pas pu être supprimé', type: 'error', duration: TOAST_DURATION });
            return;
        }
        this.toast.add({ message: 'Jingle supprimé', type: 'success', duration: TOAST_DURATION });
        this.pageRequest.set({ page: this.loaded()?.page ?? 1, fallBackOnLastPage: true });
    }

    protected onPageChange(page: number): void {
        this.pageRequest.set({ page, fallBackOnLastPage: false });
    }
}
