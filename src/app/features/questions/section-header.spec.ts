import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { IconStub } from '../../shared/ui/icon/icon.stub';
import { stubIconIn } from '../../shared/ui/icon/icon.test-helpers';
import { SectionHeader } from './section-header';

describe('SectionHeader', () => {
  const render = (inputs: Record<string, string>) => {
    stubIconIn(SectionHeader);
    const fixture = TestBed.createComponent(SectionHeader);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    return fixture;
  };
  const element = (fixture: ReturnType<typeof render>) => fixture.nativeElement as HTMLElement;

  it('draws its icon, its heading and its step', async () => {
    const fixture = render({ icon: 'layers', heading: 'Type de question', hint: 'Étape 1' });

    await fixture.whenStable();

    expect(fixture.debugElement.query(By.directive(IconStub)).componentInstance.name()).toBe('layers');
    expect(element(fixture).querySelector('[data-testid="section-title"]')?.textContent?.trim()).toBe('Type de question');
    expect(element(fixture).querySelector('[data-testid="section-hint"]')?.textContent?.trim()).toBe('Étape 1');
  });

  it('gives the heading the id a group names itself by, and none otherwise', async () => {
    const named = render({ icon: 'image', heading: 'Médias optionnels', hint: 'Étape 4', titleId: 'media-title' });
    await named.whenStable();
    TestBed.resetTestingModule();
    const anonymous = render({ icon: 'image', heading: 'Médias optionnels', hint: 'Étape 4' });
    await anonymous.whenStable();

    expect(element(named).querySelector('[data-testid="section-title"]')?.id).toBe('media-title');
    expect(element(anonymous).querySelector('[data-testid="section-title"]')?.hasAttribute('id')).toBe(false);
  });
});
