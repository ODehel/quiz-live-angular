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

  describe('at the edges', () => {
    const disabled = (fixture: ComponentFixture<Paginator>, testId: string) =>
      (part(fixture, testId) as HTMLButtonElement).disabled;

    it('disables "Précédent" on the first page, and not "Précédent" on the second', async () => {
      expect(disabled(await render(1, 3), 'paginator-previous')).toBe(true);
      expect(disabled(await render(2, 3), 'paginator-previous')).toBe(false);
    });

    it('disables "Suivant" on the last page, and not on the one before', async () => {
      expect(disabled(await render(3, 3), 'paginator-next')).toBe(true);
      expect(disabled(await render(2, 3), 'paginator-next')).toBe(false);
    });

    it('disables "Suivant" past the last page, which the hub answers with an empty list', async () => {
      expect(disabled(await render(5, 3), 'paginator-next')).toBe(true);
    });
  });

  describe('on a click', () => {
    it('asks for the next page on "Suivant"', async () => {
      const fixture = await render(2, 5);
      const asked: number[] = [];
      fixture.componentInstance.pageChange.subscribe(page => asked.push(page));

      part(fixture, 'paginator-next').click();

      expect(asked).toEqual([3]);
    });

    it('asks for the previous page on "Précédent"', async () => {
      const fixture = await render(2, 5);
      const asked: number[] = [];
      fixture.componentInstance.pageChange.subscribe(page => asked.push(page));

      part(fixture, 'paginator-previous').click();

      expect(asked).toEqual([1]);
    });
  });
});
