import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UnsavedChanges } from './unsaved-changes';

describe('UnsavedChanges', () => {
  const track = (name = signal(''), ids = signal<string[]>([])) => {
    const unsavedChanges = TestBed.runInInjectionContext(() => new UnsavedChanges(() => [name(), ids()]));
    return { name, ids, unsavedChanges };
  };

  it('has none as long as the content is the one it started with', () => {
    expect(track().unsavedChanges.exist()).toBe(false);
  });

  it('has some once the content differs', () => {
    const { ids, unsavedChanges } = track();

    ids.set(['question-1']);

    expect(unsavedChanges.exist()).toBe(true);
  });

  it('has none again once the content is back to what it was', () => {
    const { ids, unsavedChanges } = track();

    ids.set(['question-1']);
    ids.set([]);

    expect(unsavedChanges.exist()).toBe(false);
  });

  it('compares with the last content settled, saved or abandoned', () => {
    const { name, unsavedChanges } = track();
    name.set('Soirée famille');

    unsavedChanges.settle();
    expect(unsavedChanges.exist()).toBe(false);

    name.set('');
    expect(unsavedChanges.exist()).toBe(true);
  });

  describe('when the page is closed or reloaded', () => {
    const closePage = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event;
    };

    it('asks the browser to confirm while there are some', () => {
      const { name } = track();
      name.set('Soirée famille');

      expect(closePage().defaultPrevented).toBe(true);
    });

    it('lets the page go when there are none', () => {
      track();

      expect(closePage().defaultPrevented).toBe(false);
    });

    it('lets the page go once the form is gone', () => {
      const { name } = track();
      name.set('Soirée famille');

      TestBed.resetTestingModule();

      expect(closePage().defaultPrevented).toBe(false);
    });
  });
});
