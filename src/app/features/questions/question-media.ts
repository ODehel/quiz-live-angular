import { ChangeDetectionStrategy, Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { ConfirmationService } from '../../core/confirmation/confirmation.service';
import { hubCodeOf } from '../../core/hub/hub-code';
import { ImageLightener, UnreadableImage } from '../../core/questions/image-lightener';
import { QuestionMediaKind, QuestionService } from '../../core/questions/question.service';
import { mediaRefusal, MediaRefusal } from '../../shared/domain/media-file/media-file';
import { Icon } from '../../shared/ui/icon/icon';

const SERVER_ERROR = 'Erreur serveur, réessayez';
const NOT_SAVED = 'Sauvegardez d\'abord la question pour ajouter des médias';
const TOO_LARGE = 'Fichier trop volumineux (max 10 Mo)';
const STILL_TOO_HEAVY = 'Photo trop lourde, même réduite';
const UNREADABLE = 'Image illisible';

// Ce que chaque média dit de lui : de quoi nommer la zone, le fichier attendu et le refus d'un mauvais type (US-ANG-003 CA-34, CA-35).
const WORDING: Record<QuestionMediaKind, { icon: string; pick: string; drop: string; hint: string; accept: string; wrongType: string; removeTitle: string; removeMessage: string }> = {
    image: {
        icon: 'image',
        pick: 'Choisir une image',
        drop: 'Glisser une image',
        hint: 'JPEG, PNG, WebP · Max 10 Mo',
        accept: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
        wrongType: 'Seuls les fichiers JPEG, PNG ou WebP sont acceptés',
        removeTitle: 'Retirer l\'image ?',
        removeMessage: 'L\'image sera retirée de la question.'
    },
    audio: {
        icon: 'music',
        pick: 'Choisir un fichier audio',
        drop: 'Glisser un fichier audio',
        hint: 'WAV · Max 10 Mo',
        accept: 'audio/wav,audio/x-wav,audio/wave,.wav',
        wrongType: 'Seuls les fichiers WAV sont acceptés',
        removeTitle: 'Retirer le son ?',
        removeMessage: 'Le son sera retiré de la question.'
    }
};

// Une zone d'image ou de son d'une question : dépôt, aperçu, remplacement et retrait (US-ANG-003 CA-33 à CA-39).
@Component({
    selector: 'app-question-media',
    templateUrl: './question-media.html',
    styleUrl: './question-media.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuestionMedia {
    private readonly questions = inject(QuestionService);
    private readonly confirmation = inject(ConfirmationService);
    private readonly lightener = inject(ImageLightener);

    readonly kind = input.required<QuestionMediaKind>();
    // `null` : la question n'existe pas encore, rien ne peut partir (CA-33).
    readonly questionId = input.required<string | null>();
    readonly path = input<string | null>(null);

    protected readonly wording = computed(() => WORDING[this.kind()]);
    protected readonly inputId = computed(() => `question-media-input-${this.kind()}`);
    protected readonly saved = computed(() => this.questionId() !== null);
    protected readonly notSavedTitle = NOT_SAVED;
    // Le chemin que le hub garde : celui de la question lue, puis celui de chaque envoi ou retrait réussi.
    protected readonly current = linkedSignal(() => this.path());
    protected readonly name = computed(() => this.current()?.split('/').pop() ?? '');
    protected readonly error = signal<string | null>(null);
    protected readonly busy = signal(false);
    // Un envoi qui remplace un fichier garde le même chemin : le numéro dit qu'il faut relire l'image.
    private readonly sent = signal(0);
    protected readonly previewUrl = signal<string | null>(null);

    constructor() {
        // L'image est relue avec le jeton (le hub ne sert `/uploads` qu'ainsi, CA-39) ; un échec laisse le nom seul.
        effect(onCleanup => {
            const path = this.current();
            this.sent();
            if (this.kind() !== 'image' || path === null) return;
            let cancelled = false;
            let url: string | null = null;
            this.questions.readMedia(path).then(
                blob => {
                    if (cancelled) return;
                    url = URL.createObjectURL(blob);
                    this.previewUrl.set(url);
                },
                () => undefined
            );
            onCleanup(() => {
                cancelled = true;
                if (url !== null) URL.revokeObjectURL(url);
                this.previewUrl.set(null);
            });
        });
    }

    protected onZoneClick(input: HTMLInputElement): void {
        input.click();
    }

    protected onDragOver(event: Event): void {
        event.preventDefault();
    }

    protected async onDrop(event: Event): Promise<void> {
        event.preventDefault();
        const file = (event as DragEvent).dataTransfer?.files[0];
        if (file !== undefined) await this.send(file);
    }

    protected async onFileChange(event: Event): Promise<void> {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (file !== undefined) await this.send(file);
    }

    private async send(file: File): Promise<void> {
        const questionId = this.questionId();
        if (questionId === null || this.busy()) return;
        const refusal = mediaRefusal(this.kind(), file);
        if (refusal !== null) {
            this.error.set(this.messageOf(refusal));
            return;
        }
        this.error.set(null);
        this.busy.set(true);
        try {
            const toSend = this.kind() === 'image' ? await this.lightened(file) : file;
            if (toSend === null) return;
            this.current.set(await this.questions.uploadMedia(questionId, this.kind(), toSend));
            this.sent.update(count => count + 1);
        } catch (error) {
            this.error.set(this.messageOf(hubCodeOf(error)));
        } finally {
            this.busy.set(false);
        }
    }

    // La photo part réduite (800 px, moins de 1 Mo, JPEG) pour que le buzzer puisse l'afficher ; `null` : elle reste refusée, la raison est dite.
    private async lightened(file: File): Promise<File | null> {
        let result: File | null;
        try {
            result = await this.lightener.lighten(file);
        } catch (error) {
            this.error.set(error instanceof UnreadableImage ? UNREADABLE : SERVER_ERROR);
            return null;
        }
        if (result === null) this.error.set(STILL_TOO_HEAVY);
        return result;
    }

    protected async onRemoveClick(): Promise<void> {
        const questionId = this.questionId();
        if (questionId === null || this.busy()) return;
        const { removeTitle, removeMessage } = this.wording();
        const confirmed = await this.confirmation.ask({
            title: removeTitle,
            message: removeMessage,
            confirmLabel: 'Retirer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        if (!confirmed) return;
        this.error.set(null);
        try {
            await this.questions.deleteMedia(questionId, this.kind());
            this.current.set(null);
        } catch {
            this.error.set(SERVER_ERROR);
        }
    }

    // Un refus local et un refus du hub se disent pareil : les mêmes codes (hub US-016 CA-9 à CA-11).
    private messageOf(code: MediaRefusal | unknown): string {
        if (code === 'INVALID_MEDIA_TYPE') return this.wording().wrongType;
        return code === 'FILE_TOO_LARGE' ? TOO_LARGE : SERVER_ERROR;
    }
}
