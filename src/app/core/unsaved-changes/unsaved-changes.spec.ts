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

  it('compares with the last content marked as saved', () => {
    const { name, unsavedChanges } = track();
    name.set('Soirée famille');

    unsavedChanges.markSaved();
    expect(unsavedChanges.exist()).toBe(false);

    name.set('');
    expect(unsavedChanges.exist()).toBe(true);
  });
});
