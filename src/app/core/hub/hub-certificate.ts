import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class HubCertificate {
    readFingerprint(): Promise<string> {
        return Promise.resolve('');
    }
}
