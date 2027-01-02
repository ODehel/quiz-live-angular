import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ConfirmationService } from '../confirmation/confirmation.service';
import { UnsavedChanges } from './unsaved-changes';
import { unsavedChangesGuard } from './unsaved-changes.guard';

@Component({ template: '' })
class Form {
  readonly name = signal('');
  readonly unsavedChanges = new UnsavedChanges(() => this.name());
}

@Component({ template: '' })
class Page {}

describe('unsavedChangesGuard', () => {
  let ask: ReturnType<typeof vi.fn<ConfirmationService['ask']>>;
  let dismiss: ReturnType<typeof vi.fn<ConfirmationService['dismiss']>>;

  beforeEach(() => {
    ask = vi.fn<ConfirmationService['ask']>();
    dismiss = vi.fn<ConfirmationService['dismiss']>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'form', component: Form, canDeactivate: [unsavedChangesGuard] },
          { path: 'list', component: Page },
          { path: 'locked', component: Page, canActivate: [() => TestBed.inject(Router).parseUrl('/list')] },
          { path: 'error', component: Page },
        ]),
        { provide: ConfirmationService, useValue: { ask, dismiss } },
      ],
    });
  });

  const openForm = async (name: string) => {
    const harness = await RouterTestingHarness.create();
    const form = await harness.navigateByUrl('/form', Form);
    form.name.set(name);
    return form;
  };
  const leaveFor = async (url: string) => {
    await TestBed.inject(Router).navigateByUrl(url);
    return TestBed.inject(Router).url;
  };

  it('lets an unchanged form go without asking', async () => {
    await openForm('');

    expect(await leaveFor('/list')).toBe('/list');
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks before leaving a changed form, in the words of the mockup', async () => {
    ask.mockResolvedValue(true);
    await openForm('Soirée famille');

    await leaveFor('/list');

    expect(ask).toHaveBeenCalledExactlyOnceWith({
      title: 'Quitter sans sauvegarder ?',
      message: 'Vous avez des modifications non enregistrées. Si vous quittez maintenant, elles seront perdues.',
      confirmLabel: 'Quitter quand même',
      cancelLabel: 'Continuer l\'édition',
      cancelIcon: 'arrow-left',
      variant: 'warning',
    });
  });

  it.each([
    { answer: true, label: 'leaves once the master confirms', url: '/list' },
    { answer: false, label: 'stays on the form when the master goes on editing', url: '/form' },
  ])('$label', async ({ answer, url }) => {
    ask.mockResolvedValue(answer);
    await openForm('Soirée famille');

    expect(await leaveFor('/list')).toBe(url);
  });

  it('asks again at the next attempt when the master stayed', async () => {
    ask.mockResolvedValue(false);
    await openForm('Soirée famille');

    await leaveFor('/list');
    await leaveFor('/list');

    expect(ask).toHaveBeenCalledTimes(2);
  });

  // Une page de contenu renvoie au lobby ou au pilotage quand une partie est en cours : la redirection est une seconde navigation.
  it('asks only once when the page asked for redirects elsewhere', async () => {
    ask.mockResolvedValue(true);
    await openForm('Soirée famille');

    expect(await leaveFor('/locked')).toBe('/list');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('never holds back the error page', async () => {
    ask.mockResolvedValue(false);
    await openForm('Soirée famille');

    expect(await leaveFor('/error')).toBe('/error');
    expect(ask).not.toHaveBeenCalled();
  });

  // La perte du hub, ou un enregistrement qui aboutit, ouvre une autre page pendant que la question est posée : elle n'a plus d'objet.
  it.each([
    { url: '/error', label: 'the error page opens', settled: false },
    { url: '/list', label: 'the form has just been saved', settled: true },
  ])('closes a confirmation still open when $label', async ({ url, settled }) => {
    const form = await openForm('Soirée famille');
    let answer: (leaves: boolean) => void = () => {};
    ask.mockImplementation(() => new Promise(resolve => (answer = resolve)));
    dismiss.mockImplementation(() => answer(false));
    void TestBed.inject(Router).navigateByUrl('/locked');
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    dismiss.mockClear();

    if (settled) form.unsavedChanges.settle();

    expect(await leaveFor(url)).toBe(url);
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
