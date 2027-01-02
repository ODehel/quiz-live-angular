import { ComponentFixture, TestBed } from '@angular/core/testing';
import { stubIconIn } from '../icon/icon.test-helpers';
import { LoadError } from './load-error';

describe('LoadError', () => {
  let retries: number;

  const render = async (loading: boolean): Promise<ComponentFixture<LoadError>> => {
    stubIconIn(LoadError);
    const fixture = TestBed.createComponent(LoadError);
    fixture.componentRef.setInput('message', 'Impossible de charger les quiz.');
    fixture.componentRef.setInput('loading', loading);
    retries = 0;
    fixture.componentInstance.retry.subscribe(() => retries++);
    await fixture.whenStable();
    return fixture;
  };

  const element = (fixture: ComponentFixture<LoadError>) => fixture.nativeElement as HTMLElement;
  const button = (fixture: ComponentFixture<LoadError>) =>
    element(fixture).querySelector<HTMLButtonElement>('[data-testid="load-retry"]');

  it('says what could not be loaded, as an alert that does not read the button, in the box of load failures', async () => {
    const fixture = await render(false);

    expect(element(fixture).querySelector('[role="alert"]')?.textContent?.trim()).toBe('Impossible de charger les quiz.');
    expect(element(fixture).classList.contains('error-state')).toBe(true);
  });

  it('asks for a new try on "Réessayer"', async () => {
    const fixture = await render(false);

    button(fixture)?.click();

    expect(button(fixture)?.textContent?.trim()).toBe('Réessayer');
    expect(button(fixture)?.getAttribute('aria-disabled')).toBe('false');
    expect(retries).toBe(1);
  });

  // `aria-disabled` et non `disabled` : le bouton garde le focus si l'essai échoue encore.
  it('reads "Nouvel essai…" while the new try is in flight, and asks for no other one', async () => {
    const fixture = await render(true);

    button(fixture)?.click();

    expect(button(fixture)?.textContent?.trim()).toBe('Nouvel essai…');
    expect(button(fixture)?.getAttribute('aria-disabled')).toBe('true');
    expect(button(fixture)?.disabled).toBe(false);
    expect(retries).toBe(0);
  });
});
