import { TestBed } from '@angular/core/testing';
import { TIMER } from '../timer/timer';
import { BuzzerBluetooth, BuzzerConfiguration } from './buzzer-bluetooth';
import { FakeBuzzer } from './fake-bluetooth.test-helpers';
import { WEB_BLUETOOTH } from './web-bluetooth';

const wifiOnly: BuzzerConfiguration = { wifiSsid: 'Livebox-7A3C', wifiPassword: 'mot-de-passe' };

describe('BuzzerBluetooth (US-ANG-012, contract of US-FW-024)', () => {
  let buzzer: FakeBuzzer;
  let deadlines: (() => void)[];

  const service = () => TestBed.inject(BuzzerBluetooth);

  beforeEach(() => {
    buzzer = new FakeBuzzer();
    deadlines = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: WEB_BLUETOOTH, useValue: buzzer.bluetooth },
        { provide: TIMER, useValue: { schedule: (callback: () => void) => deadlines.push(callback) } },
      ],
    });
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
});
