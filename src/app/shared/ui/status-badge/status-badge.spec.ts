import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GameStatus } from '../../../core/game-state/game-state.service';
import { StatusBadge } from './status-badge';

describe('StatusBadge', () => {
  const render = async (status: GameStatus): Promise<ComponentFixture<StatusBadge>> => {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    return fixture;
  };

  const badgeOf = (fixture: ComponentFixture<StatusBadge>) =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="status-badge"]');

  it('reads "En attente" for a pending game', async () => {
    const fixture = await render('PENDING');

    expect(badgeOf(fixture)?.textContent?.trim()).toBe('En attente');
  });
});
