import { TestBed } from '@angular/core/testing';
import { LOCAL_STORAGE } from './local-storage';

describe('LOCAL_STORAGE', () => {
  it('is the localStorage of the browser, which outlives a reload', () => {
    expect(TestBed.inject(LOCAL_STORAGE)).toBe(window.localStorage);
  });
});
