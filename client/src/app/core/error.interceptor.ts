import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ErrorNotice } from './error-notice.service';

/** Not being signed in, and a wrong username or password, are shown by the login page. */
const QUIET = new Set<unknown>(['unauthenticated', 'invalid_credentials']);

/**
 * Shows failed requests to the user, then passes the error on to the caller.
 */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const notice = inject(ErrorNotice);
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (!QUIET.has(codeOf(error))) {
        notice.show(messageFor(error));
      }
      return throwError(() => error);
    }),
  );
};

function messageFor(error: HttpErrorResponse): string {
  if (error.status === 0) return 'Cannot reach the server. Check your connection.';
  const fromApi = apiError(error)?.message;
  return typeof fromApi === 'string' ? fromApi : 'The server had a problem. Try again.';
}

export function codeOf(error: HttpErrorResponse): unknown {
  return apiError(error)?.code;
}

function apiError(error: HttpErrorResponse) {
  return (error.error as { error?: { code?: unknown; message?: unknown } } | null)?.error;
}
