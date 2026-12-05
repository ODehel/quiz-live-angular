import { HttpErrorResponse } from '@angular/common/http';
import { hubCodeOf } from './hub-code';

describe('hubCodeOf', () => {
  const refusal = (body: unknown) => new HttpErrorResponse({ status: 409, error: body });

  it('reads the code in the `error` field of the hub body, not the HTTP status', () => {
    expect(hubCodeOf(refusal({ status: 409, error: 'QUESTION_ALREADY_EXISTS', message: 'x' }))).toBe('QUESTION_ALREADY_EXISTS');
  });

  it.each([
    ['a body that is not an object', refusal('boom')],
    ['no body', refusal(null)],
    ['an error that is not an HTTP response', new Error('network')],
    ['a value that is not an error', undefined],
  ])('gives nothing for %s', (_, error) => {
    expect(hubCodeOf(error)).toBeUndefined();
  });
});
