import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WebSocketService } from '../websocket/websocket.service';
import { GameInProgress } from './game-in-progress';
import { GameStateService } from './game-state.service';

// US-ANG-002 CA-21, CA-29 ; US-ANG-006 CA-11, CA-12.
describe('GameInProgress', () => {
  let piloting: ReturnType<typeof signal<boolean>>;
  let disconnected: ReturnType<typeof signal<boolean>>;

  beforeEach(() => {
    piloting = signal(false);
    disconnected = signal(false);

    TestBed.configureTestingModule({
      providers: [
        { provide: GameStateService, useValue: { isPiloting: piloting.asReadonly() } },
        { provide: WebSocketService, useValue: { isDisconnected: disconnected.asReadonly() } }
      ]
    });
  });

  it('is active while a game is piloted and the application is connected', () => {
    piloting.set(true);

    expect(TestBed.inject(GameInProgress).isActive()).toBe(true);
  });

  it('is not active while the application is disconnected, even if a game was piloted (CA-29)', () => {
    piloting.set(true);
    disconnected.set(true);

    expect(TestBed.inject(GameInProgress).isActive()).toBe(false);
  });

  it('is not active when no game is piloted', () => {
    expect(TestBed.inject(GameInProgress).isActive()).toBe(false);
  });
});
