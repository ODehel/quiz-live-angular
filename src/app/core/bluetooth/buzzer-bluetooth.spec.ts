import { TestBed } from '@angular/core/testing';
import { TIMER } from '../timer/timer';
import { BuzzerBluetooth, BuzzerConfiguration } from './buzzer-bluetooth';
import { FakeBuzzer } from './fake-bluetooth.test-helpers';
import { WEB_BLUETOOTH } from './web-bluetooth';

const hubFingerprint = '3f'.repeat(32);
const wifiOnly: BuzzerConfiguration = { wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint };
const withAccount: BuzzerConfiguration = {
  wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', accountName: 'quiz_buzzer_07', accountPassword: 'buzz-07-password', hubFingerprint,
};

describe('BuzzerBluetooth (US-ANG-012, contract of US-FW-024)', () => {
  let buzzer: FakeBuzzer;
  let deadlines: { callback: () => void; delay: number; cancelled: boolean }[];

  const service = () => TestBed.inject(BuzzerBluetooth);

  beforeEach(() => {
    buzzer = new FakeBuzzer();
    deadlines = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: WEB_BLUETOOTH, useValue: buzzer.bluetooth },
        {
          provide: TIMER,
          useValue: {
            schedule: (callback: () => void, delay: number) => {
              const deadline = { callback, delay, cancelled: false };
              deadlines.push(deadline);
              return () => { deadline.cancelled = true; };
            },
          },
        },
      ],
    });
  });

  it('CA-17: is available when the browser has Web Bluetooth', () => {
    expect(service().available).toBe(true);
  });

  it('CA-17: is unavailable when the browser has no Web Bluetooth', () => {
    TestBed.overrideProvider(WEB_BLUETOOTH, { useValue: null });

    expect(service().available).toBe(false);
  });

  it('CA-9: asks the browser for the buzzers that announce the service of the contract', async () => {
    await service().configure(wifiOnly);

    expect(buzzer.calls[0]).toBe('requestDevice {"filters":[{"services":["17ace2bd-4c65-40e8-a56d-1dd6de2d238e"]}]}');
  });

  it('CA-10: answers cancelled, without connecting, when the chooser is closed without a choice', async () => {
    buzzer.chooser = 'close';

    expect(await service().configure(wifiOnly)).toEqual({ kind: 'cancelled' });
    expect(buzzer.calls).toHaveLength(1);
  });

  describe('the 15 s deadline', () => {
    it.each([
      ['saved', undefined],
      ['refused', '{"invalid":["wifiSsid"]}'],
      ['failed on an unreadable result', 'pas du JSON'],
    ])('is cancelled once the exchange is over (%s)', async (_, reply) => {
      if (reply !== undefined) buzzer.reply = reply;

      await service().configure(wifiOnly);

      expect(deadlines.map(deadline => deadline.cancelled)).toEqual([true]);
    });

    it('is not cancelled while the exchange is still waiting', async () => {
      buzzer.reply = null;
      const outcome = service().configure(wifiOnly);
      await vi.waitFor(() => expect(buzzer.calls).toContain('write configuration'));

      expect(deadlines.map(deadline => deadline.cancelled)).toEqual([false]);
      deadlines[0].callback();
      await outcome;
    });
  });

  describe('a chosen buzzer that saves the configuration', () => {
    it('CA-11, CA-13: reads the identity, subscribes to result before writing, then answers saved with the name and the account kept', async () => {
      expect(await service().configure(wifiOnly)).toEqual({ kind: 'saved', name: 'BuzzOLive-6AC1', account: 'quiz_buzzer_03' });
      expect(buzzer.calls.slice(1)).toEqual(['connect', 'read identity', 'start notifications', 'write configuration', 'disconnect']);
    });

    it('CA-13: answers saved with the account given when it replaces the one read', async () => {
      expect(await service().configure(withAccount)).toEqual({ kind: 'saved', name: 'BuzzOLive-6AC1', account: 'quiz_buzzer_07' });
    });

    it('CA-13: answers a null name when the browser gives none', async () => {
      buzzer.name = undefined;

      expect(await service().configure(wifiOnly)).toEqual({ kind: 'saved', name: null, account: 'quiz_buzzer_03' });
    });

    it('CA-11, US-ANG-013 CA-5: writes the Wi-Fi and the fingerprint of the hub when no account is given', async () => {
      await service().configure(wifiOnly);

      expect(buzzer.writes).toEqual([{ wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe', hubFingerprint }]);
    });
  });

  it('CA-11: writes the account between the Wi-Fi and the fingerprint when it is given', async () => {
    await service().configure(withAccount);

    expect(JSON.stringify(buzzer.writes[0]))
      .toBe(`{"wifiSsid":"Livebox-7A3C","wifiPassword":"mot-de-passe","accountName":"quiz_buzzer_07","accountPassword":"buzz-07-password","hubFingerprint":"${hubFingerprint}"}`);
  });

  it('CA-14: answers refused with the faulty fields the buzzer notifies', async () => {
    buzzer.reply = '{"invalid":["wifiPassword","accountName"]}';

    expect(await service().configure(wifiOnly))
      .toEqual({ kind: 'refused', name: 'BuzzOLive-6AC1', account: 'quiz_buzzer_03', fields: ['wifiPassword', 'accountName'] });
    expect(buzzer.calls).toContain('disconnect');
  });

  describe('a chosen buzzer without an account (US-FW-024 CA-5)', () => {
    beforeEach(() => {
      buzzer.identity = '{"account":null}';
    });

    it('CA-12: writes nothing and answers missing-account when no account is given', async () => {
      expect(await service().configure(wifiOnly)).toEqual({ kind: 'missing-account' });
      expect(buzzer.writes).toEqual([]);
      expect(buzzer.calls.at(-1)).toBe('disconnect');
    });

    it('CA-13: writes the account given and answers saved with it', async () => {
      expect(await service().configure(withAccount)).toEqual({ kind: 'saved', name: 'BuzzOLive-6AC1', account: 'quiz_buzzer_07' });
      expect(buzzer.writes).toHaveLength(1);
    });
  });

  describe('any other failure (CA-15)', () => {
    it('answers failed, without a name, when the chooser fails for another reason than a closed list', async () => {
      buzzer.chooser = 'refuse';

      expect(await service().configure(wifiOnly)).toEqual({ kind: 'failed', name: null });
    });

    it('answers failed with the name when the connection fails, and closes it', async () => {
      buzzer.connects = false;

      expect(await service().configure(wifiOnly)).toEqual({ kind: 'failed', name: 'BuzzOLive-6AC1' });
      expect(buzzer.calls.at(-1)).toBe('disconnect');
    });

    it('answers failed when the identity is not readable', async () => {
      buzzer.identity = 'pas du JSON';

      expect(await service().configure(wifiOnly)).toEqual({ kind: 'failed', name: 'BuzzOLive-6AC1' });
      expect(buzzer.writes).toEqual([]);
    });

    it.each([
      ['not JSON', 'pas du JSON'],
      ['neither saved nor invalid', '{"received":512}'],
      ['saved false', '{"saved":false}'],
    ])('answers failed when the result is %s', async (_, reply) => {
      buzzer.reply = reply;

      expect(await service().configure(wifiOnly)).toEqual({ kind: 'failed', name: 'BuzzOLive-6AC1' });
    });

    it.each(['connect', 'read identity'] as const)('answers failed when %s stays unanswered 15 s after the choice, and closes the connection', async step => {
      buzzer.silent = step;
      const outcome = service().configure(wifiOnly);
      await vi.waitFor(() => expect(buzzer.calls).toContain(step));

      expect(deadlines.map(deadline => deadline.delay)).toEqual([15_000]);
      deadlines[0].callback();
      expect(await outcome).toEqual({ kind: 'failed', name: 'BuzzOLive-6AC1' });
      expect(buzzer.calls.at(-1)).toBe('disconnect');
    });

    it('answers failed when no result arrives 15 s after the choice, and closes the connection', async () => {
      buzzer.reply = null;
      const outcome = service().configure(wifiOnly);
      await vi.waitFor(() => expect(buzzer.calls).toContain('write configuration'));

      expect(deadlines.map(deadline => deadline.delay)).toEqual([15_000]);
      deadlines[0].callback();
      expect(await outcome).toEqual({ kind: 'failed', name: 'BuzzOLive-6AC1' });
      expect(buzzer.calls.at(-1)).toBe('disconnect');
    });
  });
});
