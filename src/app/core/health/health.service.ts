import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';

interface HealthResponse {
    version: string;
}

@Injectable({ providedIn: 'root' })
export class HealthService {
    private readonly http = inject(HttpClient);
    private readonly _hubVersion = signal<string | null>(null);

    readonly hubVersion = this._hubVersion.asReadonly();

    refresh(): void {
        this.http.get<HealthResponse>('/api/v1/health').subscribe(({ version }) => this._hubVersion.set(version));
    }
}
