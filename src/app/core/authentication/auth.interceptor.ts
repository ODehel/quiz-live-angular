import { HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';

/** Le jeton ne part que vers l'origine de l'application (le hub y répond, `/api` étant relayé) : une URL d'une autre origine, ou illisible, n'en reçoit pas. */
const isAppOrigin = (request: HttpRequest<unknown>): boolean => {
  try {
    return new URL(request.url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
};

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).getToken();

  if (token === null || !isAppOrigin(req))
    return next(req);

  const authorizedRequest = req.clone({
    setHeaders: { Authorization: `Bearer ${token}` }
  });
  return next(authorizedRequest);
};
