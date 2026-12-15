import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ToastService } from "./toast.service";
import { Toast } from "./toast";

@Component({
    selector: 'app-toast-container',
    template: `
        @for (notification of toastService.notifications(); track notification) {
        <app-toast [notification]="notification" (dismissed)="toastService.remove(notification)" ></app-toast>
    }`,
    styleUrl: './toast-container.scss',
    imports: [Toast],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ToastContainer {
    readonly toastService = inject(ToastService);
}