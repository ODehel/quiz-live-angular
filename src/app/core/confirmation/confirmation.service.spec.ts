import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { of } from 'rxjs';
import { ConfirmationService } from './confirmation.service';
import { Mock } from 'vitest';
import { CONFIRM_DIALOG_MESSAGE_ID, CONFIRM_DIALOG_TITLE_ID, ConfirmDialogComponent, ConfirmOptions } from './confirm-dialog';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';

describe('ConfirmationService', () => {
    let fakeDialog: { open: Mock };
    let confirmationService: ConfirmationService;
    let confirmOptions: ConfirmOptions;
    beforeEach(() => {
        fakeDialog = {
            open: vi.fn()
        };
        TestBed.configureTestingModule({
            providers: [
                ConfirmationService,
                { provide: Dialog, useValue: fakeDialog }
            ]
        });
        confirmationService = TestBed.inject(ConfirmationService);
        confirmOptions = {
            title: "any-title",
            confirmLabel: "any-confirm-label",
            cancelLabel: "any-cancel-label",
            variant: 'info'
        }
    });

    it.each<{ label: string; closedValue: boolean | undefined; expected: boolean; }>([
        { label: "resolves to true when the user confirms", closedValue: true, expected: true },
        { label: "resolves to false when the user cancels", closedValue: false, expected: false },
        { label: "resolves to false when the dialog closes with undefined", closedValue: undefined, expected: false }
    ])('$label', async ({ closedValue, expected }) => {
        fakeDialog.open.mockReturnValue({ closed: of(closedValue) });
        const result = await confirmationService.ask(confirmOptions);
        expect(result).toBe(expected);
    });

    it.each<{ label: string; override: Partial<ConfirmOptions> }>([
        { label: "passes the title to the dialog", override: { title: 'Quelle est la réponse à la question ?' } },
        { label: "passes the confirm button label to the dialog", override: { confirmLabel: "Confirmer" } },
        { label: "passes the cancel button label to the dialog", override: { cancelLabel: "Annuler tout" } },
        { label: "passes the message to the dialog", override: { message: "Juste un message en passant" } },
        { label: "passes the variant to the dialog", override: { variant: 'destructive' } }
    ])('$label', async ({ override }) => {
        fakeDialog.open.mockReturnValue({ closed: of(true) });
        await confirmationService.ask({ ...confirmOptions, ...override });
        const expectedData = { ...confirmOptions, ...override };
        const describedBy = expectedData.message ? { ariaDescribedBy: CONFIRM_DIALOG_MESSAGE_ID } : {};
        expect(fakeDialog.open).toHaveBeenCalledWith(ConfirmDialogComponent, { data: expectedData, ariaLabelledBy: CONFIRM_DIALOG_TITLE_ID, ...describedBy });
    });

    it.each<{ label: string; message: string | undefined }>([
        { label: "does not link a description when the message is absent", message: undefined },
        { label: "does not link a description when the message is empty", message: '' }
    ])('$label', async ({ message }) => {
        fakeDialog.open.mockReturnValue({ closed: of(true) });
        await confirmationService.ask({ ...confirmOptions, message });
        const [, config] = fakeDialog.open.mock.calls[0];
        expect(config).not.toHaveProperty('ariaDescribedBy');
    });
});

describe('ConfirmationService with a real dialog', () => {
    afterEach(() => TestBed.inject(Dialog).closeAll());

    it('names the dialog by its title (US-ANG-005 CA-21)', async () => {
        stubIconIn(ConfirmDialogComponent);
        const confirmation = TestBed.inject(ConfirmationService);

        void confirmation.ask({
            title: 'Supprimer le jingle ?',
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        TestBed.tick();

        const dialog = document.querySelector('[role="dialog"]');
        expect(dialog).not.toBeNull();
        const titleId = dialog?.getAttribute('aria-labelledby');
        const title = titleId ? document.getElementById(titleId) : null;
        expect(title?.textContent?.trim()).toBe('Supprimer le jingle ?');
        expect(title).toBe(dialog?.querySelector('.dialog-title'));
    });

    it('describes the dialog by its message (US-ANG-005 CA-22)', async () => {
        stubIconIn(ConfirmDialogComponent);
        const confirmation = TestBed.inject(ConfirmationService);

        void confirmation.ask({
            title: 'Supprimer le jingle ?',
            message: 'Le jingle « Fanfare » sera supprimé.',
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        TestBed.tick();

        const dialog = document.querySelector('[role="dialog"]');
        expect(dialog).not.toBeNull();
        const messageId = dialog?.getAttribute('aria-describedby');
        expect(messageId).toBeTruthy();
        const matches = document.querySelectorAll(`[id="${messageId}"]`);
        expect(matches).toHaveLength(1);
        expect(matches[0].textContent?.trim()).toBe('Le jingle « Fanfare » sera supprimé.');
        expect(matches[0]).toBe(dialog?.querySelector('[data-testid="message"]'));
    });

    it.each<{ label: string; message: string | undefined }>([
        { label: 'absent', message: undefined },
        { label: 'empty', message: '' }
    ])('does not describe the dialog when the message is $label (US-ANG-005 CA-22)', ({ message }) => {
        stubIconIn(ConfirmDialogComponent);
        const confirmation = TestBed.inject(ConfirmationService);

        void confirmation.ask({
            title: 'Supprimer le jingle ?',
            message,
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            variant: 'destructive'
        });
        TestBed.tick();

        const dialog = document.querySelector('[role="dialog"]');
        expect(dialog).not.toBeNull();
        expect(dialog?.hasAttribute('aria-describedby')).toBe(false);
    });
});

describe('ConfirmationService, dismissing the open confirmation', () => {
    afterEach(() => TestBed.inject(Dialog).closeAll());

    const options: ConfirmOptions = { title: 'Abandonner ?', confirmLabel: 'Oui', cancelLabel: 'Non', variant: 'destructive' };

    it('closes the open dialog and resolves to false, as a refusal would', async () => {
        stubIconIn(ConfirmDialogComponent);
        const confirmation = TestBed.inject(ConfirmationService);
        const answer = confirmation.ask(options);
        TestBed.tick();

        confirmation.dismiss();
        TestBed.tick();

        expect([await answer, document.querySelector('[role="dialog"]')]).toEqual([false, null]);
    });

    it('does nothing when no confirmation is open', () => {
        expect(() => TestBed.inject(ConfirmationService).dismiss()).not.toThrow();
    });
});
