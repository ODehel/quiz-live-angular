import { TestBed } from '@angular/core/testing';
import { WEB_BLUETOOTH } from './web-bluetooth';

// US-ANG-012 CA-17 : Web Bluetooth n'existe que dans Chrome et Edge, et seulement en contexte sécurisé.
describe('WEB_BLUETOOTH', () => {
  const browserBluetooth = { requestDevice: async () => { throw new Error('unused'); } };

  const withBrowser = (secure: boolean, bluetooth: object | undefined) => {
    vi.stubGlobal('isSecureContext', secure);
    Object.defineProperty(navigator, 'bluetooth', { value: bluetooth, configurable: true });
    return TestBed.inject(WEB_BLUETOOTH);
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'bluetooth');
  });

  it('is the Bluetooth of the browser in a secure context', () => {
    expect(withBrowser(true, browserBluetooth)).toBe(browserBluetooth);
  });

  it('is missing when the browser has no Web Bluetooth', () => {
    expect(withBrowser(true, undefined)).toBeNull();
  });

  it('is missing outside a secure context, even when the browser has Web Bluetooth', () => {
    expect(withBrowser(false, browserBluetooth)).toBeNull();
  });
});
