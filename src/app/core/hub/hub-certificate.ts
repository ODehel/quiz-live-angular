import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, map } from 'rxjs';

const SHA_256 = /^[0-9a-f]{64}$/;

// Le certificat que le hub présente en TLS (US-024 du hub), désigné par son empreinte SHA-256.
@Injectable({ providedIn: 'root' })
export class HubCertificate {
    private readonly http = inject(HttpClient);

    // 64 chiffres hexadécimaux en minuscules, sans séparateur ; rejetée si le hub ne répond pas ou publie autre chose (US-ANG-013 CA-2, CA-4).
    readFingerprint(): Promise<string> {
        return firstValueFrom(this.http.get<unknown>('/api/v1/certificate/fingerprint').pipe(map(fingerprintOf)));
    }
}

function fingerprintOf(body: unknown): string {
    const published = (body as { fingerprint?: unknown } | null)?.fingerprint;
    const fingerprint = typeof published === 'string' ? published.replaceAll(':', '').toLowerCase() : '';
    if (!SHA_256.test(fingerprint)) throw new Error('unreadable hub fingerprint');
    return fingerprint;
}
