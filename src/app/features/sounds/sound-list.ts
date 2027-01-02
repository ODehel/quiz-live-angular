import { Dialog } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { catchError, EMPTY, Observable } from 'rxjs';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { TOAST_DURATION, ToastService } from '../../core/toast/toast.service';
import { pagedLoading } from '../../shared/paging/paged-loading';
import { Icon } from '../../shared/ui/icon/icon';
import { LoadError } from '../../shared/ui/load-error/load-error';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { PagedResponse } from '../../core/quizzes/quiz.service';
import { Sound, SoundService } from '../../core/sounds/sound.service';
import { SOUND_UPLOAD_DIALOG_TITLE_ID, SoundUploadDialog } from './sound-upload-dialog';

const PAGE_SIZE = 20;

@Component({
    selector: 'app-sound-list',
    templateUrl: './sound-list.html',
    styleUrl: './sound-list.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [DatePipe, Icon, LoadError, Paginator]
})
export class SoundList {
    private readonly sounds = inject(SoundService);
    private readonly toast = inject(ToastService);
    private readonly dialog = inject(Dialog);
    private readonly confirmation = inject(ConfirmationService);
    protected readonly loaded = signal<PagedResponse<Sound> | null>(null);
    // Un premier échec laisse la page sans rien à montrer, sinon un nouvel essai (comme la liste des quiz).
    protected readonly failed = signal(false);
    protected readonly pages = pagedLoading({
        load: page => this.load(page),
        countOf: page => ({ itemCount: page.data.length, total: page.total, totalPages: page.total_pages }),
        onLoaded: page => this.loaded.set(page)
    });

    // Échec traité comme sur la liste des quiz (constat reporté d'office) : un toast, la page affichée reste ; sans page, un nouvel essai.
    private load(page: number): Observable<PagedResponse<Sound>> {
        return this.sounds.getAll({ page, limit: PAGE_SIZE }).pipe(
            catchError(() => {
                this.failed.set(true);
                this.toast.error('Erreur lors du chargement');
                return EMPTY;
            })
        );
    }

    // Le dialogue se ferme avec le jingle créé (`201`) : la page affichée est relue, avec un toast (CA-6) ; sans résultat, rien.
    protected onUploadClick(): void {
        this.dialog.open<Sound>(SoundUploadDialog, { ariaLabelledBy: SOUND_UPLOAD_DIALOG_TITLE_ID }).closed.subscribe(sound => {
            if (sound === undefined) return;
            this.toast.add({ message: 'Jingle ajouté', type: 'success', duration: TOAST_DURATION });
            this.pages.reload();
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
            this.toast.error('Le jingle n\'a pas pu être supprimé');
            return;
        }
        this.toast.add({ message: 'Jingle supprimé', type: 'success', duration: TOAST_DURATION });
        this.pages.reloadAfterDeletion(this.loaded()?.page ?? 1);
    }

    protected onPageChange(page: number): void {
        this.pages.goTo(page);
    }
}
