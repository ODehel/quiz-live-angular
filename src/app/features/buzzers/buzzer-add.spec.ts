import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TIMER } from '../../core/timer/timer';
import { WEB_BLUETOOTH } from '../../core/bluetooth/web-bluetooth';
import { FakeBuzzer } from '../../core/bluetooth/fake-bluetooth.test-helpers';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { BuzzerAdd } from './buzzer-add';

describe('BuzzerAdd (US-ANG-012)', () => {
  let buzzer: FakeBuzzer;

  const render = async () => {
    stubIconIn(BuzzerAdd);
    TestBed.configureTestingModule({
      providers: [
        { provide: WEB_BLUETOOTH, useValue: buzzer.bluetooth },
        { provide: TIMER, useValue: { schedule: () => {} } },
      ],
    });
    const fixture = TestBed.createComponent(BuzzerAdd);
    await fixture.whenStable();
    return fixture;
  };

  beforeEach(() => {
    buzzer = new FakeBuzzer();
  });

  const element = (fixture: ComponentFixture<BuzzerAdd>) => fixture.nativeElement as HTMLElement;
  const byTestId = <T extends Element = HTMLElement>(fixture: ComponentFixture<BuzzerAdd>, testId: string) =>
    element(fixture).querySelector<T & Element>(`[data-testid="${testId}"]`);
  const textOf = (fixture: ComponentFixture<BuzzerAdd>, testId: string) => byTestId(fixture, testId)?.textContent?.replace(/\s+/g, ' ').trim();
  const labelOf = (fixture: ComponentFixture<BuzzerAdd>, testId: string) => {
    const input = byTestId<HTMLInputElement>(fixture, testId);
    return element(fixture).querySelector(`label[for="${input?.id}"]`)?.textContent?.trim();
  };
  const iconsIn = (fixture: ComponentFixture<BuzzerAdd>, testId: string) =>
    fixture.debugElement.query(By.css(`[data-testid="${testId}"]`))?.queryAll(By.directive(IconStub))
      .map(icon => (icon.componentInstance as IconStub).name());

  const type = async (fixture: ComponentFixture<BuzzerAdd>, testId: string, text: string) => {
    const input = byTestId<HTMLInputElement>(fixture, testId) as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const openAccount = async (fixture: ComponentFixture<BuzzerAdd>) => {
    if (byTestId(fixture, 'account-toggle')?.getAttribute('aria-expanded') === 'false') byTestId(fixture, 'account-toggle')?.click();
    await fixture.whenStable();
  };
  const fill = async (fixture: ComponentFixture<BuzzerAdd>, values: { ssid?: string; password?: string; accountName?: string; accountPassword?: string }) => {
    await type(fixture, 'wifi-ssid', values.ssid ?? 'Livebox-7A3C');
    await type(fixture, 'wifi-password', values.password ?? 'mot-de-passe');
    if (values.accountName !== undefined || values.accountPassword !== undefined) {
      await openAccount(fixture);
      await type(fixture, 'account-name', values.accountName ?? '');
      await type(fixture, 'account-password', values.accountPassword ?? '');
    }
  };
  const choose = async (fixture: ComponentFixture<BuzzerAdd>) => {
    byTestId(fixture, 'choose-buzzer')?.click();
    await vi.waitFor(() => expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(false));
    await fixture.whenStable();
  };
  // Le message d'erreur d'un champ, s'il est affiché et relié au champ par `aria-describedby`.
  const errorOf = (fixture: ComponentFixture<BuzzerAdd>, testId: string) => {
    const input = byTestId(fixture, testId);
    const describedBy = input?.getAttribute('aria-describedby');
    return describedBy ? element(fixture).querySelector(`#${describedBy}`)?.textContent?.trim() : undefined;
  };

  describe('the page as it opens', () => {
    it('CA-3: is titled « Ajouter un buzzer »', async () => {
      const fixture = await render();

      expect(textOf(fixture, 'buzzer-add-title')).toBe('Ajouter un buzzer');
    });

    it('CA-4: shows the empty Wi-Fi fields of the box, the password masked, and their hint', async () => {
      const fixture = await render();

      expect(textOf(fixture, 'wifi-section-title')).toBe('Wi-Fi de la box');
      expect(labelOf(fixture, 'wifi-ssid')).toBe('Nom du Wi-Fi');
      expect(labelOf(fixture, 'wifi-password')).toBe('Mot de passe du Wi-Fi');
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-ssid')?.type).toBe('text');
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-password')?.type).toBe('password');
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-ssid')?.value).toBe('');
      expect(textOf(fixture, 'wifi-hint'))
        .toBe('Tapés une fois pour tous les buzzers de cette visite. Gardés tant que la page reste ouverte, jamais enregistrés.');
      expect(iconsIn(fixture, 'wifi-section-title')).toEqual(['wifi']);
    });

    it('CA-6: folds the account section behind its « Compte » button', async () => {
      const fixture = await render();

      expect(textOf(fixture, 'account-toggle')).toBe('Compte Pour un buzzer neuf seulement');
      expect(byTestId(fixture, 'account-toggle')?.getAttribute('aria-expanded')).toBe('false');
      expect(byTestId(fixture, 'account-name')).toBeNull();
      expect(iconsIn(fixture, 'account-toggle')).toEqual(['key-round', 'chevron-right']);
    });

    it('CA-6: unfolds the account fields, the password masked, and their hint, then folds them back', async () => {
      const fixture = await render();
      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();

      expect(byTestId(fixture, 'account-toggle')?.getAttribute('aria-expanded')).toBe('true');
      expect(labelOf(fixture, 'account-name')).toBe('Nom du compte');
      expect(labelOf(fixture, 'account-password')).toBe('Mot de passe du compte');
      expect(byTestId<HTMLInputElement>(fixture, 'account-password')?.type).toBe('password');
      expect(textOf(fixture, 'account-hint')).toBe('Facultatif : les deux champs ensemble, ou aucun.');

      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();
      expect(byTestId(fixture, 'account-name')).toBeNull();
    });

    it('CA-9: offers « Choisir un buzzer » with the Bluetooth icon, and no list of buzzers yet (CA-16)', async () => {
      const fixture = await render();

      expect(textOf(fixture, 'choose-buzzer')).toBe('Choisir un buzzer');
      expect(iconsIn(fixture, 'choose-buzzer')).toEqual(['bluetooth']);
      expect(byTestId(fixture, 'configured-buzzers')).toBeNull();
    });
  });

  describe('the fields judged before any call (CA-7, CA-8)', () => {
    it('shows nothing before the first click', async () => {
      const fixture = await render();
      await type(fixture, 'wifi-ssid', '');

      expect(errorOf(fixture, 'wifi-ssid')).toBeUndefined();
      expect(byTestId(fixture, 'wifi-ssid')?.getAttribute('aria-invalid')).toBeNull();
    });

    it('marks each Wi-Fi field out of its bounds and asks nothing of the browser', async () => {
      const fixture = await render();
      await fill(fixture, { ssid: '', password: 'court' });
      await choose(fixture);

      expect(errorOf(fixture, 'wifi-ssid')).toBe('Le nom du Wi-Fi doit faire de 1 à 32 octets');
      expect(errorOf(fixture, 'wifi-password')).toBe('Le mot de passe du Wi-Fi doit faire de 8 à 63 octets');
      expect(byTestId(fixture, 'wifi-ssid')?.getAttribute('aria-invalid')).toBe('true');
      expect(byTestId(fixture, 'wifi-password')?.getAttribute('aria-invalid')).toBe('true');
      expect(buzzer.calls).toEqual([]);
    });

    it('marks the account fields out of their bounds, unfolding the account when it was folded back', async () => {
      const fixture = await render();
      await fill(fixture, { accountName: 'a'.repeat(65), accountPassword: 'court' });
      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();
      await choose(fixture);

      expect(byTestId(fixture, 'account-toggle')?.getAttribute('aria-expanded')).toBe('true');
      expect(errorOf(fixture, 'account-name')).toBe('Le nom du compte doit faire de 1 à 64 octets');
      expect(errorOf(fixture, 'account-password')).toBe('Le mot de passe du compte doit faire de 12 à 72 octets');
      expect(errorOf(fixture, 'wifi-ssid')).toBeUndefined();
      expect(buzzer.calls).toEqual([]);
    });

    it('keeps a message after the field is corrected, until the next click judges again', async () => {
      const fixture = await render();
      await fill(fixture, { ssid: '' });
      await choose(fixture);
      await type(fixture, 'wifi-ssid', 'Livebox-7A3C');

      expect(errorOf(fixture, 'wifi-ssid')).toBe('Le nom du Wi-Fi doit faire de 1 à 32 octets');
      await choose(fixture);
      expect(errorOf(fixture, 'wifi-ssid')).toBeUndefined();
      expect(byTestId(fixture, 'wifi-ssid')?.getAttribute('aria-invalid')).toBe('false');
    });
  });
});
