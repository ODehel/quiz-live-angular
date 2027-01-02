import { InjectionToken } from '@angular/core';

/** Version de l'application, celle de `package.json` que release-please fait monter : fournie par `app.config.ts`. */
export const APP_VERSION = new InjectionToken<string>('APP_VERSION');
