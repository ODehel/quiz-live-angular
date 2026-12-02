import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';

const UNKNOWN_VERSION = 'unknown';

@Injectable({ providedIn: 'root' })
export class HealthService {
    private readonly http = inject(HttpClient);
    private readonly _hubVersion = signal<string | null>(null);

    readonly hubVersion = this._hubVersion.asReadonly();

    refresh(): void {
        this.http.get<unknown>('/api/v1/health').subscribe({
            next: body => {
                const version = (body as { version?: unknown } | null)?.version;
                if (typeof version === 'string' && version !== '' && version !== UNKNOWN_VERSION) {
                    this._hubVersion.set(version);
                }
            },
            // Une version indisponible n'affiche rien et ne signale rien (CA-25) : l'échec est avalé.
            error: () => { }
        });
    }
}
