import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Mock } from 'vitest';
import { TIMER } from '../../core/timer/timer';
import { WEB_BLUETOOTH, WebBluetooth } from '../../core/bluetooth/web-bluetooth';
import { FakeBuzzer } from '../../core/bluetooth/fake-bluetooth.test-helpers';
import { HubCertificate } from '../../core/hub/hub-certificate';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { BuzzerAdd } from './buzzer-add';

const hubFingerprint = '3f'.repeat(32);

describe('BuzzerAdd (US-ANG-012, US-ANG-013)', () => {
  let buzzer: FakeBuzzer;
  let readFingerprint: Mock<() => Promise<string>>;

  const render = async (bluetooth: WebBluetooth | null = buzzer.bluetooth) => {
    stubIconIn(BuzzerAdd);
    TestBed.configureTestingModule({
      providers: [
        { provide: WEB_BLUETOOTH, useValue: bluetooth },
        { provide: TIMER, useValue: { schedule: () => () => {} } },
        { provide: HubCertificate, useValue: { readFingerprint } },
      ],
    });
    const fixture = TestBed.createComponent(BuzzerAdd);
    await fixture.whenStable();
    return fixture;
  };

  beforeEach(() => {
    buzzer = new FakeBuzzer();
    readFingerprint = vi.fn(() => Promise.resolve(hubFingerprint));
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
  // Les lignes de « Buzzers configurés » : nom, compte (absent : `undefined`), état et son ton.
  const rowsOf = (fixture: ComponentFixture<BuzzerAdd>) =>
    Array.from(element(fixture).querySelectorAll('[data-testid="buzzer-row"]')).map(row => ({
      name: row.querySelector('[data-testid="buzzer-name"]')?.textContent?.trim(),
      account: row.querySelector('[data-testid="buzzer-account"]')?.textContent?.trim(),
      state: row.querySelector('[data-testid="buzzer-state"]')?.textContent?.trim(),
      tone: row.querySelector('[data-testid="buzzer-state"]')?.getAttribute('data-tone'),
    }));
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
      expect(byTestId(fixture, 'wifi-password')?.getAttribute('autocomplete')).toBe('new-password');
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
      expect(byTestId(fixture, 'account-password')?.getAttribute('autocomplete')).toBe('new-password');
      expect(textOf(fixture, 'account-hint')).toBe('Facultatif : les deux champs ensemble, ou aucun.');

      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();
      expect(byTestId(fixture, 'account-name')).toBeNull();
    });

    it('CA-6: clears the account when its section is folded, so it unfolds empty', async () => {
      const fixture = await render();
      await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password' });
      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();
      await openAccount(fixture);

      expect(byTestId<HTMLInputElement>(fixture, 'account-name')?.value).toBe('');
      expect(byTestId<HTMLInputElement>(fixture, 'account-password')?.value).toBe('');
    });

    it('CA-6: points the « Compte » button at the account fields only while they are shown', async () => {
      const fixture = await render();
      const controlled = () => {
        const id = byTestId(fixture, 'account-toggle')?.getAttribute('aria-controls');
        return id ? element(fixture).querySelector(`#${id}`) : null;
      };

      expect(byTestId(fixture, 'account-toggle')?.getAttribute('aria-controls')).toBeNull();
      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();
      expect(controlled()?.contains(byTestId(fixture, 'account-name'))).toBe(true);
    });

    it('CA-17: says nothing of the Bluetooth when the browser has it', async () => {
      const fixture = await render();

      expect(byTestId(fixture, 'bluetooth-unavailable')).toBeNull();
      expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(false);
    });

    it('CA-17: disables « Choisir un buzzer » and explains why when the browser has no Bluetooth', async () => {
      const fixture = await render(null);

      expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(true);
      expect(textOf(fixture, 'bluetooth-unavailable'))
        .toBe('Le Bluetooth n\'est pas disponible dans ce navigateur. Ouvrez Buzz’O’Live dans Chrome ou Edge, à l’adresse http://localhost sur le PC du hub.');
      expect(iconsIn(fixture, 'bluetooth-unavailable')).toEqual(['bluetooth-off']);
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-ssid')?.disabled).toBe(false);
    });

    it('CA-9: offers « Choisir un buzzer » with the Bluetooth icon, and no list of buzzers yet (CA-16)', async () => {
      const fixture = await render();

      expect(textOf(fixture, 'choose-buzzer')).toBe('Choisir un buzzer');
      expect(iconsIn(fixture, 'choose-buzzer')).toEqual(['bluetooth']);
      expect(byTestId(fixture, 'configured-buzzers')).toBeNull();
    });
  });

  describe('the fingerprint of the hub (US-ANG-013)', () => {
    const unreadable = 'L\'empreinte du hub n\'a pas pu être lue. Vérifiez que le hub est démarré, puis rechargez la page.';

    it('CA-3: disables « Choisir un buzzer » until it is read, without any warning', async () => {
      let answer: (fingerprint: string) => void = () => {};
      readFingerprint = vi.fn(() => new Promise<string>(resolve => { answer = resolve; }));
      const fixture = await render();

      expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(true);
      expect(byTestId(fixture, 'fingerprint-unreadable')).toBeNull();

      answer(hubFingerprint);
      await vi.waitFor(() => expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(false));
      expect(byTestId(fixture, 'fingerprint-unreadable')).toBeNull();
    });

    it('CA-4: keeps the button disabled and warns when it cannot be read, the fields still usable, without another try', async () => {
      readFingerprint = vi.fn(() => Promise.reject(new Error('unreadable hub fingerprint')));
      const fixture = await render();
      await vi.waitFor(() => expect(byTestId(fixture, 'fingerprint-unreadable')).not.toBeNull());

      expect(textOf(fixture, 'fingerprint-unreadable')).toBe(unreadable);
      expect(iconsIn(fixture, 'fingerprint-unreadable')).toEqual(['triangle-alert']);
      expect(byTestId(fixture, 'fingerprint-unreadable')?.getAttribute('role')).toBe('alert');
      expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(true);
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-ssid')?.disabled).toBe(false);
      expect(readFingerprint).toHaveBeenCalledTimes(1);
    });

    it('CA-7: is not shown once a buzzer is saved', async () => {
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(rowsOf(fixture)).toHaveLength(1);
      expect(element(fixture).textContent).not.toContain(hubFingerprint);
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

    it('marks the account fields out of their bounds and asks nothing of the browser', async () => {
      const fixture = await render();
      await fill(fixture, { accountName: 'a'.repeat(65), accountPassword: 'court' });
      await choose(fixture);

      expect(errorOf(fixture, 'account-name')).toBe('Le nom du compte doit faire de 1 à 64 octets');
      expect(errorOf(fixture, 'account-password')).toBe('Le mot de passe du compte doit faire de 12 à 72 octets');
      expect(errorOf(fixture, 'wifi-ssid')).toBeUndefined();
      expect(buzzer.calls).toEqual([]);
    });

    it('marks the password of the account alone when its name is within its bounds', async () => {
      const fixture = await render();
      await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'court' });
      await choose(fixture);

      expect(errorOf(fixture, 'account-name')).toBeUndefined();
      expect(errorOf(fixture, 'account-password')).toBe('Le mot de passe du compte doit faire de 12 à 72 octets');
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

  describe('a buzzer chosen with valid fields', () => {
    it('CA-11: writes the Wi-Fi typed into the chosen buzzer, and keeps it in the fields (CA-5)', async () => {
      const fixture = await render();
      await fill(fixture, { ssid: 'Box de Léa', password: 'mot de passe' });
      await choose(fixture);

      expect(buzzer.writes).toEqual([{ wifiSsid: 'Box de Léa', wifiPassword: 'mot de passe', hubFingerprint }]);
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-ssid')?.value).toBe('Box de Léa');
      expect(byTestId<HTMLInputElement>(fixture, 'wifi-password')?.value).toBe('mot de passe');
    });

    it('CA-11: writes the account too when it is filled', async () => {
      const fixture = await render();
      await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password' });
      await choose(fixture);

      expect(buzzer.writes).toEqual([
        { wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password', hubFingerprint },
      ]);
    });

    it('CA-6, CA-11: writes no account once its section is folded back, and keeps the Wi-Fi', async () => {
      const fixture = await render();
      await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password' });
      byTestId(fixture, 'account-toggle')?.click();
      await fixture.whenStable();
      await choose(fixture);

      expect(buzzer.writes).toEqual([{ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint }]);
    });

    it('US-ANG-012 CA-18: shows a « Personnage » section with « Inchangé » pressed by default', async () => {
      const fixture = await render();
      const buttons = Array.from(element(fixture).querySelectorAll<HTMLButtonElement>('[data-testid^="character-"]'));

      expect(textOf(fixture, 'character-title')).toBe('Personnage');
      expect(iconsIn(fixture, 'character-title')).toEqual(['user-round']);
      expect(buttons.map(button => button.textContent?.trim())).toEqual(['Inchangé', 'Masculin', 'Féminin']);
      expect(buttons.map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
      expect(textOf(fixture, 'character-hint')).toBe('Les réactions du buzzer à l’écran. « Inchangé » garde le réglage du buzzer.');
    });

    it('US-ANG-012 CA-19: writes no character while « Inchangé » is pressed', async () => {
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(buzzer.writes).toEqual([{ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint }]);
    });

    it.each([['character-female', 'female'], ['character-male', 'male']])('US-ANG-012 CA-19: writes the character of %s, and keeps it for the next buzzer', async (testId, character) => {
      const fixture = await render();
      await fill(fixture, {});
      byTestId(fixture, testId)?.click();
      await fixture.whenStable();
      await choose(fixture);
      await choose(fixture);

      expect(byTestId(fixture, testId)?.getAttribute('aria-pressed')).toBe('true');
      expect(buzzer.writes).toEqual(Array(2).fill({ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint, character }));
    });

    it('US-ANG-012 CA-19: writes no character again once « Inchangé » is pressed back', async () => {
      const fixture = await render();
      await fill(fixture, {});
      byTestId(fixture, 'character-female')?.click();
      byTestId(fixture, 'character-unchanged')?.click();
      await fixture.whenStable();
      await choose(fixture);

      expect(buzzer.writes).toEqual([{ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint }]);
    });

    it('US-ANG-012 CA-14: names a refused character « personnage »', async () => {
      buzzer.reply = '{"invalid":["character"]}';
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(rowsOf(fixture)[0].state).toBe('Refusé : personnage');
    });

    it('US-ANG-013 CA-1, CA-8: writes the fingerprint read once, as the page opened, into every buzzer', async () => {
      const fixture = await render();
      expect(readFingerprint).toHaveBeenCalledTimes(1);
      await fill(fixture, {});
      await choose(fixture);
      await choose(fixture);

      expect(buzzer.writes).toEqual(Array(2).fill({ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint }));
      expect(readFingerprint).toHaveBeenCalledTimes(1);
    });

    it('CA-9: disables the button until the chosen buzzer is handled', async () => {
      buzzer.reply = null;
      const fixture = await render();
      await fill(fixture, {});
      byTestId(fixture, 'choose-buzzer')?.click();
      await vi.waitFor(() => expect(buzzer.calls).toContain('write configuration'));
      await fixture.whenStable();

      expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(true);
    });

    it('CA-13: lists the saved buzzer with its name, the account kept and « Enregistré, il redémarre »', async () => {
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(textOf(fixture, 'configured-buzzers-title')).toBe('Buzzers configurés');
      expect(iconsIn(fixture, 'configured-buzzers-title')).toEqual(['list']);
      expect(rowsOf(fixture)).toEqual([{ name: 'BuzzOLive-6AC1', account: 'quiz_buzzer_03', state: 'Enregistré, il redémarre', tone: 'saved' }]);
      expect(iconsIn(fixture, 'buzzer-row')).toEqual(['bluetooth']);
    });

    it('CA-13: shows the account given to a buzzer that had none', async () => {
      buzzer.identity = '{"account":null}';
      const fixture = await render();
      await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password' });
      await choose(fixture);

      expect(rowsOf(fixture)[0].account).toBe('quiz_buzzer_07');
    });

    it('CA-14, US-ANG-013 CA-6: lists the refused fields in French, in the order received', async () => {
      buzzer.reply = '{"invalid":["wifiSsid","wifiPassword","accountName","accountPassword","hubFingerprint"]}';
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(rowsOf(fixture)).toEqual([{
        name: 'BuzzOLive-6AC1',
        account: 'quiz_buzzer_03',
        state: 'Refusé : nom du Wi-Fi, mot de passe du Wi-Fi, nom du compte, mot de passe du compte, empreinte du hub',
        tone: 'error',
      }]);
    });

    it('CA-14: shows « Sans compte » when a buzzer without an account refuses the one given', async () => {
      buzzer.identity = '{"account":null}';
      buzzer.reply = '{"invalid":["accountPassword"]}';
      const fixture = await render();
      await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password' });
      await choose(fixture);

      expect(rowsOf(fixture)[0].account).toBe('Sans compte');
    });

    it('CA-14: names a refused field the contract does not know as the buzzer wrote it', async () => {
      buzzer.reply = '{"invalid":["wifiPassword","portalPin"]}';
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(rowsOf(fixture).map(row => row.state)).toEqual(['Refusé : mot de passe du Wi-Fi, portalPin']);
    });

    it('CA-15: lists a failure with the name and no account', async () => {
      buzzer.connects = false;
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(rowsOf(fixture)).toEqual([{ name: 'BuzzOLive-6AC1', account: undefined, state: 'Échec : connexion perdue ou pas de réponse', tone: 'error' }]);
    });

    it('CA-15: names a failed buzzer « — » when the browser gives no name', async () => {
      buzzer.chooser = 'refuse';
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(rowsOf(fixture).map(row => row.name)).toEqual(['—']);
    });

    it('CA-16: adds the rows in the order of the choices', async () => {
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);
      buzzer.name = 'BuzzOLive-3F08';
      buzzer.reply = '{"invalid":["wifiPassword"]}';
      await choose(fixture);

      expect(rowsOf(fixture).map(row => `${row.name} ${row.state}`))
        .toEqual(['BuzzOLive-6AC1 Enregistré, il redémarre', 'BuzzOLive-3F08 Refusé : mot de passe du Wi-Fi']);
    });
  });

  it('CA-10: does nothing when the chooser of the browser is closed without a choice', async () => {
    buzzer.chooser = 'close';
    const fixture = await render();
    await fill(fixture, {});
    await choose(fixture);

    expect(byTestId(fixture, 'configured-buzzers')).toBeNull();
    expect(byTestId(fixture, 'missing-account')).toBeNull();
    expect(byTestId<HTMLButtonElement>(fixture, 'choose-buzzer')?.disabled).toBe(false);
  });

  describe('a chosen buzzer without an account, the account left empty (CA-12)', () => {
    const message = 'Ce buzzer n\'a pas de compte : renseignez le nom et le mot de passe du compte, puis choisissez-le à nouveau.';

    beforeEach(() => {
      buzzer.identity = '{"account":null}';
    });

    it('writes nothing, adds no row, unfolds the account and asks for it', async () => {
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);

      expect(buzzer.writes).toEqual([]);
      expect(byTestId(fixture, 'configured-buzzers')).toBeNull();
      expect(byTestId(fixture, 'account-toggle')?.getAttribute('aria-expanded')).toBe('true');
      expect(textOf(fixture, 'missing-account')).toBe(message);
      expect(byTestId(fixture, 'missing-account')?.getAttribute('role')).toBe('alert');
      expect(iconsIn(fixture, 'missing-account')).toEqual(['triangle-alert']);
    });

    it('drops the message at the next click', async () => {
      const fixture = await render();
      await fill(fixture, {});
      await choose(fixture);
      buzzer.chooser = 'close';
      await choose(fixture);

      expect(byTestId(fixture, 'missing-account')).toBeNull();
    });
  });

  it('CA-5: stores the Wi-Fi and the account in no storage of the browser', async () => {
    localStorage.clear();
    sessionStorage.clear();
    const fixture = await render();
    await fill(fixture, { accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password' });
    await choose(fixture);

    expect(buzzer.writes).toHaveLength(1);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
