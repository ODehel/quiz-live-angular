import { DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Icon } from "../../shared/ui/icon/icon";

export const THEME_NAME_DIALOG_TITLE_ID = 'theme-name-dialog-title';

@Component({
    templateUrl: './theme-name-dialog.html',
    styleUrl: './theme-name-dialog.scss',
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ThemeNameDialog {
    protected readonly titleId = THEME_NAME_DIALOG_TITLE_ID;
    private readonly dialogRef: DialogRef<void> = inject(DialogRef);

    protected cancel(): void { this.dialogRef.close(); }
}
