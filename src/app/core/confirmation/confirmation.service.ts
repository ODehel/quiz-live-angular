import { Dialog } from "@angular/cdk/dialog";
import { inject, Injectable } from "@angular/core";
import { CONFIRM_DIALOG_MESSAGE_ID, CONFIRM_DIALOG_TITLE_ID, ConfirmDialogComponent, ConfirmOptions } from "./confirm-dialog";
import { firstValueFrom } from "rxjs";


@Injectable({ providedIn: 'root' })
export class ConfirmationService {
    private readonly dialog = inject(Dialog);
    async ask(options: ConfirmOptions): Promise<boolean> {
        const dialogRef = this.dialog.open<boolean>(ConfirmDialogComponent, {
            data: options,
            ariaLabelledBy: CONFIRM_DIALOG_TITLE_ID,
            ...(options.message ? { ariaDescribedBy: CONFIRM_DIALOG_MESSAGE_ID } : {})
        });
        const result = await firstValueFrom(dialogRef.closed);
        return result ?? false;
    }
}