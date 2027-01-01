import { Dialog, DialogRef } from "@angular/cdk/dialog";
import { inject, Injectable } from "@angular/core";
import { CONFIRM_DIALOG_MESSAGE_ID, CONFIRM_DIALOG_TITLE_ID, ConfirmDialogComponent, ConfirmOptions } from "./confirm-dialog";
import { firstValueFrom } from "rxjs";


@Injectable({ providedIn: 'root' })
export class ConfirmationService {
    private readonly dialog = inject(Dialog);
    private open: DialogRef<boolean> | null = null;

    async ask(options: ConfirmOptions): Promise<boolean> {
        const dialogRef = this.dialog.open<boolean>(ConfirmDialogComponent, {
            data: options,
            ariaLabelledBy: CONFIRM_DIALOG_TITLE_ID,
            ...(options.message ? { ariaDescribedBy: CONFIRM_DIALOG_MESSAGE_ID } : {})
        });
        this.open = dialogRef;
        try {
            const result = await firstValueFrom(dialogRef.closed);
            return result ?? false;
        } finally {
            if (this.open === dialogRef) this.open = null;
        }
    }

    // Ferme la confirmation ouverte sans réponse du maître de jeu : `ask` rend alors `false`, comme un refus.
    dismiss(): void {
        this.open?.close();
    }
}
