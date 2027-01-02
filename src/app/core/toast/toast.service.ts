import { inject, Injectable, signal } from "@angular/core";
import { TIMER } from "../timer/timer";

export const TOAST_DURATION = 4000;

export type ToastNotification = {
    message: string;
    type: 'success' | 'error' | 'info' | 'warning';
    duration?: number;
    action?: { label: string; run: () => void };
};

const MAX_TOASTS = 5;

// Un nouveau toast s'affiche toujours : au-delà de cinq, le plus ancien s'en va, une erreur en dernier recours (décision #357).
function makeRoomIn(shown: ToastNotification[]): ToastNotification[] {
    if (shown.length < MAX_TOASTS) return shown;
    const leaving = shown.find(({ type }) => type !== 'error') ?? shown[0];
    return shown.filter(toast => toast !== leaving);
}

@Injectable({ providedIn: 'root' })
export class ToastService {
    private readonly timer = inject(TIMER);
    readonly notifications = signal<ToastNotification[]>([]);

    add(notification: ToastNotification): boolean {
        this.notifications.update(current => [...makeRoomIn(current), notification]);
        if (notification.duration !== undefined) {
            this.timer.schedule(() => { this.remove(notification) }, notification.duration);
        }
        return true;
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