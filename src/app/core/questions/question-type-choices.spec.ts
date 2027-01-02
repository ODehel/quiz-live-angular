import { TYPE_CHOICES } from './question-type-choices';

describe('TYPE_CHOICES', () => {
  it('offers "Tous" first, without a type, then MCQ and SPEED', () => {
    expect(TYPE_CHOICES).toEqual([
      { value: undefined, label: 'Tous' },
      { value: 'MCQ', label: 'MCQ' },
      { value: 'SPEED', label: 'SPEED' },
    ]);
  });
});
