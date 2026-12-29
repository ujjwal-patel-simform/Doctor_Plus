import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, tap } from 'rxjs';
import { ApiService, Session } from './api.service';
import { CurrentSession } from './current-session.service';

/** The session, or null when signed out. */
const readSession = () => {
  const current = inject(CurrentSession);
  return inject(ApiService)
    .session()
    .pipe(
      catchError(() => of(null)),
      tap((session: Session | null) => current.session.set(session)),
    );
};

/** For pages that need a session. */
export const signedIn: CanActivateFn = () => {
  const login = inject(Router).parseUrl('/login');
  return readSession().pipe(map((session) => !!session || login));
};

/** For the login page. */
export const signedOut: CanActivateFn = () => {
  const home = inject(Router).parseUrl('/');
  return readSession().pipe(map((session) => (session ? home : true)));
};

/** For a page that needs the right to view. Others are sent to System status. */
export const mayView =
  (area: 'users' | 'roles' | 'disease-master'): CanActivateFn =>
  () => {
    const home = inject(Router).parseUrl('/');
    return readSession().pipe(map((session) => !!session?.rights[area].includes('view') || home));
  };
