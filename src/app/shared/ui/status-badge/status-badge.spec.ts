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

  it.each<[GameStatus, string]>([
    ['OPEN', 'En cours'],
    ['QUESTION_TITLE', 'En cours'],
    ['QUESTION_OPEN', 'En cours'],
    ['QUESTION_BUZZED', 'En cours'],
    ['QUESTION_CLOSED', 'En cours'],
    ['COMPLETED', 'Terminée'],
    ['IN_ERROR', 'En erreur'],
  ])('reads the French label of a %s game: "%s"', async (status, label) => {
    const fixture = await render(status);

    expect(badgeOf(fixture)?.textContent?.trim()).toBe(label);
  });

  // Couleurs du tableau de mapping d'US-ANG-002 : ambre, bleu, vert, rouge.
  it.each<[GameStatus, string]>([
    ['PENDING', 'tone-warning'],
    ['OPEN', 'tone-info'],
    ['QUESTION_TITLE', 'tone-info'],
    ['QUESTION_OPEN', 'tone-info'],
    ['QUESTION_BUZZED', 'tone-info'],
    ['QUESTION_CLOSED', 'tone-info'],
    ['COMPLETED', 'tone-success'],
    ['IN_ERROR', 'tone-danger'],
  ])('colours a %s game with %s, and with that tone alone', async (status, tone) => {
    const fixture = await render(status);

    const tones = Array.from(badgeOf(fixture)?.classList ?? []).filter(name => name.startsWith('tone-'));
    expect(tones).toEqual([tone]);
  });
});
