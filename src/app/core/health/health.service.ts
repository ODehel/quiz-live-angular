import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class HealthService {
    readonly hubVersion = signal<string | null>(null).asReadonly();

    refresh(): void { }
}
