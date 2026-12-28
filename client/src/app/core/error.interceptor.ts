import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ErrorNotice } from './error-notice.service';

/** Set on a request whose failures the user is not to be told about. */
export const SILENT = new HttpContextToken(() => false);

/**
 * Shows failed requests to the user, then passes the error on to the caller.
 * A wrong username or password is left to the login form.
 */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  const notice = inject(ErrorNotice);
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (!request.context.get(SILENT) && codeOf(error) !== 'invalid_credentials') {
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
