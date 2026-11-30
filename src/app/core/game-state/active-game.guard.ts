import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GameStateService } from './game-state.service';

export const activeGameGuard: CanActivateFn = () =>
  inject(GameStateService).isPiloting() || inject(Router).parseUrl('/dashboard');
