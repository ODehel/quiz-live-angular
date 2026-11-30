import { TestBed } from '@angular/core/testing';
import { Chrono } from './chrono';

describe('Chrono', () => {
  const render = (seconds: number) => {
    const fixture = TestBed.createComponent(Chrono);
    fixture.componentRef.setInput('seconds', seconds);
    fixture.detectChanges();
    return fixture;
  };
  const textOf = (fixture: ReturnType<typeof render>) =>
    (fixture.nativeElement as HTMLElement).querySelector('[data-testid="chrono"]')?.textContent?.trim();

  it('shows the whole time limit when the question opens', () => {
    expect(textOf(render(30))).toBe('30 s');
  });
});
