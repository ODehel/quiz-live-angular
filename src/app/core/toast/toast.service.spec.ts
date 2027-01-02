import { TestBed } from '@angular/core/testing';
import { TIMER } from '../timer/timer';
import { Timer } from '../timer/timer.interface';
import { ToastService, ToastNotification, TOAST_DURATION } from './toast.service';
import { Mocked } from 'vitest';

describe('ToastService', () => {
    let toastService: ToastService;
    let fakeTimer: Mocked<Timer>;
    beforeEach(() => {
        fakeTimer = { schedule: vi.fn() };
        TestBed.configureTestingModule({
            providers: [
                ToastService,
                { provide: TIMER, useValue: fakeTimer }
            ]
        });
        toastService = TestBed.inject(ToastService);
    });
    it('shares a toast duration of 4000 ms', () => {
        expect(TOAST_DURATION).toBe(4000);
    });
    it('starts with no notification', () => {
        expect(toastService.notifications().length).toBe(0);
    });
    it('adds a notification when add is called', () => {
        toastService.add({ message: 'text', type: 'info' });
        expect(toastService.notifications().length).toBe(1);
    });
    it('returns true when adding a notification is a success', () => {
        const added = toastService.add({ message: 'text', type: 'info' });
        expect(added).toBe(true);
    });
    it('caps the list at 5 notifications when more are added', () => {
        for (let i = 0; i < 6; i++) {
            toastService.add({ message: 'text', type: 'info' });
        }
        expect(toastService.notifications().length).toBe(5);
    });
    it('shows the sixth notification in place of the oldest', () => {
        for (let i = 1; i <= 6; i++) {
            toastService.add({ message: `toast ${i}`, type: 'info' });
        }
        expect(shownMessages()).toEqual(['toast 2', 'toast 3', 'toast 4', 'toast 5', 'toast 6']);
    });
    it('drops the oldest notification that is not an error before any error', () => {
        toastService.error('erreur 1');
        toastService.add({ message: 'succès', type: 'success' });
        toastService.add({ message: 'info', type: 'info' });
        toastService.error('erreur 2');
        toastService.error('erreur 3');

        toastService.error('erreur 4');

        expect(shownMessages()).toEqual(['erreur 1', 'info', 'erreur 2', 'erreur 3', 'erreur 4']);
    });
    it('drops the oldest error when only errors are shown', () => {
        for (let i = 1; i <= 5; i++) toastService.error(`erreur ${i}`);

        toastService.add({ message: 'attention', type: 'warning' });

        expect(shownMessages()).toEqual(['erreur 2', 'erreur 3', 'erreur 4', 'erreur 5', 'attention']);
    });
    describe("removing a notification", () => {
        it('does nothing when removing a notification from an empty list', () => {
            toastService.remove({ message: 'unuseful alert', type: 'warning', duration: 300 });

            expect(toastService.notifications().length).toBe(0);
        });
        describe("With three notifications", () => {
            const notificationA: ToastNotification = { message: 'Notification A', type: 'success' };
            const notificationB: ToastNotification = { message: 'Notification B', type: 'warning' };
            const notificationC: ToastNotification = { message: 'Notification C', type: 'info' };
            beforeEach(() => {
                toastService.add(notificationA);
                toastService.add(notificationB);
                toastService.add(notificationC);
            });
            it('removes only the targeted notification', () => {
                toastService.remove(notificationB);
                expect(toastService.notifications()).toEqual([notificationA, notificationC]);
            });
            it('does nothing when the notification is not in the list', () => {
                toastService.remove({ message: 'Fake', type: 'error' });
                expect(toastService.notifications()).toEqual([notificationA, notificationB, notificationC]);
            });
        });
    });
    describe('automatic removing after parameterized duration', () => {
        it('removes the notification when the scheduled callback fires', () => {
            fakeTimer.schedule.mockImplementation(callback => { callback(); return () => undefined; });
            toastService.add({ message: 'text', type: 'info', duration: 3000 });
            expect(toastService.notifications().length).toBe(0);
        });
        it('schedules the notification removal when a duration is provided', () => {
            toastService.add({ message: 'text', type: "info", duration: 30 });
            expect(fakeTimer.schedule).toHaveBeenCalledWith(expect.any(Function), 30);
        });
    })
    describe('error', () => {
        it('adds an error notification that disappears after the shared duration', () => {
            toastService.error('Oups');
            expect(toastService.notifications()).toEqual([{ message: 'Oups', type: 'error', duration: TOAST_DURATION }]);
            expect(fakeTimer.schedule).toHaveBeenCalledWith(expect.any(Function), TOAST_DURATION);
        });
        it('keeps an error with an action on screen until it is acted on', () => {
            const action = { label: 'Reprendre', run: vi.fn() };
            toastService.error('Oups', { action });
            expect(toastService.notifications()).toEqual([{ message: 'Oups', type: 'error', action }]);
            expect(fakeTimer.schedule).not.toHaveBeenCalled();
        });
    });

    function shownMessages(): string[] {
        return toastService.notifications().map(({ message }) => message);
    }
});
