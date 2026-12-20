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
});
