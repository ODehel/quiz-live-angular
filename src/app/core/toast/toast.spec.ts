import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Toast } from './toast';
import { ToastNotification } from './toast.service';
import { By } from '@angular/platform-browser';
import { IconStub } from '../../shared/ui/icon/icon.stub'
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';

describe('Toast', () => {
    let fixture: ComponentFixture<Toast>;
    beforeEach(async () => {
        await TestBed.configureTestingModule({}).compileComponents();
        stubIconIn(Toast);
        fixture = TestBed.createComponent(Toast);
    });

    describe('message rendering', () => {
        it('renders the message in the DOM', async () => {
            await renderToast("Le buzzer 01 a moins de 10% de batterie", 'info');

            const text = (fixture.nativeElement as HTMLElement).textContent;
            expect(text).toContain('Le buzzer 01 a moins de 10% de batterie');
        });
    });

    describe('host class by type', () => {
        it('applies toast-success class to a success toast', async () => {
            await renderToast("Le buzzer 01 a réussi à se connecter", 'success');

            const host = fixture.nativeElement as HTMLElement;
            expect(host.classList.contains('toast-success')).toBe(true);
        });

        it('applies toast-error class to an error toast', async () => {
            await renderToast("Impossible de se connecter au buzzer 01", 'error');

            const host = fixture.nativeElement as HTMLElement;
            expect(host.classList.contains('toast-error')).toBe(true);
        });

        it('applies toast-info class to an info toast', async () => {
            await renderToast("Le jeu va pouvoir commencer", 'info');

            const host = fixture.nativeElement as HTMLElement;
            expect(host.classList.contains('toast-info')).toBe(true);
        });
    });

    describe('dismiss button', () => {
        beforeEach(async () => {
            await renderToast("Juste une notification", 'info');
        });
        it('renders an icon in the dismiss button', () => {
            const iconDebugEl = fixture.debugElement.query(By.css('[data-testid="dismissed"]')).query(By.directive(IconStub));
            const iconInstance: IconStub = iconDebugEl.componentInstance;
            expect(iconInstance.name()).toBe('x');
        });
        it('emits dismissed when clicked', async () => {
            let emitCount = 0;
            fixture.componentInstance.dismissed.subscribe(() => emitCount++);

            // ACT : on simule un click sur le bouton
            const button = fixture.nativeElement.querySelector('[data-testid="dismissed"]') as HTMLButtonElement;
            button.click();
            await fixture.whenStable();

            // ASSERT
            expect(emitCount).toBe(1);
        });
    });

    describe('action button', () => {
        it('renders a button with the action label', async () => {
            await renderToast("Une partie est déjà en cours", 'error', undefined, { label: 'Reprendre la partie', run: () => { } });

            expect(getActionButton()?.textContent?.trim()).toBe('Reprendre la partie');
        });
        it('renders no action button when the toast has no action', async () => {
            await renderToast("Juste une notification", 'info');

            expect(getActionButton()).toBeNull();
        });
        it('runs the action when the button is clicked', async () => {
            const run = vi.fn();
            await renderToast("Une partie est déjà en cours", 'error', undefined, { label: 'Reprendre la partie', run });

            getActionButton()?.click();
            await fixture.whenStable();

            expect(run).toHaveBeenCalledTimes(1);
        });
        it('emits dismissed after running the action', async () => {
            const calls: string[] = [];
            fixture.componentInstance.dismissed.subscribe(() => calls.push('dismissed'));
            await renderToast("Une partie est déjà en cours", 'error', undefined, { label: 'Reprendre la partie', run: () => calls.push('run') });

            getActionButton()?.click();
            await fixture.whenStable();

            expect(calls).toEqual(['run', 'dismissed']);
        });
    });

    describe("Progress bar management", () => {
        it("doesn't show a progress bar if the toast has no duration", async () => {
            await renderToast("Toast with no progress bar", "info");
            expect(getProgressBar()).toBeNull();
        });
        it("shows a progress bar when the toast has a duration", async () => {
            await renderToast("Toast with progress bar", "info", 80);
            expect(getProgressBar()).not.toBeNull();
        });
        it("applies the duration as CSS animation-duration", async () => {
            await renderToast("Toast with progress bar", "info", 80);
            expect(getProgressBar()?.style.animationDuration).toBe("80ms");
        });
        function getProgressBar(): HTMLDivElement | null {
            const host = fixture.nativeElement as HTMLElement;
            return host.querySelector('[data-testid="progressBar"]');
        }
    });
    describe('type icon', () => {
        it.each([
            ['success', 'check-circle-2'],
            ['info', 'info'],
            ['warning', 'alert-circle'],
            ['error', 'x-circle'],
        ] as const)('draws, at the left of a %s toast, the %s icon', async (type, icon) => {
            await renderToast("Une notification", type);

            const iconDebugEl = fixture.debugElement.query(By.css('[data-testid="toast-icon"]')).query(By.directive(IconStub));
            const iconInstance: IconStub = iconDebugEl.componentInstance;
            expect(iconInstance.name()).toBe(icon);
            expect(iconInstance.size()).toBe(16);
        });
    });

    describe('layout', () => {
        it('lays out the icon, the body, the dismiss button then the progress track, in that order', async () => {
            await renderToast("Une notification", 'info', 80);

            const children = Array.from((fixture.nativeElement as HTMLElement).children).map(child => child.getAttribute('data-testid'));
            expect(children).toEqual(['toast-icon', 'toast-body', 'dismissed', 'toast-progress']);
        });
        it('places the message then the action in the body', async () => {
            await renderToast("Une partie est déjà en cours", 'error', undefined, { label: 'Reprendre la partie', run: () => { } });

            const body = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="toast-body"]') as HTMLElement;
            expect(body.textContent).toContain('Une partie est déjà en cours');
            expect(Array.from(body.children).map(child => child.getAttribute('data-testid'))).toEqual(['toast-message', 'toast-action']);
        });
        it('puts the progress bar inside the progress track', async () => {
            await renderToast("Une notification", 'info', 80);

            const bar = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="progressBar"]') as HTMLElement;
            expect(bar.parentElement?.getAttribute('data-testid')).toBe('toast-progress');
        });
        it('labels the dismiss button Fermer for assistive technologies', async () => {
            await renderToast("Une notification", 'info');

            const button = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="dismissed"]');
            expect(button?.getAttribute('aria-label')).toBe('Fermer');
        });
        it('draws the dismiss icon at 12 pixels', async () => {
            await renderToast("Une notification", 'info');

            const dismissIcon = fixture.debugElement.query(By.css('[data-testid="dismissed"]')).query(By.directive(IconStub));
            expect((dismissIcon.componentInstance as IconStub).size()).toBe(12);
        });
    });

    describe('announcement role', () => {
        it.each([
            ['success', 'status'],
            ['info', 'status'],
            ['warning', 'status'],
            ['error', 'alert'],
        ] as const)('gives a %s toast the %s role', async (type, role) => {
            await renderToast("Une notification", type);

            expect((fixture.nativeElement as HTMLElement).getAttribute('role')).toBe(role);
        });
    });

    function getActionButton(): HTMLButtonElement | null {
        return (fixture.nativeElement as HTMLElement).querySelector('[data-testid="toast-action"]');
    }
    async function renderToast(message: string, type: ToastNotification['type'], duration?: number, action?: ToastNotification['action']): Promise<void> {
        const notification: ToastNotification = { message, type, duration, action };
        fixture.componentRef.setInput('notification', notification);
        await fixture.whenStable();
    }
}); 