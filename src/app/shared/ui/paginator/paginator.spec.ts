import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Paginator } from './paginator';

describe('Paginator', () => {
  const render = async (page: number, totalPages: number): Promise<ComponentFixture<Paginator>> => {
    const fixture = TestBed.createComponent(Paginator);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('totalPages', totalPages);
    await fixture.whenStable();
    return fixture;
  };

  const part = (fixture: ComponentFixture<Paginator>, testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`) as HTMLElement;

  it('reads the current page and the number of pages: "Page 2 sur 5"', async () => {
    const fixture = await render(2, 5);

    expect(part(fixture, 'paginator-position').textContent?.trim()).toBe('Page 2 sur 5');
  });

  it('has a "Précédent" and a "Suivant" button', async () => {
    const fixture = await render(2, 5);

    expect(part(fixture, 'paginator-previous').textContent?.trim()).toBe('Précédent');
    expect(part(fixture, 'paginator-next').textContent?.trim()).toBe('Suivant');
  });
});
