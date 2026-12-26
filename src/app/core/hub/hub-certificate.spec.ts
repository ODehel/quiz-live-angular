import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HubCertificate } from './hub-certificate';

const ENDPOINT = '/api/v1/certificate/fingerprint';
const FINGERPRINT = '3f'.repeat(31) + '9a';

describe('HubCertificate (US-ANG-013)', () => {
  let httpMock: HttpTestingController;

  // Ce que rend la lecture quand le hub répond ce corps.
  const readAnswering = (body: string | object | null) => {
    const fingerprint = TestBed.inject(HubCertificate).readFingerprint();
    httpMock.expectOne({ method: 'GET', url: ENDPOINT }).flush(body);
    return fingerprint;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('CA-1: reads the fingerprint the hub publishes', async () => {
    expect(await readAnswering({ fingerprint: FINGERPRINT })).toBe(FINGERPRINT);
  });

  it('CA-2: normalizes a fingerprint in upper case, its bytes separated by colons', async () => {
    const separated = (FINGERPRINT.toUpperCase().match(/../g) as string[]).join(':');

    expect(await readAnswering({ fingerprint: separated })).toBe(FINGERPRINT);
  });

  it.each([
    ['63 digits', { fingerprint: FINGERPRINT.slice(1) }],
    ['65 digits', { fingerprint: `${FINGERPRINT}0` }],
    ['a character that is no hexadecimal digit', { fingerprint: `g${FINGERPRINT.slice(1)}` }],
    ['a number', { fingerprint: 42 }],
    ['no fingerprint', {}],
    ['no body', null],
  ])('CA-2: fails on an answer with %s', async (_, body) => {
    await expect(readAnswering(body)).rejects.toThrow('unreadable hub fingerprint');
  });

  it.each([401, 404, 500])('CA-4: fails when the hub answers %s', async status => {
    const fingerprint = TestBed.inject(HubCertificate).readFingerprint();
    httpMock.expectOne(ENDPOINT).flush(null, { status, statusText: 'Error' });

    await expect(fingerprint).rejects.toMatchObject({ status });
  });

  it('CA-4: fails when the hub is unreachable', async () => {
    const fingerprint = TestBed.inject(HubCertificate).readFingerprint();
    httpMock.expectOne(ENDPOINT).error(new ProgressEvent('error'));

    await expect(fingerprint).rejects.toMatchObject({ status: 0 });
  });
});
