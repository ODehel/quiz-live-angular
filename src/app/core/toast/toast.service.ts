import { inject, Injectable, signal } from "@angular/core";
import { TIMER } from "../timer/timer";

export const TOAST_DURATION = 4000;

export type ToastNotification = {
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
    duration?: number;
    action?: { label: string; run: () => void };
};

@Injectable({ providedIn: 'root' })
export class ToastService {
    private readonly timer = inject(TIMER);
    readonly notifications = signal<ToastNotification[]>([]);

    add(notification: ToastNotification): boolean {
        if (this.notifications().length < 5) {
            this.notifications.update(current => [...current, notification]);
            if (notification.duration !== undefined) {
                this.timer.schedule(() => { this.remove(notification) }, notification.duration);
            }
            return true;
        } else {
            return false;
        }
    }

    error(message: string, options?: { action: ToastNotification['action'] }): boolean {
        // Un toast d'erreur avec action reste affiché jusqu'à ce qu'on agisse dessus.
        return this.add(options?.action
            ? { message, type: 'error', action: options.action }
            : { message, type: 'error', duration: TOAST_DURATION });
    }

    remove(notification: ToastNotification): void {
        this.notifications.update(current => current.filter(t => t !== notification));    
    }
}