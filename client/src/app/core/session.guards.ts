import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ApiService } from './api.service';

const hasSession = () =>
  inject(ApiService)
    .session()
    .pipe(
      map(() => true),
      catchError(() => of(false)),
    );

/** For pages that need a session. */
export const signedIn: CanActivateFn = () => {
  const login = inject(Router).parseUrl('/login');
  return hasSession().pipe(map((yes) => yes || login));
};

/** For the login page. */
export const signedOut: CanActivateFn = () => {
  const home = inject(Router).parseUrl('/');
  return hasSession().pipe(map((yes) => (yes ? home : true)));
};
